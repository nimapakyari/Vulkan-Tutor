import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { appContentPolicy } from "./server/http/transport.mjs";

const directory = fileURLToPath(new URL(".", import.meta.url));

function connectedApi() {
  let api;
  return {
    name: "vulkan-local-api",
    async configureServer(server) {
      const { createApi } = await import("./server/api.mjs");
      api = createApi({ directory });
      server.middlewares.use(api);
    },
    closeBundle: () => api?.close(),
  };
}

function offlineCoursesPlugin(offline) {
  const virtual = "virtual:vulkan-offline-courses";
  return {
    name: "vulkan-offline-courses",
    resolveId: (id) => id === virtual ? "\0" + id : undefined,
    async load(id) {
      if (id !== "\0" + virtual) return;
      if (!offline) return "export const offlineCourses = [];";
      const { offlineCourses } = await import("./previews/offline/offline-courses.mjs");
      return "export const offlineCourses = " + JSON.stringify(offlineCourses()) + ";";
    },
    writeBundle({ dir }) {
      if (offline) return rm(resolve(dir, "python-runtime"), { recursive: true, force: true });
    },
  };
}

export default defineConfig(({ mode }) => {
  const offline = mode === "offline";
  return {
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    build: { outDir: offline ? "dist-preview" : "dist" },
    server: {
      cors: false,
      headers: { "Content-Security-Policy": appContentPolicy },
      fs: {
        deny: [
          ".env", ".env.*", "*.{crt,pem,key,p12,pfx,cer,der}", ".npmrc", ".yarnrc.yml", "**/.git/**",
          "**/.any-state/**", "**/.demo-state/**", "**/*.{sqlite,sqlite3,db}{,-wal,-shm,-journal}",
        ],
      },
    },
    preview: { headers: { "Content-Security-Policy": offline ? "connect-src 'self'; " + appContentPolicy : appContentPolicy } },
    plugins: [react(), tailwindcss(), offlineCoursesPlugin(offline), ...(!offline ? [connectedApi()] : [])],
  };
});
