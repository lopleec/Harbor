import { mac } from "./platform";
import { lazy, Suspense } from "react";
const Rich = lazy(() => import("./Rich"));
import { jsonParseLinter } from "@codemirror/lang-json";
import { linter } from "@codemirror/lint";
const PortablePreview = lazy(() => import("./PortablePreview"));
import { useEffect, useRef, useState, useMemo } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { languages } from "@codemirror/language-data";
import { LanguageDescription } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { MarkdownEditor } from "./MarkdownEditor";
import { hydrate, render } from "./markdown";
import { useCommands, sectionFolds } from "./editing";
import { t, tr } from "./locale";
import { prefs } from "./settings";

import Papa from "papaparse";
import { isTauri, invoke } from "@tauri-apps/api/core";
import { Doc, ext, name, store as s, base64, markdown } from "./store";

function Code({ doc }: { doc: Doc }) {
  const ref = useRef<EditorView | null>(null);
  useCommands(ref);
  const file = name(doc.entry.path);
  const [lang, setLang] = useState<any[]>([]);
  useEffect(() => {
    let live = true;
    const l =
      LanguageDescription.matchFilename(languages, file) ??
      LanguageDescription.matchLanguageName(languages, ext(file), false);
    l?.load()
      .then((x) => {
        if (live) setLang([x]);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [file]);
  const extensions = useMemo(
    () => [
      ...(prefs.wrap ? [EditorView.lineWrapping] : []),
      ...(ext(file) === "txt" ? sectionFolds : []),
      EditorView.contentAttributes.of({
        spellcheck: String(prefs.spell && ext(file) === "txt"),
        autocorrect: prefs.spell && ext(file) === "txt" ? "on" : "off",
      }),
      ...(prefs.syntax ? lang : []),
      ...(prefs.syntax && ext(file) === "json"
        ? [linter(jsonParseLinter())]
        : []),
    ],
    [lang, prefs.wrap, prefs.syntax, prefs.spell],
  );
  const plain = markdown(file) || ext(file) === "txt";
  return (
    <CodeMirror
      height="100%"
      className={"code " + (plain ? "plain" : "")}
      theme={
        document.documentElement.dataset.theme === "dark" ? "dark" : "light"
      }
      onCreateEditor={(v) => (ref.current = v)}
      readOnly={s.remote && s.grant.readonly}
      value={doc.text}
      extensions={extensions}
      basicSetup={{
        drawSelection:false,
        lineNumbers: prefs.numbers && !plain,
        foldGutter: !plain,
        highlightActiveLine: !plain,
        autocompletion: prefs.syntax && !plain,
      }}
      onChange={(v) => s.change(v)}
    />
  );
}
export function Article({ doc }: { doc: Doc }) {
  const ref = useRef<HTMLElement>(null);
  const html = useMemo(() => render(doc.text!), [doc.text]);
  useEffect(
    () => hydrate(ref.current!, doc.entry.path),
    [html, doc.entry.path, s.snap.head, prefs.external],
  );
  return (
    <div className="scroll">
      <article className="prose" ref={ref} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
function Table({ text }: { text: string }) {
  const rows = useMemo(
    () =>
      Papa.parse<string[]>(text, { preview: 5000, skipEmptyLines: true }).data,
    [text],
  );
  return (
    <div className="scroll">
      <table>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 5000 && (
        <p>{tr("仅预览前 5000 行", "Showing the first 5,000 rows")}</p>
      )}
    </div>
  );
}
function Native({ doc, hidden }: { doc: Doc; hidden: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [issue, setIssue] = useState("");
  const bounds = () => {
    const { x, y, width, height } = box.current!.getBoundingClientRect();
    return [x, y, width, height];
  };
  useEffect(() => {
    if (!isTauri()) return;
    const onError = (e: unknown) => setIssue(String(e));
    invoke("inline_preview", {
      mode: 1,
      rect: bounds(),
      name: name(doc.entry.path),
      data: base64(doc.bytes),
    }).catch(onError);
    return () => {
      void invoke("inline_preview", { mode: 0, rect: [0, 0, 0, 0] });
    };
  }, [doc]);
  useEffect(() => {
    if (!isTauri()) return;
    const update = () => {
      if (box.current)
        void invoke("inline_preview", { mode: hidden ? 3 : 2, rect: bounds() });
    };
    update();
    const o = new ResizeObserver(update);
    o.observe(box.current!);
    return () => o.disconnect();
  }, [doc, hidden]);
  return (
    <div className="native" ref={box}>
      {(issue || !isTauri()) && (
        <p>{t(issue) || tr("在 Mac 上快速查看", "Use Quick Look on Mac")}</p>
      )}
    </div>
  );
}
function Photo({ doc }: { doc: Doc }) {
  const [zoom, setZoom] = useState(false);
  const [url, set] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(
      new Blob([doc.bytes.slice()], { type: "image/" + ext(doc.entry.path) }),
    );
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [doc]);
  return (
    <div
      className={"photo " + (zoom ? "zoom" : "")}
      onClick={() => setZoom(!zoom)}
    >
      <img src={url} alt={name(doc.entry.path)} />
    </div>
  );
}
export function Document({ doc, hidden }: { doc: Doc; hidden: boolean }) {
  const path = doc.entry.path;
  if (doc.text !== undefined) {
    if (markdown(path))
      return (!["merged", "rich"].includes(prefs.mode) && s.preview) ||
        (s.remote && s.grant.readonly) ? (
        <Article doc={doc} />
      ) : prefs.mode === "rich" ? (
        <Suspense fallback={null}>
          <Rich key={String(prefs.spell) + prefs.external} doc={doc} />
        </Suspense>
      ) : (
        <MarkdownEditor key={prefs.mode + String(prefs.external)} doc={doc} />
      );
    if (s.preview && ["csv", "tsv"].includes(ext(path)))
      return <Table text={doc.text} />;
    return <Code doc={doc} />;
  }
  if (/\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(path))
    return <Photo doc={doc} />;
  if (!mac || ext(path) === "pdf")
    return (
      <Suspense fallback={null}>
        <PortablePreview key={doc.entry.sha} doc={doc} />
      </Suspense>
    );
  return <Native doc={doc} hidden={hidden} />;
}
