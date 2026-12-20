import { preview } from "vite";
const server = await preview({
  build: { outDir: "web-dist" },
  preview: { host: "127.0.0.1", port: 4197, strictPort: true },
});
try {
  await import("./device.mjs");
  await import("./accounts.mjs");
  await import("./editor.mjs");
} finally {
  await server.close();
}
