use crate::{err, Reply};
use reqwest::blocking::Client;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{io::Read, time::Duration};
fn client(seconds: u64) -> Result<Client, String> {
    Client::builder()
        .user_agent("Harbor Desktop")
        .https_only(true)
        .timeout(Duration::from_secs(seconds))
        .build()
        .map_err(err)
}
fn installer() -> Result<&'static str, String> {
    match (std::env::consts::OS, std::env::consts::ARCH) {
        ("macos", "aarch64") => Ok("Harbor-macOS-arm64.zip"),
        ("windows", "x86_64") => Ok("Harbor-Windows-x64-Setup.exe"),
        ("linux", "x86_64")
            if std::env::var_os("APPIMAGE").is_some()
                || !std::path::Path::new("/etc/debian_version").exists() =>
        {
            Ok("Harbor-Linux-x86_64.AppImage")
        }
        ("linux", "x86_64") => Ok("Harbor-Linux-amd64.deb"),
        _ => Err("Unsupported architecture".into()),
    }
}
#[tauri::command]
pub async fn release(download: Option<String>) -> Reply {
    tauri::async_runtime::spawn_blocking(move || -> Reply {
        let c = client(180)?;
        let data: Value = c
            .get("https://api.github.com/repos/lopleec/Harbor/releases/latest")
            .send()
            .and_then(|r| r.error_for_status())
            .map_err(err)?
            .json()
            .map_err(err)?;
        let tag = data["tag_name"].as_str().ok_or("Missing tag")?;
        let version = semver::Version::parse(tag.trim_start_matches('v')).map_err(err)?;
        if version <= semver::Version::parse(env!("CARGO_PKG_VERSION")).unwrap()
            || !version.pre.is_empty()
        {
            return Ok(json!({}));
        }
        let file = installer()?;
        let asset = data["assets"]
            .as_array()
            .and_then(|a| a.iter().find(|v| v["name"] == file))
            .ok_or("Missing installer")?;
        if let Some(request) = download {
            if request != tag {
                return Err("Release changed, check again".into());
            }
            let url = format!("https://github.com/lopleec/Harbor/releases/download/{tag}/{file}");
            if asset["browser_download_url"] != url {
                return Err("Unexpected asset URL".into());
            }
            let mut bytes = Vec::new();
            c.get(url)
                .send()
                .and_then(|r| r.error_for_status())
                .map_err(err)?
                .take(300_000_001)
                .read_to_end(&mut bytes)
                .map_err(err)?;
            if bytes.len() > 300_000_000
                || asset["digest"] != format!("sha256:{:x}", Sha256::digest(&bytes))
            {
                return Err("SHA256 verification failed".into());
            }
            let dir = rfd::FileDialog::new().pick_folder().ok_or("Cancelled")?;
            let path = dir.join(format!("{tag}-{file}"));
            let mut tmp = tempfile::NamedTempFile::new_in(&dir).map_err(err)?;
            std::io::Write::write_all(&mut tmp, &bytes).map_err(err)?;
            tmp.persist_noclobber(&path).map_err(err)?;
            open::that(dir).map_err(err)?;
            return Ok(json!({"saved":true}));
        }
        Ok(json!({"tag":tag,"file":file,"notes":data["body"]}))
    })
    .await
    .map_err(err)?
}
fn endpoint(value: &str) -> Result<url::Url, String> {
    let u = url::Url::parse(value).map_err(err)?;
    if !(u.scheme() == "https"
        || (u.scheme() == "http"
            && matches!(u.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"))))
        || !u.username().is_empty()
        || u.password().is_some()
        || u.query().is_some()
        || u.fragment().is_some()
    {
        return Err("Use an HTTPS endpoint or localhost, without credentials or query".into());
    }
    Ok(u)
}
#[tauri::command]
pub async fn assistant(
    endpoint_url: String,
    format: String,
    model: String,
    key: Option<String>,
    prompt: Option<String>,
) -> Reply {
    tauri::async_runtime::spawn_blocking(move||->Reply{
 let url=endpoint(&endpoint_url)?;
 let slot=keyring::Entry::new("com.lopleec.harbor.ai",&format!("{:x}",Sha256::digest(url.as_str()))).map_err(err)?;
 if let Some(value)=key{
 if value.is_empty(){match slot.delete_credential(){Ok(())|Err(keyring::Error::NoEntry)=>{},Err(e)=>return Err(err(e))}}
 else{slot.set_password(&value).map_err(err)?}
 return Ok(json!({}))
 }
 let prompt=prompt.ok_or("Missing request")?;
 if prompt.len()>1_000_000||model.trim().is_empty(){return Err("Check model and context size".into())}
 let mut req=Client::builder().redirect(reqwest::redirect::Policy::none()).timeout(Duration::from_secs(100)).build().map_err(err)?.post(url);
 let anthropic=format=="anthropic";
 match slot.get_password(){
 Ok(k)=>req=if anthropic{req.header("x-api-key",k)}else{req.bearer_auth(k)},
 Err(keyring::Error::NoEntry)=>{},Err(e)=>return Err(err(e))
 }
 if anthropic{req=req.header("anthropic-version","2023-06-01")}
 let res=req.json(&json!({"model":model,"max_tokens":4096,"messages":[{"role":"user","content":prompt}]})).send().map_err(|_|"AI connection failed")?;
 if !res.status().is_success(){return Err(format!("AI HTTP {}",res.status()))}
 let v:Value=serde_json::from_reader(res.take(4_000_000)).map_err(|_|"Invalid AI response")?;
 let text=if anthropic{&v["content"][0]["text"]}else{&v["choices"][0]["message"]["content"]};
 text.as_str().map(|s|json!(s)).ok_or("Missing model output".into())
 }).await.map_err(err)?
}
#[cfg(test)]
mod tests {
    #[test]
    fn endpoint_limits() {
        use super::endpoint;
        assert!(endpoint("http://localhost:8000/chat").is_ok());
        assert!(endpoint("http://example.org").is_err());
        assert!(endpoint("https://user:pass@example.org").is_err());
        assert!(endpoint("https://example.org?key=x").is_err());
    }
}
