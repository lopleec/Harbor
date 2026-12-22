import MarkdownIt from "markdown-it";
import abbr from "markdown-it-abbr";
import ins from "markdown-it-ins";
import { tr } from "./locale";
import footnote from "markdown-it-footnote";
import tasks from "markdown-it-task-lists";
import deflist from "markdown-it-deflist";
import sub from "markdown-it-sub";
import sup from "markdown-it-sup";
import mark from "markdown-it-mark";
import { full } from "markdown-it-emoji";
import container from "markdown-it-container";
import { katex } from "@mdit/plugin-katex";
import hljs from "highlight.js/lib/common";
import "katex/dist/katex.min.css";
import "highlight.js/styles/github.css";
import DOMPurify from "dompurify";
import { prefs } from "./settings";
import { store as s, ext, base64 } from "./store";
export const md = new MarkdownIt({
  html: true,
  linkify: true,
  highlight(src, lang) {
    return lang && hljs.getLanguage(lang)
      ? hljs.highlight(src, { language: lang, ignoreIllegals: true }).value
      : "";
  },
})
  .use(abbr)
  .use(ins)
  .use(footnote)
  .use(tasks)
  .use(deflist)
  .use(sub)
  .use(sup)
  .use(mark)
  .use(full)
  .use(katex, { trust: false, throwOnError: false, mathFence: true });
for (const kind of ["note", "tip", "warning", "info", "danger"])
  md.use(container, kind);
export function relative(path: string, url: string) {
  if (/^(?:[a-z]+:|\/\/)/i.test(url)) return "";
  try {
    return decodeURIComponent(
      new URL(
        url,
        "https://repo.local/" +
          path.split("/").map(encodeURIComponent).join("/"),
      ).pathname.slice(1),
    );
  } catch {
    return "";
  }
}
const clean = DOMPurify();
clean.addHook("uponSanitizeAttribute", (node, attr) => {
  if (attr.attrName === "src") {
    if (node.nodeName === "IMG")
      node.setAttribute("data-image", attr.attrValue);
    attr.keepAttr = false;
  }
  if (
    attr.attrName === "style" &&
    !node.closest(".katex") &&
    !/^(text-align:\s*(left|center|right);?)$/i.test(attr.attrValue)
  )
    attr.keepAttr = false;
});
export function safe(html: string) {
  return clean.sanitize(html, {
    FORBID_TAGS: [
      "style",
      "script",
      "video",
      "audio",
      "source",
      "form",
      "button",
      "picture",
      "iframe",
      "object",
      "embed",
      "link",
      "base",
      "foreignObject",
      "textarea",
      "select",
      "option",
    ],
    FORBID_ATTR: [
      "srcset",
      "target",
      "autofocus",
      "contenteditable",
      "background",
      "download",
      "ping",
      "formaction",
    ],
    ADD_ATTR: ["data-image"],
  });
}
export function render(input: string) {
  try {
    return safe(md.render(input));
  } catch {
    return md.utils.escapeHtml(input);
  }
}
let seq = 0;
export function hydrate(root: HTMLElement, path: string) {
  let disposed = false;
  for (const code of root.querySelectorAll(
    "pre > code:not(.language-mermaid)",
  )) {
    if(code.parentElement?.querySelector(".copyCode")) continue;
    const copy = document.createElement("button");
    copy.className = "copyCode";
    copy.textContent = tr("复制", "Copy");
    copy.onclick = async (ev) => {
      ev.stopPropagation();
      try {
        await navigator.clipboard.writeText(code.textContent || "");
        copy.textContent = tr("已复制", "Copied");
      } catch {
        copy.textContent = tr("复制失败", "Failed");
      }
      setTimeout(() => (copy.textContent = tr("复制", "Copy")), 1600);
    };
    code.parentElement!.append(copy);
  }
  if (prefs.external)
    for (const link of root.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      if (
        !/^https:\/\//i.test(link.getAttribute("href") || "") ||
        !/^@(audio|video)$/.test(link.textContent || "")
      )
        continue;
      const player = document.createElement(
        link.textContent === "@video" ? "video" : "audio",
      );
      player.controls = true;
      player.preload = "none";
      player.src = link.href;
      link.replaceWith(player);
    }
  for (const el of root.querySelectorAll<HTMLInputElement>("input")) {
    if (el.type !== "checkbox") el.remove();
    else el.disabled = true;
  }
  for (const el of root.querySelectorAll<HTMLImageElement>("img")) {
    const src = el.dataset.image || "";
    el.referrerPolicy = "no-referrer";
    if (
      /^data:image\/(png|gif|webp|jpe?g|avif|bmp);base64,/i.test(src) ||
      (prefs.external && /^https:\/\//i.test(src))
    ) {
      el.src = src;
      continue;
    }
    const item = s.find(relative(path, src));
    if (item && /\.(png|jpg|jpeg|gif|webp|avif|bmp)$/i.test(item.path))
      s.read(item)
        .then((bytes) => {
          if (!disposed)
            el.src =
              "data:image/" + ext(item.path) + ";base64," + base64(bytes);
        })
        .catch(() => {});
  }
  for (const el of root.querySelectorAll("pre code.language-mermaid")) {
    const source = el.textContent || "";
    if (source.length < 30000)
      void import("mermaid")
        .then(async ({ default: mermaid }) => {
          if (disposed) return;
          mermaid.initialize({ securityLevel: "strict" });
          const result = await mermaid.render("graph" + ++seq, source);
          if (!disposed && el.parentElement)
            el.parentElement.innerHTML = DOMPurify.sanitize(result.svg, {
              USE_PROFILES: { svg: true, svgFilters: true },
              FORBID_TAGS: ["foreignObject", "image", "script"],
            });
        })
        .catch(() => {});
  }
  const click = (ev: MouseEvent) => {
    const a = (ev.target as Element).closest("a");
    if (!a) return;
    ev.preventDefault();
    const href = a.getAttribute("href") || "";
    if (href.startsWith("#")) {
      root.querySelector("#" + CSS.escape(href.slice(1)))?.scrollIntoView();
      return;
    }
    const item = s.find(relative(path, href));
    if (item?.type === "blob") void s.navigate(item);
    else if (/^https?:\/\//i.test(href))
      void navigator.clipboard.writeText(href).then(() => {
        s.error = "链接已复制";
        s.emit();
      });
  };
  root.addEventListener("click", click);
  return () => {
    disposed = true;
    root.removeEventListener("click", click);
  };
}
