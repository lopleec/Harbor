mod oauth;
use crate::{err, Reply};
use base64::{engine::general_purpose::STANDARD, Engine};
use oauth::Credential;
use reqwest::{blocking::Client, Method};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::Duration,
};

#[derive(Default)]
struct Credentials {
    tokens: HashMap<String, Credential>,
    starting: Option<String>,
    pending: Option<oauth::Pending>,
    active: Option<(String, String, String)>,
}
#[derive(Default)]
pub struct Session(Arc<Mutex<Credentials>>);

fn vault(name: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new("com.lopleec.harbor", name).map_err(err)
}
fn field<'a>(v: &'a Value, k: &str) -> Result<&'a str, String> {
    v[k].as_str()
        .ok_or_else(|| format!("Missing GitHub field: {k}"))
}
fn normalize(input: &str) -> Result<String, String> {
    let v = input
        .trim()
        .trim_start_matches("https://github.com/")
        .trim_end_matches('/');
    let v = v.strip_suffix(".git").unwrap_or(v);
    let (owner, name) = v.split_once('/').unwrap_or_default();
    let valid = |c: char| c.is_ascii_alphanumeric() || c == '-' || c == '_';
    if owner.is_empty()
        || !owner.chars().all(valid)
        || matches!(name, "" | "." | "..")
        || !name.chars().all(|c| valid(c) || c == '.')
    {
        return Err("请输入 owner/repo 或 GitHub 仓库网址。".into());
    }
    Ok(v.to_owned())
}
fn reference(branch: &str) -> Result<String, String> {
    if branch.contains("..")
        || branch.contains([' ', '\\', '~', '^', ':', '?', '*', '['])
        || branch
            .split('/')
            .any(|p| p.is_empty() || p.starts_with('.') || p.ends_with(".lock"))
    {
        return Err("分支名无效".into());
    }
    Ok(branch
        .split('/')
        .map(|p| url::form_urlencoded::byte_serialize(p.as_bytes()).collect::<String>())
        .collect::<Vec<_>>()
        .join("/"))
}
struct Git {
    client: Client,
    token: String,
    root: String,
}
impl Git {
    fn new(token: String) -> Result<Self, String> {
        Ok(Self {
            client: Client::builder()
                .user_agent("Harbor")
                .timeout(Duration::from_secs(90))
                .redirect(reqwest::redirect::Policy::none())
                .build()
                .map_err(err)?,
            token,
            root: String::new(),
        })
    }
    fn repositories(&self, device: bool, page: u64, index: usize) -> Reply {
        let (rows, next_installation) = if device {
            let mut installations = vec![];
            loop {
                let n = installations.len() / 100 + 1;
                let data = self.get(&format!("/user/installations?per_page=100&page={n}"))?;
                let list = data["installations"]
                    .as_array()
                    .ok_or("Invalid installations")?;
                installations.extend(list.iter().filter_map(|i| i["id"].as_u64()));
                if list.len() < 100
                    || installations.len()
                        >= data["total_count"].as_u64().unwrap_or_default() as usize
                {
                    break;
                }
            }
            let Some(id) = installations.get(index) else {
                return Ok(json!({"items":[],"more":false,"device":true}));
            };
            let mut data = self.get(&format!(
                "/user/installations/{id}/repositories?per_page=100&page={page}"
            ))?;
            (data["repositories"].take(), index + 1 < installations.len())
        } else {
            (
                self.get(&format!(
                    "/user/repos?sort=pushed&direction=desc&per_page=100&page={page}"
                ))?,
                false,
            )
        };
        let rows = rows.as_array().ok_or("Invalid repository list")?;
        let items: Vec<_> = rows
            .iter()
            .map(|i| {
                json!({
                    "repo": i["full_name"],
                    "branch": i["default_branch"],
                    "private": i["private"]
                })
            })
            .collect();
        let more = rows.len() == 100;
        Ok(
            json!({"items":items,"device":device,"more":more||next_installation,"nextIndex":if more{index}else{index+1},"nextPage":if more{page+1}else{1}}),
        )
    }
    fn call(&self, path: &str, method: Method, body: Option<Value>) -> Reply {
        let mut r = self
            .client
            .request(method, format!("https://api.github.com{}{path}", self.root))
            .bearer_auth(&self.token)
            .header("Accept", "application/vnd.github+json");
        if let Some(body) = body {
            r = r.json(&body)
        }
        let res = r.send().map_err(err)?;
        let status = res.status();
        if !status.is_success() {
            let hint = match status.as_u16() {
                401 => "令牌已失效",
                403 => "请检查仓库权限或 API 限额",
                404 => "请检查仓库、分支及令牌授权",
                409 => "仓库为空或版本冲突，请先初始化或刷新",
                422 => "请检查分支保护规则或刷新版本",
                _ => "请求失败",
            };
            return Err(format!("{hint}（{}）", status.as_u16()));
        }
        res.json().map_err(err)
    }
    fn get(&self, path: &str) -> Reply {
        self.call(path, Method::GET, None)
    }
    fn post(&self, path: &str, body: Value) -> Result<String, String> {
        Ok(field(&self.call(path, Method::POST, Some(body))?, "sha")?.to_owned())
    }
    fn identity(&self) -> Result<(String, Option<String>), String> {
        let user = self.get("/user")?;
        Ok((
            field(&user, "login")?.to_owned(),
            user["avatar_url"].as_str().map(str::to_owned),
        ))
    }
    fn snapshot(&self, r: &Value, branch: &str, login: &str, repo: &str) -> Reply {
        let reference = reference(branch)?;
        let commit = self.get(&format!("/commits/{reference}"))?;
        let head = field(&commit, "sha")?;
        if r["op"] == "poll" && r["head"] == head {
            return Ok(json!({"unchanged":true}));
        }
        let tree = field(&commit["commit"]["tree"], "sha")?;
        let mut response = self.get(&format!("/git/trees/{tree}?recursive=1"))?;
        if response["truncated"] != false {
            return Err("文件树过大，GitHub 未返回完整目录。".into());
        }
        let items = response["tree"].take();
        let entries = items.as_array().ok_or("Invalid tree")?;
        if r["op"] != "write" {
            return Ok(
                json!({"login":login,"repo":repo,"branch":branch,"head":head,"items":items}),
            );
        }
        let mut changes = changes(r, entries)?;
        if let Some(data) = r["data"].as_str() {
            if data.len() > 66_666_668 || STANDARD.decode(data).map_err(err)?.len() > 50_000_000 {
                return Err("内容无效或超过 50 MB".into());
            }
            let blob = self.post("/git/blobs", json!({"content":data,"encoding":"base64"}))?;
            changes.last_mut().ok_or("文件名无效")?["sha"] = json!(blob);
        }
        let next = self.post("/git/trees", json!({"base_tree":tree,"tree":changes}))?;
        let sha=self.post("/git/commits",json!({"message":r["message"].as_str().unwrap_or("Harbor"),"tree":next,"parents":[head]}))?;
        self.call(
            &format!("/git/refs/heads/{reference}"),
            Method::PATCH,
            Some(json!({"sha":sha,"force":false})),
        )?;
        Ok(json!({"written":sha}))
    }
}

fn changes(r: &Value, items: &[Value]) -> Result<Vec<Value>, String> {
    let mut changes = vec![];
    let old = &r["old"];
    let path = r["path"].as_str();
    let mut mode = "100644";
    let mut kind = "blob";
    if !old.is_null() {
        let current = items
            .iter()
            .find(|i| i["path"] == old["path"])
            .ok_or("CONFLICT")?;
        if current["sha"] != old["sha"] {
            return Err("CONFLICT".into());
        }
        mode = field(current, "mode")?;
        kind = field(current, "type")?;
        if path != old["path"].as_str() {
            changes.push(json!({"path":current["path"],"sha":null,"mode":mode,"type":kind}));
        }
    }
    if !r["data"].is_null() && (!r["data"].is_string() || path.is_none() || kind != "blob") {
        return Err("文件名无效".into());
    }
    if let Some(p) = path {
        if p.split('/')
            .any(|s| matches!(s, "" | "." | "..") || s.eq_ignore_ascii_case(".git"))
        {
            return Err("文件名无效".into());
        }
        if p != old["path"].as_str().unwrap_or("") && items.iter().any(|i| i["path"] == p) {
            return Err("CONFLICT".into());
        }
        for (i, _) in p.match_indices('/') {
            let parent = items.iter().find(|e| e["path"] == &p[..i]);
            if &p[i..] == "/.gitkeep" && old.is_null() {
                if parent.is_some() {
                    return Err("CONFLICT".into());
                }
            } else if !parent.is_some_and(|e| e["type"] == "tree") {
                return Err("CONFLICT".into());
            }
        }
        if old.is_null() && r["data"].is_null() {
            return Err("文件名无效".into());
        }
        changes.push(json!({"path":p,"sha":old["sha"],"type":kind,"mode":mode}));
    }
    if changes.is_empty() {
        return Err("文件名无效".into());
    }
    Ok(changes)
}

#[tauri::command]
pub async fn git(input: Value, state: tauri::State<'_, Session>) -> Reply {
    let session = state.0.clone();
    tauri::async_runtime::spawn_blocking(move || run(input, session))
        .await
        .map_err(err)?
}
fn run(r: Value, session: Arc<Mutex<Credentials>>) -> Reply {
    let op = field(&r, "op")?;
    let user = r["login"].as_str().unwrap_or("");
    if op.starts_with("device_") {
        return oauth::handle(op, &r, &session);
    }
    if op == "install" {
        return oauth::install();
    }
    if op == "login" {
        return oauth::login(
            Credential::personal(field(&r, "token")?.trim().to_owned()),
            r["remember"] == true,
            None,
            &session,
        );
    }
    if op == "renew" {
        let mut auth = session.lock().unwrap();
        // Serialize refreshes with repository requests and logout. Each refresh token is single-use.
        let mut failure = None;
        for (account, c) in &mut auth.tokens {
            if let Err(e) = c.token(account) {
                failure = Some(e)
            }
        }
        return failure.map_or(Ok(json!({})), Err);
    }
    let key = format!("github:{user}");
    if op == "disconnect" {
        session.lock().unwrap().active = None;
        return Ok(json!({}));
    }
    if op == "forget" {
        let credential = if user.is_empty() {
            normalize(field(&r, "repo")?)?
        } else {
            key
        };
        let mut auth = session.lock().unwrap();
        if r["saved"] != false {
            match vault(&credential)?.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => {}
                Err(e) => return Err(err(e)),
            }
        }
        auth.tokens.remove(user);
        if user.is_empty() {
            if let Some((_, _, account)) = auth.active.clone().filter(|a| a.0 == credential) {
                auth.tokens.remove(&account);
            }
        }
        if auth
            .active
            .as_ref()
            .is_some_and(|a| a.2 == user || a.0 == credential)
        {
            auth.active = None
        }
        return Ok(json!({}));
    }
    let mut login = user.to_owned();
    let (token, device) = {
        let mut auth = session.lock().unwrap();
        match op {
            "repos" | "connect" => {}
            "history" | "revision" | "read" | "poll" | "write" => {
                let (repo, branch, account) = auth.active.as_ref().ok_or("仓库连接已切换")?;
                if r["repo"] != *repo || r["branch"] != *branch {
                    return Err("仓库连接已切换".into());
                }
                login = account.clone();
            }
            _ => return Err("Unknown operation".into()),
        }
        if login.is_empty() && op == "connect" {
            (
                vault(&normalize(field(&r, "repo")?)?)?
                    .get_password()
                    .map_err(|_| "请输入 GitHub 令牌")?,
                false,
            )
        } else {
            if !auth.tokens.contains_key(&login) {
                auth.tokens.insert(login.clone(), Credential::load(&login)?);
            }
            auth.tokens.get_mut(&login).unwrap().token(&login)?
        }
    };
    let mut git = Git::new(token)?;
    if op == "repos" {
        return git.repositories(
            device,
            r["page"].as_u64().unwrap_or(1).max(1),
            r["index"].as_u64().unwrap_or(0) as usize,
        );
    }
    let repo = normalize(field(&r, "repo")?)?;
    let mut avatar = None;
    if op == "connect" {
        (login, avatar) = git.identity()?;
        if !user.is_empty() && login != user {
            return Err("GitHub account changed".into());
        }
    }
    git.root = format!("/repos/{repo}");
    if op == "history" {
        let query = url::form_urlencoded::Serializer::new(String::new())
            .append_pair("path", field(&r, "path")?)
            .append_pair("sha", field(&r, "branch")?)
            .append_pair("per_page", "25")
            .finish();
        let rows = git.get(&format!("/commits?{query}"))?;
        return Ok(Value::Array(rows.as_array().ok_or("Invalid commits")?.iter().map(|v|json!({"sha":v["sha"],"message":v["commit"]["message"],"date":v["commit"]["author"]["date"],"author":v["commit"]["author"]["name"]})).collect()));
    }
    if op == "revision" {
        let sha = field(&r, "sha")?;
        if sha.len() != 40 || !sha.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err("Invalid revision".into());
        }
        let mut url = url::Url::parse("https://api.github.com/contents/").map_err(err)?;
        url.path_segments_mut()
            .unwrap()
            .pop_if_empty()
            .extend(field(&r, "path")?.split('/'));
        let blob = git.get(&format!("{}?ref={sha}", url.path()))?;
        if blob["type"] != "file" {
            return Err("Not a file".into());
        }
        return Ok(json!({"sha":blob["sha"],"size":blob["size"]}));
    }
    if op == "read" {
        let sha = field(&r, "sha")?;
        if sha.len() != 40 || !sha.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err("文件版本无效".into());
        }
        let data = git.get(&format!("/git/blobs/{sha}"))?;
        return Ok(json!({"data":field(&data,"content")?.replace(['\r','\n'],"")}));
    }
    let mut branch = field(&r, "branch")?.to_owned();
    if branch.is_empty() {
        branch = field(&git.get("")?, "default_branch")?.to_owned()
    }
    let mut snap = git.snapshot(&r, &branch, &login, &repo)?;
    if op == "connect" {
        snap["avatar"] = json!(avatar);
        let mut auth = session.lock().unwrap();
        if user.is_empty() {
            auth.tokens
                .insert(login.clone(), Credential::personal(git.token));
        }
        auth.active = Some((repo, branch, login));
    }
    Ok(snap)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn paths_and_refs() {
        assert_eq!(
            normalize("https://github.com/acme/notes.git").unwrap(),
            "acme/notes"
        );
        for bad in ["../repo", "a/..", "a/b/c", "a/b?x=1"] {
            assert!(normalize(bad).is_err())
        }
        assert_eq!(reference("notes/topic#1").unwrap(), "notes/topic%231");
        assert!(reference("test/../branch").is_err());
    }
    #[test]
    fn safe_tree_changes() {
        let old = json!({"path":"a","type":"blob","mode":"100755","sha":"original"});
        let items = vec![old.clone(), json!({"path":"folder","type":"tree"})];
        let moved = changes(&json!({"old":old,"path":"folder/new"}), &items).unwrap();
        assert!(moved[0]["sha"].is_null());
        assert_eq!(moved[1]["sha"], "original");
        assert_eq!(moved[1]["mode"], "100755");
        assert!(changes(&json!({"path":"new/.gitkeep","data":""}), &items).is_ok());
        for path in [
            "folder/.gitkeep",
            "a",
            "a/x",
            "missing/x",
            "../x",
            ".git/config",
        ] {
            assert!(changes(&json!({"path":path,"data":""}), &items).is_err())
        }
        assert_eq!(
            changes(&json!({"old":{"path":"a","sha":"stale"}}), &items).unwrap_err(),
            "CONFLICT"
        );
    }
    #[test]
    fn unauthorized_requests_do_not_reach_network() {
        let auth = Arc::new(Mutex::new(Credentials::default()));
        for req in [
            json!({"op":"login","token":""}),
            json!({"op":"write","repo":"a/b","branch":"main"}),
        ] {
            assert!(run(req, auth.clone()).is_err());
        }
    }
}
