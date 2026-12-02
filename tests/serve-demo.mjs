import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";

import { demoPort } from "./demo-origin.mjs";

const state = await mkdtemp(join(tmpdir(), "any-e2e-"));
const child = spawn(process.execPath, ["server/start.mjs"], {
  env: { ...process.env, ANY_DEMO: "1", ANY_DEMO_DELAY_MS: "440", ANY_STATE_DIR: state, PORT: demoPort },
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill("SIGTERM"));
try {
  const [code] = await once(child, "exit");
  process.exitCode = code ?? 0;
} finally {
  await rm(state, { recursive: true, force: true });
}
