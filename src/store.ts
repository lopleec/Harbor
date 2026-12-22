import { invoke, isTauri } from "@tauri-apps/api/core";
import { grant, prefs } from "./settings";
import { get, set, del, keys } from "idb-keyval";

export type Entry = {
  path: string;
  type: string;
  sha: string;
  mode: string;
  size?: number;
};
export type Doc = {
  entry: Entry;
  bytes: Uint8Array;
  text?: string;
  bom: boolean;
  dirty: boolean;
  rev: number;
};
type Snap = {
  login?: string;
  repo: string;
  branch: string;
  head: string;
  items: Entry[];
};
type Draft = { sha: string; text: string };
export const name = (path: string) => path.split("/").pop()!;
export const parent = (path: string) => path.split("/").slice(0, -1).join("/");
export const ext = (path: string) => name(path).split(".").pop()!.toLowerCase();
export const join = (dir: string, file: string) =>
  dir ? dir + "/" + file : file;
export const encode = (s: string) => new TextEncoder().encode(s);
export const from64 = (s: string) =>
  Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export function base64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 32768)
    s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}
export const markdown = (p: string) =>
  ["md", "markdown", "mdown", "mkd"].includes(ext(p));
export function docBytes(d: Doc) {
  return d.text === undefined
    ? d.bytes
    : encode((d.bom ? "\ufeff" : "") + d.text);
}
export function decode(bytes: Uint8Array, path = "") {
  if (
    /\.(pdf|docx?|pptx?|xlsx?|mp[34]|m4[av]|mov|webm|flac|wav|ogg)$/i.test(
      path,
    ) ||
    (bytes.length > 5_000_000 && !markdown(path)) ||
    bytes
      .subarray(0, 8192)
      .some((b) => b === 0 || b < 8 || b === 11 || (b > 13 && b < 27))
  )
    return;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return;
  }
}
type Local = Map<string, Uint8Array>;
const localKey = "workspace.v3";
function localTree(files: Local) {
  const dirs = new Set<string>(),
    items: Entry[] = [];
  for (const [path, b] of files) {
    for (let d = parent(path); d; d = parent(d)) dirs.add(d);
    items.push({
      path,
      type: "blob",
      mode: "100644",
      sha: path,
      size: b.length,
    });
  }
  dirs.forEach((path) =>
    items.push({ path, type: "tree", mode: "040000", sha: path }),
  );
  return items;
}
const blank = (): Snap => ({ repo: "", branch: "", head: "", items: [] });
export class Store {
  snap = blank();
  local: Local = new Map();
  doc?: Doc;
  busy = false;
  syncing = false;
  error = "";
  conflict = false;
  reloadId = 0;
  loading = true;
  expanded = new Set<string>();
  dir = "";
  history: string[] = [];
  index = -1;
  preview = true;
  version = 0;
  listeners = new Set<() => void>();
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  emit = () => {
    this.version++;
    this.listeners.forEach((f) => f());
  };
  find = (p: string) => this.snap.items.find((e) => e.path === p);
  timer = 0;
  pending?: Promise<boolean>;
  checking = false;
  drafts: string[] = [];
  get grant() {
    return grant(this.snap.repo, this.snap.branch);
  }
  get auto() {
    return !this.remote || (!this.grant.readonly && this.grant.push);
  }
  async countDrafts() {
    const prefix =
      JSON.stringify([this.snap.repo || "local:v3", this.snap.branch]).slice(
        0,
        -1,
      ) + ",";
    this.drafts = (await keys())
      .filter((k): k is string => typeof k === "string" && k.startsWith(prefix))
      .map((k) => JSON.parse(k)[2]);
    this.emit();
  }
  async leave() {
    if (this.busy) return false;
    if (this.pending) await this.pending;
    if (this.doc?.dirty && !this.auto && !this.conflict) {
      await this.countDrafts();
      return true;
    }
    return this.flush();
  }
  get remote() {
    return !!this.snap.repo;
  }
  get key() {
    return JSON.stringify([
      this.snap.repo || "local:v3",
      this.snap.branch,
      this.doc?.entry.path,
    ]);
  }
  async api(op: string, params: object = {}): Promise<any> {
    if (!isTauri()) throw Error("请在 Harbor 桌面应用中连接 GitHub");
    const result = await invoke<any>("git", {
      input: { op, repo: this.snap.repo, branch: this.snap.branch, ...params },
    });
    if (op === "poll" && result.items) result.login = this.snap.login;
    return result;
  }
  accounts: string[] = JSON.parse(
    localStorage.getItem("github.accounts") || "[]",
  );
  saved = new Set(this.accounts);
  account = this.accounts[0] || "";
  avatars = new Map<string, string>();
  get activeLogin() {
    return this.snap.login || this.account;
  }
  private updateAvatar(login: string, avatar?: string) {
    if (avatar && /^https:\/\/avatars\.githubusercontent\.com\//.test(avatar))
      this.avatars.set(login, avatar);
  }
  selectAccount(login: string) {
    this.account = login;
    this.accounts = [login, ...this.accounts.filter((a) => a !== login)];
    localStorage.setItem(
      "github.accounts",
      JSON.stringify(this.accounts.filter((a) => this.saved.has(a))),
    );
  }
  async login(token: string, remember: boolean) {
    this.signedIn(await this.api("login", { token, remember }), remember);
  }
  device = false;
  signedIn(
    {
      login,
      avatar,
      device,
    }: { login: string; avatar?: string; device?: boolean },
    remember: boolean,
  ) {
    this.error = "";
    this.device = !!device;
    this.updateAvatar(login, avatar);
    if (remember) this.saved.add(login);
    this.selectAccount(login);
    this.emit();
  }
  async signOut(login: string) {
    this.clearCache();
    if (this.busy) return false;
    if (this.snap.login === login) {
      clearTimeout(this.timer);
      if (this.pending) await this.pending;
    }
    return this.run(async () => {
      if (this.snap.login === login && this.doc?.dirty) {
        const draft = await get<Draft>(this.key);
        await set(this.key, {
          text: this.doc.text,
          sha: draft?.sha ?? this.doc.entry.sha,
        });
      }
      await this.forget(login);
    });
  }
  async forget(login: string) {
    await this.api("forget", { login, saved: this.saved.has(login) });
    if (this.snap.login === login) await this.connect("", "");
    this.accounts = this.accounts.filter((a) => a !== login);
    this.saved.delete(login);
    this.avatars.delete(login);
    this.account = this.accounts[0] || "";
    localStorage.setItem(
      "github.accounts",
      JSON.stringify(this.accounts.filter((a) => this.saved.has(a))),
    );
    const last = JSON.parse(localStorage.getItem("last") || "[]");
    if (last[2] === login) {
      localStorage.removeItem("last");
      localStorage.removeItem("resume");
    }
  }
  async init() {
    await this.run(async () => {
      this.local = (await get<Local>(localKey)) ?? new Map();
      this.snap.items = localTree(this.local);
      await this.countDrafts();
      if (prefs.reopen) {
        const last = JSON.parse(localStorage.getItem("last") || "null");
        if (last && localStorage.getItem("resume") === "yes") {
          await this.connect(last[0], last[1], last[2] || "");
          return;
        }
      }
      const item = this.snap.items.find(
        (e) => e.type === "blob" && name(e.path) !== ".gitkeep",
      );
      if (item) await this.load(item);
    });
    this.loading = false;
    this.emit();
  }
  async run(fn: () => Promise<void>) {
    if (this.busy) return false;
    this.busy = true;
    this.error = "";
    this.emit();
    try {
      await fn();
      return true;
    } catch (e) {
      this.error = String(e).includes("CONFLICT")
        ? "远端目录已变化，请刷新后重试"
        : String(e).replace(/^Error: /, "");
      return false;
    } finally {
      this.busy = false;
      this.emit();
    }
  }
  async connect(repo: string, branch: string, login = this.account) {
    const snap = repo
      ? await this.api("connect", { repo, branch, login })
      : { ...blank(), items: localTree(this.local) };
    if (!repo && this.remote) await this.api("disconnect");
    this.snap = snap;
    this.doc = undefined;
    this.history = [];
    this.index = -1;
    this.dir = "";
    this.expanded.clear();
    this.conflict = false;
    await this.countDrafts();
    if (repo) {
      this.updateAvatar(snap.login, snap.avatar);
      if (login) this.selectAccount(login);
      else this.account = snap.login;
      localStorage.setItem(
        "last",
        JSON.stringify([snap.repo, snap.branch, login]),
      );
    }
    localStorage.setItem(
      "resume",
      repo && (!login || this.saved.has(login)) ? "yes" : "no",
    );
    if (!repo) {
      const first = snap.items.find(
        (e: Entry) => e.type === "blob" && name(e.path) !== ".gitkeep",
      );
      if (first) await this.load(first);
    }
    if (repo && prefs.cache && prefs.preload) {
      const entries: Entry[] = snap.items
        .filter(
          (e: Entry) =>
            e.type === "blob" &&
            (e.size ?? Infinity) < 256000 &&
            /\.(md|txt|json|mdx)$/i.test(e.path),
        )
        .slice(0, 5);
      const epoch = this.epoch;
      window.setTimeout(async () => {
        for (const e of entries) {
          if (
            this.snap !== snap ||
            !prefs.cache ||
            !prefs.preload ||
            epoch !== this.epoch
          )
            return;
          await this.read(e).catch(() => {});
        }
      }, 400);
    }
  }
  cache = new Map<string, Uint8Array>();
  inflight = new Map<string, Promise<Uint8Array>>();
  epoch = 0;
  clearCache() {
    this.epoch++;
    this.cache.clear();
    this.inflight.clear();
  }
  cacheKey(e: Entry) {
    return JSON.stringify([
      this.snap.login,
      this.snap.repo,
      this.snap.branch,
      e.sha,
    ]);
  }
  async read(e: Entry): Promise<Uint8Array> {
    if (
      !this.remote ||
      !prefs.cache ||
      e.mode === "120000" ||
      e.type !== "blob"
    )
      return this.fetchBlob(e);
    const key = this.cacheKey(e),
      epoch = this.epoch;
    const hit = this.cache.get(key);
    if (hit) {
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }
    const pending = this.inflight.get(key);
    if (pending) return pending;
    const task = this.fetchBlob(e)
      .then((bytes) => {
        if (epoch === this.epoch && prefs.cache && bytes.length <= 8e6) {
          this.cache.set(key, bytes);
          let size = Array.from(this.cache.values()).reduce(
            (n, b) => n + b.length,
            0,
          );
          for (const [k, b] of this.cache) {
            if (size <= 48e6 && this.cache.size <= 128) break;
            this.cache.delete(k);
            size -= b.length;
          }
        }
        return bytes;
      })
      .finally(() => {
        if (epoch === this.epoch) this.inflight.delete(key);
      });
    this.inflight.set(key, task);
    return task;
  }
  async fetchBlob(e: Entry) {
    if (e.type !== "blob" || e.mode === "120000")
      throw Error("子模块和符号链接不能直接打开");
    if ((e.size ?? 0) > 50_000_000) throw Error("文件大于 50 MB");
    if (!this.remote) return this.local.get(e.path)!;
    const bytes = from64((await this.api("read", { sha: e.sha })).data);
    if (
      new TextDecoder()
        .decode(bytes.slice(0, 60))
        .startsWith("version https://git-lfs.github.com/spec/v1")
    )
      throw Error("此文件由 Git LFS 管理");
    return bytes;
  }
  async load(e?: Entry, record = true) {
    if (!e) {
      this.doc = undefined;
      return;
    }
    const bytes = await this.read(e),
      text = decode(bytes, e.path);
    const draft = await get<Draft>(
      JSON.stringify([this.snap.repo || "local:v3", this.snap.branch, e.path]),
    );
    this.doc = {
      entry: e,
      bytes,
      text,
      bom: bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191,
      dirty: false,
      rev: 0,
    };
    this.conflict = false;
    this.preview = !!text && ["csv", "tsv"].includes(ext(e.path));
    if (draft && draft.text === text) {
      await del(this.key);
      await this.countDrafts();
    }
    if (draft && draft.text !== text) {
      this.doc.text = draft.text;
      this.doc.dirty = true;
      this.preview = false;
      this.conflict = draft.sha !== e.sha;
    }
    this.dir = parent(e.path);
    for (let d = this.dir; d; d = parent(d)) this.expanded.add(d);
    if (record && this.history[this.index] !== e.path) {
      this.history.splice(++this.index, Infinity, e.path);
    }
    if (this.doc.dirty && !this.conflict) this.schedule();
  }
  async navigate(e: Entry, idx?: number) {
    if (this.doc?.entry.path === e.path || !(await this.leave())) return;
    await this.run(async () => {
      if (
        this.remote &&
        (this.cache.has(this.cacheKey(e)) ||
          this.inflight.has(this.cacheKey(e)))
      ) {
        const next = await this.api("poll", { head: this.snap.head });
        if (!next.unchanged) {
          this.snap = next;
          await this.countDrafts();
        }
      }
      await this.load(this.find(e.path), idx === undefined);
      if (idx !== undefined) this.index = idx;
    });
  }
  change(text: string) {
    const d = this.doc;
    if (!d || d.text === text) return;
    d.text = text;
    d.dirty = true;
    d.rev++;
    if (!this.drafts.includes(d.entry.path)) this.drafts.push(d.entry.path);
    set(this.key, { text, sha: d.entry.sha }).catch(() => {
      this.error = "本地草稿保存失败";
      this.emit();
    });
    this.schedule();
    this.emit();
  }
  schedule() {
    clearTimeout(this.timer);
    if (this.auto)
      this.timer = window.setTimeout(
        () => {
          if (this.auto) void this.flush();
        },
        this.remote ? prefs.delay : 450,
      );
  }
  async flush(message?: string): Promise<boolean> {
    clearTimeout(this.timer);
    if (this.pending) {
      if (!(await this.pending)) return false;
      return this.flush(message);
    }
    if (!this.doc?.dirty) return true;
    if (this.conflict || this.busy) return false;
    const d = this.doc,
      rev = d.rev,
      key = this.key,
      bytes = docBytes(d);
    this.syncing = true;
    this.error = "";
    this.emit();
    this.pending = (async () => {
      try {
        await this.write(
          d.entry,
          d.entry.path,
          bytes,
          message || "更新 " + d.entry.path,
        );
        d.entry = this.find(d.entry.path)!;
        d.bytes = bytes;
        if (rev === d.rev) {
          d.dirty = false;
          await del(key);
          await this.countDrafts();
        } else await set(key, { sha: d.entry.sha, text: d.text });
        return true;
      } catch (e) {
        if (String(e).includes("CONFLICT")) this.conflict = true;
        else this.error = String(e);
        return false;
      } finally {
        this.syncing = false;
        this.pending = undefined;
        this.emit();
      }
    })();
    return this.pending;
  }
  async write(
    old?: Entry,
    path?: string,
    bytes?: Uint8Array,
    message = "更新文件",
  ) {
    if (this.remote && this.grant.readonly)
      throw Error("仓库已设为只读，可在设置中修改");
    if (path && path !== old?.path && this.find(path))
      throw Error("已存在同名文件");
    if (bytes && bytes.length > 50_000_000) throw Error("文件大于 50 MB");
    if (this.remote) {
      const result = await this.api("write", {
        old,
        path,
        data: bytes && base64(bytes),
        message: [prefs.prefix.trim(), message].filter(Boolean).join(" "),
      });
      const snap = await this.api("poll");
      this.snap = snap;
      if (result.written !== snap.head && path && bytes) {
        const latest = this.find(path);
        if (!latest || base64(await this.read(latest)) !== base64(bytes))
          throw Error("CONFLICT");
      }
    } else {
      const next = new Map(this.local);
      if (old)
        for (const [p, b] of this.local)
          if (p === old.path || p.startsWith(old.path + "/")) {
            next.delete(p);
            if (path) next.set(path + p.slice(old.path.length), b);
          }
      if (path && bytes) next.set(path, bytes);
      await set(localKey, next);
      this.local = next;
      this.snap.items = localTree(next);
    }
  }
  async mutate(old?: Entry, path?: string, bytes?: Uint8Array, folder = false) {
    if (path) {
      if (name(path) === ".gitkeep") throw Error("此名称用于保留空文件夹");
      if (
        path
          .split("/")
          .some(
            (s) => !s.trim() || [".", "..", ".git"].includes(s.toLowerCase()),
          )
      )
        throw Error("文件名无效");
      if (old && path.startsWith(old.path + "/")) throw Error("不能移入自身");
      if (parent(path) && this.find(parent(path))?.type !== "tree")
        throw Error("目标目录不存在");
      if (this.find(path)) throw Error("已有同名项目");
    }
    if (
      old &&
      this.drafts.some((p) => p === old.path || p.startsWith(old.path + "/"))
    )
      throw Error("请先同步该文件或目录中的草稿");
    const active = this.doc?.entry.path;
    await this.write(
      old,
      folder ? path + "/.gitkeep" : path,
      bytes,
      path
        ? (old ? "移动 " + old.path + " → " : "新建 ") + path
        : "删除 " + old?.path,
    );
    if (folder) {
      this.dir = path!;
      this.expanded.add(path!);
    } else if (path && this.find(path)?.type === "blob")
      await this.load(this.find(path));
    else if (
      old &&
      active &&
      (active === old.path || active.startsWith(old.path + "/"))
    ) {
      this.dir = "";
      await this.load(
        path ? this.find(path + active.slice(old.path.length)) : undefined,
      );
    }
    if (this.dir && !this.find(this.dir)) this.dir = "";
  }
  async poll() {
    if (
      !this.remote ||
      this.checking ||
      this.busy ||
      this.syncing ||
      this.conflict
    )
      return;
    this.checking = true;
    const base = this.snap,
      d = this.doc;
    try {
      const next = await this.api("poll", { head: base.head });
      if (this.snap !== base || this.busy || this.syncing || d !== this.doc)
        return;
      if (next.unchanged) {
        if (d?.dirty && this.error && this.auto) void this.flush();
        return;
      }
      const fresh: Entry | undefined = next.items.find(
        (e: Entry) => e.path === d?.entry.path,
      );
      if (d && fresh?.sha !== d.entry.sha) {
        if (d.dirty) {
          this.conflict = true;
          return;
        }
        if (fresh) {
          const bytes = await this.read(fresh);
          if (
            this.snap !== base ||
            this.busy ||
            this.syncing ||
            d !== this.doc ||
            d.dirty
          )
            return;
          this.doc = {
            ...d,
            entry: fresh,
            bytes,
            text: decode(bytes, fresh.path),
            bom: bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191,
          };
        } else {
          this.doc = undefined;
          this.error = "远端文件已移除";
        }
      }
      this.snap = next;
      if (this.dir && !this.find(this.dir)) this.dir = "";
    } catch (e) {
      if (this.snap === base) this.error = String(e);
    } finally {
      this.checking = false;
      this.emit();
    }
  }
  async resolve(copy?: string, acceptDeletion = false) {
    const d = this.doc,
      key = this.key;
    if (!d || !this.conflict || !this.remote) throw Error("文件已更改");
    const revision = d.rev;
    const next: Snap = await this.api("poll");
    if (
      next.repo !== this.snap.repo ||
      next.branch !== this.snap.branch ||
      !Array.isArray(next.items)
    )
      throw Error("远端目录已变化，请刷新后重试");
    const entry = next.items.find((item) => item.path === d.entry.path);
    if (!copy && !entry && !acceptDeletion) return "removed";
    if (acceptDeletion && entry) throw Error("远端目录已变化，请刷新后重试");
    // Finish all remote reads and decoding before removing the only local draft.
    const bytes = !copy && entry ? await this.read(entry) : undefined;
    const remoteDoc: Doc | undefined =
      bytes && entry
        ? {
            entry,
            bytes,
            text: decode(bytes, entry.path),
            dirty: false,
            rev: 0,
            bom: bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191,
          }
        : undefined;
    if (this.doc !== d || d.rev !== revision || key !== this.key)
      throw Error("文件已更改");
    if (copy) {
      this.snap = next;
      await this.mutate(undefined, copy, docBytes(d));
    }
    await del(key);
    if (!copy) {
      this.snap = next;
      this.doc = remoteDoc;
      this.preview =
        !!remoteDoc?.text && ["csv", "tsv"].includes(ext(d.entry.path));
      if (this.dir && !this.find(this.dir)) this.dir = "";
      this.reloadId++;
    }
    this.conflict = false;
    this.drafts = this.drafts.filter((path) => path !== d.entry.path);
    return "resolved";
  }
  async action(action: string, d = this.doc!) {
    const data = docBytes(d);
    if (isTauri())
      await invoke("file_action", {
        action,
        name: name(d.entry.path),
        data: base64(data),
      });
    else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([data.slice()]));
      a.download = name(d.entry.path);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 500);
    }
  }
}
export const store = new Store();
