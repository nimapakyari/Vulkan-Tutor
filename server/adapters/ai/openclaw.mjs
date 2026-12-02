import { start, errorOutput } from "./process.mjs";

export function runOpenClaw(prompt, onUpdate, options) {
  const args = ["agent", "exec", "--no-auth-env-only", "--config-override",
    '{"tools":{"profile":"minimal","deny":["*"]},"agents":{"defaults":{"contextInjection":"never"}}}', "--model", options.model || process.env.ANY_OPENCLAW_MODEL || "openai/gpt-6-astra",
    "--thinking", options.effort || "low", "--timeout", "190", "--json", "--cwd", options.cwd, "--message-file", "-"];
  return new Promise((resolve, reject) => {
    const child = start(options.command, args, options);
    const getError = errorOutput(child);
    let stdout = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
    child.on("error", reject);
    child.on("close", (code) => {
      try {
        const match = /(?:^|\n)\{\s*"ok"\s*:/.exec(stdout);
        const json = JSON.parse(match ? stdout.slice(match.index).trim() : stdout.trim());
        if (code || !json.ok || typeof json.final !== "string" || !json.final.trim()) {
          return reject(new Error(json.error?.message || getError() || "OpenClaw did not return a lesson."));
        }
        if (json.usage) options.onUsage?.({ inputTokens: json.usage.input, outputTokens: json.usage.output });
        onUpdate(json.final);
        resolve(json.final);
      } catch {
        reject(new Error(getError() || "Could not read the OpenClaw result."));
      }
    });
    child.stdin.end(prompt);
  });
}
