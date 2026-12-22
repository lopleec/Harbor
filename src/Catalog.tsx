import { invoke, isTauri } from "@tauri-apps/api/core";
import { useRef, useState, ReactNode } from "react";
import { ArrowUpRight, Download, Puzzle, Trash2 } from "lucide-react";
import { prefs, Preferences } from "./settings";
import {
  Plugin,
  parsePlugin,
  permissionLabel,
  missingPermissions,
} from "./plugins";
import { tr } from "./locale";
import { version } from "../package.json";

const repo = "https://github.com/lopleec/Harbor";
function Website({
  address,
  children,
}: {
  address: string;
  children: ReactNode;
}) {
  const [failed, fail] = useState(false);
  return (
    <>
      <a
        title={address}
        href={address}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(ev) => {
          if (!isTauri()) return;
          ev.preventDefault();
          invoke("open_website", { address })
            .then(() => fail(false))
            .catch(() => fail(true));
        }}
      >
        {children}
        <ArrowUpRight size={13} />
      </a>
      {failed && <small role="alert">{address}</small>}
    </>
  );
}
export function About() {
  return (
    <section className="aboutCard">
      <img src="/harbor.svg" alt="" width={58} height={58} />
      <div>
        <h3>
          Harbor <span>{version}</span>
        </h3>
        <div className="credit">
          <Website address="https://github.com/Lopleec">@Lopleec</Website> &amp;{" "}
          <Website address={repo + "/graphs/contributors"}>
            all GitHub contributors
          </Website>
        </div>
        <div className="projectLinks">
          <Website address={repo}>{tr("GitHub 仓库", "Repository")}</Website>
          <Website address={repo + "/blob/main/LICENSE"}>GPL-3.0</Website>
          <Website address={repo + "/releases"}>
            {tr("发布记录", "Releases")}
          </Website>
        </div>
      </div>
    </section>
  );
}
export function Plugins({
  change,
}: {
  change: (p: Partial<Preferences>) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [message, report] = useState(""),
    [replace, stage] = useState<Plugin>(),
    [removing, remove] = useState(""),
    [query, filter] = useState("");
  function save(plugins: Plugin[]) {
    try {
      change({ plugins });
      stage(undefined);
      remove("");
      report("");
      return true;
    } catch {
      report(
        tr("保存失败，请检查可用空间", "Storage full. Could not save plugins."),
      );
      return false;
    }
  }
  async function install(file: File) {
    stage(undefined);
    remove("");
    report("");
    if (file.size > 100000)
      return report(tr("文件不能超过 100 KB", "Maximum size is 100 KB"));
    try {
      const plugin = parsePlugin(await file.text());
      filter("");
      if (prefs.plugins.some((p) => p.id === plugin.id)) stage(plugin);
      else save([plugin, ...prefs.plugins]);
    } catch (e) {
      report(
        e instanceof SyntaxError
          ? tr("无法解析 JSON 文件", "Invalid JSON")
          : String(e).replace(/^Error: /, ""),
      );
    }
  }
  const matches = prefs.plugins.filter((p) =>
    [p.name, p.author, p.id, p.description, ...p.commands.map((c) => c.title)]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="extras catalog">
      <div className="catalogBar">
        <button className="primary" onClick={() => picker.current?.click()}>
          <Download />
          {tr("安装插件", "Install plugin")}
        </button>
        <input
          hidden
          type="file"
          ref={picker}
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void install(file);
            e.target.value = "";
          }}
        />
        <Website address={repo + "/blob/main/docs/plugin-api.md"}>
          {tr("插件文档与示例", "Plugin API and sample")}
        </Website>
      </div>
      <p>
        {tr(
          "导入 JSON 后默认停用。启用后，在编辑器输入 / 插入模板。插件无法执行脚本或访问文件。",
          "JSON plugins start disabled. Enable one and type / to insert a template. Plugins cannot execute scripts or access files.",
        )}
      </p>
      {message && (
        <p className="warning" role="alert">
          {message}
        </p>
      )}
      {replace && (
        <div className="pluginCard" role="alert">
          <strong>{tr("替换同包名插件？", "Replace existing package?")}</strong>
          <p>
            {replace.name} · {replace.id} · {replace.author || "—"}{" "}
            {replace.version}
          </p>
          <p>
            {tr(
              "请核对作者。替换后需重新启用。",
              "Verify the author. Enable the replacement after review.",
            )}
          </p>
          <button onClick={() => stage(undefined)}>
            {tr("取消", "Cancel")}
          </button>
          <button
            onClick={() =>
              save(
                prefs.plugins.map((p) => (p.id === replace.id ? replace : p)),
              )
            }
          >
            {tr("确认替换", "Replace")}
          </button>
        </div>
      )}
      {prefs.plugins.length > 1 && (
        <input
          type="search"
          aria-label={tr("搜索插件", "Search plugins")}
          placeholder={tr(
            "搜索插件、作者、包名或命令",
            "Search plugins, authors, packages or commands",
          )}
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
      )}
      {!matches.length && (
        <div className="pluginEmpty">
          <Puzzle size={24} />
          {prefs.plugins.length
            ? tr("没有匹配的插件", "No matches")
            : tr("尚未安装插件", "No plugins installed")}
        </div>
      )}
      {matches.map((p) => (
        <section className="pluginCard" key={p.id}>
          <div className="pluginHead">
            <div className="pluginIcon" aria-hidden>
              {p.icon || <Puzzle size={21} />}
            </div>
            <div>
              <strong>{p.name}</strong> <small>{p.version}</small>
              <div>{p.author || tr("未提供作者", "Unknown author")}</div>
            </div>
            <button
              className="pluginEnable"
              aria-pressed={p.enabled}
              onClick={() =>
                save(
                  prefs.plugins.map((o) =>
                    o === p ? { ...p, enabled: !p.enabled } : o,
                  ),
                )
              }
            >
              {p.enabled ? tr("停用", "Disable") : tr("启用", "Enable")}
            </button>
          </div>
          <p>
            {p.description ||
              tr(
                "旧版模板插件，未提供简介。",
                "Legacy template without a description.",
              )}
          </p>
          <div className="pluginMeta">
            <span>
              {tr("包名", "Package")} <code>{p.id}</code>
            </span>
            {p.website ? (
              <Website address={p.website}>
                {new URL(p.website).hostname}
              </Website>
            ) : (
              <span>{tr("未提供网站", "No website")}</span>
            )}
          </div>
          {!!p.permissions?.length && (
            <div className="pluginPermissions">
              <strong>{tr("允许模板读取", "Allow templates to read")}</strong>
              <p>
                {tr(
                  "仅在执行命令时插入授权信息。内容可能随文档同步或用于外部链接，请先检查模板。",
                  "Granted values appear in inserted Markdown and may sync or be used in external links. Review templates first.",
                )}
              </p>
              {p.permissions.map((key) => (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={p.granted?.includes(key) ?? false}
                    onChange={(e) => {
                      const granted = e.target.checked
                        ? [...(p.granted ?? []), key]
                        : p.granted?.filter((k) => k !== key);
                      save(
                        prefs.plugins.map((o) =>
                          o === p ? { ...p, granted } : o,
                        ),
                      );
                    }}
                  />
                  {permissionLabel(key)}
                </label>
              ))}
              <p>
                {tr("已授权命令", "Available with current permissions")}{" "}
                {
                  p.commands.filter(
                    (c) => !missingPermissions(p, c.insert).length,
                  ).length
                }
                /{p.commands.length}
              </p>
            </div>
          )}
          <div className="pluginActions">
            <details>
              <summary>
                {p.commands.length}{" "}
                {tr("条命令 · 查看模板", "commands · Preview")}
              </summary>
              {p.commands.map((c, i) => (
                <div key={i}>
                  <b>/{c.title}</b>
                  {missingPermissions(p, c.insert).length > 0 && (
                    <p>
                      {tr("需要授权 · ", "Requires · ")}
                      {missingPermissions(p, c.insert)
                        .map(permissionLabel)
                        .join(" / ")}
                    </p>
                  )}
                  <pre>{c.insert}</pre>
                </div>
              ))}
            </details>
            {removing === p.id ? (
              <div>
                <button onClick={() => remove("")}>
                  {tr("取消", "Cancel")}
                </button>
                <button
                  className="red"
                  onClick={() => {
                    if (save(prefs.plugins.filter((o) => o !== p))) filter("");
                  }}
                >
                  {tr("确认卸载", "Uninstall")}
                </button>
              </div>
            ) : (
              <button title={tr("卸载", "Remove")} onClick={() => remove(p.id)}>
                <Trash2 />
              </button>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
