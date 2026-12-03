import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { activityLibraries } from "../shared/practice/libraries.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "public", "activity-libs");
await mkdir(output, { recursive: true });

await Promise.all(Object.entries(activityLibraries).map(([key, library]) => build({
  stdin: {
    contents: "import " + (library.namespace ? "* as " : "") + "api from " + JSON.stringify(library.module) +
      "; globalThis[" + JSON.stringify(library.global) + "] = api;",
    resolveDir: root,
    sourcefile: key + "-activity-library.js",
  },
  outfile: resolve(output, key + ".js"),
  bundle: true,
  minify: true,
  platform: "browser",
  format: "iife",
  target: ["es2022"],
  loader: { ".jpg": "dataurl", ".glb": "dataurl" },
  legalComments: "inline",
  define: { "process.env.NODE_ENV": '"production"' },
})));
console.log("Built " + Object.keys(activityLibraries).length + " local activity libraries.");

if (!process.argv.includes("--offline")) {
  const { copyFile } = await import("node:fs/promises");
  const pythonRuntime = resolve(root, "public/python-runtime");
  await mkdir(pythonRuntime, { recursive: true });
  for (const name of ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "pyodide-lock.json", "python_stdlib.zip"]) {
    await copyFile(resolve(root, "node_modules/pyodide", name), resolve(pythonRuntime, name));
  }
}
