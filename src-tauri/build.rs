fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rerun-if-changed=Preview.m");
        cc::Build::new()
            .file("Preview.m")
            .flag("-fobjc-arc")
            .compile("preview");
        println!("cargo:rustc-link-lib=framework=QuickLookUI");
    }
    tauri_build::build()
}
