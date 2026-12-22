import { pluginCommands } from "./plugins";
import { Editor, Node, JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { TableKit } from "@tiptap/extension-table";
import { TaskList, TaskItem } from "@tiptap/extension-list";
import Image from "@tiptap/extension-image";
import Highlight from "@tiptap/extension-highlight";
import { useEffect, useRef, useState } from "react";
import {
  Bold,
  Italic,
  Heading1,
  Heading2,
  List,
  ListChecks,
  ListOrdered,
  Quote,
  Link,
  ImagePlus,
  Table2,
  SquareCode,
  Strikethrough,
  Highlighter,
  Minus,
  Code,
  Sparkles,
  Puzzle,
} from "lucide-react";
import { store as s, Doc, base64 } from "./store";
import { md, hydrate, render } from "./markdown";
import { prefs } from "./settings";
import { tr, t } from "./locale";

// Preserve extended Markdown verbatim when neighbouring prose is edited.
function blocks(editor: Editor, text: string) {
  const lines = text.split("\n"),
    atoms: JSONContent[] = [];
  let end = 0;
  function append(source: string) {
    if (!source.trim()) return;
    const nodes = editor.markdown!.parse(source).content;
    if (nodes?.length) atoms.push(...nodes);
  }
  for (const token of md.parse(text, {})) {
    if (token.level || !token.map || token.map[0] < end) continue;
    const [a, b] = token.map,
      raw = lines.slice(a, b).join("\n");
    if (
      !/^(html_block|container_|math_|dl_open|footnote)/.test(token.type) &&
      !/(?:<\/?[a-zA-Z]|\$|\[\^|\+\+|^:::|^\*?\[.+?\]:|^~~~?mermaid|^\x60{3}mermaid|\[@(?:video|audio)\]|\^\w+\^|(?:^|[^~])~[^~\s]+~|^---$)/m.test(
        raw,
      )
    )
      continue;
    append(lines.slice(end, a).join("\n"));
    atoms.push({ type: "preserved", attrs: { raw } });
    end = b;
  }
  append(lines.slice(end).join("\n"));
  return atoms.length ? atoms : [{ type: "paragraph" }];
}
export default function Rich({ doc }: { doc: Doc }) {
  const host = useRef<HTMLElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [editor, set] = useState<Editor>(),
    [slash, show] = useState<{
      left: number;
      top: number;
      toolbar?: boolean;
    }>();
  const [index, select] = useState(0);
  function image(file: File) {
    if (
      !/^image\/(png|jpe?g|gif|webp|avif|bmp)$/i.test(file.type) ||
      file.size > 30000000
    )
      return;
    void file.arrayBuffer().then((bytes) => {
      if (s.doc === doc && !instance.current?.isDestroyed)
        instance.current
          ?.chain()
          .focus()
          .setImage({
            src:
              "data:" + file.type + ";base64," + base64(new Uint8Array(bytes)),
            alt: "image",
          })
          .run();
    });
  }
  const instance = useRef<Editor | null>(null);
  useEffect(() => {
    const preserved = Node.create({
      name: "preserved",
      group: "block",
      atom: true,
      addAttributes() {
        return { raw: { default: "" } };
      },
      renderHTML() {
        return ["div", { "data-preserved": "true" }];
      },
      renderMarkdown(node) {
        return node.attrs?.raw || "";
      },
      addNodeView() {
        return ({ node }) => {
          const dom = document.createElement("div");
          dom.innerHTML = render(node.attrs.raw);
          const destroy = hydrate(dom, doc.entry.path);
          return { dom, destroy };
        };
      },
    });
    const img = Image.extend({
      addNodeView() {
        return ({ node }) => {
          const dom = document.createElement("span"),
            el = document.createElement("img");
          el.dataset.image = node.attrs.src;
          el.alt = node.attrs.alt || "Image";
          dom.append(el);
          return { dom, destroy: hydrate(dom, doc.entry.path) };
        };
      },
    }).configure({ inline: true, allowBase64: true });
    const e = new Editor({
      element: host.current!,
      extensions: [
        StarterKit.configure({ link: { openOnClick: false, autolink: false } }),
        Markdown,
        TableKit,
        TaskList,
        TaskItem.configure({ nested: true }),
        img,
        Highlight,
        preserved,
      ],
      editorProps: {
        attributes: {
          spellcheck: String(prefs.spell),
          autocorrect: prefs.spell ? "on" : "off",
        },
        handlePaste: (_, event) => {
          const files = Array.from(event.clipboardData?.files || []).filter(
            (f) => f.type.startsWith("image/"),
          );
          if (files.length) {
            files.forEach(image);
            return true;
          }
          return false;
        },
      },
      enableInputRules: prefs.syntax,
      onUpdate: ({ editor: e }) => {
        if (s.doc === doc) s.change(e.getMarkdown());
        const {
          selection: { $from },
        } = e.state;
        if (
          prefs.slash &&
          $from.parent.textContent === "/" &&
          $from.parentOffset === 1
        ) {
          const r = e.view.coordsAtPos($from.pos);
          select(0);
          show({
            left: Math.min(innerWidth - 220, r.left),
            top: Math.min(innerHeight - 310, r.bottom),
          });
        } else show(undefined);
      },
    });
    e.commands.setContent(
      { type: "doc", content: blocks(e, doc.text || "") },
      { emitUpdate: false },
    );
    instance.current = e;
    set(e);
    return () => {
      instance.current = null;
      e.destroy();
    };
  }, [doc, prefs.spell, prefs.syntax]);
  type Op = [string, typeof Bold, () => unknown];
  const chain = () => editor!.chain().focus();
  const ops: Op[] = [
    ["一级标题", Heading1, () => chain().toggleHeading({ level: 1 }).run()],
    ["二级标题", Heading2, () => chain().toggleHeading({ level: 2 }).run()],
    ["粗体", Bold, () => chain().toggleBold().run()],
    ["斜体", Italic, () => chain().toggleItalic().run()],
    ["删除线", Strikethrough, () => chain().toggleStrike().run()],
    ["高亮", Highlighter, () => chain().toggleHighlight().run()],
    ["列表", List, () => chain().toggleBulletList().run()],
    ["编号", ListOrdered, () => chain().toggleOrderedList().run()],
    ["待办", ListChecks, () => chain().toggleTaskList().run()],
    ["引用", Quote, () => chain().toggleBlockquote().run()],
    [
      "链接",
      Link,
      () => {
        const href = prompt("URL", "https://");
        if (href && /^https?:\/\//i.test(href)) {
          if (editor!.state.selection.empty)
            chain()
              .insertContent({
                type: "text",
                text: href,
                marks: [{ type: "link", attrs: { href } }],
              })
              .run();
          else chain().setLink({ href }).run();
        }
      },
    ],
    ["图片", ImagePlus, () => input.current?.click()],
    ["行内代码", Code, () => chain().toggleCode().run()],
    ["代码块", SquareCode, () => chain().toggleCodeBlock().run()],
    ["表格", Table2, () => chain().insertTable({ rows: 3, cols: 2 }).run()],
    ["分割线", Minus, () => chain().setHorizontalRule().run()],
  ];
  const builtinCount = ops.length;
  const commands = pluginCommands(prefs.plugins);
  for (const c of commands) {
    ops.push([
      c.title,
      Puzzle,
      () => {
        const { from, to } = editor!.state.selection;
        const text = c.render(
          doc.entry.path,
          s.snap,
          c.selection ? editor!.state.doc.textBetween(from, to, "\n") : "",
        );
        if (text) chain().insertContent(blocks(editor!, text)).run();
      },
    ]);
  }
  if (prefs.aiEnabled)
    ops.push([
      "AI",
      Sparkles,
      () => window.dispatchEvent(new Event("harbor-ai")),
    ]);
  const menu = slash?.toolbar
    ? ops.slice(builtinCount, builtinCount + commands.length)
    : ops;
  useEffect(() => {
    show(undefined);
  }, [prefs.plugins]);
  useEffect(() => {
    if (slash)
      document
        .querySelector(".slash .active")
        ?.scrollIntoView({ block: "nearest" });
  }, [slash, index]);
  function run(i: number, items = menu) {
    if (!editor) return;
    if (
      slash &&
      !slash.toolbar &&
      editor.state.selection.$from.parent.textContent === "/"
    )
      chain()
        .deleteRange({
          from: editor.state.selection.from - 1,
          to: editor.state.selection.from,
        })
        .run();
    show(undefined);
    items[i]?.[2]();
  }
  return (
    <>
      <div className="tools">
        <input
          type="file"
          accept="image/*"
          hidden
          ref={input}
          onChange={(ev) => {
            if (ev.target.files?.[0]) image(ev.target.files[0]);
            ev.target.value = "";
          }}
        />
        {ops.slice(0, builtinCount).map(([label, Icon], i) => (
          <button
            key={i}
            title={t(label)}
            onMouseDown={(ev) => ev.preventDefault()}
            onClick={() => run(i, ops)}
          >
            <Icon />
          </button>
        ))}
        {!!commands.length && (
          <button
            title={tr("插件命令", "Plugin commands")}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              select(0);
              show(
                slash
                  ? undefined
                  : {
                      left: Math.min(innerWidth - 220, r.left),
                      top: r.bottom,
                      toolbar: true,
                    },
              );
            }}
          >
            <Puzzle />
          </button>
        )}
      </div>
      <div
        className="scroll visual"
        onPointerDown={() => show(undefined)}
        onKeyDownCapture={(ev) => {
          if (!slash || ev.nativeEvent.isComposing) return;
          if (["ArrowDown", "ArrowUp", "Enter", "Escape"].includes(ev.key)) {
            ev.preventDefault();
            ev.stopPropagation();
            if (ev.key === "Enter") run(index);
            else if (ev.key === "Escape") show(undefined);
            else
              select(
                (index + (ev.key === "ArrowDown" ? 1 : -1) + menu.length) %
                  menu.length,
              );
          }
        }}
      >
        <article
          className="prose"
          ref={host}
          aria-label={tr("无感编辑", "Visual editor")}
        />
      </div>
      {slash && (
        <div className="slash" style={{ left: slash.left, top: slash.top }}>
          {menu.map(([name, Icon], i) => (
            <button
              key={i}
              className={i === index ? "active" : ""}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(i)}
            >
              <Icon />
              {t(name)}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
