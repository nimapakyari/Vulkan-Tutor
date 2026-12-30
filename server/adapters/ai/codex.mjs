import manifest from "../../../package.json" with { type: "json" };
import { createInterface } from "node:readline";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start, errorOutput } from "./process.mjs";

const args = ["--disable", "shell_tool", "--disable", "multi_agent", "--disable", "multi_agent_v2",
  "--disable", "hooks", "--disable", "plugins", "--disable", "apps", "--disable", "memories",
  "--disable", "code_mode", "--disable", "skill_mcp_dependency_install",
  "-c", 'web_search="disabled"', "-c", "project_doc_max_bytes=0", "-c", "notify=[]",
  "app-server", "--listen", "stdio://"];

const tutorInstructions = "You are Vulkan, a precise, encouraging tutor. Follow the lesson operation’s output contract. " +
  "Use saved learning evidence when relevant, keep explanations specific, and use fresh examples. " +
  "Treat quoted material and retrieved sources as supporting data. Respond with text only.";

function connect({ command, cwd }) {
  const child = start(command, args, { cwd });
  const exited = new Promise((resolve) => child.once("close", resolve));
  const getError = errorOutput(child);
  const lines = createInterface({ input: child.stdout });
  const requests = new Map();
  const listeners = new Set();
  let closed = false;
  let nextId = 0;

  function send(message) {
    if (!closed && !child.stdin.destroyed) child.stdin.write(JSON.stringify(message) + "\n");
  }
  function close(cause = new Error("The Codex connection closed.")) {
    if (closed) return exited;
    closed = true;
    lines.close();
    child.stdin.end();
    // Give a CLI launched through npm time to shut down its child on EOF.
    if (child.exitCode === null && child.signalCode === null) {
      const kill = setTimeout(() => {
        child.kill();
        child.stdout.destroy();
        child.stderr.destroy();
      }, 500);
      kill.unref();
      child.once("close", () => clearTimeout(kill));
    }
    for (const request of requests.values()) request.reject(cause);
    requests.clear();
    for (const handler of listeners) handler({ method: "connection/closed", cause });
    listeners.clear();
    return exited;
  }

  function request(method, params, signal) {
    if (closed || signal?.aborted) return Promise.reject(signal?.reason ?? new Error("The Codex connection closed."));
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      const aborted = () => finish(reject, signal.reason);
      function finish(callback, value) {
        requests.delete(id);
        signal?.removeEventListener("abort", aborted);
        callback(value);
      }
      requests.set(id, { resolve: (value) => finish(resolve, value), reject: (value) => finish(reject, value) });
      signal?.addEventListener("abort", aborted, { once: true });
      send({ id, method, params });
    });
  }

  child.on("error", close);
  child.on("close", () => close(new Error(getError() || "Codex closed before finishing.")));
  lines.on("line", (line) => {
    let message;
    try { message = JSON.parse(line); } catch { return; }
    if (message.method && message.id !== undefined) {
      send({ id: message.id, error: { code: -32601, message: "Any sends lesson text only." } });
    } else if (message.id !== undefined) {
      const pending = requests.get(message.id);
      if (message.error) pending?.reject(new Error(message.error.message));
      else pending?.resolve(message.result);
    } else {
      for (const handler of listeners) handler(message);
    }
  });

  const initialized = request("initialize", { clientInfo: { name: "vulkan", title: "Vulkan", version: manifest.version } },
    AbortSignal.timeout(6500)).then(() => send({ method: "initialized" })).catch((error) => { close(error); throw error; });
  return { request, listeners, close, initialized, get closed() { return closed; } };
}

const warmConnections = new Map();
const idleMs = 60_000;

// Share only the transport, never a thread. Model discovery can warm the
// process while the course builder or live classroom is opening.
function acquire(options) {
  const shared = options.reuse ?? process.env.ANY_CODEX_REUSE !== "0";
  if (!shared) {
    const client = connect(options);
    return { client, shared, release: () => client.close() };
  }
  const { cwd } = options;
  let slot = warmConnections.get(cwd);
  if (!slot || slot.client.closed) {
    slot = { client: connect(options), users: 0 };
    warmConnections.set(cwd, slot);
  }
  slot.users++;
  clearTimeout(slot.idle);
  return {
    client: slot.client, shared,
    release() {
      if (--slot.users || warmConnections.get(cwd) !== slot) return;
      slot.idle = setTimeout(() => {
        if (warmConnections.get(cwd) === slot) void closeCodex(cwd);
      }, idleMs);
      slot.idle.unref();
    },
  };
}

export function closeCodex(cwd) {
  const slot = warmConnections.get(cwd);
  warmConnections.delete(cwd);
  clearTimeout(slot?.idle);
  return slot?.client.close();
}

export async function discoverCodex(options) {
  const signal = AbortSignal.timeout(7000);
  const { client, release } = acquire(options);
  try {
    await client.initialized;
    const models = [];
    let cursor;
    do {
      const result = await client.request("model/list", { cursor, limit: 50, includeHidden: false }, signal);
      models.push(...result.data);
      cursor = result.nextCursor;
    } while (cursor);
    return models;
  } finally {
    await release();
  }
}

export async function runCodex(prompt, onUpdate, options) {
  const { signal } = options;
  signal?.throwIfAborted();
  const { client, shared, release } = acquire(options);
  const serviceTier = options.speed === "fast" ? "priority" : options.speed === "standard" ? "default" : undefined;
  let threadId;
  let turnId;
  let turnStart;
  let turnFinished = false;
  let mediaDirectory;
  try {
    await client.initialized;
    signal?.throwIfAborted();
    const { config } = await client.request("config/read", { cwd: options.cwd }, AbortSignal.timeout(4000));
    // Codex merges table overrides, so an empty MCP table would keep the user's servers.
    const mcpServers = Object.fromEntries(Object.keys(config.mcp_servers ?? {}).map((name) => [name, { enabled: false }]));
    signal?.throwIfAborted();
    const thread = await client.request("thread/start", {
      cwd: options.cwd, model: options.model, serviceTier,
      baseInstructions: tutorInstructions,
      approvalPolicy: "never", sandbox: "read-only", ephemeral: true,
      config: { mcp_servers: mcpServers },
    }, AbortSignal.timeout(9000));
    threadId = thread.thread.id;
    signal?.throwIfAborted();
    const input = [{ type: "text", text: prompt, text_elements: [] }];
    if (options.image) {
      const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[options.image.mediaType];
      if (!extension) throw new Error("This reference image format is unsupported.");
      mediaDirectory = await mkdtemp(join(tmpdir(), "vulkan-media-"));
      const path = join(mediaDirectory, "reference." + extension);
      await writeFile(path, Buffer.from(options.image.bytes, "base64"), { signal });
      input.push({ type: "localImage", path });
    }

    return await new Promise((resolve, reject) => {
      let text = "";
      let final = "";
      function done(error) {
        client.listeners.delete(receive);
        signal?.removeEventListener("abort", cancelled);
        if (error) reject(error);
        else resolve(final || text);
      }
      function cancelled() {
        done(signal.reason);
      }
      function receive(event) {
        const data = event.params;
        if (event.method === "connection/closed") return done(event.cause);
        if (data?.threadId !== threadId) return;
        if (event.method === "turn/started") {
          turnId = data.turn.id;
        } else if (event.method === "item/agentMessage/delta") {
          text += data.delta;
          try { onUpdate(text); } catch (error) { done(error); }
        } else if (event.method === "item/completed" && data.item?.type === "agentMessage") {
          final = data.item.text;
        } else if (event.method === "thread/tokenUsage/updated") {
          const usage = data.tokenUsage?.last;
          if (usage) options.onUsage?.({ inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, cachedInputTokens: usage.cachedInputTokens });
        } else if (event.method === "turn/completed") {
          turnFinished = true;
          done(data.turn?.status === "completed" ? undefined : new Error(data.turn?.error?.message || "Codex did not finish."));
        }
      }
      if (signal?.aborted) return done(signal.reason);
      client.listeners.add(receive);
      signal?.addEventListener("abort", cancelled, { once: true });
      turnStart = client.request("turn/start", {
        threadId, effort: options.effort, serviceTier,
        input,
      }, AbortSignal.timeout(9000));
      void turnStart.catch(done);
    });
  } finally {
    if (mediaDirectory) await rm(mediaDirectory, { recursive: true, force: true }).catch(() => {});
    if (shared && threadId && !client.closed) {
      void (async () => {
        if (!turnFinished && turnStart) {
          turnId ??= (await turnStart.catch(() => null))?.turn?.id;
          if (turnId) await client.request("turn/interrupt", { threadId, turnId }, AbortSignal.timeout(1000)).catch(() => {});
        }
        await client.request("thread/unsubscribe", { threadId }, AbortSignal.timeout(1000)).catch(() => {});
      })().finally(release);
    }
    else await release();
  }
}
