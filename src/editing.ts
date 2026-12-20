import { EditorView, keymap, WidgetType, Decoration } from "@codemirror/view";
import { StateField, StateEffect, EditorState, Prec } from "@codemirror/state";
import {
  foldAll,
  unfoldAll,
  foldCode,
  unfoldCode,
  foldService,
  foldGutter,
} from "@codemirror/language";
import { openSearchPanel } from "@codemirror/search";
import { Action } from "./menu";
import { tr } from "./locale";
import { useEffect, RefObject } from "react";
const actions = {
  fold: foldCode,
  unfold: unfoldCode,
  foldAll,
  unfoldAll,
  find: openSearchPanel,
};
const styles: Partial<Record<Action, number>> = {
  bold: 2,
  italic: 3,
  link: 10,
  image: 11,
  heading: 0,
  subheading: 1,
  strike: 4,
  task: 8,
};
export function useCommands(
  ref: RefObject<EditorView | null>,
  format?: (n: number) => void,
) {
  useEffect(() => {
    const run = (ev: Event) => {
      const action = (ev as CustomEvent<Action>).detail;
      const v = ref.current;
      if (!v) return;
      if (action in actions) {
        v.focus();
        actions[action as keyof typeof actions](v);
      }
      const index = styles[action];
      if (index !== undefined) format?.(index);
    };
    window.addEventListener("harbor-editor", run);
    return () => window.removeEventListener("harbor-editor", run);
  });
}
const regions = StateField.define<Map<number, number>>({
  create: compute,
  update: (prev, tr) => (tr.docChanged ? compute(tr.state) : prev),
});
function compute(state: EditorState) {
  const doc = state.doc,
    map = new Map<number, number>(),
    stack: { depth: number; end: number }[] = [];
  function close(level: number, to: number) {
    while (stack.length && stack[stack.length - 1].depth >= level) {
      const prev = stack.pop()!;
      if (to > prev.end + 1 && doc.sliceString(prev.end, to).trim())
        map.set(prev.end, to);
    }
  }
  let fence = "",
    start = 0,
    para = 0;
  for (let i = 1; i <= doc.lines; i++) {
    const line = doc.line(i),
      text = line.text;
    if (fence) {
      if (text.trim().startsWith(fence)) {
        map.set(start, line.to);
        fence = "";
      }
      continue;
    }
    const code = text.match(/^ {0,3}(`{3,}|~{3,})/);
    if (code) {
      fence = code[1];
      start = line.to;
      para = 0;
      continue;
    }
    const heading = text.match(/^ {0,3}(#{1,6})\s/);
    if (heading) {
      close(heading[1].length, line.from - 1);
      stack.push({ depth: heading[1].length, end: line.to });
      para = 0;
      continue;
    }
    if (!text.trim()) {
      para = 0;
      continue;
    }
    if (!para) para = line.to;
    else map.set(para, line.to);
  }
  close(0, doc.length);
  return map;
}
export const sectionFolds = [
  regions,
  foldGutter({
    markerDOM(open) {
      const span = document.createElement("span");
      span.className = "foldArrow";
      span.textContent = open ? "⌄" : "›";
      return span;
    },
  }),
  foldService.of((state, _, end) => {
    const to = state.field(regions).get(end);
    return to ? { from: end, to } : null;
  }),
  Prec.highest(
    keymap.of([
      { key: "Mod-Alt-[", run: foldCode },
      { key: "Mod-Alt-]", run: unfoldCode },
      { key: "Mod-Shift-[", run: foldAll },
      { key: "Mod-Shift-]", run: unfoldAll },
    ]),
  ),
];
const reveal = StateEffect.define<number>();
class Bytes extends WidgetType {
  constructor(
    readonly start: number,
    readonly size: number,
  ) {
    super();
  }
  toDOM(view: EditorView) {
    const button = document.createElement("button");
    button.className = "dataFold";
    button.type = "button";
    button.textContent = "… " + Math.ceil(this.size / 1024) + " KB";
    button.title = tr("展开 Base64 数据", "Expand Base64 data");
    button.onclick = () => view.dispatch({ effects: reveal.of(this.start) });
    return button;
  }
}
function abbreviate(state: EditorState, visible: number[]) {
  const ranges = [];
  for (const m of state.doc
    .toString()
    .matchAll(/data:image\/[\w+.-]+;base64,([A-Za-z0-9+/=]{160,})/gi)) {
    const end = m.index! + m[0].length,
      start = end - m[1].length;
    if (!visible.includes(start))
      ranges.push(
        Decoration.replace({ widget: new Bytes(start, m[1].length) }).range(
          start,
          end,
        ),
      );
  }
  return Decoration.set(ranges);
}
export const dataFolds = StateField.define({
  create: (state) => abbreviate(state, []),
  update: (value, tr) => {
    const opened = tr.effects.filter((e) => e.is(reveal)).map((e) => e.value);
    return opened.length || tr.docChanged
      ? abbreviate(tr.state, opened)
      : value;
  },
  provide: (f) => [
    EditorView.decorations.from(f),
    EditorView.atomicRanges.of((v) => v.state.field(f)),
  ],
});
