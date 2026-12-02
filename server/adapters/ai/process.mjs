import { spawn } from "node:child_process";
import { accessSync, constants, statSync } from "node:fs";
import { delimiter, extname, resolve } from "node:path";

const bundledCodex = "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex";
const macPaths = process.platform === "darwin" ? ["/opt/homebrew/bin", "/usr/local/bin"] : [];
const windows = process.platform === "win32";
const nodeFile = /\.[cm]?js$/i;
const npmEntries = { codex: "@openai/codex/bin/codex.js", openclaw: "openclaw/openclaw.mjs" };

function isRunnable(file) {
  try {
    accessSync(file, nodeFile.test(file) ? constants.R_OK : constants.X_OK);
    return statSync(file).isFile();
  } catch { return false; }
}

export function findCli(name, env = process.env) {
  const override = env[`ANY_${name.toUpperCase()}_BIN`];
  const dirs = [...macPaths, ...(env.PATH ?? "").split(delimiter).filter(Boolean)];
  const command = override || name;
  const bases = /[/\\]/.test(command) ? [resolve(command)] : dirs.map((dir) => resolve(dir, command));
  const candidates = windows ? bases.flatMap((base) => {
    if (!extname(base)) return [base + ".exe", base + ".com"];
    return /\.(exe|com|[cm]?js)$/i.test(base) ? [base] : [];
  }) : bases;
  if (!override && name === "codex" && process.platform === "darwin") candidates.unshift(bundledCodex);
  if (windows && !override) {
    // The npm JavaScript entry can run directly under Node on Windows.
    candidates.push(...dirs.map((dir) => resolve(dir, "node_modules", npmEntries[name])));
  }
  return candidates.find(isRunnable);
}

export function start(command, args, { cwd, signal }) {
  const node = nodeFile.test(command);
  return spawn(node ? process.execPath : command, node ? [command, ...args] : args, {
    cwd,
    signal,
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
    env: macPaths.length ? { ...process.env, PATH: [...macPaths, process.env.PATH ?? ""].join(delimiter) } : process.env,
  });
}

export function errorOutput(child) {
  let detail = "";
  child.stderr.setEncoding("utf8").on("data", (chunk) => { detail = (detail + chunk).slice(-3000); });
  child.stdin.on("error", () => {});
  return () => detail;
}
