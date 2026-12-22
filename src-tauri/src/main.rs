#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]
mod github;
mod services;
use base64::{engine::general_purpose::STANDARD, Engine};
use github::{git, Session};
use serde_json::Value;
#[cfg(target_os = "macos")]
use std::{
    fs,
    process::{Command, Stdio},
    sync::Mutex,
};
type Reply = Result<Value, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

#[tauri::command]
async fn file_action(action: String, name: String, data: String) -> Reply {
    if name.is_empty() || name.contains(['/', '\\', ':']) || name == "." || name == ".." {
        return Err("文件名无效".into());
    }
    let bytes = STANDARD.decode(data).map_err(err)?;
    if action == "export" {
        if let Some(path) = rfd::AsyncFileDialog::new()
            .set_file_name(&name)
            .save_file()
            .await
        {
            path.write(&bytes).await.map_err(err)?;
        }
    } else if action == "preview" {
        #[cfg(not(target_os = "macos"))]
        return Err("Quick Look requires macOS".into());
        #[cfg(target_os = "macos")]
        tauri::async_runtime::spawn_blocking(move || -> Reply {
            let dir = tempfile::tempdir().map_err(err)?;
            let path = dir.path().join(name);
            fs::write(&path, bytes).map_err(err)?;
            let status = Command::new("/usr/bin/qlmanage")
                .arg("-p")
                .arg(path)
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status()
                .map_err(err)?;
            if !status.success() {
                return Err("无法快速查看".into());
            }
            Ok(Value::Null)
        })
        .await
        .map_err(err)??;
    }
    Ok(Value::Null)
}

// Only explicit clicks on HTTPS links in About and plugin details reach here.
#[tauri::command]
fn open_website(address: String) -> Result<(), String> {
    let url = url::Url::parse(&address).map_err(err)?;
    if url.scheme() != "https"
        || url.host_str().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err("Invalid website".into());
    }
    open::that_detached(url.as_str()).map_err(err)
}

#[tauri::command]
fn open_token_page() -> Result<(), String> {
    open::that_detached(include_str!("../../src/token-url.txt").trim()).map_err(err)
}

fn main() {
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.setup(|_| {
        // Tauri runs setup on the main thread, after AppKit is initialized.
        let icon = include_bytes!("../icons/icon.icns");
        unsafe { harbor_set_dock_icon(icon.as_ptr(), icon.len()) };
        Ok(())
    });
    builder
        .manage(Session::default())
        .invoke_handler(tauri::generate_handler![
            git,
            services::release,
            services::assistant,
            file_action,
            inline_preview,
            open_website,
            open_token_page
        ])
        .run(tauri::generate_context!())
        .expect("Harbor");
}

#[cfg(target_os = "macos")]
extern "C" {
    fn harbor_set_dock_icon(data: *const u8, len: usize);
    fn preview(
        web: *mut std::ffi::c_void,
        path: *const std::ffi::c_char,
        x: f64,
        y: f64,
        w: f64,
        h: f64,
        mode: i32,
    );
}
#[cfg(target_os = "macos")]
static PREVIEW_DIR: Mutex<Option<tempfile::TempDir>> = Mutex::new(None);
#[cfg(not(target_os = "macos"))]
#[tauri::command]
fn inline_preview() -> Result<(), String> {
    Err("Quick Look requires macOS".into())
}
#[cfg(target_os = "macos")]
#[tauri::command]
fn inline_preview(
    window: tauri::WebviewWindow,
    mode: i32,
    rect: [f64; 4],
    name: Option<String>,
    data: Option<String>,
) -> Result<(), String> {
    let mut file = None;
    if mode == 1 {
        let name = name.ok_or("没有文件名")?;
        if name.contains(['/', '\\', ':']) || name == "." || name == ".." {
            return Err("文件名无效".into());
        }
        let bytes = STANDARD.decode(data.ok_or("没有文件内容")?).map_err(err)?;
        let dir = tempfile::tempdir().map_err(err)?;
        let path = dir.path().join(name);
        fs::write(&path, bytes).map_err(err)?;
        file = Some((
            dir,
            std::ffi::CString::new(path.as_os_str().as_encoded_bytes()).map_err(err)?,
        ));
    }
    window
        .with_webview(move |web| {
            let [x, y, w, h] = rect;
            unsafe {
                preview(
                    web.inner().cast(),
                    file.as_ref().map_or(std::ptr::null(), |f| f.1.as_ptr()),
                    x,
                    y,
                    w,
                    h,
                    mode,
                )
            }
            if mode <= 1 {
                *PREVIEW_DIR.lock().unwrap() = file.map(|f| f.0)
            }
        })
        .map_err(err)
}
