import { useState, useEffect } from "react";
import { ChevronLeft, UserRound, Plus } from "lucide-react";
import { store as s } from "./store";
import { mac } from "./platform";
import { tr, t } from "./locale";
type Props = { done: () => void; back: () => void };
export function AccountForm({ done, back }: Props) {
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
      <label>
        {t("访问令牌")}
        <input
          autoFocus
          required
          name="token"
          type="password"
          autoComplete="off"
          placeholder="github_pat_…"
        />
      </label>
      <label>
        <input type="checkbox" name="remember" />
        {mac
          ? t("存入钥匙串")
          : tr("保存到系统凭据库", "Save in system credential store")}
      </label>
      <p>
        {tr(
          "登录后再选择仓库。浏览需要 Contents 读取权限，编辑需要读写权限。",
          "Choose a repository after signing in. Contents read access allows browsing. Editing requires write access.",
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
    [page, next] = useState(1);
  const [more, setMore] = useState(false),
    [pending, loading] = useState(true),
    [issue, error] = useState("");
  const [add, setAdd] = useState(!login);
  useEffect(() => {
    if (!login || add) return;
    let live = true;
    loading(true);
    error("");
    s.api("repos", { login, page })
      .then(({ items, more }) => {
        if (!live) return;
        setRows((prev) => (page === 1 ? items : [...prev, ...items]));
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
  }, [login, page, add]);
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
                next(1);
                search("");
                setBranch("");
                setMore(false);
                s.error = "";
              }
            }}
          >
            <UserRound />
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
      <div className="repoResults">
        {matches.map((row) => (
          <button
            type="button"
            key={row.repo}
            disabled={s.busy}
            onClick={() => void open(row.repo, row.branch)}
          >
            <span>{row.repo}</span>
            <small>
              {row.private ? tr("私有 · ", "Private · ") : ""}
              {row.branch}
            </small>
          </button>
        ))}
        {pending ? (
          <p>{t("正在打开…")}</p>
        ) : issue ? (
          <p className="warning">{t(issue)}</p>
        ) : (
          !matches.length && (
            <p>{tr("没有匹配的仓库", "No matching repositories")}</p>
          )
        )}
        {more && !pending && (
          <button type="button" onClick={() => next(page + 1)}>
            {tr("加载更多", "Load more")}
          </button>
        )}
      </div>
      {s.error && <p className="warning">{t(s.error)}</p>}
      <div className="buttons">
        <button type="button" disabled={s.busy} onClick={back}>
          {t("返回")}
        </button>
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
