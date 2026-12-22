import { tr } from "./locale";
const scopes = ["file", "path", "repo", "branch", "selection"] as const;
type Scope = (typeof scopes)[number];
export function permissionLabel(scope: Scope) {
  return {
    file: tr("文件名", "File name"),
    path: tr("相对路径", "Relative path"),
    repo: tr("仓库名", "Repository"),
    branch: tr("分支名", "Branch"),
    selection: tr("选中文本", "Selected text"),
  }[scope];
}
export type Plugin = {
  permissions?: Scope[];
  granted?: Scope[];
  id: string;
  name: string;
  enabled: boolean;
  author?: string;
  website?: string;
  description?: string;
  icon?: string;
  version?: string;
  commands: { title: string; insert: string }[];
};
export function parsePlugin(text: string): Plugin {
  const bad = (field: string): never => {
    throw Error(tr("请检查插件字段 ", "Check manifest field ") + field);
  };
  if (new TextEncoder().encode(text).length > 100000) bad("100 KB");
  const input = JSON.parse(text);
  if (input?.api !== 1 && input?.api !== 2) bad("api");
  function field(key: string, limit: number, required = input.api === 2) {
    const v = input[key];
    if (v == null && !required) return "";
    if (
      typeof v !== "string" ||
      !v.trim() ||
      v.length > limit ||
      /[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(v)
    )
      bad(key);
    return v.trim() as string;
  }
  const id = field("id", 64, true);
  if (!/^[a-z0-9.-]+$/.test(id)) bad("id");
  const website = field("website", 512);
  if (website) {
    let url: URL;
    try {
      url = new URL(website);
    } catch {
      return bad("website");
    }
    if (url.protocol !== "https:" || url.username || url.password)
      bad("website");
  }
  const icon = field("icon", 24);
  if (
    icon &&
    !/^\p{Extended_Pictographic}[\p{Extended_Pictographic}\uFE0F\u200D\p{Emoji_Modifier}]*$/u.test(
      icon,
    )
  )
    bad("icon");
  const version = field("version", 32, false);
  if (version && !/^\d+\.\d+\.\d+$/.test(version)) bad("version");
  if (
    !Array.isArray(input.commands) ||
    input.commands.length < 1 ||
    input.commands.length > 50
  )
    bad("commands");
  const permissions: Scope[] = input.permissions ?? [];
  if (
    !Array.isArray(permissions) ||
    permissions.some((key) => !scopes.includes(key)) ||
    new Set(permissions).size !== permissions.length ||
    (input.api === 1 && permissions.length)
  )
    bad("permissions");
  const titles = new Set<string>();
  const commands = input.commands.map((c: unknown, i: number) => {
    const { title, insert } = (c ?? {}) as { title: string; insert: string };
    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.length > 60 ||
      /[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(title) ||
      titles.has(title.trim().toLowerCase()) ||
      typeof insert !== "string" ||
      !insert.length
    )
      bad("commands[" + i + "]");
    if (input.api === 2) {
      if (insert.split("{{selection}}").length > 2) bad("selection");
      for (const [, key] of insert.matchAll(variable)) {
        if (
          key !== "date" &&
          key !== "time" &&
          !permissions.includes(key as Scope)
        )
          bad("permissions." + key);
      }
    }
    titles.add(title.trim().toLowerCase());
    return { title: title.trim(), insert };
  });
  return {
    id,
    permissions: input.api === 2 ? permissions : undefined,
    granted: [],
    name: field("name", 80, true),
    author: field("author", 80),
    description: field("description", 300),
    icon,
    version,
    website,
    commands,
    enabled: false,
  };
}

const variable = /\{\{(file|path|repo|branch|selection|date|time)\}\}/g;
export function missingPermissions(plugin: Plugin, template: string) {
  return (plugin.permissions ?? []).filter(
    (key) =>
      template.includes("{{" + key + "}}") && !plugin.granted?.includes(key),
  );
}

export function pluginCommands(plugins: Plugin[]) {
  return plugins
    .filter((p) => p.enabled)
    .flatMap((p) =>
      p.commands
        .filter((c) => !missingPermissions(p, c.insert).length)
        .map((c) => ({
          title: c.title + " · " + p.name,
          selection:
            !!p.permissions?.includes("selection") &&
            c.insert.includes("{{selection}}"),
          render(
            path: string,
            snap: { repo: string; branch: string },
            selection: string,
          ) {
            if (!p.permissions) return c.insert;
            const now = new Date();
            const pad = (n: number) => String(n).padStart(2, "0");
            return c.insert.replace(
              variable,
              (_, key: Scope | "date" | "time") => {
                if (key === "date")
                  return [
                    now.getFullYear(),
                    pad(now.getMonth() + 1),
                    pad(now.getDate()),
                  ].join("-");
                if (key === "time")
                  return pad(now.getHours()) + ":" + pad(now.getMinutes());
                if (!p.permissions?.includes(key) || !p.granted?.includes(key))
                  return "";
                if (key === "file") return path.split("/").pop()!;
                if (key === "path") return path;
                if (key === "selection") return selection;
                return snap[key];
              },
            );
          },
        })),
    );
}
