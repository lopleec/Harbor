# 开发与打包 · Build Harbor

前端使用 React、TypeScript、Vite 和 CodeMirror。三平台共用 src-tauri/src/github.rs 的 GitHub 客户端与系统凭据接口。只有 macOS 编译 Preview.m，Tauri 版无需 Swift 辅助进程。

安装 Node.js 22、Rust stable 和目标系统的构建工具。macOS 使用 Xcode 命令行工具。Windows 使用 Visual Studio C++ 构建工具、Windows SDK 和 WebView2。Ubuntu 22.04 使用以下依赖。

```sh
sudo apt-get install build-essential pkg-config libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf libdbus-1-dev libssl-dev libfuse2
```

在目标系统的项目目录中运行以下命令。

```sh
npm ci
npm test
cargo test --manifest-path src-tauri/Cargo.toml --locked
npm run tauri -- build
```

产物在 src-tauri/target/release/bundle 下。Windows 为 nsis 目录的 .exe，Linux 为 deb 和 appimage 目录的 .deb 与 .AppImage，macOS 为 macos 目录的 .app。macOS 也可以用 ./script/build_and_run.sh --build 生成本地签名的应用和 ZIP。

主分支和拉取请求会自动检查前端。手动运行 Harbor desktop 会生成三个平台的构建产物。填写 docs/releases 下与标签同名的 Markdown 发布说明。推送与 package.json、Cargo.toml 和 tauri.conf.json 版本一致的标签（如 v2.2.0）会在全部平台构建成功后自动发布 GitHub Release，包含四个安装包和 SHA256SUMS.txt。

安装 Chrome 后在 macOS 执行 npm run build 和 node checks/desktop.mjs 可运行完整界面回归。测试使用模拟的 GitHub 响应和浏览器平台标识，不能替代实机系统凭据、安装及仓库写入测试。
