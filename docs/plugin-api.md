# Harbor 插件接口 · Plugin API

[会议记录示例 · Meeting notes](plugins/meeting.json)

在「设置 → 插件」导入 UTF-8 JSON（最多 100 KB），展开命令预览，按需勾选权限后启用。在 Markdown 空行键入 `/Meeting` 并按 Enter。无感模式下输入 `/` 后用方向键选择。

Import UTF-8 JSON (up to 100 KB) in Settings → Plugins. Preview commands, grant individual permissions and enable the plugin. Type `/Meeting` on an empty Markdown line and press Enter. In Visual mode, type `/` and use the arrow keys.

## 清单 · Manifest

| 字段 · Field | 约束 · Contract |
| --- | --- |
| api | 整数 · integer `2` |
| id | 唯一包名 · unique package ID `[a-z0-9.-]{1,64}` |
| name | 名称 · display name, 1–80 characters |
| icon | Emoji, 1–24 UTF-16 units |
| author | 作者 · author, 1–80 characters |
| website | HTTPS URL without credentials, ≤512 characters |
| description | 简介 · description, 1–300 characters |
| version | 可选 · optional, e.g. `1.0.0` |
| permissions | 可选权限数组，见下表 · optional array of unique permission names below |
| commands | 1–50 条命令 · array of commands |
| commands[].title | 插件内唯一 · unique within the plugin, 1–60 characters |
| commands[].insert | 非空 Markdown 模板 · nonempty Markdown template |

旧版 `api: 1` 只要求 id、name、commands，按原文插入。替换同包名插件需要确认，替换后默认停用并清空授权。卸载或撤权不会改动已插入的内容。

Legacy API 1 requires only id, name and commands in addition to api. Its templates remain literal. Confirming a replacement disables the plugin and clears grants. Revoking access or uninstalling leaves inserted text intact.

## 变量与授权 · Variables and permissions

| 模板 · Template | permissions | 值 · Value |
| --- | --- | --- |
| `{{file}}` | `file` | 文件名 · file name with extension |
| `{{path}}` | `path` | 含文件名的相对路径 · relative path including file name |
| `{{repo}}` | `repo` | GitHub owner/repository |
| `{{branch}}` | `branch` | 当前分支 · current branch |
| `{{selection}}` | `selection` | 选中文本，每条命令最多一次 · selected text, once per command |
| `{{date}}` / `{{time}}` | — | 本地时间 · local YYYY-MM-DD / HH:mm |

每条命令只检查它实际使用的权限。示例中 Meeting 可直接使用，Source 需要文件名，Reference 需要路径、仓库名和分支名。本地工作区的仓库名和分支名为空。选中文字后，从工具栏「更多格式」或无感模式「插件命令」运行 Decision 来替换选区。无感模式读取纯文本。

Each command appears once all permissions it uses are granted. Meeting needs none. Source needs the file name. Reference needs path, repository and branch. Repository and branch are empty for local documents. Select text and run Decision from More formatting or Visual mode’s Plugin commands to replace the selection. Visual mode reads plain text.

授权对本机该插件在所有工作区生效。变量只在执行命令时替换一次，按 Markdown 原样插入。请检查模板中的链接和图片，插入的信息可能随文档同步或通过外部资源加载发送。插件不能运行脚本、读取令牌、直接访问磁盘或调用 GitHub API。

Grants apply across workspaces for this plugin on this device. Values expand once at invocation and are inserted as raw Markdown. Review links and images. Inserted values can sync with documents or be sent when external resources load. Plugins cannot run scripts, read tokens, access disk directly or call GitHub APIs.
