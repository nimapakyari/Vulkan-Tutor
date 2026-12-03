import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createApi } from "./server/api.mjs";
import { appContentPolicy } from "./server/http/transport.mjs";

const directory = fileURLToPath(new URL(".", import.meta.url));
let api;
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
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
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "vulkan-local-api",
      configureServer(server) {
        api = createApi({ directory });
        server.middlewares.use(api);
      },
      closeBundle: () => api?.close(),
    },
  ],
});
