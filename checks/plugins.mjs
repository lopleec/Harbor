import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 840, height: 700 },
    locale: "zh-CN",
  });
  page.setDefaultTimeout(4000);
  page.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await page.goto("http://127.0.0.1:4197/");
  await page.evaluate(() => {
    localStorage.setItem("onboarded", "1");
    localStorage.setItem(
      "prefs",
      JSON.stringify({ theme: "dark", mode: "merged", motion: false }),
    );
  });
  await page.reload();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "document.md",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "# 标题测试\n\n1. " + "多行文字".repeat(60) + "\n\nHello",
      ),
    });
  const h = page.locator(".block h1");
  await h.waitFor();
  const before = await h.boundingBox();
  const arrow = page.locator(".foldArrow").first();
  const box = await arrow.boundingBox();
  assert(Math.abs(before.y + before.height / 2 - box.y - box.height / 2) < 2);
  await arrow.click();
  await page.locator(".cm-foldPlaceholder").waitFor();
  assert.equal((await h.boundingBox()).x, before.x);
  await arrow.click();
  await page.locator(".block ol").waitFor();
  assert(
    await page
      .locator(".cm-scroller")
      .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
  );
  const settings = async (tab) => {
    await page.locator("footer button").first().click();
    await click(tab);
  };
  await settings("插件");
  const install = () =>
    page
      .locator(".catalog input[type=file]")
      .setInputFiles("docs/plugins/meeting.json");
  await install();
  await click("启用");
  await page.getByText(/1\/4/).waitFor();
  await page.getByLabel("文件名", { exact: true }).check();
  await page.getByLabel("选中文本", { exact: true }).check();
  await click("关闭");
  await page.reload();
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Meta+End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/Source");
  await page
    .locator(".slash button.active")
    .filter({ hasText: "Source ·" })
    .waitFor();
  await page.keyboard.press("Enter");
  await page
    .getByText("Source · document.md", { exact: false })
    .first()
    .waitFor();
  await page.keyboard.press("Shift+Home");
  await page.locator('[title="更多格式"]').click();
  assert.equal(
    await page.locator(".slash").getByText("Reference · Meeting notes").count(),
    0,
  );
  await click("Decision · Meeting notes");
  await page
    .getByText(/Decision · Source · document.md/)
    .first()
    .waitFor();
  await settings("编辑器");
  await click("无感");
  await click("关闭");
  await page.locator(".tiptap h1").click();
  await page.keyboard.press("End");
  await page.keyboard.press("Shift+Home");
  await page.locator('[title="插件命令"]').click();
  await click("Decision · Meeting notes");
  await page
    .locator(".tiptap")
    .getByText(/Decision · 标题测试/)
    .first()
    .waitFor();
  await settings("插件");
  await page.getByLabel("文件名", { exact: true }).uncheck();
  await page.getByText(/2\/4/).waitFor();
  await install();
  await click("确认替换");
  await page.getByRole("button", { name: "启用", exact: true }).waitFor();
  assert.equal(await page.locator(".pluginCard input:checked").count(), 0);
  console.log(
    "Narrow layout, folding, grants, command insertion, visual selection, replacement passed",
  );
} finally {
  await browser.close();
}
