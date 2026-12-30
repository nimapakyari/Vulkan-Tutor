# Add a model adapter

The model registry owns model selection, feature discovery, scheduling and usage. Adaptations for provider-specific requests live in [server/adapters/ai](../server/adapters/ai). Register a connection by passing `providerAdapters` to [createApi](../server/api.mjs) or `adapters` to [createProviderRegistry](../server/adapters/ai/registry.mjs).

A connection has `id`, `name`, `available`, `defaultModel`, `local`, `models` and `run`. Each model entry has an `id`, a display `name`, `efforts` and `speeds`. Empty capability arrays hide the corresponding controls. Set `setup` to describe how to connect an unavailable provider. An optional `listModels({ cwd, signal })` can refresh the model catalog.

```js
const adapter = {
  id: "tutor-test",
  name: "Tutor test",
  available: true,
  defaultModel: "fixture",
  local: true,
  models: [{ id: "fixture", name: "Fixture", efforts: [], speeds: [] }],
  async run(prompt, onUpdate, { signal, model, onUsage }) {
    signal.throwIfAborted();
    const output = "Fixture response for " + model;
    onUpdate(output);
    return output;
  },
};
```

Call `onUpdate` with accumulated text. Return the complete text, or throw on a provider failure. Pass the given signal to model requests and stop processing promptly after cancellation. If the provider reports usage, call `onUsage` with numeric `inputTokens`, `outputTokens` and `cachedInputTokens` where available. The registry records timing and counts without storing prompt content. Provider keys stay in server configuration, never in the capability response.

Choose model settings that correspond to supported options. A recorded job keeps its provider and model preference. With Codex, Vulkan checks the current model catalog, prefers Astra by default and uses low reasoning for live replies and high reasoning for roadmap planning when supported. A custom model outside the default and Astra family keeps its supported effort. The service tier is independent of reasoning.

Codex uses the signed-in CLI's App Server over stdio. Each request gets an ephemeral thread with read-only sandboxing, approvals disabled, and the CLI's configured MCP servers, hooks, plugins and connected apps disabled for tutoring. Requests share one App Server per workspace by default, with separate threads and per-turn interruption. It closes after a minute of inactivity. Set `ANY_CODEX_REUSE=0` to disable reuse. After building the app, run `npm run benchmark -- --codex` to measure a fresh process and add `--reuse` to measure process reuse.

On Windows, Vulkan can launch a native executable or the JavaScript entry provided by a global npm install. To select a specific installation, point `ANY_CODEX_BIN` or `ANY_OPENCLAW_BIN` at its `.exe` or JavaScript entry.
