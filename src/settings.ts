export type Preferences = {
  language: "auto" | "zh" | "en";
  theme: "auto" | "light" | "dark";
  motion: boolean;
  wrap: boolean;
  numbers: boolean;
  compact: boolean;
  reopen: boolean;
  interval: number;
  lineHeight: number;
  size: number;
  mode: "rich" | "merged" | "split" | "source";
  embed: boolean;
  external: boolean;
  grants: Record<string, { push: boolean; pull: boolean; readonly: boolean }>;
  delay: number;
  slash: boolean;
  syntax: boolean;
  spell: boolean;
  cache: boolean;
  preload: boolean;
  prefix: string;
  checkUpdates: boolean;
  aiEnabled: boolean;
  aiUrl: string;
  aiModel: string;
  aiFormat: "openai" | "anthropic";
  aiPolicy: "manual" | "danger" | "full";
  plugins: {
    id: string;
    name: string;
    enabled: boolean;
    commands: { title: string; insert: string }[];
  }[];
};
export const prefs: Preferences = {
  language: "auto",
  theme: "auto",
  motion: true,
  wrap: true,
  numbers: true,
  compact: false,
  reopen: true,
  interval: 5,
  lineHeight: 1.7,
  size: 15,
  slash: true,
  syntax: true,
  spell: true,
  cache: true,
  preload: false,
  prefix: "",
  checkUpdates: false,
  aiEnabled: false,
  aiUrl: "https://api.openai.com/v1/chat/completions",
  aiModel: "",
  aiFormat: "openai",
  aiPolicy: "manual",
  plugins: [],
  mode: "merged",
  embed: true,
  external: false,
  grants: {},
  delay: 1800,
  ...JSON.parse(localStorage.getItem("prefs") || "{}"),
};
export function grant(repo: string, branch: string) {
  return (
    prefs.grants[JSON.stringify([repo, branch])] ?? {
      push: false,
      pull: false,
      readonly: false,
    }
  );
}
export function saveGrant(
  repo: string,
  branch: string,
  changes: Partial<ReturnType<typeof grant>>,
) {
  const key = JSON.stringify([repo, branch]);
  const next = { ...grant(repo, branch), ...changes };
  if (next.readonly) next.push = false;
  prefs.grants = { ...prefs.grants, [key]: next };
  localStorage.setItem("prefs", JSON.stringify(prefs));
}
