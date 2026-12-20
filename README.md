<div align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="86" alt="Harbor">

# Harbor

**Markdown 优先的 GitHub 桌面工作区**

写文档、看资料、管理文件。每一次提交都能在 GitHub 中追溯。

[下载 Harbor](https://github.com/lopleec/Harbor/releases/latest) · [English](docs/README.en.md) · [插件开发](docs/plugin-api.md) · [反馈问题](https://github.com/lopleec/Harbor/issues)

</div>

## 从一篇 Markdown 开始

| 编辑视图 | 适合的场景 |
| --- | --- |
| **合并** | 只在光标所在的内容块显示 Markdown，其余部分保持排版 |
| **无感** | 像使用文字处理器一样写标题、清单和表格，保存为 Markdown |
| **分栏** | 左侧编辑源码，右侧实时查看图片、公式和图表 |
| **源码** | 专注纯文本，需要时切换预览 |

在新行输入 `/`，用方向键选择内容，按 Enter 插入。粘贴的图片默认以 Base64 存在文档内。分栏预览支持脚注、任务列表、定义列表、KaTeX 数学公式、Mermaid 图表和可复制的代码块。启用外部媒体后，可通过 `[@video](https://example.org/demo.mp4)` 或 `[@audio](https://example.org/demo.mp3)` 插入播放器。

无感视图会重新序列化 Markdown，空白和列表标记可能变化。需要精确保留扩展语法或原始格式时，推荐使用分栏或源码。

## 选择平台

从 [GitHub Releases](https://github.com/lopleec/Harbor/releases/latest) 下载对应的安装包。每次发布都附带 SHA256SUMS.txt。

| 平台 | 安装 | 系统凭据库 |
| --- | --- | --- |
| macOS · Apple Silicon | 解压 ZIP，将 Harbor 拖入应用程序。本地签名，未经 Apple 公证 | 钥匙串 |
| Windows · x64 | 运行 Setup.exe，安装程序未使用商业证书签名 | 凭据管理器 |
| Linux · x64 | Debian 系使用 DEB，也可授予 AppImage 执行权限后运行 | Secret Service，需要已解锁的密钥环 |

在「设置 → 软件更新」检查、下载和校验新版，再完成系统安装。更新时保留应用数据，使用同一系统账户即可继续使用已记住的登录。临时会话、过期的个人令牌或已撤销的授权需重新登录。

## 打开工作区

1. 选择语言和主题。可以直接使用空白本地工作区，也可以添加 GitHub 账号。
2. 点击「复制并打开 GitHub」，核对应用名称 Harbor Desktop，粘贴设备码并授权。在 GitHub 选择允许访问的仓库，组织仓库可能需要管理员批准。也可使用个人令牌，浏览需 Contents 读取权限，提交需读写权限。
3. 回到应用，点击侧栏账号，搜索仓库或输入 `owner/repo`。选择已有提交的仓库和分支，再从目录打开文件。点击顶部文件名即可改名。
4. 使用 ⌘S 或 Ctrl+S 同步当前文件。文本默认先保存为本机草稿。上传、新建、改名、移动和删除会直接提交到当前分支。

### 文件与版本

- **编辑**　支持 UTF-8 文本、Markdown 和代码。按文件名识别语言，可启用系统拼写检查、Markdown 提示和 JSON 诊断。拼写功能取决于系统和 WebView。
- **预览**　查看 PDF、图片、CSV 和 TSV。macOS 使用 Quick Look 预览办公文档，Windows 和 Linux 可提取 DOCX、PPTX 和 XLSX 文本。上传支持任意格式，单个文件上限 50 MB，普通文本编辑上限 5 MB。
- **同步**　每个仓库和分支可独立设置只读、定时拉取和自动提交。远端出现冲突时可另存副本。文本文件的版本历史可查看和恢复旧内容，开启自动提交后恢复也会同步。
- **缓存**　打开过的文件按 Git 版本缓存在内存中，可选预加载小文档。设置中清理缓存不会删除草稿。

### 隐私与扩展

GitHub App 登录支持自动续期。退出登录会清除此设备上的账号凭据，保留本地草稿。可在 [GitHub](https://github.com/settings/apps/authorizations) 撤销授权。

**AI 默认关闭。** 在设置中配置完整 API 地址、模型、请求格式和密钥，再从右侧面板或 `/AI` 使用。提示词和获准读取的内容会发送到该服务。默认逐项询问，选择「写入前询问」会允许自动读取。全部权限允许直接提交甚至删除目录。仅向可信服务授权，建议先在独立分支试用。

**社区插件** 通过 JSON 注册插入命令。在「设置 → 插件」导入并启用，即可从命令菜单插入模板。[接口说明与示例](docs/plugin-api.md)

[从源码构建](docs/build.md) · [许可证](LICENSE)
