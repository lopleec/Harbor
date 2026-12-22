import { pluginCommands } from "./plugins";
import { shortcut } from "./platform";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { Decoration, EditorView, WidgetType, keymap } from "@codemirror/view";
import { StateField, EditorState, Prec } from "@codemirror/state";
import { StateEffect } from "@codemirror/state";
import { linter } from "@codemirror/lint";
import { Ellipsis, Braces, Sparkles, Puzzle } from "lucide-react";
const focusEffect = StateEffect.define<boolean>();
const focused = StateField.define({
  create: () => false,
  update: (v, tr) => tr.effects.find((e) => e.is(focusEffect))?.value ?? v,
});
import {
  Bold,
  Italic,
  Strikethrough,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  Link,
  ImagePlus,
  Code,
  SquareCode,
  Table2,
  Sigma,
  Minus,
  Highlighter,
} from "lucide-react";
import { store as s, Doc, name, parent, join, base64 } from "./store";
import { prefs } from "./settings";
import { md, hydrate, safe } from "./markdown";
import { t, tr } from "./locale";
import { useCommands, dataFolds, sectionFolds } from "./editing";
import { foldedRanges, foldEffect, unfoldEffect } from "@codemirror/language";
import { Article } from "./Document";

class Block extends WidgetType {
  dispose?: () => void;
  constructor(
    readonly html: string,
    readonly from: number,
    readonly to: number,
    readonly path: string,
  ) {
    super();
  }
  eq(other: Block) {
    return (
      other.html === this.html &&
      other.from === this.from &&
      other.to === this.to
    );
  }
  toDOM(view: EditorView) {
    const node = document.createElement("article");
    node.className = "block";
    node.innerHTML = this.html;
    this.dispose = hydrate(node, this.path);
    node.addEventListener("mousedown", (ev) => {
      if ((ev.target as Element).closest("a,summary,button,audio,video"))
        return;
      ev.preventDefault();
      const boxes = Array.from(node.querySelectorAll("input[type=checkbox]"));
      const idx = boxes.indexOf(ev.target as Element);
      if (idx >= 0) {
        const hit = Array.from(
          view.state
            .sliceDoc(this.from, this.to)
            .matchAll(/^\s*[-*+] \[([ xX])\]/gm),
        )[idx];
        if (hit) {
          const at = this.from + hit.index! + hit[0].length - 2;
          view.dispatch({
            changes: {
              from: at,
              to: at + 1,
              insert: hit[1] === " " ? "x" : " ",
            },
          });
          return;
        }
      }
      const target = (ev.target as Element).closest("li");
      let at = this.from;
      if (target) {
        const index = Array.from(node.querySelectorAll("li")).indexOf(target);
        const hit = Array.from(
          view.state
            .sliceDoc(this.from, this.to)
            .matchAll(/^\s*(?:[-*+]|\d+\.)\s+/gm),
        )[index];
        if (hit) at += hit.index! + hit[0].length;
      }
      // Map a click within rendered prose to the matching text run in the source.
      const point = document.caretPositionFromPoint?.(ev.clientX, ev.clientY);
      const range = point
        ? null
        : document.caretRangeFromPoint?.(ev.clientX, ev.clientY);
      const text = point?.offsetNode ?? range?.startContainer;
      const offset = point?.offset ?? range?.startOffset;
      const source = view.state.sliceDoc(this.from, this.to);
      if (
        text?.nodeType === Node.TEXT_NODE &&
        offset != null &&
        node.contains(text)
      ) {
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        let cursor = 0;
        while (walker.nextNode()) {
          const run = walker.currentNode.textContent ?? "";
          const index = source.indexOf(run, cursor);
          if (index >= 0) {
            if (walker.currentNode === text) {
              at = this.from + index + offset;
              break;
            }
            cursor = index + run.length;
          }
        }
      }
      view.dispatch({ selection: { anchor: Math.min(at, this.to) } });
      view.focus();
    });
    return node;
  }
  destroy() {
    this.dispose?.();
  }
}
function live(path: string, expand: (v: string) => string) {
  function build(state: EditorState) {
    const source = state.doc.toString(),
      env = {},
      tokens = md.parse(source, env);
    const blocks = [],
      hidden: import("@codemirror/state").Range<Decoration>[] = [];
    const folded = foldedRanges(state);
    const insideFold = (from: number, to: number) => {
      let found = false;
      folded.between(from, to, (a, b) => {
        if (a < to && b > from) found = true;
      });
      return found;
    };
    let end = 0;
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (!t.map || t.level !== 0 || t.nesting < 0 || t.map[0] < end) continue;
      const a = state.doc.line(t.map[0] + 1).from,
        b = state.doc.line(Math.min(state.doc.lines, t.map[1])).to;
      end = t.map[1];
      if (insideFold(a, b)) continue;
      if (t.type === "heading_open")
        blocks.push(
          Decoration.line({ class: "heading" + t.tag.slice(1) }).range(a),
        );
      if (
        b <= a ||
        (state.field(focused) &&
          state.selection.ranges.some((r) => r.from <= b && r.to >= a))
      )
        continue;
      let j = i + 1;
      if (t.nesting === 1) {
        while (j < tokens.length && tokens[j].level > 0) j++;
        j++;
      }
      const html = safe(
        expand(md.renderer.render(tokens.slice(i, j), md.options, env)),
      );
      if (html)
        blocks.push(
          Decoration.replace({
            widget: new Block(html.trim(), a, b, path),
            block: t.type !== "heading_open",
          }).range(a, b),
        );
    }
    return {
      display: Decoration.set([...blocks, ...hidden], true),
      atomic: Decoration.set(hidden, true),
    };
  }
  return StateField.define({
    create: build,
    update: (old, tr) =>
      tr.docChanged ||
      tr.selection ||
      tr.effects.some(
        (e) => e.is(focusEffect) || e.is(foldEffect) || e.is(unfoldEffect),
      )
        ? build(tr.state)
        : old,
    provide: (f) => [
      EditorView.decorations.from(f, (x) => x.display),
      EditorView.atomicRanges.of((v) => v.state.field(f).atomic),
    ],
  });
}
const core = [
  ["一级标题", Heading1, "# ", ""],
  ["二级标题", Heading2, "## ", ""],
  ["粗体", Bold, "**", "**"],
  ["斜体", Italic, "*", "*"],
  ["删除线", Strikethrough, "~~", "~~"],
  ["高亮", Highlighter, "==", "=="],
  ["列表", List, "- ", ""],
  ["编号", ListOrdered, "1. ", ""],
  ["待办", ListChecks, "- [ ] ", ""],
  ["引用", Quote, "> ", ""],
  ["链接", Link, "[", "](https://)"],
  ["图片", ImagePlus, "", ""],
  ["行内代码", Code, "`", "`"],
  ["代码块", SquareCode, "```\n", "\n```"],
  ["表格", Table2, "| 列一 | 列二 |\n| --- | --- |\n| 内容 | 内容 |\n", ""],
  ["公式", Sigma, "$$\n", "\n$$"],
  ["分割线", Minus, "\n---\n", ""],
] as const;
export function MarkdownEditor({ doc }: { doc: Doc }) {
  const ref = useRef<EditorView | null>(null),
    picker = useRef<HTMLInputElement>(null);
  const ops: [string, typeof Bold, string, string][] = [
    ...core.map(([a, b, c, d]): [string, typeof Bold, string, string] => [
      a,
      b,
      c,
      d,
    ]),
    ...[
      [tr("三级标题", "Heading 3"), "### ", ""],
      [tr("提示", "Callout"), "::: tip\n", "\n:::"],
      [tr("脚注", "Footnote"), "[^1]\n\n[^1]: ", ""],
      [tr("定义列表", "Definition list"), "Term\n: ", ""],
      ["Mermaid", "```mermaid\ngraph LR\n  A --> B", "\n```"],
      [
        tr("折叠详情", "Details"),
        "<details><summary>Title</summary>\n\n",
        "\n\n</details>",
      ],
      [tr("视频", "Video"), "[@video](https://", ")"],
      [tr("音频", "Audio"), "[@audio](https://", ")"],
      [tr("下划线", "Underline"), "++", "++"],
      [tr("上标", "Superscript"), "^", "^"],
      [tr("下标", "Subscript"), "~", "~"],
      [tr("行内公式", "Inline math"), "$", "$"],
      [tr("缩写", "Abbreviation"), "*[HTML]: ", ""],
    ].map(([a, b, c]): [string, typeof Bold, string, string] => [
      a,
      Braces,
      b,
      c,
    ]),
  ];
  const pluginStart = ops.length;
  const commands = pluginCommands(prefs.plugins);
  for (const c of commands) ops.push([c.title, Puzzle, "", ""]);
  if (prefs.aiEnabled) ops.push(["AI", Sparkles, "", ""]);
  const [query, filter] = useState(""),
    [active, select] = useState(0);
  const matches = ops
    .map(([title, Icon], i) => ({ title, Icon, i }))
    .filter(({ title }) =>
      t(title).toLowerCase().includes(query.toLowerCase()),
    );
  const [slash, setSlash] = useState<{
    x: number;
    y: number;
    typed: boolean;
  } | null>(null);
  useLayoutEffect(() => {
    if (!slash) return;
    const close = () => setSlash(null);
    const key = (ev: KeyboardEvent) => {
      if (
        ev.isComposing ||
        !matches.length ||
        !["Enter", "ArrowUp", "ArrowDown", "Escape"].includes(ev.key)
      )
        return;
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.key === "Escape") return close();
      if (ev.key === "Enter")
        return command(matches[active % matches.length].i, slash.typed);
      select(
        (active + (ev.key === "ArrowUp" ? -1 : 1) + matches.length) %
          matches.length,
      );
    };
    document
      .querySelector(".slash .active")
      ?.scrollIntoView({ block: "nearest" });
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", close);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", close);
    };
  });
  const merged = prefs.mode === "merged",
    split = prefs.mode === "split";
  useCommands(ref, command);
  const codec = useMemo(() => {
    if (!merged)
      return {
        shrink: (v: string) => v,
        expand: (v: string) => v,
        initial: doc.text!,
      };
    const images = new Map<string, string>();
    const shrink = (value: string) =>
      value.replace(/data:image\/[\w+.-]+;base64,[A-Za-z0-9+/=]+/gi, (src) => {
        const key =
          "embedded-" +
          Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) =>
            n.toString(16).padStart(2, "0"),
          ).join("") +
          ".img";
        images.set(key, src);
        return key;
      });
    const expand = (value: string) =>
      value.replace(/embedded-[0-9a-f]{8}\.img/g, (k) => images.get(k) ?? k);
    return { shrink, expand, initial: shrink(doc.text!) };
  }, [doc]);
  const [value, setValue] = useState(codec.initial);
  useEffect(() => {
    setValue(codec.initial);
  }, [codec]);
  function insert(
    before: string,
    after = "",
    removeSlash = false,
    replaceSelection = false,
  ) {
    const v = ref.current;
    if (!v) return;
    const { from, to } = v.state.selection.main;
    const line = v.state.doc.lineAt(from);
    const start = removeSlash
      ? from -
        (v.state.sliceDoc(line.from, from).match(/\/[^\s/]*$/u)?.[0].length ??
          0)
      : from;
    const selection = replaceSelection ? "" : v.state.sliceDoc(from, to);
    before = before.replace(/\r\n?/g, "\n");
    const pos = start + before.length;
    v.dispatch({
      changes: {
        from: start,
        to: Math.max(start, to),
        insert: before + selection + after,
      },
      selection: { anchor: pos, head: pos + selection.length },
      scrollIntoView: true,
    });
    v.focus();
    setSlash(null);
  }
  function command(i: number, slash = false) {
    setSlash(null);
    if (ops[i][1] === Sparkles) {
      if (slash) insert("", "", true);
      window.dispatchEvent(new Event("harbor-ai"));
      return;
    }
    if (i === 11) {
      if (slash) insert("", "", true);
      picker.current?.click();
      return;
    }
    const v = ref.current;
    const plugin = commands[i - pluginStart];
    if (v && plugin) {
      const { from, to } = v.state.selection.main;
      const text = plugin.render(
        doc.entry.path,
        s.snap,
        plugin.selection ? v.state.sliceDoc(from, to) : "",
      );
      if (text) insert(text, "", slash, plugin.selection);
      return;
    }
    if (v && (i === 0 || i === 1) && !slash) {
      const line = v.state.doc.lineAt(v.state.selection.main.head);
      const prefix = line.text.match(/^#{1,6}\s+/)?.[0] || "";
      const mark = ops[i][2];
      v.dispatch({
        changes: {
          from: line.from,
          to: line.from + prefix.length,
          insert: mark === prefix ? "" : mark,
        },
      });
      v.focus();
      return;
    }
    let prefix: string = ops[i][2];
    if (
      v &&
      [0, 1, 6, 7, 8, 9, 13, 14, 15].includes(i) &&
      v.state.selection.main.from -
        v.state.doc.lineAt(v.state.selection.main.from).from >
        (slash ? query.length + 1 : 0)
    )
      prefix = "\n" + prefix;
    if (i === 14)
      prefix = tr(
        prefix,
        prefix
          .replace("列一", "Column 1")
          .replace("列二", "Column 2")
          .replaceAll("内容", "Cell"),
      );
    insert(prefix, ops[i][3], slash);
  }
  async function pictures(files: File[]) {
    try {
      for (const f of files) {
        if (!/^image\/(png|jpe?g|gif|webp|avif|bmp)$/i.test(f.type))
          throw Error("请插入 PNG、JPEG、GIF、WebP、AVIF 或 BMP 图片");
        if (f.size > 30e6) throw Error("图片超过 30 MB");
        const bytes = new Uint8Array(await f.arrayBuffer());
        if (s.doc !== doc) return;
        let src = "";
        if (
          prefs.embed &&
          doc.text!.length + Math.ceil((bytes.length * 4) / 3) > 49_000_000
        )
          throw Error("嵌入后会超过 50 MB，请改为单独保存图片");
        if (prefs.embed)
          src = codec.shrink("data:" + f.type + ";base64," + base64(bytes));
        else {
          const filename = Date.now() + "-" + f.name;
          if (
            s.remote &&
            !confirm(
              tr(
                "将图片作为单独文件提交到 ",
                "Commit the image as a separate file to ",
              ) +
                s.snap.repo +
                " / " +
                s.snap.branch +
                "？",
            )
          )
            return;
          if (
            !(await s.run(() =>
              s.write(
                undefined,
                join(parent(doc.entry.path), filename),
                bytes,
                "添加图片 " + filename,
              ),
            ))
          )
            return;
          src = encodeURIComponent(filename)
            .replaceAll("(", "%28")
            .replaceAll(")", "%29");
        }
        if (s.doc === doc)
          insert(
            "\n\n![" + f.name.replace(/[\[\]]/g, "") + "](" + src + ")\n\n",
          );
      }
    } catch (e) {
      s.error = String(e);
      s.emit();
    }
  }
  const extensions = useMemo(
    () => [
      ...sectionFolds,
      EditorView.contentAttributes.of({
        spellcheck: String(prefs.spell),
        autocorrect: prefs.spell ? "on" : "off",
      }),
      ...(prefs.syntax
        ? [
            linter((v) => {
              const diagnostics: import("@codemirror/lint").Diagnostic[] = [];
              let marker = "",
                at = 0;
              for (let n = 1; n <= v.state.doc.lines; n++) {
                const line = v.state.doc.line(n),
                  m = line.text.match(/^ {0,3}(~{3,}|`{3,})(.*)$/);
                if (m) {
                  if (!marker) {
                    marker = m[1];
                    at = line.from;
                  } else if (m[1].startsWith(marker) && !m[2].trim())
                    marker = "";
                } else if (!marker && /^#{1,6}[^#\s]/.test(line.text))
                  diagnostics.push({
                    from: line.from,
                    to: line.to,
                    severity: "warning",
                    message: tr(
                      "标题标记后需要空格",
                      "Add a space after the heading marker",
                    ),
                    actions: [
                      {
                        name: tr("修复", "Fix"),
                        apply: (v, from) => {
                          const pos =
                            from +
                            v.state.doc.lineAt(from).text.match(/^#+/)![0]
                              .length;
                          v.dispatch({ changes: { from: pos, insert: " " } });
                        },
                      },
                    ],
                  });
              }
              if (marker)
                diagnostics.push({
                  from: at,
                  to: at + marker.length,
                  severity: "warning",
                  message: tr("代码块未闭合", "Unclosed code fence"),
                });
              return diagnostics;
            }),
          ]
        : []),
      ...(prefs.wrap ? [EditorView.lineWrapping] : []),
      ...(merged
        ? [
            focused,
            EditorView.focusChangeEffect.of((_, v) => focusEffect.of(v)),
            live(doc.entry.path, codec.expand),
          ]
        : [dataFolds]),
      Prec.highest(
        keymap.of(
          ["Mod-b", "Mod-i", "Mod-k"].map((key, i) => ({
            key,
            run: () => {
              command([2, 3, 10][i]);
              return true;
            },
          })),
        ),
      ),
      EditorView.clipboardOutputFilter.of((v) => codec.expand(v)),
      EditorView.clipboardInputFilter.of((v) => codec.shrink(v)),
      EditorView.domEventHandlers({
        paste(ev) {
          const imgs = Array.from(ev.clipboardData?.files || []).filter((f) =>
            f.type.startsWith("image/"),
          );
          if (!imgs.length) return false;
          ev.preventDefault();
          void pictures(imgs);
          return true;
        },
        drop(ev, v) {
          const imgs = Array.from(ev.dataTransfer?.files || []);
          if (!imgs.length || imgs.some((f) => !f.type.startsWith("image/")))
            return false;
          ev.preventDefault();
          ev.stopPropagation();
          const pos = v.posAtCoords({ x: ev.clientX, y: ev.clientY });
          if (pos != null) v.dispatch({ selection: { anchor: pos } });
          void pictures(imgs);
          return true;
        },
        keydown(ev) {
          if (ev.key === "Escape") setSlash(null);
          return false;
        },
      }),
      EditorView.updateListener.of((u) => {
        if (u.docChanged || u.selectionSet) {
          const head = u.state.selection.main.head,
            line = u.state.doc.lineAt(head);
          const match = line.text.match(/(?:^|\s)\/([^\s/]*)$/);
          if (
            prefs.slash &&
            match &&
            head === line.to &&
            u.state.selection.main.empty
          ) {
            filter(match[1]);
            select(0);
            requestAnimationFrame(() => {
              if (!u.view.dom.isConnected || u.view.state.doc !== u.state.doc)
                return;
              const rect = u.view.coordsAtPos(head);
              if (rect)
                setSlash({
                  typed: true,
                  x: Math.min(innerWidth - 226, rect.left),
                  y: Math.min(innerHeight - 320, rect.bottom + 5),
                });
            });
          } else setSlash(null);
        }
      }),
    ],
    [doc, merged, prefs.wrap, prefs.spell, prefs.syntax],
  );
  return (
    <>
      <div className="tools">
        <input
          type="file"
          accept="image/*"
          ref={picker}
          multiple
          hidden
          onChange={(ev) => {
            void pictures(Array.from(ev.target.files || []));
            ev.target.value = "";
          }}
        />
        {ops.slice(0, 14).map(([title, Icon], i) => (
          <button
            key={title}
            title={[
              t(title),
              [
                shortcut("⌥⌘1"),
                shortcut("⌥⌘2"),
                shortcut("⌘B"),
                shortcut("⌘I"),
                shortcut("⇧⌘X"),
                "",
                "",
                "",
                shortcut("⇧⌘L"),
                "",
                shortcut("⌘K"),
                shortcut("⇧⌘I"),
              ][i],
            ]
              .filter(Boolean)
              .join("  ")}
            onMouseDown={(ev) => ev.preventDefault()}
            onClick={() => command(i)}
          >
            <Icon />
          </button>
        ))}
        <button
          title={tr("更多格式", "More formatting")}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            filter("");
            select(0);
            setSlash({
              x: Math.min(innerWidth - 220, r.left),
              y: r.bottom,
              typed: false,
            });
          }}
        >
          <Ellipsis />
        </button>
      </div>
      <div
        className={
          "writing " + (merged ? "merged" : split ? "split" : "source")
        }
      >
        <CodeMirror
          theme={
            document.documentElement.dataset.theme === "dark" ? "dark" : "light"
          }
          className="code plain"
          height="100%"
          value={value}
          extensions={extensions}
          onCreateEditor={(v) => (ref.current = v)}
          basicSetup={{
            drawSelection: false,
            lineNumbers: !merged && prefs.numbers,
            foldGutter: false,
            highlightActiveLine: false,
            autocompletion: false,
          }}
          onChange={(v) => {
            setValue(v);
            s.change(codec.expand(v));
          }}
        />
        {split && <Article doc={doc} />}
      </div>
      {slash && matches.length > 0 && (
        <div
          onPointerDown={(ev) => ev.stopPropagation()}
          className="slash"
          style={{ left: slash.x, top: slash.y }}
        >
          {matches.map(({ title, Icon, i }, index) => (
            <button
              className={active === index ? "active" : ""}
              key={i}
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={() => command(i, slash.typed)}
            >
              <Icon />
              {t(title)}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
