import { zipSync, strToU8 } from "fflate";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const platform of ["Win32", "Linux x86_64"]) {
    const page = await browser.newPage({ locale: "zh-CN" });
    page.setDefaultTimeout(6000);
    await page.addInitScript(
      (p) => Object.defineProperty(navigator, "platform", { value: p }),
      platform,
    );
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    await page.route("https://avatars.githubusercontent.com/**", (route) => {
      assert.equal(route.request().headers().authorization, undefined);
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="teal"/></svg>',
      });
    });
    await page.goto("http://127.0.0.1:4197/");
    await click("继续");
    await click("添加 GitHub 账号");
    assert.equal(await page.locator("input[name=repo]").count(), 0);
    await page.evaluate(() => {
      window.isTauri = true;
      window.calls = [];
      window.__TAURI_INTERNALS__ = {
        invoke: async (method, args) => {
          if (method === "open_token_page") {
            window.tokenPage = Object.keys(args ?? {});
            return;
          }
          const { input } = args;
          if (method !== "git") throw Error(method);
          const { op, repo, login, branch } = input;
          window.calls.push({ op, repo, login, branch });
          if (op === "login")
            return {
              login: "octo",
              avatar: "https://avatars.githubusercontent.com/u/42?v=4",
            };
          if (op === "repos")
            return {
              items: [
                { repo: "octo/docs", branch: "main", private: true },
                { repo: "team/work", branch: "trunk" },
              ],
            };
          if (op === "connect")
            return {
              login,
              repo,
              branch,
              items: [
                {
                  path: "README.md",
                  type: "blob",
                  mode: "100644",
                  sha: "first",
                },
              ],
              head: "new",
            };
          if (op === "read")
            return {
              data: btoa("# Test heading\n\n1. " + "Long line ".repeat(55)),
            };
          if (op === "disconnect") return {};
          throw Error(op);
        },
      };
    });
    await page.getByLabel("访问令牌").fill("fake-test-credential");
    await click("创建令牌");
    assert.deepEqual(await page.evaluate(() => window.tokenPage), []);
    assert.equal(
      await page.getByLabel("访问令牌").inputValue(),
      "fake-test-credential",
    );
    assert.deepEqual(await page.evaluate(() => window.calls), []);
    await click("登录");
    await page.locator(".repo").waitFor();
    const avatar = page.locator(".repo .accountAvatar img");
    await avatar.evaluate((img) => img.decode());
    assert.equal(
      await avatar.getAttribute("src"),
      "https://avatars.githubusercontent.com/u/42?v=4&size=64",
    );
    assert.equal(await avatar.evaluate((img) => img.clientWidth), 22);
    assert.deepEqual(await page.evaluate(() => window.calls.map((c) => c.op)), [
      "login",
    ]);
    assert.equal(
      await page.evaluate(() =>
        JSON.stringify(localStorage).includes("fake-test-credential"),
      ),
      false,
    );
    await page.locator(".repo").click();
    await page.locator(".repoResults button").first().waitFor();
    assert.equal(
      await page.locator(".profiles img").getAttribute("src"),
      await avatar.getAttribute("src"),
    );
    await page.getByPlaceholder("搜索仓库或输入 owner/repo").fill("work");
    assert.equal(await page.locator(".repoResults button").count(), 1);
    await page.getByLabel("分支", { exact: true }).fill("feature/docs");
    await page.locator(".repoResults button").click();
    await page.getByText("team / work", { exact: true }).waitFor();
    assert.equal(
      await avatar.getAttribute("src"),
      "https://avatars.githubusercontent.com/u/42?v=4&size=64",
    );
    assert.deepEqual(await page.evaluate(() => window.calls.at(-1)), {
      op: "connect",
      repo: "team/work",
      login: "octo",
      branch: "feature/docs",
    });
    await page.locator(".repo").click();
    await click("切换仓库或分支");
    await page.locator(".repoResults button").first().click();
    await page.getByText("octo / docs", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.calls.at(-1).branch), "main");
    assert.equal(await page.locator(".crumbs button").count(), 0);
    await page.evaluate(() => {
      const original = window.__TAURI_INTERNALS__.invoke;
      window.__TAURI_INTERNALS__.invoke = async (method, args) => {
        if (method === "assistant")
          return JSON.stringify({ op: "delete", path: "README.md" });
        if (method === "release")
          return { tag: "v99.0.0", file: "demo", notes: "Demo release" };
        return original(method, args);
      };
    });
    await page.locator("footer button").first().click();
    await click("关闭");
    await click("README.md");
    const heading = page.locator(".merged .block h1");
    await heading.waitFor();
    const left = (await heading.boundingBox()).x;
    const toggleReadOnly = async () => {
      await page.locator("footer button").first().click();
      await click("同步与权限");
      await page.getByRole("switch", { name: "只读，禁止写入仓库" }).click();
      await click("关闭");
    };
    await toggleReadOnly();
    const preview = page.locator(".prose h1");
    await preview.waitFor();
    assert(Math.abs((await preview.boundingBox()).x - left) < 1);
    assert.equal(await page.locator(".cm-content").count(), 0);
    await toggleReadOnly();
    await heading.waitFor();
    await page.locator("footer button").first().click();
    await click("软件更新");
    await click("检查更新");
    await page.getByText("Demo release").waitFor();
    await click("插件");
    await page
      .locator(".extras input[type=file]")
      .setInputFiles("docs/plugins/meeting.json");
    await click("启用");
    await click("AI");
    await page.getByRole("switch", { name: "启用 AI 助手" }).click();
    await page.getByLabel("模型", { exact: true }).fill("mock");
    await click("关闭");
    await click("AI");
    await page.locator(".rail textarea").fill("test");
    await page.locator(".rail textarea").press("Enter");
    await click("拒绝");
    await page.getByText(/已拒绝/).waitFor();
    assert(
      !(await page.evaluate(() => window.calls.some((c) => c.op === "write"))),
    );
    await page.locator(".rail button").first().click();
    await page.evaluate(() => {
      window.confirm = () => {
        throw Error("Unexpected native dialog");
      };
      const invoke = window.__TAURI_INTERNALS__.invoke;
      let fail = true;
      window.__TAURI_INTERNALS__.invoke = async (method, args) => {
        if (method === "git") {
          const { op, sha, repo, branch } = args.input;
          if (op === "write") throw Error("CONFLICT");
          if (op === "poll")
            return {
              repo,
              branch,
              head: "changed",
              items: [
                {
                  path: "README.md",
                  type: "blob",
                  mode: "100644",
                  sha: "latest",
                },
              ],
            };
          if (op === "read" && sha === "latest") {
            if (fail) {
              fail = false;
              throw Error("Simulated offline");
            }
            return { data: btoa("# Remote content") };
          }
        }
        return invoke(method, args);
      };
    });
    await heading.click();
    await page.keyboard.insertText("LOCAL");
    await page.locator("footer button").last().click();
    await page.locator("form .primary").click();
    await click("载入远端");
    await click("取消");
    assert((await page.locator(".cm-content").innerText()).includes("LOCAL"));
    await click("载入远端");
    await click("确认载入");
    await page
      .getByRole("alert")
      .filter({ hasText: "Simulated offline" })
      .waitFor();
    assert((await page.locator(".cm-content").innerText()).includes("LOCAL"));
    await click("确认载入");
    await page.locator(".bar").waitFor({ state: "detached" });
    await page
      .locator(".merged .block h1")
      .filter({ hasText: "Remote content" })
      .waitFor();
    assert(!(await page.locator(".cm-content").innerText()).includes("LOCAL"));
    console.log(
      platform,
      "Conflict cancellation, failed download and retry OK",
    );
    await page.locator(".repo").click();
    await click("断开连接");
    await page.getByText("octo / 选择仓库", { exact: true }).waitFor();
    await avatar.evaluate((img) => img.dispatchEvent(new Event("error")));
    await avatar.waitFor({ state: "detached" });
    assert.equal(await page.locator(".repo .accountAvatar").innerText(), "O");
    await page.evaluate(() => (window.isTauri = false));
    for (const [file, part] of [
      ["test.docx", "word/document.xml"],
      ["test.pptx", "ppt/slides/slide1.xml"],
    ]) {
      const buffer = Buffer.from(
        zipSync({ [part]: strToU8("<root><p><t>" + file + "</t></p></root>") }),
      );
      await page
        .locator("input[type=file]")
        .setInputFiles({ name: file, mimeType: "application/zip", buffer });
      await page
        .locator(".portable pre")
        .filter({ hasText: file })
        .first()
        .waitFor();
    }
    const pdf = await page.pdf();
    await page.locator("input[type=file]").setInputFiles({
      name: "sample.pdf",
      mimeType: "application/pdf",
      buffer: pdf,
    });
    await page.waitForSelector(".portable canvas[width]");
    await click("更多操作");
    assert(await page.locator(".portable canvas").isVisible());
    console.log(platform, "login, repo switch, branch, DOCX, PPTX, PDF OK");
    await page.close();
  }
} finally {
  await browser.close();
}
