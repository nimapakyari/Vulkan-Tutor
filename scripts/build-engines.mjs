import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const entryPoints = {
  course: "server/modules/generation/engine.mjs",
  interaction: "server/modules/practice/engine.mjs",
  adapters: "server/adapters/index.mjs",
};
const [target, output] = process.argv.slice(2);
if (!Object.hasOwn(entryPoints, target)) throw new Error("Choose course, interaction or adapters.");
const directory = resolve(output ?? resolve(root, "node_modules/.cache/vulkan-engines"));
await build({
  absWorkingDir: root,
  entryPoints: [entryPoints[target]],
  outfile: resolve(directory, `${target}.mjs`),
  bundle: true,
  packages: "external",
  platform: "node",
  format: "esm",
  target: "node24",
});
