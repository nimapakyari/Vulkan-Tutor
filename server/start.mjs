import { createServer } from "node:http";
import { stat, readFile, realpath } from "node:fs/promises";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createApi } from "./api.mjs";
import { appContentPolicy } from "./http/transport.mjs";

const directory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = await realpath(resolve(directory, "dist")).catch(() => {
  throw new Error("Run npm run build before starting Vulkan.");
});
const port = Number(process.env.PORT || 4391);
const api = createApi({ directory });
const contentTypes = {
  ".mjs": "text/javascript", ".wasm": "application/wasm", ".json": "application/json",
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf",
  ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp",
  ".mp3": "audio/mpeg", ".mp4": "video/mp4",
};

const server = createServer((request, response) => api(request, response, async () => {
  try {
    const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    if (path.split("/").some((part) => part.startsWith(".") || /\.(?:sqlite3?|db|pem|key|p12)(?:-|$)/i.test(part))) throw new Error("Not found");
    const file = await realpath(resolve(root, "." + (path === "/" ? "/index.html" : path)));
    if (!file.startsWith(root + sep) || !(await stat(file)).isFile()) throw new Error("Not found");
    const contents = await readFile(file);
    response.writeHead(200, { "Content-Type": contentTypes[extname(file)] || "application/octet-stream",
      "Content-Security-Policy": appContentPolicy,
      "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff",
      "Cache-Control": path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-store" });
    response.end(contents);
  } catch {
    if (!response.headersSent) response.writeHead(404);
    response.end("Not found");
  }
})).listen(port, "127.0.0.1", () => console.log("Vulkan · http://127.0.0.1:" + server.address().port));

server.once("error", error => {
  console.error("Vulkan could not bind its local server:", error.code);
  void api.close().finally(() => process.exit(error.code === "EADDRINUSE" ? 98 : 1));
});

let stopping = false;
const desktopParent = Number(process.env.VULKAN_DESKTOP_PARENT);
if (Number.isSafeInteger(desktopParent) && desktopParent > 1) {
  setInterval(() => {
    try { process.kill(desktopParent, 0); }
    catch { void shutdown(); }
  }, 1500).unref();
}

async function shutdown() {
  if (stopping) return;
  stopping = true;
  server.close();
  const force = setTimeout(() => process.exit(0), 3500);
  force.unref();
  try { await api.close(); }
  finally { process.exit(0); }
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
