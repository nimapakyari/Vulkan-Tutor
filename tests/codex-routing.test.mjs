import { beforeEach, expect, it, vi } from "vitest";
import { createProviderRegistry } from "../server/adapters/ai/registry.mjs";
import { createScheduler } from "../server/modules/generation/scheduler.mjs";
import { discoverCodex, runCodex } from "../server/adapters/ai/codex.mjs";

vi.mock("../server/adapters/ai/process.mjs", () => ({ findCli: () => "/fixture/codex" }));
vi.mock("../server/adapters/ai/codex.mjs", () => ({
  discoverCodex: vi.fn(), runCodex: vi.fn(), closeCodex: vi.fn(),
}));

const available = (model, efforts = ["low", "medium", "high"]) => ({
  model, supportedReasoningEfforts: efforts.map(reasoningEffort => ({ reasoningEffort })),
});
const astra = "gpt-6.3-astra";
const catalog = [
  { ...available("gpt-6.2-sol"), isDefault: true },
  { ...available("gpt-9-astra"), hidden: true },
  available("gpt-6-astra"),
  available("gpt-6.2-astra"),
  { ...available(astra), serviceTiers: [{ id: "priority" }] },
];
const providers = (env = {}, adapters = []) => createProviderRegistry({ cwd: "/fixture", env, adapters });
const run = (registry, selection, task, options = {}) =>
  registry.generate(selection, task, "Synthetic request", () => {}, { signal: AbortSignal.timeout(3000), ...options });

beforeEach(() => {
  vi.clearAllMocks();
  discoverCodex.mockResolvedValue(catalog);
  runCodex.mockResolvedValue("Text");
});

it("uses the listed Astra model, low for speech and high for maps, without changing speed or stored preferences", async () => {
  const registry = providers();
  const original = Object.freeze(registry.select({ speed: "fast" }));
  await Promise.all([run(registry, original, "live"), run(registry, original, "course", { planning: true })]);
  await run(registry, original, "course-plan");
  await run(registry, original, "course");
  const { connections } = await registry.listModels();
  const codex = connections.find(item => item.id === "codex");
  expect(codex.defaultModel).toBe(astra);
  expect(codex.models.map(model => model.id)).not.toContain("gpt-9-astra");
  expect(discoverCodex).toHaveBeenCalledOnce();
  expect(runCodex).toHaveBeenCalledTimes(4);
  const calls = runCodex.mock.calls.map(([, , options]) => options);
  for (const options of calls) expect(options).toMatchObject({ model: astra, speed: "fast", reuse: true });
  expect(calls.map(call => call.effort)).toEqual(["low", "high", "high", "medium"]);
  expect(original.effort).toBe("medium");
});

it("falls back to a visible model and a supported effort when a previous account selection is missing", async () => {
  discoverCodex.mockResolvedValueOnce([available("other"), { ...available("fallback", ["medium"]), isDefault: true }]);
  const registry = providers({ ANY_CODEX_REUSE: "0" });
  await registry.listModels();
  const stale = { provider: "codex", model: astra, speed: "fast", effort: "high" };
  await run(registry, registry.select(stale), "course-plan");
  await run(registry, registry.selectionFor(stale), "live");
  for (const [, , options] of runCodex.mock.calls) {
    expect(options).toMatchObject({ model: "fallback", effort: "medium", speed: "standard", reuse: false });
  }
});

it("never guesses tuning levels and preserves an explicitly selected alternative provider", async () => {
  const adapter = { id: "own", name: "Local", defaultModel: "my-engine", local: true, available: true,
    models: [{ id: "my-engine", efforts: ["medium"], speeds: [] }], run: vi.fn().mockResolvedValue("OK") };
  const registry = providers({ ANY_CODEX_MODEL: "configured" }, [adapter]);
  await run(registry, registry.select({ provider: "own" }), "live");
  expect(adapter.run).toHaveBeenCalledWith("Synthetic request", expect.any(Function),
    expect.objectContaining({ model: "my-engine", effort: "medium" }));
  expect(discoverCodex).not.toHaveBeenCalled();
  await registry.listModels();
  await run(registry, registry.select({ provider: "codex" }), "course-plan");
  expect(runCodex.mock.calls[0][2]).toMatchObject({ model: "configured", effort: undefined, speed: undefined });
  await run(registry, registry.select({ provider: "codex", model: "gpt-6.2-sol", effort: "high" }), "live");
  expect(runCodex.mock.calls[1][2]).toMatchObject({ model: "gpt-6.2-sol", effort: "high" });
});

it("keeps live replies independent of background capacity without starting any operation twice", async () => {
  const schedule = createScheduler();
  const hosted = { id: "codex", local: false };
  const blocked = Promise.withResolvers();
  const seen = [];
  const submit = task => schedule(hosted, task, undefined, () => {
    seen.push(task);
    return blocked.promise;
  });
  const queued = ["course", "course", "course-plan", "review", "practice"].map(submit);
  expect(await schedule(hosted, "live", undefined, () => "reply")).toBe("reply");
  expect(seen).toEqual(["course", "course", "course-plan"]);
  blocked.resolve();
  await Promise.all(queued);
  expect(seen).toEqual(["course", "course", "course-plan", "practice", "review"]);
});

it("does not start a cancelled live model request when shared discovery resolves", async () => {
  const listing = Promise.withResolvers();
  discoverCodex.mockReturnValueOnce(listing.promise);
  const registry = providers();
  const cancelled = new AbortController();
  const selection = registry.select();
  const live = run(registry, selection, "live", { signal: cancelled.signal });
  const course = run(registry, selection, "course-plan");
  await vi.waitFor(() => expect(discoverCodex).toHaveBeenCalledOnce());
  cancelled.abort();
  listing.resolve(catalog);
  await expect(live).rejects.toMatchObject({ name: "AbortError" });
  await expect(course).resolves.toBe("Text");
  expect(runCodex).toHaveBeenCalledOnce();
  expect(runCodex.mock.calls[0][2].effort).toBe("high");
});
