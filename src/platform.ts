export const mac = /Mac/.test(navigator.platform);
export const shortcut = (keys: string) =>
  mac
    ? keys
    : keys
        .replaceAll("⇧", "Shift+")
        .replaceAll("⌥", "Alt+")
        .replaceAll("⌘", "Ctrl+");
document.documentElement.dataset.platform = mac ? "mac" : "desktop";
