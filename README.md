<div align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="76" alt="">
  <h1>Harbor</h1>
  <p><strong>Markdown 优先的 GitHub 桌面工作区</strong></p>
  <p>从第一行草稿到一次 Git 提交，写作、预览和版本管理都在同一个窗口。</p>

**[macOS](https://github.com/lopleec/Harbor/releases/latest/download/Harbor-macOS-arm64.zip)**　·　**[Windows](https://github.com/lopleec/Harbor/releases/latest/download/Harbor-Windows-x64-Setup.exe)**　·　**[Linux DEB](https://github.com/lopleec/Harbor/releases/latest/download/Harbor-Linux-amd64.deb)**　·　**[AppImage](https://github.com/lopleec/Harbor/releases/latest/download/Harbor-Linux-x86_64.AppImage)**

简体中文 · [English](docs/README.en.md)　 /　 [发布说明](https://github.com/lopleec/Harbor/releases/latest)　 /　 [插件开发](docs/plugin-api.md)　 /　 [反馈问题](https://github.com/lopleec/Harbor/issues)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/harbor-zh-dark.png">
  <img src="docs/images/harbor-zh-light.png" width="100%" alt="Harbor 分栏编辑海岸声音地图，左侧是文件目录和 Markdown 源码，右侧实时显示路线图与任务清单">
</picture>

<details>
<summary><strong>安装与更新 · macOS 支持 Apple Silicon，Windows 和 Linux 支持 x64</strong></summary>

| 平台 | 安装 | 系统凭据库 |
| --- | --- | --- |
| macOS · Apple Silicon | 解压 ZIP，将 Harbor 拖入应用程序。本地签名，未经 Apple 公证 | 钥匙串 |
| Windows · x64 | 运行 Setup.exe，安装程序未使用商业证书签名 | 凭据管理器 |
| Linux · x64 | Debian 系使用 DEB，也可授予 AppImage 执行权限后运行 | Secret Service，需要已解锁的密钥环 |

[发布页](https://github.com/lopleec/Harbor/releases/latest) 提供 `SHA256SUMS.txt` 校验文件。在「设置 → 软件更新」检查、下载和校验新版，再完成系统安装。更新时保留应用数据，使用同一系统账户即可继续使用已记住的登录。临时会话、过期的个人令牌或已撤销的授权需重新登录。

</details>

## 一篇 Markdown，四种写法

在「设置 → 编辑器」里切换视图。写到一半也能换，文件仍然是原来的 `.md`。

| 编辑视图 | 适合的场景 |
| --- | --- |
| **合并** | 只在光标所在的内容块显示 Markdown，其余部分保持排版 |
| **无感** | 像使用文字处理器一样写标题、清单和表格，保存为 Markdown |
| **分栏** | 左侧编辑源码，右侧实时查看图片、公式和图表 |
| **源码** | 专注纯文本，需要时切换预览 |

**试试斜杠命令**　在空行输入 <kbd>/</kbd>，用 <kbd>↑</kbd> <kbd>↓</kbd> 选择表格、公式或图表，按 <kbd>Enter</kbd> 插入。

<details>
<summary><strong>图片、公式、图表与外部媒体</strong></summary>

粘贴的图片默认以 Base64 存在文档内。分栏预览支持脚注、任务列表、定义列表、KaTeX 数学公式、Mermaid 图表和可复制的代码块。启用外部媒体后，可通过 `[@video](https://example.org/demo.mp4)` 或 `[@audio](https://example.org/demo.mp3)` 插入播放器。

无感视图会重新序列化 Markdown，空白和列表标记可能变化。需要精确保留扩展语法或原始格式时，推荐使用分栏或源码。

</details>

## 第一次连接 GitHub

1. **登录**　点击「复制并打开 GitHub」，确认应用名为 Harbor Desktop，粘贴设备码。也可以跳过登录，先在本地写作。
2. **选仓库**　在 GitHub 授权后，回到侧栏点击账号，搜索或输入 `owner/repo`。选择已有提交的仓库和分支，再从目录打开文件。
3. **提交**　正文默认先保存为本机草稿。按 <kbd>⌘</kbd> + <kbd>S</kbd> 或 <kbd>Ctrl</kbd> + <kbd>S</kbd>，填写提交说明并同步。

> [!IMPORTANT]
> 点击顶部文件名即可改名。连接仓库后，改名、移动、新建、上传和删除都会直接提交到当前分支。

<details>
<summary><strong>账号、令牌与授权</strong></summary>

组织仓库可能需要管理员批准。使用个人令牌时，浏览需要 Contents 读取权限，提交需要读写权限。

GitHub App 登录支持自动续期。退出登录会清除此设备上的账号凭据，保留本地草稿。可在 [GitHub](https://github.com/settings/apps/authorizations) 撤销授权。

</details>

## 文件与同步

<details>
<summary><strong>编辑、预览与文件大小限制</strong></summary>

- **编辑**　支持 UTF-8 文本、Markdown 和代码。按文件名识别语言，可启用系统拼写检查、Markdown 提示和 JSON 诊断。拼写功能取决于系统和 WebView。
- **预览**　查看 PDF、图片、CSV 和 TSV。macOS 使用 Quick Look 预览办公文档，Windows 和 Linux 可提取 DOCX、PPTX 和 XLSX 文本。上传支持任意格式，单个文件上限 50 MB，普通文本编辑上限 5 MB。

</details>

<details>
<summary><strong>分支权限、版本恢复与缓存</strong></summary>

- **同步**　每个仓库和分支可独立设置只读、定时拉取和自动提交。远端出现冲突时可另存副本。文本文件的版本历史可查看和恢复旧内容，开启自动提交后恢复也会同步。
- **缓存**　打开过的文件按 Git 版本缓存在内存中，可选预加载小文档。设置中清理缓存不会删除草稿。

</details>

## 扩展工作区

**社区插件** 通过 JSON 注册插入命令。在「设置 → 插件」预览模板，按需授权读取文件名、路径、仓库、分支和选中文本。[接口说明与示例](docs/plugin-api.md)

**AI 默认关闭。** 在设置中配置完整 API 地址、模型、请求格式和密钥，再从右侧面板或 `/AI` 使用。提示词和获准读取的内容会发送到该服务。默认逐项询问，选择「写入前询问」会允许自动读取。全部权限允许直接提交甚至删除目录。仅向可信服务授权，建议先在独立分支试用。

---

<div align="center">

[从源码构建](docs/build.md) · [许可证](LICENSE) · [全部下载](https://github.com/lopleec/Harbor/releases)

</div>
