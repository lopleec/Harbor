use super::{err, field, vault, Credentials, Git, Reply};
use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    sync::{Arc, Mutex},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

const CLIENT_ID: &str = "Iv23lixX2HkfSuSm8XTW";
const DEVICE: &str = "https://github.com/login/device";
const INSTALL: &str = "https://github.com/apps/harbor-desktop/installations/new";
const AGAIN: &str = "GitHub 授权已过期，请重新登录";
const EXPIRED: &str = "设备码已过期，请重试";
const STORE_ERROR: &str = "系统凭据库不可用，请重试或仅在本次会话登录";

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

fn post(endpoint: &str, params: &[(&str, &str)]) -> Reply {
    let res = Client::builder()
        .timeout(Duration::from_secs(25))
        .user_agent("Harbor")
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(err)?
        .post(format!("https://github.com/login/{endpoint}"))
        .header("Accept", "application/json")
        .form(params)
        .send()
        .map_err(|_| "无法连接 GitHub，请检查网络")?;
    let status = res.status();
    let data: Value = res.json().map_err(|_| "GitHub 授权响应无效")?;
    if !status.is_success() && !data["error"].is_string() {
        return Err(format!("GitHub HTTP {}", status.as_u16()));
    }
    Ok(data)
}
fn exchange(grant: &str, key: &str, value: &str) -> Reply {
    post(
        "oauth/access_token",
        &[
            ("client_id", CLIENT_ID),
            ("grant_type", grant),
            (key, value),
        ],
    )
}

#[derive(Serialize, Deserialize)]
pub(super) struct Credential {
    access: String,
    refresh: Option<String>,
    expires: Option<u64>,
    refresh_expires: Option<u64>,
    device: bool,
    #[serde(skip)]
    saved: bool,
    #[serde(skip)]
    dirty: bool,
}
impl Credential {
    pub fn personal(access: String) -> Self {
        Self {
            access,
            refresh: None,
            expires: None,
            refresh_expires: None,
            device: false,
            saved: false,
            dirty: false,
        }
    }
    fn from_response(data: &Value, at: u64) -> Result<Self, String> {
        if let Some(code) = data["error"].as_str() {
            return Err(match code {
                "expired_token" | "incorrect_device_code" => EXPIRED,
                "access_denied" => "已取消 GitHub 授权",
                "bad_refresh_token" | "invalid_grant" | "invalid_refresh_token" => AGAIN,
                "device_flow_disabled" => "GitHub App 未启用设备登录",
                _ => "GitHub 授权失败，请重试",
            }
            .into());
        }
        let access = field(data, "access_token")?.to_string();
        if access.is_empty() {
            return Err(AGAIN.into());
        }
        let deadline = |k: &str| data[k].as_u64().map(|n| at.saturating_add(n));
        Ok(Self {
            access,
            refresh: data["refresh_token"].as_str().map(str::to_owned),
            expires: deadline("expires_in"),
            refresh_expires: deadline("refresh_token_expires_in"),
            device: true,
            saved: false,
            dirty: false,
        })
    }
    fn decode(raw: String) -> Result<Self, String> {
        let mut credential = if raw.starts_with('{') {
            serde_json::from_str(&raw).map_err(|_| AGAIN)?
        } else {
            Self::personal(raw)
        };
        credential.saved = true;
        Ok(credential)
    }
    pub fn load(user: &str) -> Result<Self, String> {
        Self::decode(
            vault(&format!("github:{user}"))?
                .get_password()
                .map_err(|e| match e {
                    keyring::Error::NoEntry => AGAIN,
                    _ => STORE_ERROR,
                })?,
        )
    }
    fn persist(&mut self, user: &str) -> Result<(), String> {
        let raw = if self.device {
            serde_json::to_string(self).map_err(err)?
        } else {
            self.access.clone()
        };
        vault(&format!("github:{user}"))?
            .set_password(&raw)
            .map_err(|_| STORE_ERROR)?;
        self.saved = true;
        self.dirty = false;
        Ok(())
    }
    fn renew(&mut self, at: u64, request: impl FnOnce(&str) -> Reply) -> Result<(), String> {
        if !self.expires.is_some_and(|end| end <= at + 300) {
            return Ok(());
        }
        if self.refresh_expires.is_some_and(|end| end <= at) {
            return Err(AGAIN.into());
        }
        let refresh = self.refresh.as_deref().ok_or(AGAIN)?;
        let response = request(refresh)?;
        let mut next = match Self::from_response(&response, at) {
            Ok(next) => next,
            Err(e) => {
                if e == AGAIN {
                    self.refresh = None;
                }
                return Err(e);
            }
        };
        next.saved = self.saved;
        next.dirty = self.saved;
        *self = next;
        Ok(())
    }
    pub fn token(&mut self, user: &str) -> Result<(String, bool), String> {
        self.renew(now(), |t| exchange("refresh_token", "refresh_token", t))?;
        // Keep a rotated credential in memory if the OS vault is temporarily locked.
        if self.dirty {
            self.persist(user)?
        }
        Ok((self.access.clone(), self.device))
    }
}

pub(super) struct Pending {
    id: String,
    code: String,
    deadline: Instant,
    next: Instant,
    interval: u64,
    remember: bool,
}
fn start(id: &str, remember: bool, session: &Mutex<Credentials>) -> Reply {
    {
        let mut auth = session.lock().unwrap();
        auth.pending = None;
        auth.starting = Some(id.to_owned());
    }
    let at = Instant::now();
    let data = post("device/code", &[("client_id", CLIENT_ID)])?;
    if data["error"].is_string() {
        return Credential::from_response(&data, now()).map(|_| Value::Null);
    }
    let interval = data["interval"].as_u64().unwrap_or(5).clamp(1, 900);
    let expires = data["expires_in"].as_u64().unwrap_or(900).min(3600);
    let user_code = field(&data, "user_code")?;
    let pending = Pending {
        id: id.to_owned(),
        code: field(&data, "device_code")?.into(),
        deadline: at + Duration::from_secs(expires),
        next: Instant::now() + Duration::from_secs(interval),
        interval,
        remember,
    };
    let mut auth = session.lock().unwrap();
    if auth.starting.as_deref() != Some(id) {
        return Err(EXPIRED.into());
    }
    auth.starting = None;
    auth.pending = Some(pending);
    Ok(json!({"code":user_code,"interval":interval,"expires":expires}))
}
fn wait(data: &Value, interval: u64) -> Option<u64> {
    match data["error"].as_str()? {
        "authorization_pending" => Some(interval),
        "slow_down" => Some((interval + 5).max(data["interval"].as_u64().unwrap_or(0))),
        _ => None,
    }
}
pub(super) fn login(
    mut credential: Credential,
    remember: bool,
    id: Option<&str>,
    session: &Mutex<Credentials>,
) -> Reply {
    if credential.access.is_empty() {
        return Err("请输入 GitHub 令牌".into());
    }
    let (login, avatar) = Git::new(credential.access.clone())?.identity()?;
    let mut auth = session.lock().unwrap();
    if let Some(id) = id {
        if auth.pending.as_ref().map(|p| p.id.as_str()) != Some(id) {
            return Err(EXPIRED.into());
        }
        auth.pending = None;
    }
    if remember {
        credential.persist(&login)?
    }
    let device = credential.device;
    auth.tokens.insert(login.clone(), credential);
    Ok(json!({"login":login,"avatar":avatar,"device":device,"remember":remember}))
}

pub(super) fn handle(op: &str, r: &Value, session: &Arc<Mutex<Credentials>>) -> Reply {
    let id = field(r, "attempt")?;
    if op == "device_start" {
        return start(id, r["remember"] == true, session);
    }
    let (code, interval, remember) = {
        let mut auth = session.lock().unwrap();
        if op == "device_cancel" && auth.starting.as_deref() == Some(id) {
            auth.starting = None;
            return Ok(json!({}));
        }
        let p = auth
            .pending
            .as_mut()
            .filter(|p| p.id == id)
            .ok_or(EXPIRED)?;
        if op == "device_cancel" {
            auth.pending = None;
            return Ok(json!({}));
        }
        if Instant::now() >= p.deadline {
            auth.pending = None;
            return Err(EXPIRED.into());
        }
        if op == "device_open" {
            open::that_detached(DEVICE).map_err(err)?;
            return Ok(json!({}));
        }
        if op != "device_poll" {
            return Err("Unknown operation".into());
        }
        if Instant::now() < p.next {
            return Ok(json!({"interval":p.interval}));
        }
        p.next = Instant::now() + Duration::from_secs(p.interval);
        (p.code.clone(), p.interval, p.remember)
    };
    let at = now();
    let data = exchange(
        "urn:ietf:params:oauth:grant-type:device_code",
        "device_code",
        &code,
    )?;
    if let Some(seconds) = wait(&data, interval) {
        let mut auth = session.lock().unwrap();
        let p = auth
            .pending
            .as_mut()
            .filter(|p| p.id == id)
            .ok_or(EXPIRED)?;
        p.interval = seconds.min(3600);
        p.next = Instant::now() + Duration::from_secs(p.interval);
        return Ok(json!({"interval":p.interval}));
    }
    login(
        Credential::from_response(&data, at)?,
        remember,
        Some(id),
        session,
    )
}
pub(super) fn install() -> Reply {
    open::that_detached(INSTALL).map_err(err)?;
    Ok(json!({}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn refresh_rotates_and_preserves_vault_state() {
        let data = json!({"access_token":"first","expires_in":28800,"refresh_token":"r1","refresh_token_expires_in":15897600});
        let mut c = Credential::from_response(&data, 100).unwrap();
        c.saved = true;
        c.renew(28599, |_| panic!()).unwrap();
        c.renew(28600,|t|{assert_eq!(t,"r1");Ok(json!({"access_token":"second","expires_in":28800,"refresh_token":"r2","refresh_token_expires_in":15897600}))}).unwrap();
        assert!(c.dirty && c.saved);
        assert_eq!(c.access, "second");
        assert_eq!(c.refresh.as_deref(), Some("r2"));
        c.renew(28601, |_| panic!()).unwrap();
        let mut restored = Credential::decode(serde_json::to_string(&c).unwrap()).unwrap();
        assert_eq!(restored.renew(16000000, |_| panic!()).unwrap_err(), AGAIN);
        assert!(
            !Credential::decode("legacy".into())
                .unwrap()
                .token("test")
                .unwrap()
                .1
        );
    }
    #[test]
    fn transient_failures_preserve_refresh_and_revocation_stops_retries() {
        let mut c = Credential::from_response(
            &json!({"access_token":"a","refresh_token":"b","expires_in":1000}),
            0,
        )
        .unwrap();
        assert!(c.renew(900, |_| Err("offline".into())).is_err());
        assert_eq!(c.refresh.as_deref(), Some("b"));
        assert_eq!(
            c.renew(902, |_| Ok(json!({"error":"bad_refresh_token"})))
                .unwrap_err(),
            AGAIN
        );
        assert_eq!(c.renew(903, |_| panic!()).unwrap_err(), AGAIN);
    }
    #[test]
    fn device_states() {
        assert_eq!(wait(&json!({"error":"authorization_pending"}), 5), Some(5));
        assert_eq!(wait(&json!({"error":"slow_down"}), 5), Some(10));
        for e in ["access_denied", "expired_token", "bad_refresh_token"] {
            assert!(Credential::from_response(&json!({"error":e}), 0).is_err())
        }
    }
    #[test]
    #[ignore = "contacts GitHub without authorizing an account"]
    fn public_client_handshake() {
        let session = Arc::new(Mutex::new(Credentials::default()));
        let data = start("probe", false, &session).unwrap();
        assert!(!field(&data, "code").unwrap().is_empty());
        assert!(data.get("device_code").is_none());
        let input = json!({"attempt":"probe"});
        std::thread::sleep(Duration::from_secs(data["interval"].as_u64().unwrap() + 1));
        assert!(handle("device_poll", &input, &session).unwrap()["interval"].is_number());
        handle("device_cancel", &input, &session).unwrap();
        assert!(session.lock().unwrap().pending.is_none());
    }
}
