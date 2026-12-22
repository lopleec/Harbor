import { GithubMark } from "./GithubMark";
import { signOut } from "./Repositories";
import { Avatar } from "./Avatar";
import { Repositories } from "./Repositories";
import { mac, shortcut } from "./platform";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useMemo,
} from "react";
import { createRoot } from "react-dom/client";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Settings,
  ArrowLeft,
  ArrowRight,
  PanelLeft,
  GitBranch,
  Cloud,
  CloudOff,
  LoaderCircle,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderPlus,
  File,
  FileCode,
  Image as Picture,
  Table2,
  Search,
  Plus,
  Ellipsis,
  X,
  Upload,
  Check,
  FileText,
  FileAudio,
  Film,
  Archive,
} from "lucide-react";
import { store as s, Entry, ext, name, parent, join, markdown } from "./store";
import { Document } from "./Document";
import "./style.css";
import { prefs } from "./settings";
import { t, tr } from "./locale";
import {
  update,
  useAppearance,
  PreferencesPanel,
  Welcome,
} from "./Preferences";
import { Action } from "./menu";
import "./appearance.css";
import "./refine.css";
import { Assistant, History, useRelease } from "./Extras";
import { Sparkles, History as HistoryIcon } from "lucide-react";

type Menu = { x: number; y: number; e?: Entry; repo?: boolean };
type Dialog = {
  type:
    | "设置"
    | "连接 GitHub"
    | "新建文件"
    | "新建文件夹"
    | "重命名"
    | "移动"
    | "删除"
    | "提交"
    | "载入远端"
    | "另存副本";
  e?: Entry;
  dir?: string;
  blank?: boolean;
};
function icon(p: string) {
  const x = ext(p);
  if (/^(png|gif|webp|avif|heic|jpg|jpeg|svg|bmp|tiff?)$/.test(x))
    return Picture;
  if (/^(xlsx?|csv|tsv|numbers)$/.test(x)) return Table2;
  if (/^(js|tsx?|cpp|rs|jsx|css|py|json|yml|go|rb|java|swift|sh|html)$/.test(x))
    return FileCode;
  if (/^(docx?|pdf|pptx?|pages|key)$/.test(x)) return FileText;
  if (/^(mp3|m4a|wav|flac)$/.test(x)) return FileAudio;
  if (/^(mp4|mov|mkv|webm)$/.test(x)) return Film;
  if (/^(zip|tar|gz|rar|7z)$/.test(x)) return Archive;
  return File;
}
function Form({ dialog, close }: { dialog: Dialog; close: () => void }) {
  const { type, e, dir = "" } = dialog;
  const field = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const [removed, setRemoved] = useState(false);
  const reload = type === "载入远端";
  const [target, move] = useState(parent(e?.path || ""));
  useEffect(() => {
    const el = field.current;
    if (el) {
      el.focus();
      const end = el.value.lastIndexOf(".");
      el.setSelectionRange(0, end > 0 ? end : el.value.length);
    }
  }, []);
  if (type === "设置") return <PreferencesPanel close={close} />;
  if (type === "连接 GitHub")
    return (
      <div className="shade">
        <Repositories done={close} back={close} />
      </div>
    );
  async function submit(data: FormData) {
    const v = String(data.get("value") || "").trim();
    if (reload) {
      let done = false;
      const ok = await s.run(async () => {
        if (!e || s.doc?.entry !== e) throw Error("文件已更改");
        done = (await s.resolve(undefined, removed)) === "resolved";
      });
      if (ok && done) close();
      else setRemoved(ok && !done);
      return;
    }
    if (type === "提交") {
      if (s.doc?.entry === e && (await s.flush(v))) {
        close();
        await s.poll();
      } else if (s.conflict) close();
      else setMsg(s.error || tr("文件已更改", "File changed"));
      return;
    }
    if (type !== "移动" && v.includes("/")) {
      setMsg(tr("名称不能有斜杠", "Names cannot contain a slash"));
      return;
    }
    const ok = await s.run(async () => {
      if (type === "删除") await s.mutate(e);
      else if (type === "移动") await s.mutate(e, join(target, name(e!.path)));
      else if (type === "重命名") await s.mutate(e, join(parent(e!.path), v));
      else if (type === "另存副本") await s.resolve(join(dir, v));
      else
        await s.mutate(
          undefined,
          join(dir, v),
          new Uint8Array(),
          type === "新建文件夹",
        );
    });
    if (ok) close();
  }
  const initial =
    type === "提交"
      ? tr("更新 ", "Update ") + e!.path
      : e
        ? name(e.path)
        : type === "新建文件"
          ? dialog.blank
            ? ""
            : t("未命名.md")
          : type === "新建文件夹"
            ? t("新建文件夹")
            : type === "另存副本"
              ? tr("副本-", "Copy-") + name(s.doc!.entry.path)
              : "";
  return (
    <div
      className="shade"
      onMouseDown={(ev) => {
        if (ev.target === ev.currentTarget && !s.busy) close();
      }}
    >
      <form
        role="dialog"
        aria-label={t(type)}
        onSubmit={(ev) => {
          ev.preventDefault();
          void submit(new FormData(ev.currentTarget));
        }}
      >
        <h2>{t(type)}</h2>
        {reload ? (
          <>
            <p>
              <strong>{e!.path}</strong>
              <br />
              {s.snap.repo} · {s.snap.branch}
            </p>
            <p role="status">
              {removed
                ? tr(
                    "远端已删除这个文件。放弃本地草稿将关闭文件，取消后可另存副本。",
                    "The remote file was deleted. Discarding the draft will close the file. Cancel to save a copy.",
                  )
                : tr(
                    "载入成功后将放弃本地修改。要保留修改，请取消并选择「另存副本」。",
                    "Loading the remote version discards local edits on success. To keep them, cancel and choose Save a copy.",
                  )}
            </p>
          </>
        ) : type === "删除" ? (
          <p>
            {tr(
              "删除「" +
                e!.path +
                "」" +
                (e!.type === "tree" ? "及其所有内容" : "") +
                "？",
              "Delete “" +
                e!.path +
                "”" +
                (e!.type === "tree" ? " and all its contents" : "") +
                "?",
            )}
          </p>
        ) : type === "移动" ? (
          <div className="destinations">
            {[
              "",
              ...s.snap.items
                .filter(
                  (i) =>
                    i.type === "tree" &&
                    i.path !== e?.path &&
                    !i.path.startsWith(e?.path + "/"),
                )
                .map((i) => i.path),
            ].map((p) => (
              <button
                type="button"
                key={p}
                aria-pressed={p === target}
                onClick={() => move(p)}
              >
                <Folder />
                <span>{p || t("根目录")}</span>
                {target === p && <Check />}
              </button>
            ))}
          </div>
        ) : (
          <label>
            {type === "提交"
              ? tr("提交说明", "Commit message")
              : (dir || parent(e?.path || "") || t("根目录")) + " /"}
            <input ref={field} name="value" defaultValue={initial} required />
          </label>
        )}
        {(msg || s.error) && (
          <p role="alert" className="warning">
            {t(s.error || msg)}
          </p>
        )}
        <div className="buttons">
          <button
            autoFocus={reload}
            type="button"
            onClick={close}
            disabled={s.busy}
          >
            {t("取消")}
          </button>
          <button
            disabled={s.busy || (type === "移动" && target === parent(e!.path))}
            className={type === "删除" || reload ? "danger" : "primary"}
          >
            {reload
              ? s.busy
                ? tr("正在载入…", "Loading…")
                : removed
                  ? tr("放弃草稿", "Discard draft")
                  : tr("确认载入", "Load remote")
              : t(s.busy ? "处理中…" : type === "删除" ? "删除" : "确定")}
          </button>
        </div>
      </form>
    </div>
  );
}
function RenameField({
  path,
  cancel,
  commit,
}: {
  path: string;
  cancel: () => void;
  commit: (path: string) => Promise<void>;
}) {
  const field = useRef<HTMLInputElement>(null);
  const original = name(path);
  const [value, edit] = useState(original);
  const [error, report] = useState("");
  useEffect(() => {
    const input = field.current!;
    input.focus();
    const dot = original.lastIndexOf(".");
    input.setSelectionRange(0, dot > 0 ? dot : original.length);
  }, [original]);
  function submit() {
    const next = value.trim();
    if (next === original) return cancel();
    const target = join(parent(path), next);
    const message =
      !next ||
      next.includes("/") ||
      [".", "..", ".git"].includes(next.toLowerCase())
        ? t("文件名无效")
        : next === ".gitkeep"
          ? t("此名称用于保留空文件夹")
          : s.find(target)
            ? t("已有同名项目")
            : "";
    if (message) {
      field.current?.focus();
      report(message);
      return;
    }
    void commit(target);
  }
  return (
    <div
      className="renameField"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) cancel();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" && e.key !== "Enter") return;
        e.stopPropagation();
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        if (e.key === "Escape") cancel();
        else submit();
      }}
    >
      <input
        ref={field}
        aria-label={t("重命名")}
        value={value}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        autoComplete="off"
        aria-invalid={!!error}
        aria-describedby={error ? "renameError" : undefined}
        onChange={(e) => {
          edit(e.target.value);
          report("");
        }}
      />
      <button
        title={t("确定")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={submit}
      >
        <Check />
      </button>
      {error && (
        <span role="alert" id="renameError">
          {error}
        </span>
      )}
    </div>
  );
}

function App() {
  useSyncExternalStore(s.subscribe, () => s.version);
  useAppearance();
  const [welcome, setWelcome] = useState(!localStorage.getItem("onboarded"));
  const [refreshing, refresh] = useState(false);
  const latest = useRelease();
  const [rail, panel] = useState<"ai" | "history">(),
    [renaming, rename] = useState(false);
  useEffect(() => {
    const ai = () => {
      if (prefs.aiEnabled) panel("ai");
    };
    window.addEventListener("harbor-ai", ai);
    return () => window.removeEventListener("harbor-ai", ai);
  }, []);
  useEffect(() => {
    rename(false);
    if (rail === "history") panel(undefined);
  }, [s.doc?.entry.path]);
  const [dialog, setDialog] = useState<Dialog>();
  const [menu, setMenu] = useState<Menu>();
  const [q, search] = useState("");
  const [side, toggle] = useState(localStorage.getItem("sidebar") !== "closed");
  const [width, resize] = useState(Number(localStorage.getItem("side")) || 268);
  const input = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const target = useRef("");
  const doc = s.doc,
    p = doc?.entry.path || "";
  useEffect(() => {
    localStorage.setItem("sidebar", side ? "open" : "closed");
  }, [side]);
  const items = useMemo(() => {
    const dict = new Map<string, Entry[]>();
    for (const e of s.snap.items) {
      if (name(e.path) === ".gitkeep") continue;
      const dir = parent(e.path);
      if (!dict.has(dir)) dict.set(dir, []);
      dict.get(dir)!.push(e);
    }
    for (const arr of dict.values())
      arr.sort(
        (a, b) =>
          Number(b.type === "tree") - Number(a.type === "tree") ||
          a.path.localeCompare(b.path, "zh", { numeric: true }),
      );
    return dict;
  }, [s.snap.items]);
  const open = async (d: Dialog) => {
    setMenu(undefined);
    if (
      s.remote &&
      s.grant.readonly &&
      !["设置", "连接 GitHub", "载入远端"].includes(d.type)
    ) {
      s.error = "仓库已设为只读";
      s.emit();
      return;
    }
    if (s.busy) return;
    if (
      !["另存副本", "设置", "载入远端"].includes(d.type) &&
      !(await s.leave())
    )
      return;
    s.error = "";
    setDialog(d);
  };
  const close = () => {
    setDialog(undefined);
    s.error = "";
    s.emit();
  };
  const reloadRemote = () => open({ type: "载入远端", e: s.doc?.entry });
  const sync = async () => {
    if (s.conflict) return reloadRemote();
    if (refreshing) return;
    if (s.remote && s.grant.readonly) {
      refresh(true);
      try {
        await s.poll();
      } finally {
        refresh(false);
      }
      return;
    }
    if (s.remote && s.doc?.dirty && !s.auto) {
      setDialog({ type: "提交", e: s.doc.entry });
      return;
    }
    refresh(true);
    try {
      if (await s.flush()) {
        s.error = "";
        await s.poll();
      }
    } finally {
      refresh(false);
    }
  };
  const connect = () => open({ type: "连接 GitHub" });
  const go = (direction: number) => {
    const i = s.index + direction,
      e = s.find(s.history[i]);
    if (e) void s.navigate(e, i);
  };
  const upload = async (files: File[], dir: string) => {
    if (!files.length || !(await s.leave())) return;
    await s.run(async () => {
      for (const f of files) {
        if (f.size > 50e6) throw Error("文件大于 50 MB");
        await s.mutate(
          undefined,
          join(dir, f.name),
          new Uint8Array(await f.arrayBuffer()),
        );
      }
    });
  };
  const choose = (dir: string) => {
    target.current = dir;
    picker.current?.click();
    setMenu(undefined);
  };
  const show = (ev: React.MouseEvent, e?: Entry, repo = false) => {
    ev.preventDefault();
    ev.stopPropagation();
    setMenu({
      x: Math.min(innerWidth - 222, ev.clientX),
      y: Math.min(innerHeight - (repo ? 150 : 280), ev.clientY + 6),
      e,
      repo,
    });
  };
  useEffect(() => {
    const action = (event: Event) => {
      if (s.busy || welcome || dialog) return;
      const code = (event as CustomEvent<Action>).detail;
      setMenu(undefined);
      if (code === "settings") void open({ type: "设置" });
      if (code === "connect") void connect();
      if (code === "new" || code === "file" || code === "folder")
        void open({
          type: code === "folder" ? "新建文件夹" : "新建文件",
          dir: s.dir,
          blank: code === "file",
        });
      if (code === "upload") choose(s.dir);
      if (code === "export" && s.doc)
        void s.action("export").catch((e) => {
          s.error = String(e);
          s.emit();
        });
      if (code === "save") void sync();
      if (code === "sidebar") toggle(!side);
      if (code === "search") {
        toggle(true);
        requestAnimationFrame(() => input.current?.focus());
      }
      if (code === "bigger" || code === "smaller") {
        const sizes = [14, 15, 16, 18];
        update({
          size: sizes[
            Math.min(
              3,
              Math.max(
                0,
                sizes.indexOf(prefs.size) + (code === "bigger" ? 1 : -1),
              ),
            )
          ],
        });
      }
      window.dispatchEvent(new CustomEvent("harbor-editor", { detail: code }));
    };
    window.addEventListener("harbor-action", action);
    const keys = (ev: KeyboardEvent) => {
      if (welcome) return;

      if (ev.key === "Escape") {
        if (dialog && !s.busy) close();
        else if (menu) setMenu(undefined);
        else search("");
        return;
      }
      if (dialog || s.busy || ev.defaultPrevented) return;
      const cmd = ev.metaKey || ev.ctrlKey,
        k = ev.key.toLowerCase();
      if (cmd && k === ",") {
        ev.preventDefault();
        void open({ type: "设置" });
        return;
      }
      if (cmd && ["s", "n", "b", "p", "o", "r"].includes(k)) {
        ev.preventDefault();
        if (k === "s") void sync();
        if (k === "n")
          void open({
            type: ev.shiftKey ? "新建文件夹" : "新建文件",
            dir: s.dir,
          });
        if (k === "b" && (ev.shiftKey || !markdown(p))) toggle(!side);
        if (k === "o") choose(s.dir);
        if (k === "p") {
          toggle(true);
          requestAnimationFrame(() => input.current?.focus());
        }
        if (k === "r") void sync();
      }
      if (
        mac &&
        ev.code === "Space" &&
        !cmd &&
        s.doc &&
        !(ev.target as HTMLElement).closest(
          "input,button,textarea,[contenteditable]",
        )
      ) {
        ev.preventDefault();
        void s.action("preview").catch((e) => {
          s.error = String(e);
          s.emit();
        });
      }
    };
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("keydown", keys);
      window.removeEventListener("harbor-action", action);
    };
  });
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden && s.grant.pull) void s.poll();
    };
    const id = setInterval(refresh, prefs.interval * 1000);
    let renewing = false;
    const renew = async () => {
      if (!isTauri() || renewing || !s.accounts.length) return;
      renewing = true;
      try {
        await s.api("renew");
      } catch (e) {
        if (!s.error && s.accounts.length) {
          s.error = String(e);
          s.emit();
        }
      } finally {
        renewing = false;
      }
    };
    const timer = setInterval(renew, 60000);
    window.addEventListener("online", renew);
    window.addEventListener("focus", renew);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    const stop = isTauri()
      ? getCurrentWindow().onCloseRequested(async (ev) => {
          if (s.busy || s.doc?.dirty || s.syncing) {
            ev.preventDefault();
            if (!s.busy && (await s.leave()))
              await getCurrentWindow().destroy();
          }
        })
      : null;
    return () => {
      clearInterval(id);
      clearInterval(timer);
      window.removeEventListener("online", renew);
      window.removeEventListener("focus", renew);
      stop?.then((f) => f());
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [prefs.interval]);
  function rows(dir: string, depth: number): React.ReactNode {
    const list = q
      ? s.snap.items
          .filter(
            (e) =>
              e.path.toLowerCase().includes(q.toLowerCase()) &&
              name(e.path) !== ".gitkeep",
          )
          .slice(0, 400)
      : items.get(dir) || [];
    return list.map((e) => {
      const folder = e.type === "tree",
        expanded = s.expanded.has(e.path),
        Icon = folder ? Folder : icon(e.path);
      return (
        <div key={e.path}>
          <button
            className={
              "row " +
              (p === e.path ? "selected " : "") +
              (folder && s.dir === e.path ? "current" : "")
            }
            title={e.path}
            style={{ paddingLeft: 9 + depth * 22 + (folder ? 0 : 23) }}
            onClick={() => {
              if (folder) {
                if (q) search("");
                s.dir = e.path;
                expanded && !q
                  ? s.expanded.delete(e.path)
                  : s.expanded.add(e.path);
                for (let d = parent(e.path); d; d = parent(d))
                  s.expanded.add(d);
                s.emit();
              } else void s.navigate(e);
            }}
            onContextMenu={(ev) => show(ev, e)}
          >
            {folder &&
              (expanded ? (
                <ChevronDown size={16} />
              ) : (
                <ChevronRight size={16} />
              ))}
            <Icon />
            <span>{q ? e.path : name(e.path)}</span>
            {s.drafts.includes(e.path) && <b title={t("本地草稿") + ""}>·</b>}
          </button>
          {folder && expanded && !q && rows(e.path, depth + 1)}
        </div>
      );
    });
  }
  const context = menu?.e,
    dir =
      context?.type === "tree"
        ? context.path
        : context
          ? parent(context.path)
          : s.dir;
  const switchable =
    doc?.text !== undefined &&
    ((markdown(p) &&
      !["merged", "rich"].includes(prefs.mode) &&
      !s.grant.readonly) ||
      ["csv", "tsv"].includes(ext(p)));
  const sidebarButton = (
    <button
      title={t("侧边栏") + shortcut(" ⇧⌘B")}
      onClick={() => toggle(!side)}
    >
      <PanelLeft />
    </button>
  );
  if (welcome)
    return (
      <Welcome
        done={() => {
          localStorage.setItem("onboarded", "1");
          setWelcome(false);
        }}
      />
    );
  return (
    <div
      className={
        "app " + (prefs.compact ? "compact " : "") + (side ? "" : "collapsed")
      }
      style={
        {
          "--leading": prefs.lineHeight,
          "--body": prefs.size + "px",
          "--ui": (prefs.size === 18 ? 15 : prefs.size < 16 ? 13 : 14) + "px",
        } as React.CSSProperties
      }
      onMouseDown={() => setMenu(undefined)}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        if (e.defaultPrevented) return;
        e.preventDefault();
        if (!dialog) void upload(Array.from(e.dataTransfer.files), s.dir);
      }}
    >
      <input
        hidden
        type="file"
        multiple
        ref={picker}
        onChange={(ev) => {
          void upload(Array.from(ev.target.files || []), target.current);
          ev.target.value = "";
        }}
      />
      <aside
        style={{ width, marginLeft: side ? 0 : "max(-42vw, -" + width + "px)" }}
        inert={!side || !!dialog}
        aria-hidden={!side}
      >
        <div className="chrome" data-tauri-drag-region>
          {sidebarButton}
        </div>
        <button
          className="repo"
          onClick={(ev) => (s.remote ? show(ev, undefined, true) : connect())}
          title={t(s.remote || s.account ? "切换仓库" : "连接 GitHub")}
        >
          {s.activeLogin ? <Avatar login={s.activeLogin} /> : <GithubMark />}
          <span>
            {s.remote
              ? s.snap.repo.replace("/", " / ")
              : s.account
                ? s.account + " / " + tr("选择仓库", "Choose repository")
                : t("连接 GitHub")}
          </span>
          <ChevronDown />
        </button>
        <div className="search">
          <Search />
          <input
            ref={input}
            aria-label={t("搜索文件…")}
            placeholder={t("搜索文件…") + ""}
            value={q}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                const item = s.snap.items.find(
                  (i) =>
                    i.type === "blob" &&
                    i.path.toLowerCase().includes(q.toLowerCase()),
                );
                if (item) void s.navigate(item);
              }
            }}
          />
          {q && (
            <button
              title={tr("清空搜索", "Clear search")}
              onClick={() => {
                search("");
                input.current?.focus();
              }}
            >
              <X />
            </button>
          )}
        </div>
        <div className="actions">
          <button
            title={t("返回根目录") + ""}
            onClick={() => {
              search("");
              s.dir = "";
              s.emit();
            }}
          >
            {t("文件")}
          </button>
          <i />
          <button
            title={t("上传") + shortcut(" ⌘O")}
            onClick={() => choose(s.dir)}
          >
            <Upload />
          </button>
          <button
            title={t("新建文件") + shortcut(" ⌘N")}
            onClick={() => open({ type: "新建文件", dir: s.dir })}
          >
            <Plus />
          </button>
          <button
            title={t("新建文件夹") + shortcut(" ⇧⌘N")}
            onClick={() => open({ type: "新建文件夹", dir: s.dir })}
          >
            <FolderPlus />
          </button>
        </div>
        <nav onContextMenu={(ev) => show(ev)}>
          {rows("", 0)}
          {q &&
            !s.snap.items.some((i) =>
              i.path.toLowerCase().includes(q.toLowerCase()),
            ) && <p>{t("没有找到文件")}</p>}
        </nav>
        <footer>
          <button
            title={t("设置") + shortcut(" ⌘,")}
            onClick={() => open({ type: "设置" })}
          >
            <Settings />
            {latest && <small>{latest}</small>}
          </button>
          {s.remote && (
            <button onClick={connect}>
              <GitBranch />
              <span>{s.snap.branch}</span>
              <ChevronDown size={16} />
            </button>
          )}
          <i />
          <button onClick={sync} title={t("立即同步") + shortcut(" ⌘S")}>
            {refreshing || s.syncing || s.busy ? (
              <span className="spin wheel" />
            ) : s.error || s.conflict ? (
              <CloudOff />
            ) : s.remote ? (
              <Cloud />
            ) : (
              <Check />
            )}
            {t(
              s.conflict
                ? "有冲突"
                : s.remote && s.grant.readonly
                  ? "只读"
                  : s.syncing
                    ? "同步中"
                    : s.error
                      ? "重试"
                      : doc?.dirty
                        ? s.auto
                          ? "待保存"
                          : "提交"
                        : s.remote
                          ? s.auto && s.grant.pull
                            ? "已同步"
                            : "同步"
                          : "已保存",
            )}
          </button>
        </footer>
        <div
          className="drag"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              const n = Math.max(
                238,
                Math.min(e.clientX, innerWidth - 520, 480),
              );
              resize(n);
              localStorage.setItem("side", "" + n);
            }
          }}
        />
      </aside>
      <main inert={!!dialog || s.busy}>
        <header data-tauri-drag-region className={!side ? "wide" : ""}>
          {!side && sidebarButton}
          <button
            disabled={!s.find(s.history[s.index - 1])}
            onClick={() => go(-1)}
            title={t("后退") + ""}
          >
            <ArrowLeft />
          </button>
          <button
            disabled={!s.find(s.history[s.index + 1])}
            onClick={() => go(1)}
            title={t("前进") + ""}
          >
            <ArrowRight />
          </button>
          <div
            className="crumbs"
            data-tauri-drag-region
            title={renaming ? undefined : p}
          >
            {doc && (
              <>
                {parent(p) && (
                  <span className="folderPath">
                    {parent(p).split("/").join(" / ")} /{" "}
                  </span>
                )}
                {renaming ? (
                  <RenameField
                    path={p}
                    cancel={() => rename(false)}
                    commit={async (path) => {
                      rename(false);
                      if ((await s.leave()) && s.doc === doc)
                        await s.run(() => s.mutate(doc.entry, path));
                    }}
                  />
                ) : (
                  <button
                    disabled={s.grant.readonly}
                    aria-label={t("重命名")}
                    title={t("重命名")}
                    onClick={() => rename(true)}
                  >
                    {name(p)}
                  </button>
                )}
              </>
            )}
          </div>
          {s.remote && doc?.text !== undefined && (
            <button
              title={tr("版本历史", "File history")}
              onClick={() => panel(rail === "history" ? undefined : "history")}
            >
              <HistoryIcon />
            </button>
          )}
          {prefs.aiEnabled && (
            <button
              title="AI"
              onClick={() => panel(rail === "ai" ? undefined : "ai")}
            >
              <Sparkles />
            </button>
          )}
          {switchable && (
            <div className="modes">
              {["编辑", "预览"].map((v, i) => (
                <button
                  disabled={
                    i === 0 && s.remote && s.grant.readonly && markdown(p)
                  }
                  key={i}
                  className={Number(s.preview) === i ? "on" : ""}
                  onClick={() => {
                    s.preview = !!i;
                    s.emit();
                  }}
                >
                  {t(v)}
                </button>
              ))}
            </div>
          )}
          <button
            title={t("更多操作") + ""}
            onClick={(ev) => show(ev, doc?.entry)}
          >
            <Ellipsis size={23} />
          </button>
        </header>
        {s.error && !dialog && (
          <div className="bar">
            {t(s.error)}
            <i />
            <button
              onClick={() => {
                s.error = "";
                s.emit();
              }}
            >
              <X />
            </button>
          </div>
        )}
        {s.conflict && (
          <div className="bar">
            {t("远端文件有改动")}
            <i />
            {!s.grant.readonly && (
              <button
                onClick={() => open({ type: "另存副本", dir: parent(p) })}
              >
                {t("另存副本")}
              </button>
            )}
            <button onClick={reloadRemote}>{t("载入远端")}</button>
          </div>
        )}
        {doc ? (
          <Document
            key={JSON.stringify([p, s.reloadId])}
            doc={doc}
            hidden={!!dialog || !!menu}
          />
        ) : (
          <div className="empty">
            {s.loading ? (
              t("正在打开…")
            ) : (
              <div className="start">
                {s.account && !s.remote ? <GitBranch /> : <FileText />}
                <h2>
                  {s.account && !s.remote
                    ? tr("打开一个仓库", "Open a repository")
                    : s.snap.items.length
                      ? t("选择文件")
                      : tr("还没有文件", "No files yet")}
                </h2>
                {s.account && !s.remote && (
                  <button onClick={connect}>
                    <GitBranch />
                    {tr("选择仓库", "Choose repository")}
                  </button>
                )}
                {!s.grant.readonly && (
                  <>
                    <button
                      onClick={() => open({ type: "新建文件", dir: s.dir })}
                    >
                      <Plus />
                      {t("新建文件")}
                      <kbd>{shortcut("⌘N")}</kbd>
                    </button>
                    <button onClick={() => choose(s.dir)}>
                      <Upload />
                      {t("上传")}
                      <kbd>{shortcut("⌘O")}</kbd>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
        {(s.busy || s.loading) && <div className="loading" />}
      </main>
      {rail === "ai" && prefs.aiEnabled && (
        <Assistant
          key={JSON.stringify([
            s.snap.login,
            s.snap.repo,
            s.snap.branch,
            prefs.aiUrl,
            prefs.aiPolicy,
            prefs.aiModel,
          ])}
          close={() => panel(undefined)}
        />
      )}
      {rail === "history" && doc && s.remote && (
        <History key={p} doc={doc} close={() => panel(undefined)} />
      )}
      {menu && (
        <div
          className="menu"
          onMouseDown={(e) => e.stopPropagation()}
          style={{ left: menu.x, top: menu.y }}
          onClick={() => setMenu(undefined)}
        >
          {menu.repo ? (
            <>
              <button onClick={connect}>{t("切换仓库或分支")}</button>
              <button
                onClick={async () => {
                  if (await s.leave()) await s.run(() => s.connect("", ""));
                }}
              >
                {t("断开连接")}
              </button>
              {s.accounts.includes(s.activeLogin) && (
                <button onClick={() => void signOut(s.activeLogin)}>
                  {tr("退出登录", "Sign out")}
                </button>
              )}
            </>
          ) : (
            <>
              {(!context || context.type === "tree") && (
                <>
                  <button onClick={() => open({ type: "新建文件", dir })}>
                    {t("新建文件")}
                  </button>
                  <button onClick={() => open({ type: "新建文件夹", dir })}>
                    {t("新建文件夹")}
                  </button>
                  <button onClick={() => choose(dir)}>{t("上传文件…")}</button>
                </>
              )}
              {context && (
                <>
                  {context.type === "blob" &&
                    (mac ? ["preview", "export"] : ["export"]).map((a) => (
                      <button
                        key={a}
                        onClick={async () => {
                          if (p !== context.path) await s.navigate(context);
                          if (s.doc?.entry.path === context.path)
                            void s.action(a).catch((e) => {
                              s.error = String(e);
                              s.emit();
                            });
                        }}
                      >
                        {t(a === "export" ? "导出…" : "快速查看")}
                      </button>
                    ))}
                  <button
                    onClick={() => navigator.clipboard.writeText(context.path)}
                  >
                    {t("复制路径")}
                  </button>
                  <button onClick={() => open({ type: "重命名", e: context })}>
                    {t("重命名")}
                  </button>
                  <button onClick={() => open({ type: "移动", e: context })}>
                    {t("移动…")}
                  </button>
                  <hr />
                  <button
                    className="red"
                    onClick={() => open({ type: "删除", e: context })}
                  >
                    {t("删除")}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      )}
      {dialog && <Form dialog={dialog} close={close} />}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
void s.init();
