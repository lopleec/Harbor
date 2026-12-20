import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ locale: "zh-CN" });
  page.setDefaultTimeout(7500);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  page.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("http://127.0.0.1:4197/");
  await click("继续");
  await click("添加 GitHub 账号");
  await page.evaluate(() => {
    window.isTauri = true;
    window.calls = [];
    let polls = 0,
      installed = false;
    window.__TAURI_INTERNALS__ = {
      invoke: async (method, { input }) => {
        if (method !== "git") throw Error(method);
        const { op, attempt, remember, login } = input;
        window.calls.push({ op, attempt, remember, login });
        if (op === "device_start")
          return { code: "TEST-ONLY", interval: 0.4, expires: 900 };
        if (op === "device_poll")
          return ++polls === 1
            ? { interval: 0.2 }
            : { login: "device-user", device: true };
        if (op === "install") installed = true;
        if (op === "repos")
          return {
            items: installed ? [{ repo: "org/docs", branch: "main" }] : [],
            device: true,
            more: false,
          };
        if (op === "connect")
          return {
            repo: input.repo,
            branch: input.branch,
            items: [],
            login,
            head: "v1",
          };
        if (
          [
            "renew",
            "forget",
            "disconnect",
            "install",
            "device_cancel",
            "device_open",
          ].includes(op)
        )
          return {};
        throw Error(op);
      },
    };
  });
  await page.route("https://github.com/*.png*", (r) => r.abort());
  await click("使用 GitHub 登录");
  await page.getByText("TEST-ONLY").waitFor();
  await click("取消登录");
  await page.getByLabel("访问令牌").waitFor();
  await page.locator('input[name="remember"]').check();
  await click("使用 GitHub 登录");
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (code) => (window.copied = code) },
    }),
  );
  await page.locator(".deviceCode").click();
  assert.equal(await page.evaluate(() => window.copied), "TEST-ONLY");
  await click("进入工作区");
  await page.locator(".repo").waitFor();
  const events = await page.evaluate(() => window.calls);
  assert(events.some((e) => e.op === "device_cancel"));
  assert(events.some((e) => e.op === "device_start" && e.remember));
  assert.equal(events.filter((e) => e.op === "device_open").length, 1);
  assert.equal(
    await page.evaluate(() => localStorage.getItem("github.accounts")),
    '["device-user"]',
  );
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForFunction(() => window.calls.some((c) => c.op === "renew"));
  await page.locator(".repo").click();
  await click("授权仓库");
  await click("刷新列表");
  await page.locator(".repoResults button").first().click();
  await page.getByText("org / docs").waitFor();
  await page.locator(".repo").click();
  await click("退出登录");
  await page.getByText("连接 GitHub", { exact: true }).waitFor();
  assert.equal(
    await page.evaluate(() => localStorage.getItem("github.accounts")),
    "[]",
  );
  assert.equal(await page.evaluate(() => localStorage.getItem("last")), null);
  assert(
    await page.evaluate(() =>
      window.calls.some((c) => c.op === "forget" && c.login === "device-user"),
    ),
  );
  console.log(
    "Device login, cancel, installation, renewal trigger, sign-out OK",
  );
} finally {
  await browser.close();
}
