import { fileURLToPath } from "node:url";
import { resolveStateDirectory } from "../server/api.mjs";
import { seedShowcase } from "./showcase.mjs";

process.env.ANY_DEMO = "1";
process.env.ANY_STATE_DIR ??= fileURLToPath(new URL("../.demo-state", import.meta.url));
if (process.argv.includes("--showcase")) {
  seedShowcase(resolveStateDirectory(fileURLToPath(new URL("../", import.meta.url)), process.env.ANY_STATE_DIR));
}
await import("../server/start.mjs");
