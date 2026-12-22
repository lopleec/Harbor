import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1160, height: 760 },
    locale: "zh-CN",
    acceptDownloads: true,
  });
  page.on("pageerror", (err) => {
    console.error("Page error", err);
    process.exitCode = 1;
  });
  page.setDefaultTimeout(10000);
  const button = (n) => page.getByRole("button", { name: n, exact: true });
  const click = (n) => button(n).click();
  await page.goto("http://127.0.0.1:4197/");
  await click("中文");
  await click("继续");
  await click("添加 GitHub 账号");
  await page.getByLabel("访问令牌").waitFor();
  await click("返回");
  await click("在这台 Mac 上使用");
  assert.equal(await page.locator("nav .row").count(), 0);
  await page.locator('.actions [title="新建文件 ⌘N"]').click();
  await click("确定");
  await page.locator(".merged").waitFor();
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.insertText(
    "# 标题测试\n\n**内容**\n\n## 子标题\n\n这是段落。",
  );
  await page.keyboard.press("Meta+Home");
  await page.locator(".block h2").waitFor();
  assert((await editor.innerText()).includes("# 标题测试"));
  assert.equal(await page.locator(".block strong").innerText(), "内容");
  assert.equal(await page.locator(".modes").count(), 0);
  await page
    .locator(".cm-foldGutter .foldArrow")
    .first()
    .click({ timeout: 1000 })
    .catch(async () => {
      await page.keyboard.press("Meta+Shift+[");
    });
  await page.locator(".cm-foldPlaceholder").first().waitFor();
  await page.keyboard.press("Meta+Shift+]");
  await page
    .locator(".cm-foldPlaceholder")
    .first()
    .waitFor({ state: "hidden" });
  await click("设置 ⌘,");
  await click("外观");
  await click("深色");
  await click("常规");
  await click("English");
  await click("Editor");
  await click("Source");
  await click("Close");
  await page.locator(".source").waitFor();
  assert((await editor.innerText()).includes("# 标题测试"));
  assert.equal(await page.locator(".writing article").count(), 0);
  await editor.focus();
  await page.keyboard.press("Meta+End");
  await editor.evaluate((el) => {
    const bytes = Uint8Array.from(
      atob(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
      ),
      (c) => c.charCodeAt(0),
    );
    const files = new DataTransfer();
    files.items.add(new File([bytes], "pasted.png", { type: "image/png" }));
    el.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: files,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await page.waitForFunction(() =>
    document
      .querySelector(".source .cm-content")
      ?.textContent.includes("data:image/png;base64,iVBOR"),
  );
  assert.equal(await page.locator(".source img[src]").count(), 0);
  console.log("Source paste encoded a PNG without rendering it");
  await click("Sidebar ⇧⌘B");
  await page.waitForFunction(
    () => document.querySelector("aside").getBoundingClientRect().right <= 1,
  );
  await click("Sidebar ⇧⌘B");
  await page.waitForFunction(
    () => document.querySelector("aside").getBoundingClientRect().left === 0,
  );
  await click("Settings ⌘,");
  await click("中文");
  await click("外观");
  await click("浅色");
  await click("编辑器");
  await click("分栏");
  await click("关闭");
  await page.locator(".split").waitFor();
  console.log(
    "Welcome, local workspace, live markup, folding, theme, language, source passed",
  );
  await page.waitForFunction(
    () => document.querySelector(".split article img")?.naturalWidth === 1,
  );
  await editor.click();
  await page.keyboard.press("Meta+b");
  assert(await button("连接 GitHub").isVisible());
  assert((await editor.innerText()).includes("****"));
  await page.keyboard.press("Meta+a");
  await page.keyboard.insertText(
    "# 预览测试\n\n- [x] 已完成\n\n公式 $a^2$\n\n| 列名 |\n| --- |\n| 行 |\n\n~~删除~~ 脚注[^1]\n\n[^1]: 详情\n\n```mermaid\nflowchart LR\n A-->B\n```\n\n",
  );
  await page.locator("article .katex").waitFor();
  await page.locator("article td").waitFor();
  await page.locator("article input[type=checkbox]").waitFor();
  await page.locator("article .footnotes").waitFor();
  await page.locator("article pre svg").waitFor();
  // Generate a large PNG from synthetic pixels without reading local media.
  const image = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 912;
    const ctx = canvas.getContext("2d");
    const data = ctx.createImageData(canvas.width, canvas.height);
    let seed = 1;
    for (let i = 0; i < data.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data.data.set(
        [seed >>> 24, (seed >>> 16) & 255, (seed >>> 8) & 255, 255],
        i,
      );
    }
    ctx.putImageData(data, 0, 0);
    return canvas.toDataURL().split(",")[1];
  });
  const png = {
    name: "test.png",
    mimeType: "image/png",
    buffer: Buffer.from(image, "base64"),
  };
  await page.locator(".tools input").setInputFiles([png, png]);
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".split article img").length === 2 &&
      document.querySelector(".split article img")?.naturalWidth > 0,
  );
  await click("已保存");
  await page.reload();
  await page.waitForFunction(
    () => document.querySelector("article img")?.naturalWidth > 0,
  );
  assert.equal(await page.locator(".code img[src]").count(), 0);
  assert((await page.locator(".code .dataFold").count()) > 0);
  await click("更多操作");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    click("导出…"),
  ]);
  const text = await readFile(await download.path(), "utf8");
  assert.ok(text.includes("data:image/png;base64," + image));
  assert.ok(!text.includes("embedded-"));
  console.log("Inline Base64 roundtrip OK", text.length);
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "arbitrary.bin",
      mimeType: "application/octet-stream",
      buffer: Buffer.from([255, 0, 1, 2]),
    });
  await button("arbitrary.bin").waitFor();
  await page.reload();
  await button("arbitrary.bin").waitFor();
  await click("未命名.md");
  await page.waitForFunction(
    () => document.querySelector("article img")?.naturalWidth > 0,
  );
  console.log("File upload & persistence OK");
  await page.locator(".actions [title='新建文件 ⌘N']").click();
  await page.locator(".shade input").first().fill("visual.md");
  await click("确定");
  await page
    .locator(".crumbs button")
    .filter({ hasText: "visual.md" })
    .waitFor();
  await page.locator(".shade").waitFor({ state: "hidden" });
  await editor.click();
  await page.keyboard.type("/");
  await page.locator(".slash").waitFor();
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Test\n\nBody\n\n$$\nx^2\n$$\n");
  await click("设置 ⌘,");
  await click("编辑器");
  await click("无感");
  await click("关闭");
  await page.locator(".visual h1").waitFor();
  assert.equal(await page.locator(".visual h1").innerText(), "Test");
  await page.locator(".visual .katex").waitFor();
  await page.locator(".visual h1").click();
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  await click("设置 ⌘,");
  await click("编辑器");
  await click("源码");
  await click("关闭");
  await page.waitForFunction(() =>
    document.querySelector(".source")?.innerText.includes("x^2"),
  );
  await page.locator(".crumbs button").click();
  const rename = page.locator(".crumbs input");
  assert.deepEqual(
    await rename.evaluate((e) => [e.selectionStart, e.selectionEnd]),
    [0, 6],
  );
  await rename.fill("invalid/name");
  await rename.press("Enter");
  await page.locator("#renameError").waitFor();
  await rename.press("Escape");
  await page.locator(".crumbs button").click();
  await rename.fill("试用.md");
  await page.locator(".renameField button").click();
  await page.locator(".crumbs button").filter({ hasText: "试用.md" }).click();
  await rename.fill("renamed.md");
  await page.keyboard.press("Enter");
  await page
    .locator(".crumbs button")
    .filter({ hasText: "renamed.md" })
    .waitFor();
  console.log("Slash, visual editing, math preservation, inline rename OK");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
