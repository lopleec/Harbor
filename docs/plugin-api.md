# Harbor 插件接口 · Plugin API

[下载示例 · Example](plugins/meeting.json)

将 UTF-8 JSON 文件导入「设置 → 插件」，检查名称后启用。在 Markdown 编辑器中另起一行输入 `/Meeting` 并按 Enter。无感视图可以在空行键入 `/` 后用方向键选择模板。

Import UTF-8 JSON in Settings → Plugins, review the name and enable it. Type `/Meeting` and press Enter in Markdown. In Visual mode, type `/` on a blank line and select the command with the arrow keys.

| Field | 约束 · Contract |
| --- | --- |
| api | 整数 · integer `1` |
| id | 唯一标识 · unique `[a-z0-9.-]{1,64}` |
| name | 显示名称 · display name, 1–80 characters |
| commands | 1–50 条命令 · array of commands |
| commands[].title | 菜单名称 · menu label, 1–60 characters |
| commands[].insert | 非空 Markdown 片段 · nonempty literal Markdown |

每个清单最多 100 KB。插件只能插入模板，没有脚本、后台事件、密钥或文件系统接口。外部资源沿用文档的加载设置。升级时先移除旧 ID 再导入新文件。移除插件会保留已插入的内容。

Each manifest is limited to 100 KB. Plugins insert templates only. They have no script execution, background hooks, secrets or filesystem API. External resources follow document settings. Remove the old ID before importing a replacement. Removing a plugin leaves inserted content intact.
