import "fake-indexeddb/auto";
import { strict as assert } from "node:assert";
import { test } from "node:test";
Object.assign(globalThis, {
  window: globalThis,
  localStorage: { getItem: () => null, setItem: () => {} },
});
const { Store, encode, base64, decode } = await import("../src/store");
const { prefs, saveGrant } = await import("../src/settings");

test("manual saves stay local, grants are branch-specific, conflicts protect drafts", async () => {
  const s = new Store();
  let writes = 0;
  let file = { path: "draft.md", mode: "100644", sha: "v1", type: "blob" };
  let blob = base64(encode("old"));
  const snapshot = () => ({
    repo: "a/b",
    branch: "main",
    head: file.sha,
    items: [file],
  });
  s.api = async (op: string, body: any) => {
    if (op === "read") return { data: blob };
    if (op === "write") {
      assert.equal(body.old.sha, file.sha);
      blob = body.data;
      file = { ...file, sha: "saved" + ++writes };
      return { written: file.sha };
    }
    return snapshot();
  };
  s.snap = snapshot();
  await s.load(file);
  s.change("note");
  await s.leave();
  assert.equal(writes, 0);
  await s.load(file);
  assert.equal(s.doc?.text, "note");
  assert(s.doc?.dirty);
  assert(await s.flush());
  assert.equal(writes, 1);
  const options = { push: true, pull: true };
  prefs.delay = 20;
  saveGrant("a/b", "dev", options);
  assert(!s.auto);
  saveGrant("a/b", "main", options);
  assert(s.auto);
  s.change("auto");
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(writes, 2);
  s.change("do not overwrite");
  file = { ...file, sha: "other" };
  await s.poll();
  assert(s.conflict);
  assert.equal(s.doc?.text, "do not overwrite");
  assert(!(await s.flush()));
  assert.equal(writes, 2);
  saveGrant("a/b", "main", { readonly: true });
  assert(!s.auto);
  await assert.rejects(s.write(undefined, "x.txt", encode("x")), /只读/);
  assert.equal(writes, 2);
});
test("large embedded media remains editable and arbitrary binary stays binary", () => {
  const payload = "![image](data:image/png;base64," + "A".repeat(6000000) + ")";
  assert(decode(encode(payload), "notes.md") === payload);
  assert.equal(decode(new Uint8Array([0, 255, 1]), "notes.md"), undefined);
});

test("clean workspace does not rehydrate legacy sample files", async () => {
  const { set, get } = await import("idb-keyval");
  const old = new Map([["old.md", encode("# local edit")]]);
  await set("examples2", old);
  const s = new Store();
  await s.init();
  assert.equal(s.snap.items.length, 0);
  assert.equal(s.doc, undefined);
  assert.deepEqual(await get("examples2"), old);
});

test("sign-out keeps a conflicting draft and does not submit it", async () => {
  const s = new Store();
  const { get, set } = await import("idb-keyval");
  s.account = "octo";
  s.accounts = ["octo", "second"];
  s.saved.add("octo");
  s.snap = {
    repo: "org/private",
    login: "octo",
    branch: "main",
    items: [],
    head: "v1",
  };
  const entry = { path: "test.md", sha: "base", mode: "100644", type: "blob" };
  s.doc = {
    entry,
    dirty: true,
    bytes: encode("old"),
    text: "draft",
    bom: false,
    rev: 2,
  };
  s.conflict = true;
  const key = s.key;
  await set(key, { text: "draft", sha: "original" });
  const calls: string[] = [];
  s.api = async (op: string) => {
    calls.push(op);
    return {};
  };
  assert.equal(await s.signOut("octo"), true);
  assert.deepEqual(calls, ["forget", "disconnect"]);
  assert.equal(s.account, "second");
  assert(!s.remote);
  assert.deepEqual(await get(key), { text: "draft", sha: "original" });
});

test("repositories open without a selection and cached reads validate the remote head", async () => {
  const s = new Store();
  let sha = "first",
    fetches = 0;
  const snapshot = () => ({
    repo: "sample/docs",
    branch: "main",
    head: sha,
    login: "test",
    items: [{ type: "blob", path: "README.md", mode: "100644", sha }],
  });
  s.api = async (op: string, params: any) => {
    if (op === "read") {
      fetches++;
      return { data: base64(encode(params.sha)) };
    }
    if (op === "poll" && params.head === sha) return { unchanged: true };
    return snapshot();
  };
  await s.connect("sample/docs", "main", "test");
  assert.equal(s.doc, undefined);
  const e = s.snap.items[0];
  await Promise.all([s.read(e), s.read(e)]);
  assert.equal(fetches, 1);
  sha = "second";
  await s.navigate(e);
  assert.equal((s.doc as { text: string } | undefined)?.text, "second");
  assert.equal(fetches, 2);
  s.clearCache();
  assert.equal(s.cache.size, 0);
});
