import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { afterEach, expect, it, vi } from "vitest";
import { closeCodex, discoverCodex, runCodex } from "../server/adapters/ai/codex.mjs";
import { start } from "../server/adapters/ai/process.mjs";

vi.mock("../server/adapters/ai/process.mjs", () => ({ start: vi.fn(), errorOutput: () => () => "" }));

const settings = { command: "/fixture/codex", cwd: "/fixture", model: "test-model", reuse: true };

// Simulate only the App Server messages used by the adapter. A held plan
// remains open while a separate live thread streams and finishes.
function transport() {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(), stdout: new PassThrough(), kill: vi.fn(), exitCode: null, signalCode: null,
  });
  const calls = [];
  let thread = 0;
  const emit = event => child.stdout.write(JSON.stringify(event) + "\n");
  child.stdin.on("data", bytes => {
    const { id, method, params } = JSON.parse(String(bytes));
    calls.push({ method, params });
    if (id === undefined) return;
    let result = {};
    if (method === "config/read") result = { config: { mcp_servers: { external: {} } } };
    if (method === "thread/start") result = { thread: { id: "thread-" + ++thread } };
    if (method === "model/list") result = { data: [{ id: settings.model }] };
    if (method === "turn/start") {
      const { threadId, input } = params;
      const turn = { id: "turn-" + threadId };
      result = { turn };
      emit({ method: "turn/started", params: { threadId, turn } });
      emit({ method: "item/agentMessage/delta", params: { threadId, delta: input[0].text } });
      if (input[0].text !== "hold") {
        emit({ method: "turn/completed", params: { threadId, turn: { ...turn, status: "completed" } } });
      }
    }
    emit({ id, result });
  });
  child.stdin.on("end", () => child.emit("close", 0));
  return { child, calls };
}

afterEach(async () => {
  await closeCodex(settings.cwd);
  vi.useRealTimers();
  vi.clearAllMocks();
});

it("warms one process through discovery, keeps ephemeral threads separate, and only interrupts the cancelled turn", async () => {
  const { child, calls } = transport();
  start.mockReturnValueOnce(child);
  await discoverCodex(settings);
  const controller = new AbortController();
  const planOutput = vi.fn();
  const liveOutput = vi.fn();
  const background = runCodex("hold", planOutput, { ...settings, effort: "high", signal: controller.signal });
  await vi.waitFor(() => expect(planOutput).toHaveBeenCalledWith("hold"));
  await expect(runCodex("reply", liveOutput, { ...settings, effort: "low" })).resolves.toBe("reply");
  expect(liveOutput).toHaveBeenCalledExactlyOnceWith("reply");
  expect(planOutput).toHaveBeenCalledExactlyOnceWith("hold");
  const starts = calls.filter(call => call.method === "thread/start");
  expect(starts).toHaveLength(2);
  for (const { params } of starts) expect(params).toMatchObject({
    ephemeral: true, sandbox: "read-only", approvalPolicy: "never", config: { mcp_servers: { external: { enabled: false } } },
  });
  controller.abort();
  await expect(background).rejects.toMatchObject({ name: "AbortError" });
  expect(calls.filter(call => call.method === "turn/interrupt")).toEqual([
    { method: "turn/interrupt", params: { threadId: "thread-1", turnId: "turn-thread-1" } },
  ]);
  expect(start).toHaveBeenCalledOnce();
  await closeCodex(settings.cwd);
  expect(child.stdin.writableEnded).toBe(true);
});

it("closes idle transports and honors an explicit opt-out", async () => {
  const first = transport();
  const second = transport();
  start.mockReturnValueOnce(first.child).mockReturnValueOnce(second.child);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  await discoverCodex(settings);
  await vi.advanceTimersByTimeAsync(59_999);
  expect(first.child.stdin.writableEnded).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(first.child.stdin.writableEnded).toBe(true);
  await discoverCodex({ ...settings, reuse: false });
  expect(second.child.stdin.writableEnded).toBe(true);
  expect(start).toHaveBeenCalledTimes(2);
});
