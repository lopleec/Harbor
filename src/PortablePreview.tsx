import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { Doc, ext, name, store as s } from "./store";
import { tr, t } from "./locale";
import { unzipSync, strFromU8 } from "fflate";

function Export({ doc }: { doc: Doc }) {
  return (
    <div className="native">
      <div>
        <p>{name(doc.entry.path)}</p>
        <button
          onClick={() =>
            void s.action("export").catch((e) => {
              s.error = String(e);
              s.emit();
            })
          }
        >
          <Download />
          {t("导出…")}
        </button>
      </div>
    </div>
  );
}
function Media({ doc, video }: { doc: Doc; video: boolean }) {
  const [src, set] = useState(""),
    [failed, fail] = useState(false);
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([doc.bytes.slice()]));
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [doc]);
  const Player = video ? "video" : "audio";
  return failed ? (
    <Export doc={doc} />
  ) : (
    <div className="native">
      {src && (
        <Player
          controls
          src={src}
          style={{ maxWidth: "100%", maxHeight: "70vh" }}
          onError={() => fail(true)}
        />
      )}
    </div>
  );
}

function Pdf({ doc }: { doc: Doc }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pdf, set] = useState<import("pdfjs-dist").PDFDocumentProxy>();
  const [page, go] = useState(1),
    [failed, fail] = useState(false);
  useEffect(() => {
    let live = true;
    let task: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;
    void Promise.all([
      import("pdfjs-dist/legacy/build/pdf.mjs"),
      import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
    ])
      .then(async ([lib, url]) => {
        if (!live) return;
        lib.GlobalWorkerOptions.workerSrc = url.default;
        task = lib.getDocument({
          data: doc.bytes.slice(),
          isEvalSupported: false,
          useSystemFonts: true,
        });
        const ready = await task.promise;
        if (live) set(ready);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
      void task?.destroy();
    };
  }, [doc]);
  useEffect(() => {
    if (!pdf) return;
    let live = true;
    let task: import("pdfjs-dist").RenderTask | undefined;
    void pdf
      .getPage(page)
      .then(async (p) => {
        if (!live || !canvas.current) return;
        const base = p.getViewport({ scale: 1 });
        const viewport = p.getViewport({
          scale: Math.min(2, 3000 / Math.max(base.width, base.height)),
        });
        const el = canvas.current;
        el.width = viewport.width;
        el.height = viewport.height;
        task = p.render({ canvasContext: el.getContext("2d")!, viewport });
        await task.promise;
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
      task?.cancel();
    };
  }, [pdf, page]);
  if (failed) return <Export doc={doc} />;
  return (
    <div className="portable">
      <div className="pageNav">
        <button disabled={page === 1} onClick={() => go(page - 1)}>
          <ChevronLeft />
        </button>
        {pdf ? page + " / " + pdf.numPages : t("正在打开…")}
        <button
          disabled={!pdf || page >= pdf.numPages}
          onClick={() => go(page + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      <canvas key={page} ref={canvas} />
    </div>
  );
}

function officeText(bytes: Uint8Array) {
  let size = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (
        !/^(word\/document|ppt\/slides\/slide\d+|xl\/(sharedStrings|worksheets\/sheet\d+))\.xml$/.test(
          f.name,
        )
      )
        return false;
      size += f.originalSize;
      if (size > 24_000_000) throw Error("Large document");
      return true;
    },
  });
  const xml = (k: string) => {
    const raw = strFromU8(files[k]);
    if (/<!DOCTYPE/i.test(raw)) throw Error("Invalid XML");
    return new DOMParser().parseFromString(raw, "application/xml");
  };
  const all = (e: XMLDocument | Element, tag: string) =>
    Array.from(e.getElementsByTagNameNS("*", tag));
  const text = (e: Element) =>
    all(e, "t")
      .map((n) => n.textContent)
      .join("");
  const key = "xl/sharedStrings.xml";
  const strings = files[key] ? all(xml(key), "si").map(text) : [];
  return Object.keys(files)
    .filter((k) => k !== key)
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .map((k) => {
      const x = xml(k);
      if (k.startsWith("xl/"))
        return all(x, "row")
          .slice(0, 5000)
          .map((row) =>
            all(row, "c")
              .map((cell) => {
                const value = all(cell, "v")[0]?.textContent;
                return cell.getAttribute("t") === "s"
                  ? strings[Number(value)]
                  : (value ?? text(cell));
              })
              .join("\t"),
          )
          .join("\n");
      return all(x, "p").map(text).join("\n");
    });
}
function Office({ doc }: { doc: Doc }) {
  const [pages, set] = useState<string[]>();
  useEffect(() => {
    try {
      set(officeText(doc.bytes));
    } catch {
      set([]);
    }
  }, [doc]);
  if (!pages) return <div className="native">{t("正在打开…")}</div>;
  if (!pages.some((p) => p.trim())) return <Export doc={doc} />;
  return (
    <div className="portable">
      <div className="pageNav">{tr("文本预览", "Text preview")}</div>
      {pages.map((page, i) => (
        <pre key={i}>{page}</pre>
      ))}
    </div>
  );
}
export default function PortablePreview({ doc }: { doc: Doc }) {
  const type = ext(doc.entry.path);
  if (type === "pdf") return <Pdf doc={doc} />;
  if (["docx", "pptx", "xlsx"].includes(type)) return <Office doc={doc} />;
  if (["mp4", "webm", "mov", "m4v"].includes(type))
    return <Media doc={doc} video />;
  if (["m4a", "mp3", "ogg", "wav", "flac"].includes(type))
    return <Media doc={doc} video={false} />;
  return <Export doc={doc} />;
}
