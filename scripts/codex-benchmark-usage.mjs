import childProcess from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { createInterface } from "node:readline";

const spawn = childProcess.spawn;
childProcess.spawn = function measuredSpawn(command, args, options) {
  const child = spawn.call(this, command, args, options);
  if (!args?.includes("app-server") || !child.stdout) return child;
  const calls = new Map();
  createInterface({ input: child.stdout }).on("line", (line) => {
    let message;
    try { message = JSON.parse(line); } catch { return; }
    const { threadId, tokenUsage, turn } = message.params ?? {};
    if (message.method === "thread/tokenUsage/updated" && tokenUsage?.last) calls.set(threadId, tokenUsage.last);
    if (message.method === "turn/completed" && calls.has(threadId)) {
      const { inputTokens, outputTokens, cachedInputTokens } = calls.get(threadId);
      calls.delete(threadId);
      console.log("[any-benchmark] " + JSON.stringify({ inputTokens, outputTokens, cachedInputTokens, status: turn?.status }));
    }
  });
  return child;
};
syncBuiltinESMExports();
