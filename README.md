# Harbor 2.2

面向 macOS、Windows 和 Linux 的 GitHub 文档工作区。[从 GitHub Releases 下载各平台安装包](https://github.com/lopleec/Harbor/releases/latest)。macOS 包适用于 macOS 14 及以上的 Apple Silicon 设备，使用本地临时签名，未做 Apple 公证。应用标识符为 `com.lopleec.harbor`。

## 打开和连接

安装并打开 Harbor。首次启动先选语言和主题，再添加 GitHub 账号或进入空白本地工作区。新版本没有预设文档。本地文件和未提交草稿使用本机 WebView 的 IndexedDB，不会随登录自动上传。2.0 旧示例空间的数据保留在原存储中，未自动迁入新工作区。

### 登录 GitHub

- 点击「使用 GitHub 登录」，在浏览器的 GitHub 设备授权页面输入 Harbor 显示的短码，确认应用为 Harbor Desktop。授权后客户端自动完成登录。仅使用自己刚刚发起的登录请求。
- 首次使用可在仓库选择器中点击「授权仓库」，在 GitHub 安装 Harbor Desktop 并选择允许访问的仓库，然后回到 Harbor 刷新列表。组织可能需要管理员批准。
- 也可在登录页直接输入个人访问令牌。「创建令牌」会打开 GitHub 的令牌创建页。浏览需要 Contents 读取权限，提交需要读写权限。个人令牌到期后请手动替换。
- 登录不自动上传本地文件。点击侧栏账号选择仓库，搜索已加载的列表或输入 owner/repo，分支留空使用默认分支。仓库需要至少一个提交。

### 登录状态与退出

凭据默认仅在进程内使用。勾选「在此设备上记住登录状态」后按账号保存到 macOS 钥匙串、Windows 凭据管理器或 Linux Secret Service。Linux 需要可用的密钥环。旧版按仓库保存的凭据在设置中单独管理。

GitHub App 登录会在访问令牌到期前五分钟内自动续期。应用重新激活、网络恢复和仓库请求前也会检查。刷新凭据失效后需要重新登录。设备授权使用公开 Client ID，桌面端不包含 Client Secret 或私钥。

「断开连接」只关闭当前仓库。「退出登录」移除此设备上该账号的会话和已保存的账号凭据，保留本地草稿。可在侧栏或「设置 → 账号」操作。退出不会注销浏览器、卸载 GitHub App 或撤销其他设备的授权。如需撤销授权，请前往 [GitHub 应用设置](https://github.com/settings/apps/authorizations)。

## 同步和权限

点击左下角齿轮或按 ⌘, 打开设置。每个仓库和分支独立授权。只读开关限制此客户端的写入行为，不改变 GitHub 的令牌权限。

- 初次连接默认手动同步。编辑先写本地草稿，文件树里的点表示有草稿。按 ⌘S 或点左下角同步按钮提交当前文件并检查远端。切换文件不会提交手动模式下的草稿。
- 新建、删除、上传、移动和改名属于明确的仓库操作，执行时直接提交。要禁止所有写入请开启只读。新建目录会包含隐藏的 .gitkeep。
- 可分别开启自动拉取和自动提交。窗口可见时按设置每 5、15 或 60 秒检查远端，切回窗口和恢复联网时也会检查。自动提交可选停笔约 2、5、15 秒，切换文件时会先提交。每次提交均写入 Git 历史。没有多人实时光标和逐字协同。
- 写入前比较目标文件版本，使用非强制更新推进分支。同一文件存在冲突时可另存副本或放弃本地版本。请先导出重要草稿再放弃。分支保护规则仍适用。

## 编辑和预览

- 侧栏可拖动调宽。右键管理文件和目录。⌘P 搜索路径，⇧⌘B 切换侧栏，⌘N 新建文件，⇧⌘N 新建文件夹，⌘O 上传，⌘R 同步。可将多种文件一起拖到侧栏，单个文件最大 50 MB。上传多个文件时逐个提交，遇错停止。
- UTF-8 文本和代码用 CodeMirror 编辑，按文件名匹配语法高亮，⌘F 在编辑器中查找。普通文本上限 5 MB。CSV、TSV 支持前 5000 行表格预览。
- Markdown 在设置中可选合并编辑、分栏实时预览和仅源码。合并模式直接编辑排版后的文档，标题隐藏井号，不显示编辑和预览切换器。表格、公式等复杂块在编辑时可显示源码。分栏和仅源码模式的编辑区显示 Markdown 文本，图片只在预览区显示。在空行键入 / 打开插入菜单。⌘B 在 Markdown 编辑区加粗，⌘I 斜体，⌘K 插入链接。
- 支持常用 Markdown、表格、脚注、任务列表、删除线、高亮、上下标、定义列表、代码高亮、Emoji、KaTeX、Mermaid 和部分 HTML。HTML 会经过安全过滤。第三方专有语法、脚本、任意插件和交互式嵌入不保证兼容。外部网页链接点击后复制地址。
- 图片可通过粘贴、拖入编辑器或图片按钮插入。默认把 PNG、JPEG、WebP、GIF、AVIF、BMP 存成 Base64 数据 URI，源码和分栏编辑区折叠较长的 Base64 数据，点长度按钮可展开。合并模式内部使用临时短引用，保存和导出时还原。也可在设置里改为图片单独保存。已有仓库相对路径不自动转换。外部 HTTPS 图片默认关闭。Base64 会增大文件体积，文档仍受 50 MB 限制。
- 图片可预览缩放。PDF、Office、iWork、音视频等由 macOS Quick Look 提供只读预览，具体支持取决于系统和已安装扩展。Windows 和 Linux 通过 PDF.js 本地翻页查看 PDF，DOCX、PPTX、XLSX 提供文本预览，音视频支持取决于系统 WebView 的解码器。未知格式可导出。暂不支持 Git LFS 对象、子模块内容、符号链接内容及 GitHub 返回被截断的超大文件树。

## 设置与快捷键

Windows 和 Linux 上使用 Ctrl 代替 ⌘，Alt 代替 ⌥，Shift 代替 ⇧。空格快速查看仅适用于 macOS。

右侧分类包括常规、外观、编辑器、账号、同步与权限。语言可选系统、中文、English。主题可选系统、浅色、深色。可以调整动效、紧凑列表、字号、行距、换行、行号、图片保存方式等。macOS 的「减少动态效果」优先。

| 快捷键 | 功能 |
|---|---|
| ⌘, | 打开设置 |
| ⇧⌘B / ⌘P | 切换侧栏 / 搜索文件 |
| ⌘N / ⌥⌘N / ⇧⌘N | 新建 Markdown / 文件 / 文件夹 |
| ⌘O / ⇧⌘E / ⌘S | 上传 / 导出 / 保存并同步当前文件 |
| ⌘F | 查找 |
| ⌥⌘1 / ⌥⌘2 | 一级 / 二级标题 |
| ⌘B / ⌘I / ⇧⌘X | 粗体 / 斜体 / 删除线 |
| ⌘K / ⇧⌘L / ⇧⌘I | 链接 / 待办 / 图片 |
| ⌥⌘[ / ⌥⌘] | 折叠 / 展开当前段落 |
| ⇧⌘[ / ⇧⌘] | 全部折叠 / 全部展开 |
| ⌘= / ⌘- | 放大 / 缩小字号 |

折叠箭头位于行首，Markdown 支持井号标题下的章节、连续多行段落和围栏代码块。折叠只影响当前显示，不修改文件。

## 开发与打包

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

主分支和拉取请求会自动检查前端。手动运行 Harbor desktop 会生成三个平台的构建产物。推送与 package.json、Cargo.toml 和 tauri.conf.json 版本一致的标签（如 v2.2.0）会在全部平台构建成功后自动发布 GitHub Release，包含四个安装包和 SHA256SUMS.txt。

安装 Chrome 后在 macOS 执行 npm run build 和 node checks/desktop.mjs 可运行完整界面回归。测试使用模拟的 GitHub 响应和浏览器平台标识，不能替代实机系统凭据、安装及仓库写入测试。
