import { modelSelectionSchema } from "../../../shared/contracts/course.ts";
import { findCli } from "./process.mjs";
import { closeCodex, discoverCodex, runCodex } from "./codex.mjs";
import { preferredCodexModel, routeCodex } from "./codexRouting.mjs";
import { runOpenClaw } from "./openclaw.mjs";
import { runSdk } from "./sdk.mjs";
import { runDemo } from "./demo.mjs";
import { createScheduler } from "../../modules/generation/scheduler.mjs";

const efforts = ["low", "medium", "high"];
const serviceTiers = ["standard", "fast"];

function modelsFrom(ids, defaultId, tuning = {}) {
  return [...new Set([defaultId, ...(ids ?? "").split(",").map((id) => id.trim())].filter(Boolean))]
    .map((id) => ({ id, name: id, efforts: tuning.efforts ?? [], speeds: tuning.speeds ?? [] }));
}

export function createProviderRegistry({ cwd, usage, env = process.env, adapters = [] }) {
  const demo = env.ANY_DEMO === "1";
  const codexModel = env.ANY_CODEX_MODEL || "gpt-6.3-astra";
  const reuse = env.ANY_CODEX_REUSE !== "0";
  const openaiModel = env.ANY_OPENAI_MODEL || "gpt-6-astra";
  const anthropicModel = env.ANY_ANTHROPIC_MODEL || "claude-sonnet-4-6";
  const openclawModel = env.ANY_OPENCLAW_MODEL || "openai/gpt-6-astra";
  const compatibleModel = env.ANY_COMPATIBLE_MODEL || "qwen3:8b";
  const compatibleUrl = URL.parse(env.ANY_COMPATIBLE_BASE_URL?.trim() ?? "");
  const compatibleBase = compatibleUrl && ["http:", "https:"].includes(compatibleUrl.protocol) &&
    !compatibleUrl.username && !compatibleUrl.password && !compatibleUrl.search && !compatibleUrl.hash ?
    compatibleUrl.href.replace(/\/+$/, "") : undefined;
  const compatLocal = !!compatibleBase && ["localhost", "127.0.0.1", "[::1]"].includes(compatibleUrl.hostname);
  const codex = findCli("codex", env);
  const openclaw = findCli("openclaw", env);
  const defaultProvider = demo ? "demo" : "codex";
  const connections = new Map([
    ["codex", { id: "codex", name: "Codex", available: Boolean(codex), command: codex, defaultModel: codexModel, pinned: Boolean(env.ANY_CODEX_MODEL),
      local: false, setup: "Install and sign in to Codex.", models: modelsFrom(env.ANY_CODEX_MODELS, codexModel, { efforts, speeds: serviceTiers }), run: runCodex }],
    ["openai", { id: "openai", kind: "openai", name: "OpenAI API", available: Boolean(env.OPENAI_API_KEY), apiKey: env.OPENAI_API_KEY,
      defaultModel: openaiModel, local: false, setup: "Set OPENAI_API_KEY on the server.",
      models: modelsFrom(env.ANY_OPENAI_MODELS ?? "gpt-6.3-astra", openaiModel) }],
    ["anthropic", { id: "anthropic", kind: "anthropic", name: "Anthropic", available: Boolean(env.ANTHROPIC_API_KEY), apiKey: env.ANTHROPIC_API_KEY,
      defaultModel: anthropicModel, local: false, setup: "Set ANTHROPIC_API_KEY on the server.",
      models: modelsFrom(env.ANY_ANTHROPIC_MODELS, anthropicModel) }],
    ["compatible", { id: "compatible", kind: "compatible", name: "OpenAI-compatible / Ollama", available: Boolean(compatibleBase),
      apiKey: env.ANY_COMPATIBLE_API_KEY, baseURL: compatibleBase, defaultModel: compatibleModel, local: compatLocal,
      setup: "Set ANY_COMPATIBLE_BASE_URL and ANY_COMPATIBLE_MODEL on the server.",
      models: modelsFrom(env.ANY_COMPATIBLE_MODELS, compatibleModel) }],
    ["openclaw", { id: "openclaw", name: "OpenClaw", available: Boolean(openclaw), command: openclaw, defaultModel: openclawModel, local: false,
      setup: "Install and configure the OpenClaw CLI.", models: modelsFrom(env.ANY_OPENCLAW_MODELS, openclawModel, { efforts }), run: runOpenClaw }],
  ]);
  if (demo) connections.set("demo", { id: "demo", name: "Demo", available: true, defaultModel: "sample-tutor",
    models: modelsFrom("", "sample-tutor"), local: false, run: runDemo });

  for (const adapter of adapters) {
    if (connections.has(adapter.id)) throw new Error("Duplicate model provider: " + adapter.id);
    connections.set(adapter.id, adapter);
  }
  const schedule = createScheduler();
  let refresh;
  let listedAt = 0;

  // A turn should never wait for an unrelated adapter's network discovery.
  // Coalesce the UI catalog request and concurrent generation startup.
  let codexRefresh;
  let codexListedAt = 0;
  function refreshCodex() {
    const connection = connections.get("codex");
    if (demo || !connection.available || Date.now() - codexListedAt < 120_000) return;
    if (codexRefresh) return codexRefresh;
    codexRefresh = discoverCodex({ cwd, command: connection.command, reuse }).then(data => {
      const found = data.filter(item => !item.hidden && (item.model || item.id)).map(item => {
        const id = item.model || item.id;
        const fast = item.serviceTiers?.some(tier => tier.id === "priority") || item.additionalSpeedTiers?.includes("fast");
        return { id, name: item.displayName || id, isDefault: item.isDefault,
          efforts: (item.supportedReasoningEfforts ?? []).map(entry => entry.reasoningEffort).filter(entry => efforts.includes(entry)),
          speeds: fast ? serviceTiers : ["standard"] };
      });
      if (found.length) {
        const configured = modelsFrom(env.ANY_CODEX_MODELS, env.ANY_CODEX_MODEL);
        connection.models = [...new Map([...configured, ...found].map(model => [model.id, model])).values()];
        connection.defaultModel = env.ANY_CODEX_MODEL || preferredCodexModel(found).id;
      }
    }).catch(() => {
      // Keep the last working catalog during a temporary CLI failure.
    }).finally(() => {
      codexRefresh = undefined;
      codexListedAt = Date.now();
    });
    return codexRefresh;
  }

  async function discover() {
    const compatible = connections.get("compatible");
    const tasks = [refreshCodex()];
    if (compatible.available) tasks.push(fetch(compatible.baseURL + "/models", {
      signal: AbortSignal.timeout(4500),
      headers: compatible.apiKey ? { Authorization: "Bearer " + compatible.apiKey } : {},
    }).then(async (response) => {
      if (!response.ok) return;
      const catalog = await response.json();
      const found = (catalog.data ?? []).filter((model) => typeof model.id === "string").map((model) => model.id);
      compatible.models = modelsFrom([env.ANY_COMPATIBLE_MODELS, ...found].filter(Boolean).join(","), compatible.defaultModel);
    }).catch(() => {}));
    for (const adapter of adapters) {
      if (!adapter.available || !adapter.listModels) continue;
      tasks.push(Promise.resolve().then(() => adapter.listModels({ cwd, signal: AbortSignal.timeout(5000) })).then((models) => {
        if (models.some((model) => model.id === adapter.defaultModel)) adapter.models = models;
      }).catch(() => {}));
    }
    await Promise.all(tasks);
    listedAt = Date.now();
  }
  const publicEntry = ({ id, name, available, defaultModel, models, local, setup }) => ({
    id, name, available, defaultModel, models, local, setup,
  });

  function select(options = {}, legacyProvider) {
    let provider = options.provider ?? (connections.has(legacyProvider) ? legacyProvider : defaultProvider);
    if (demo && !options.provider && (!legacyProvider || legacyProvider === "codex")) provider = "demo";
    const connection = connections.get(provider);
    if (!connection?.available) throw new Error(connection?.setup || "Choose a configured model provider.");
    const model = connection.models.find((candidate) => candidate.id === (options.model ?? connection.defaultModel));
    // A saved Codex model or speed may have left this account's catalog.
    // Stay on the same provider and select only advertised capabilities.
    if (provider === "codex" && (!model || (options.effort && !model.efforts.includes(options.effort)) ||
        (options.speed && !model.speeds.includes(options.speed)))) {
      return routeCodex({ provider, model: options.model ?? connection.defaultModel, effort: options.effort, speed: options.speed }, connection);
    }
    if (!model) throw new Error("Choose a model available for this provider.");
    const effort = options.effort ?? (model.efforts.includes("medium") ? "medium" : model.efforts[0]);
    const speed = options.speed ?? model.speeds[0];
    if (effort && !model.efforts.includes(effort)) throw new Error("This model does not support that reasoning level.");
    if (speed && !model.speeds.includes(speed)) throw new Error("This model does not support that speed.");
    return { provider, model: model.id, effort, speed };
  }

  async function listModels() {
    if (!refresh && Date.now() - listedAt > 120_000) refresh = discover().finally(() => { refresh = undefined; });
    await refresh;
    return { defaultProvider, connections: [...connections.values()].map(publicEntry) };
  }

  function selectionFor(options, legacyProvider) {
    return options?.provider && options?.model ? modelSelectionSchema.parse(options) : select(options, legacyProvider);
  }

  const supportsImageInput = (provider) => ["codex", "openai", "anthropic"].includes(provider) || connections.get(provider)?.imageInput === true;

  async function generate(selection, task, prompt, onUpdate, { signal, maxOutputTokens, image, planning = false }) {
    const connection = connections.get(selection.provider);
    if (!connection?.available) throw new Error("Reconnect this course’s model provider.");
    const lane = planning ? "course-plan" : task;
    return schedule(connection, lane, signal, async signal => {
      if (connection.id === "codex") {
        await refreshCodex();
        signal?.throwIfAborted();
        selection = routeCodex(selection, connection, lane);
      }
      const started = performance.now();
      let first;
      let report;
      let succeeded = false;
      try {
        const checkSize = (text) => {
          if (maxOutputTokens && text.length > maxOutputTokens * 16) {
            throw new Error("The model exceeded the response size for this step.");
          }
        };
        const update = (text) => {
          if (signal?.aborted) return;
          checkSize(text);
          if (text.trim()) first ??= Math.round(performance.now() - started);
          onUpdate(text);
        };
        signal?.throwIfAborted();
        const options = { ...selection, signal, maxOutputTokens, image, cwd, command: connection.command,
          ...(connection.id === "codex" && { reuse }),
          onUsage: (value) => { report = value; } };
        const result = connection.run ? await connection.run(prompt, update, options) : await runSdk(connection, prompt, update, options);
        signal?.throwIfAborted();
        checkSize(result);
        succeeded = true;
        return result;
      } finally {
        usage?.record({ task, provider: connection.id, model: selection.model, inputBytes: Buffer.byteLength(prompt),
          durationMs: Math.round(performance.now() - started), firstOutputMs: first, succeeded, ...report });
      }
    });
  }

  return { close: () => closeCodex(cwd), listModels, supportsImageInput,
    getCapabilities: (id) => connections.has(id) ? publicEntry(connections.get(id)) : null, select, selectionFor, generate };
}
