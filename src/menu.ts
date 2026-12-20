import { mac } from "./platform";
import {
  Menu,
  type MenuItemOptions,
  type PredefinedMenuItemOptions,
} from "@tauri-apps/api/menu";
import { isTauri } from "@tauri-apps/api/core";
import { t } from "./locale";
export type Action =
  | "settings"
  | "connect"
  | "new"
  | "folder"
  | "upload"
  | "save"
  | "export"
  | "sidebar"
  | "search"
  | "bigger"
  | "smaller"
  | "fold"
  | "unfold"
  | "foldAll"
  | "unfoldAll"
  | "bold"
  | "italic"
  | "link"
  | "image"
  | "heading"
  | "subheading"
  | "find"
  | "strike"
  | "task"
  | "file";
export const send = (action: Action) =>
  window.dispatchEvent(new CustomEvent("harbor-action", { detail: action }));
const sep = { item: "Separator" as const };
const native = (item: PredefinedMenuItemOptions["item"], label: string) => ({
  item,
  text: t(label),
});
const action = (
  text: string,
  code: Action,
  shortcut?: string,
): MenuItemOptions => ({
  text: t(text),
  accelerator: shortcut && "CmdOrCtrl+" + shortcut,
  action: () => send(code),
});
let current: Menu | undefined;
export async function installMenu() {
  if (!isTauri()) return;
  const menu = await Menu.new({
    items: [
      {
        text: "Harbor",
        items: [
          native({ About: { name: "Harbor" } }, "关于 Harbor"),
          sep,
          action("设置", "settings", ","),
          action("连接 GitHub", "connect"),
          sep,
          ...(mac
            ? [
                native("Hide", "隐藏 Harbor"),
                native("HideOthers", "隐藏其他"),
                native("ShowAll", "全部显示"),
              ]
            : []),
          sep,
          native("Quit", "退出 Harbor"),
        ],
      },
      {
        text: t("文件"),
        items: [
          action("新建 Markdown", "new", "N"),
          action("新建文件", "file", "Alt+N"),
          action("新建文件夹", "folder", "Shift+N"),
          sep,
          action("上传文件…", "upload", "O"),
          action("导出…", "export", "Shift+E"),
          action("立即同步", "save", "S"),
          sep,
          native("CloseWindow", "关闭窗口"),
        ],
      },
      {
        text: t("编辑"),
        items: [
          native("Undo", "撤销"),
          native("Redo", "重做"),
          sep,
          native("Cut", "剪切"),
          native("Copy", "复制"),
          native("Paste", "粘贴"),
          native("SelectAll", "全选"),
          sep,
          action("查找", "find", "F"),
          action("搜索文件…", "search", "P"),
        ],
      },
      {
        text: t("格式"),
        items: [
          action("一级标题", "heading", "Alt+1"),
          action("二级标题", "subheading", "Alt+2"),
          sep,
          action("粗体", "bold", "B"),
          action("斜体", "italic", "I"),
          action("删除线", "strike", "Shift+X"),
          action("链接", "link", "K"),
          action("待办", "task", "Shift+L"),
          action("插入图片", "image", "Shift+I"),
        ],
      },
      {
        text: t("显示"),
        items: [
          action("切换侧边栏", "sidebar", "Shift+B"),
          action("放大", "bigger", "="),
          action("缩小", "smaller", "-"),
          sep,
          action("折叠当前段落", "fold", "Alt+["),
          action("展开当前段落", "unfold", "Alt+]"),
          action("全部折叠", "foldAll", "Shift+["),
          action("全部展开", "unfoldAll", "Shift+]"),
          sep,
          ...(mac ? [native("Fullscreen", "进入全屏")] : []),
        ],
      },
      {
        text: t("窗口"),
        items: [
          native("Minimize", "最小化"),
          ...(mac
            ? [
                native("Zoom", "缩放"),
                native("BringAllToFront", "前置全部窗口"),
              ]
            : []),
        ],
      },
    ],
  });
  await menu.setAsAppMenu();
  const prev = current;
  current = menu;
  await prev?.close();
}
