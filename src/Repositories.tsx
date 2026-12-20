import { DeviceLogin } from "./DeviceLogin";
import { GithubMark } from "./GithubMark";
import { Avatar } from "./Avatar";
import { useState, useEffect } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import tokenUrl from "./token-url.txt?raw";
import { ChevronLeft, Plus, ArrowUpRight } from "lucide-react";
import { store as s } from "./store";
import { tr, t } from "./locale";
export async function signOut(login: string) {
  if (
    !confirm(
      tr(
        "在这台设备上退出 @" + login + "？将移除登录凭据，保留本地草稿。",
        "Sign out @" +
          login +
          " on this device? Saved credentials will be removed. Local drafts will be kept.",
      ),
    )
  )
    return false;
  return s.signOut(login);
}
type Props = { done: () => void; back: () => void };
export function AccountForm({ done, back }: Props) {
  const [device, start] = useState(false),
    [remember, save] = useState(true);
  const [openFailed, setOpenFailed] = useState(false);
  async function createToken() {
    setOpenFailed(false);
    if (!isTauri()) {
      window.open(tokenUrl.trim(), "_blank", "noopener,noreferrer");
      return;
    }
    try {
      await invoke("open_token_page");
    } catch {
      setOpenFailed(true);
    }
  }
  if (device)
    return (
      <DeviceLogin
        done={done}
        cancel={() => start(false)}
        remember={remember}
      />
    );
  return (
    <form
      className="credentials"
      onSubmit={async (ev) => {
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        if (
          await s.run(() =>
            s.login(String(data.get("token")).trim(), data.has("remember")),
          )
        )
          done();
      }}
    >
      <h2>{tr("登录 GitHub", "Sign in to GitHub")}</h2>
      <button
        className="githubSignIn"
        type="button"
        disabled={s.busy}
        onClick={() => {
          s.error = "";
          start(true);
        }}
      >
        <GithubMark />
        {tr("使用 GitHub 登录", "Continue with GitHub")}
      </button>
      <label className="rememberLogin">
        <input
          type="checkbox"
          name="remember"
          checked={remember}
          onChange={(e) => save(e.target.checked)}
        />
        {tr("在此设备上记住登录状态", "Remember me on this device")}
      </label>
      <div className="loginDivider">
        {tr("或使用个人令牌", "or use a personal access token")}
      </div>
      <div className="tokenHeading">
        <label htmlFor="github-token">{t("访问令牌")}</label>
        <button type="button" onClick={createToken} disabled={s.busy}>
          {tr("创建令牌", "Create token")}
          <ArrowUpRight aria-hidden="true" />
        </button>
      </div>
      <input
        id="github-token"
        required
        name="token"
        type="password"
        autoComplete="off"
        placeholder="github_pat_…"
      />
      {openFailed && (
        <p role="alert" className="tokenFallback">
          {tr(
            "无法打开浏览器，请复制以下地址：",
            "Could not open the browser. Copy this URL:",
          )}
          <br />
          {tokenUrl.trim()}
        </p>
      )}
      <p>
        {tr(
          "使用个人令牌时，浏览需要 Contents 只读权限，编辑需要读写权限。",
          "For personal tokens, grant Contents read access to browse or read and write to edit.",
        )}
      </p>
      {s.error && <p className="warning">{t(s.error)}</p>}
      <div className="buttons">
        <button
          type="button"
          disabled={s.busy}
          onClick={() => {
            s.error = "";
            back();
          }}
        >
          <ChevronLeft />
          {t("返回")}
        </button>
        <i />
        <button disabled={s.busy} className="primary">
          {s.busy ? tr("正在登录…", "Signing in…") : tr("登录", "Sign in")}
        </button>
      </div>
    </form>
  );
}
type Repo = { repo: string; branch: string; private: boolean };
export function Repositories({
  done,
  back,
  initial,
}: Props & { initial?: string }) {
  const [login, choose] = useState(initial || s.account);
  const [query, search] = useState(""),
    [branch, setBranch] = useState("");
  const [rows, setRows] = useState<Repo[]>([]),
    [cursor, next] = useState({ page: 1, index: 0 });
  const [device, setDevice] = useState(false),
    [moreCursor, setMoreCursor] = useState(cursor);
  const [more, setMore] = useState(false),
    [pending, loading] = useState(true),
    [issue, error] = useState("");
  const [add, setAdd] = useState(!login);
  useEffect(() => {
    if (!login || add) return;
    let live = true;
    loading(true);
    error("");
    s.api("repos", { login, ...cursor })
      .then(({ items, more, device, nextIndex, nextPage }) => {
        if (!live) return;
        setDevice(!!device);
        setMoreCursor({
          page: nextPage ?? cursor.page + 1,
          index: nextIndex ?? 0,
        });
        setRows((prev) =>
          cursor.page === 1 && cursor.index === 0 ? items : [...prev, ...items],
        );
        setMore(more);
      })
      .catch((e) => {
        if (live) error(String(e));
      })
      .finally(() => {
        if (live) loading(false);
      });
    return () => {
      live = false;
    };
  }, [login, cursor, add]);
  if (add)
    return (
      <AccountForm done={done} back={() => (login ? setAdd(false) : back())} />
    );
  const filter = query.trim().toLowerCase();
  const matches = rows.filter((r) => r.repo.toLowerCase().includes(filter));
  async function open(repo: string, base = "") {
    if (!repo || !(await s.leave())) return;
    if (await s.run(() => s.connect(repo, branch.trim() || base, login)))
      done();
  }
  return (
    <form
      className="credentials repositories"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!s.busy)
          void open(filter.includes("/") ? query.trim() : matches[0]?.repo);
      }}
    >
      <h2>{tr("选择仓库", "Choose repository")}</h2>
      <div className="profiles">
        {Array.from(new Set([login, ...s.accounts])).map((user) => (
          <button
            key={user}
            type="button"
            aria-pressed={user === login}
            disabled={s.busy}
            onClick={() => {
              if (login !== user) {
                choose(user);
                setRows([]);
                next({ page: 1, index: 0 });
                setDevice(false);
                search("");
                setBranch("");
                setMore(false);
                s.error = "";
              }
            }}
          >
            <Avatar login={user} />
            {user}
          </button>
        ))}
        <button
          type="button"
          disabled={s.busy}
          onClick={() => setAdd(true)}
          title={t("添加账号")}
        >
          <Plus />
        </button>
      </div>
      <input
        autoFocus
        aria-label={t("仓库")}
        placeholder={tr(
          "搜索仓库或输入 owner/repo",
          "Search or enter owner/repo",
        )}
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <input
        aria-label={t("分支")}
        placeholder={tr(
          "分支（留空使用默认分支）",
          "Branch (default if blank)",
        )}
        value={branch}
        onChange={(e) => setBranch(e.target.value)}
      />
      {device && (
        <div className="installApp">
          <button
            type="button"
            onClick={() =>
              void s
                .api("install")
                .catch(() =>
                  error(
                    "https://github.com/apps/harbor-desktop/installations/new",
                  ),
                )
            }
          >
            {tr("授权仓库", "Manage repository access")}
            <ArrowUpRight />
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => next({ page: 1, index: 0 })}
          >
            {tr("刷新列表", "Refresh")}
          </button>
        </div>
      )}
      <div className="repoResults">
        {matches.map((row) => (
          <button
            type="button"
            key={row.repo}
            disabled={s.busy}
            onClick={() => void open(row.repo, row.branch)}
          >
            <span>
              <b>{row.repo.split("/")[1]}</b>
              <small>{row.repo.split("/")[0]}</small>
            </span>
            <small>
              {row.private ? tr("私有 · ", "Private · ") : ""}
              {row.branch}
            </small>
          </button>
        ))}
        {pending ? (
          <p>{t("正在打开…")}</p>
        ) : issue ? (
          <>
            <p className="warning">{t(issue)}</p>
            <button
              type="button"
              onClick={() => {
                s.error = "";
                setAdd(true);
              }}
            >
              {tr("重新登录", "Sign in again")}
            </button>
          </>
        ) : (
          !matches.length && (
            <p>
              {device && !rows.length
                ? tr(
                    "请先在 GitHub 安装 Harbor Desktop 并选择仓库，然后刷新列表。",
                    "Install Harbor Desktop on GitHub, select repositories, then refresh.",
                  )
                : tr("没有匹配的仓库", "No matching repositories")}
            </p>
          )
        )}
        {more && !pending && (
          <button type="button" onClick={() => next(moreCursor)}>
            {tr("加载更多", "Load more")}
          </button>
        )}
      </div>
      {s.error && <p className="warning">{t(s.error)}</p>}
      <div className="buttons">
        <button type="button" disabled={s.busy} onClick={back}>
          {t("返回")}
        </button>
        {s.accounts.includes(login) && (
          <button
            type="button"
            disabled={s.busy}
            onClick={async () => {
              if (await signOut(login)) done();
            }}
          >
            {tr("退出登录", "Sign out")}
          </button>
        )}
        <i />
        <button
          disabled={s.busy || (!filter.includes("/") && !matches.length)}
          className="primary"
        >
          {t(s.busy ? "正在打开…" : "连接")}
        </button>
      </div>
    </form>
  );
}
