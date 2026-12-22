import { AISettings, Updates } from "./Extras";
import {Plugins,About} from "./Catalog";
import { Sparkles, Puzzle, Database, Download } from "lucide-react";
import { Avatar } from "./Avatar";
import { mac, shortcut } from "./platform";
import { AccountForm, Repositories, signOut } from "./Repositories";
import { useState, useEffect, ReactNode } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ArrowRight,
  ChevronLeft,
  Check,
  Settings2,
  Sun,
  TextCursorInput,
  Cloud,
  UserRound,
  Plus,
  X,
  Folder,
  Monitor,
  Moon,
  ChevronRight,
  Trash2,
} from "lucide-react";
import { store as s } from "./store";
import { Preferences, prefs, saveGrant } from "./settings";
import { lang, t, tr } from "./locale";
import { installMenu } from "./menu";

export function useAppearance() {
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.lang = lang() === "en" ? "en" : "zh-CN";
      const resolved =
        prefs.theme === "auto"
          ? media.matches
            ? "dark"
            : "light"
          : prefs.theme;
      if (document.documentElement.dataset.theme !== resolved) {
        document.documentElement.dataset.theme = resolved;
        s.emit();
      }
      document.documentElement.dataset.motion = String(prefs.motion);
    };
    apply();
    if (isTauri())
      void getCurrentWindow()
        .setTheme(prefs.theme === "auto" ? null : prefs.theme)
        .catch(console.warn);
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [prefs.theme, prefs.motion, prefs.language]);
  useEffect(() => {
    void installMenu().catch(console.error);
  }, [prefs.language]);
}
export function update(values: Partial<Preferences>) {
  localStorage.setItem("prefs", JSON.stringify({...prefs,...values}));
  Object.assign(prefs, values);
  s.emit();
}
function Choice({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: [string, string, ReactNode?][];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="setting">
      <span>{t(label)}</span>
      <div className="choices" role="group" aria-label={t(label)}>
        {items.map(([key, text, icon]) => (
          <button
            type="button"
            aria-pressed={key === value}
            key={key}
            onClick={() => onChange(key)}
          >
            {icon}
            {t(text)}
          </button>
        ))}
      </div>
    </div>
  );
}
function Toggle({
  label,
  value,
  change,
  disabled = false,
}: {
  label: string;
  value: boolean;
  change: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="setting">
      <span>{t(label)}</span>
      <button
        type="button"
        role="switch"
        aria-label={t(label)}
        aria-checked={value}
        disabled={disabled}
        onClick={() => change(!value)}
      >
        <span />
      </button>
    </div>
  );
}
function Basics({
  language = true,
  theme = true,
}: {
  language?: boolean;
  theme?: boolean;
}) {
  return (
    <>
      {language && (
        <Choice
          label="语言"
          value={prefs.language}
          items={[
            ["auto", "跟随系统"],
            ["zh", "中文"],
            ["en", "English"],
          ]}
          onChange={(v) => update({ language: v as Preferences["language"] })}
        />
      )}
      {theme && (
        <Choice
          label="主题"
          value={prefs.theme}
          items={[
            ["auto", "跟随系统", <Monitor />],
            ["light", "浅色", <Sun />],
            ["dark", "深色", <Moon />],
          ]}
          onChange={(v) => update({ theme: v as Preferences["theme"] })}
        />
      )}
    </>
  );
}
type Account = { repo: string; branch: string; login: string };
const recent = (): Account[] =>
  JSON.parse(localStorage.getItem("recent") || "[]");
export function Welcome({ done }: { done: () => void }) {
  const [step, go] = useState(0);
  return (
    <div className="welcome" data-tauri-drag-region>
      <div className="intro" key={step}>
        {step === 0 ? (
          <>
            <img className="brand" src="/harbor.svg" alt="" />
            <h1>{tr("欢迎使用 Harbor", "Welcome to Harbor")}</h1>
            <p>
              {tr(
                "连接 GitHub 仓库，或从空白工作区开始。",
                "Connect a GitHub repository or start with an empty workspace.",
              )}
            </p>
            <Basics />
            <div className="introNext">
              <button className="primary" onClick={() => go(1)}>
                {t("继续")}
                <ArrowRight />
              </button>
            </div>
          </>
        ) : step === 1 ? (
          <>
            <h1>{tr("打开工作区", "Open a workspace")}</h1>
            <div className="paths">
              <button onClick={() => go(2)}>
                <UserRound />
                <span>{tr("添加 GitHub 账号", "Add GitHub account")}</span>
                <ChevronRight />
              </button>
              <button onClick={done}>
                <Folder />
                <span>
                  {mac
                    ? tr("在这台 Mac 上使用", "Work on this Mac")
                    : tr("在这台电脑上使用", "Work on this computer")}
                </span>
                <ChevronRight />
              </button>
            </div>
            <button onClick={() => go(0)}>
              <ChevronLeft />
              {t("返回")}
            </button>
          </>
        ) : step === 2 ? (
          <AccountForm
            done={() => (s.device ? go(3) : done())}
            back={() => go(1)}
          />
        ) : (
          <>
            <h2>{tr("仓库访问权限", "Repository access")}</h2>
            <p>
              {tr(
                "在 GitHub 上选择 Harbor 可访问的仓库，建议仅授权需要的仓库。返回后进入工作区，随时切换仓库。",
                "Select the repositories Harbor can access on GitHub. Grant only what you need. Return here to enter your workspace.",
              )}
            </p>
            <button
              className="primary"
              onClick={() =>
                s
                  .api("install")
                  .catch(() =>
                    alert(
                      "https://github.com/apps/harbor-desktop/installations/new",
                    ),
                  )
              }
            >
              {tr("选择仓库权限", "Manage repository access")}
            </button>
            <button onClick={done}>
              {tr("进入工作区", "Enter workspace")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function PreferencesPanel({ close }: { close: () => void }) {
  const tabs = [
    ["常规", Settings2],
    ["外观", Sun],
    ["编辑器", TextCursorInput],
    ["账号", UserRound],
    ["同步与权限", Cloud],
    [tr("缓存", "Cache"), Database],
    ["AI", Sparkles],
    [tr("插件", "Plugins"), Puzzle],
    [tr("软件更新", "Updates"), Download],
  ] as const;
  const [tab, setTab] = useState(0),
    [account, setAccount] = useState<string | null | undefined>(undefined);
  const rights = s.grant;
  function changeGrant(changes: Partial<typeof rights>) {
    const next = { ...rights, ...changes };
    if (next.readonly) next.push = false;
    if (
      next.push &&
      !rights.push &&
      s.doc?.dirty &&
      !confirm(
        tr("自动提交当前草稿？", "Commit the current draft automatically?"),
      )
    )
      return;
    saveGrant(s.snap.repo, s.snap.branch, next);
    s.emit();
    if (s.doc?.dirty) s.schedule();
    if (next.pull && !rights.pull) void s.poll();
  }
  return (
    <div
      className="shade"
      onMouseDown={(ev) => {
        if (ev.target === ev.currentTarget && !s.busy) close();
      }}
    >
      <section role="dialog" aria-label={t("设置")} className="preferences">
        <div className="settingsMain">
          <div className="page" key={tab}>
            {account !== undefined ? (
              account === null ? (
                <AccountForm
                  done={() => {
                    setAccount(undefined);
                    setTab(3);
                  }}
                  back={() => setAccount(undefined)}
                />
              ) : (
                <Repositories
                  initial={account}
                  done={close}
                  back={() => setAccount(undefined)}
                />
              )
            ) : (
              <>
                <h2>{t(tabs[tab][0])}</h2>
                {tab === 5 && (
                  <>
                    <Toggle
                      label={tr("缓存已打开的文件", "Cache opened files")}
                      value={prefs.cache}
                      change={(cache) => {
                        if (!cache) s.clearCache();
                        update({ cache });
                      }}
                    />
                    <Toggle
                      label={tr("预加载小型文档", "Preload small documents")}
                      value={prefs.preload}
                      disabled={!prefs.cache}
                      change={(preload) => update({ preload })}
                    />
                    <p>
                      {tr(
                        "仅在内存中保留最多 48 MB。连接后可预加载最多五份小文档。重新打开前会核对远端版本。",
                        "Keeps up to 48 MB in memory. Optionally fetch up to five small documents on connect. Versions are checked before reopening.",
                      )}
                    </p>
                    <button
                      onClick={() => {
                        s.clearCache();
                        s.emit();
                      }}
                    >
                      {tr("清理缓存", "Clear cache")} · {s.cache.size}
                    </button>
                  </>
                )}
                {tab === 6 && (
                  <>
                    <Toggle
                      label={tr("启用 AI 助手", "Enable AI assistant")}
                      value={prefs.aiEnabled}
                      change={(aiEnabled) =>
                        update({ aiEnabled, aiPolicy: "manual" })
                      }
                    />
                    {prefs.aiEnabled && (
                      <>
                        <Choice
                          label={tr("权限", "Permissions")}
                          value={prefs.aiPolicy}
                          items={[
                            ["manual", tr("逐项询问", "Ask always")],
                            ["danger", tr("写入前询问", "Ask to write")],
                            ["full", tr("全部权限", "Full access")],
                          ]}
                          onChange={(v) => {
                            if (
                              v === "full" &&
                              !confirm(
                                tr(
                                  "全部权限允许 AI 将仓库内容发送至服务商，并直接提交、移动或删除文件夹及文件。确认授予？",
                                  "Full access lets AI send repository data to the provider and directly commit, move or delete files and folders. Allow?",
                                ),
                              )
                            )
                              return;
                            update({ aiPolicy: v as Preferences["aiPolicy"] });
                          }}
                        />
                        <p>
                          {tr(
                            "写入前询问和全部权限都会自动向服务商发送 AI 请求读取的目录与文件。",
                            "Both Ask to write and Full access automatically send requested files and listings to the provider.",
                          )}
                        </p>
                        <Choice
                          label={tr("请求格式", "Format")}
                          items={[
                            ["openai", "OpenAI"],
                            ["anthropic", "Anthropic"],
                          ]}
                          value={prefs.aiFormat}
                          onChange={(v) =>
                            update({
                              aiFormat: v as Preferences["aiFormat"],
                              aiPolicy: "manual",
                              aiUrl:
                                v === "openai"
                                  ? "https://api.openai.com/v1/chat/completions"
                                  : "https://api.anthropic.com/v1/messages",
                            })
                          }
                        />
                        <AISettings
                          change={(v) => update({ ...v, aiPolicy: "manual" })}
                        />
                      </>
                    )}
                  </>
                )}
                {tab === 7 && <Plugins change={update} />}
                {tab === 8 && (
                  <><About/>
                    <Toggle
                      label={tr("启动时检查更新", "Check on startup")}
                      value={prefs.checkUpdates}
                      change={(checkUpdates) => update({ checkUpdates })}
                    />
                    <Updates />
                  </>
                )}
                {tab === 4 && (
                  <label className="setting">
                    {tr("提交消息前缀", "Commit prefix")}
                    <input
                      placeholder={tr("可选，例如 docs","Optional, e.g. docs")}
                      maxLength={60}
                      value={prefs.prefix}
                      onChange={(e) => update({ prefix: e.target.value })}
                    />
                  </label>
                )}
                {tab === 0 && (
                  <>
                    <Basics theme={false} />
                    <Toggle
                      label={tr(
                        "启动时重新连接上次的仓库",
                        "Reconnect on launch",
                      )}
                      value={prefs.reopen}
                      change={(v) => update({ reopen: v })}
                    />
                    <p>
                      {tr(
                        "自动连接使用系统凭据库保存的令牌。",
                        "Reconnection uses the saved system credential.",
                      )}
                    </p>
                    <Toggle
                      label="动态效果"
                      value={prefs.motion}
                      change={(v) => update({ motion: v })}
                    />
                  </>
                )}
                {tab === 1 && (
                  <>
                    <Basics language={false} />
                    <Choice
                      label="字号"
                      items={["14", "15", "16", "18"].map((v) => [v, v])}
                      value={String(prefs.size)}
                      onChange={(v) => update({ size: +v })}
                    />
                    <Choice
                      label="行距"
                      items={["1.5", "1.7", "1.9"].map((v) => [v, v])}
                      value={String(prefs.lineHeight)}
                      onChange={(v) => update({ lineHeight: +v })}
                    />
                    <Toggle
                      label="紧凑列表"
                      value={prefs.compact}
                      change={(v) => update({ compact: v })}
                    />
                  </>
                )}
                {tab === 2 && (
                  <>
                    <Choice
                      label="编辑视图"
                      items={[
                        ["merged", "合并"],
                        ["rich", tr("无感", "Visual")],
                        ["split", "分栏"],
                        ["source", "源码"],
                      ]}
                      value={prefs.mode}
                      onChange={(v) => {
                        s.preview = false;
                        update({ mode: v as Preferences["mode"] });
                      }}
                    />
                    <Toggle
                      label={tr("/ 命令菜单", "Slash commands")}
                      value={prefs.slash}
                      change={(slash) => update({ slash })}
                    />
                    <Toggle
                      label={tr(
                        "系统拼写与纠错",
                        "System spelling and correction",
                      )}
                      value={prefs.spell}
                      change={(spell) => update({ spell })}
                    />
                    <Toggle
                      label={tr(
                        "语法识别与检查",
                        "Syntax detection and checks",
                      )}
                      value={prefs.syntax}
                      change={(syntax) => update({ syntax })}
                    />
                    <Toggle
                      label="自动换行"
                      value={prefs.wrap}
                      change={(v) => update({ wrap: v })}
                    />
                    <Toggle
                      label="显示行号"
                      value={prefs.numbers}
                      change={(v) => update({ numbers: v })}
                    />
                    <h3>Markdown</h3>
                    <Toggle
                      label={tr("用 Base64 嵌入图片", "Embed images as Base64")}
                      value={prefs.embed}
                      change={(v) => update({ embed: v })}
                    />
                    <Toggle
                      label={tr(
                        "加载外部 HTTPS 图片与音视频",
                        "Load external HTTPS images and media",
                      )}
                      value={prefs.external}
                      change={(v) => update({ external: v })}
                    />
                  </>
                )}
                {tab === 3 && (
                  <>
                    {s.accounts.map((login) => (
                      <div className="setting" key={login}>
                        <button
                          className="account"
                          onClick={() => setAccount(login)}
                        >
                          <Avatar login={login} />
                          <span>
                            {login}
                            <small>
                              {s.saved.has(login)
                                ? tr("已保存", "Saved")
                                : tr("仅本次会话", "Session only")}
                            </small>
                          </span>
                          {login === s.activeLogin && <Check />}
                        </button>
                        <button
                          disabled={s.busy}
                          onClick={() => void signOut(login)}
                        >
                          {tr("退出登录", "Sign out")}
                        </button>
                      </div>
                    ))}
                    {recent().length > 0 && (
                      <p>{tr("旧版仓库连接", "Legacy connections")}</p>
                    )}
                    {recent().map((a) => (
                      <div key={a.repo + " " + a.branch} className="setting">
                        <button
                          className="account"
                          onClick={async () => {
                            if (
                              (await s.leave()) &&
                              (await s.run(() =>
                                s.connect(a.repo, a.branch, ""),
                              ))
                            )
                              close();
                          }}
                        >
                          {a.login ? <Avatar login={a.login} /> : <UserRound />}
                          <span>
                            {a.login || a.repo}
                            <small>
                              {a.repo} · {a.branch}
                            </small>
                          </span>
                          {s.snap.repo === a.repo &&
                            s.snap.branch === a.branch && <Check />}
                        </button>
                        <button
                          title={t("忘记账号")}
                          onClick={async () => {
                            if (
                              !confirm(
                                tr(
                                  "移除该仓库的连接记录和钥匙串令牌？",
                                  "Remove saved connections and Keychain token for this repository?",
                                ),
                              )
                            )
                              return;
                            if (s.snap.repo === a.repo && !(await s.leave()))
                              return;
                            await s.run(async () => {
                              await s.api("forget", { repo: a.repo });
                              if (s.snap.repo === a.repo)
                                await s.connect("", "");
                              localStorage.setItem(
                                "recent",
                                JSON.stringify(
                                  recent().filter((i) => i.repo !== a.repo),
                                ),
                              );
                              if (
                                JSON.parse(
                                  localStorage.getItem("last") || "[]",
                                )[0] === a.repo
                              ) {
                                localStorage.removeItem("last");
                                localStorage.removeItem("resume");
                              }
                              const grants = Object.fromEntries(
                                Object.entries(prefs.grants).filter(
                                  ([key]) => JSON.parse(key)[0] !== a.repo,
                                ),
                              );
                              update({ grants });
                            });
                          }}
                        >
                          <Trash2 />
                        </button>
                      </div>
                    ))}
                    <button
                      className="addAccount"
                      onClick={() => setAccount(null)}
                    >
                      <Plus />
                      {t("添加账号")}
                    </button>
                    {s.remote && (
                      <button
                        onClick={async () => {
                          if (
                            (await s.leave()) &&
                            (await s.run(() => s.connect("", "")))
                          )
                            close();
                        }}
                      >
                        {t("断开连接")}
                      </button>
                    )}
                    {s.error && <p className="warning">{t(s.error)}</p>}
                  </>
                )}
                {tab === 4 &&
                  (s.remote ? (
                    <>
                      <p>
                        {s.snap.repo} / {s.snap.branch}
                      </p>
                      <Toggle
                        label={tr("只读，禁止写入仓库", "Read only")}
                        value={rights.readonly}
                        change={(v) => changeGrant({ readonly: v })}
                      />
                      <Toggle
                        label={tr(
                          "自动拉取更新",
                          "Fetch changes automatically",
                        )}
                        value={rights.pull}
                        change={(v) => changeGrant({ pull: v })}
                      />
                      {rights.pull && (
                        <Choice
                          label={tr("拉取间隔", "Check every")}
                          items={["5", "15", "60"].map((v) => [v, v + " s"])}
                          value={String(prefs.interval)}
                          onChange={(v) => update({ interval: +v })}
                        />
                      )}
                      <Toggle
                        label={tr("授权自动提交", "Allow automatic commits")}
                        disabled={rights.readonly}
                        value={rights.push}
                        change={(v) => changeGrant({ push: v })}
                      />
                      {rights.push && (
                        <Choice
                          label={tr("停笔后提交", "Commit after")}
                          items={[
                            ["1800", "2 s"],
                            ["5000", "5 s"],
                            ["15000", "15 s"],
                          ]}
                          value={String(prefs.delay)}
                          onChange={(v) => update({ delay: +v })}
                        />
                      )}
                      <p>
                        {shortcut(
                          tr(
                            "权限仅用于当前仓库和分支。手动模式按 ⌘S 提交。新建、上传、改名和删除会直接提交。",
                            "Access applies to this branch only. Press ⌘S to commit manually. File operations commit immediately.",
                          ),
                        )}
                      </p>
                    </>
                  ) : (
                    <>
                      <p>
                        {tr(
                          "连接仓库后，可为每个分支单独设置同步权限。",
                          "Connect a repository to set access per branch.",
                        )}
                      </p>
                      <button
                        className="primary"
                        onClick={() => setAccount(s.account || null)}
                      >
                        {t("连接 GitHub")}
                      </button>
                    </>
                  ))}
              </>
            )}
          </div>
        </div>
        <div className="tabs">
          <div>
            <strong>{t("设置")}</strong>
            <button aria-label={t("关闭")} disabled={s.busy} onClick={close}>
              <X />
            </button>
          </div>
          {tabs.map(([label, Icon], i) => (
            <button
              key={label}
              disabled={s.busy}
              aria-pressed={tab === i}
              onClick={() => {
                setTab(i);
                setAccount(undefined);
              }}
            >
              <Icon />
              {t(label)}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
