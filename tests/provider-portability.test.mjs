import { expect, test, vi } from "vitest";
import { createProviderRegistry } from "../server/adapters/ai/registry.mjs";
import { buildCoursePlanPrompt, readCourseOutline } from "../server/modules/generation/prompts.mjs";

test("an OpenAI-compatible text stream can return a formatted plan and usage without a special tool", async () => {
  const plan = { title: "Design a form", goal: "Improve a small interface",
    lessons: [{ title: "Audit a form", objective: "Compare message order and contrast", minutes: 9,
      scenePlan: { form: "compare", kinds: ["focus-order", "palette-audit"], count: 2,
        action: "Compare preselected designs", observation: "Find out which role fails the test" } }] };
  const returned = ":::plan\n" + JSON.stringify(plan, null, 2);
  const chunk = (choices, usage) => ({ id: "lesson-test", object: "chat.completion.chunk", model: "local-tutor", created: 1, choices, usage });
  const fetcher = vi.fn(async (_url, request) => {
    const sent = JSON.parse(request.body);
    expect(sent.messages[0].content).toContain("For a mixed lesson");
    expect(sent.max_tokens).toBe(2200);
    expect(sent.tools).toBeUndefined();
    const fragments = [
      chunk([{ index: 0, delta: { role: "assistant", content: returned.slice(0, 32) }, finish_reason: null }]),
      chunk([{ index: 0, delta: { content: returned.slice(32) }, finish_reason: null }]),
      chunk([{ index: 0, delta: {}, finish_reason: "stop" }]),
      chunk([], { prompt_tokens: 710, completion_tokens: 180, total_tokens: 890 }),
    ];
    return new Response(fragments.map((part) => "data: " + JSON.stringify(part) + "\n\n").join("") + "data: [DONE]\n\n",
      { headers: { "content-type": "text/event-stream" } });
  });
  vi.stubGlobal("fetch", fetcher);
  try {
    const usage = { record: vi.fn() };
    const registry = createProviderRegistry({ cwd: process.cwd(), usage,
      env: { ANY_COMPATIBLE_BASE_URL: "http://127.0.0.1:19321/v1", ANY_COMPATIBLE_MODEL: "local-tutor" } });
    const selection = registry.select({ provider: "compatible" });
    const generated = await registry.generate(selection, "course-plan", buildCoursePlanPrompt("Teach UX", null),
      () => {}, { signal: AbortSignal.timeout(4000), maxOutputTokens: 2200 });
    expect(readCourseOutline(generated)?.lessons[0].scenePlan.kinds).toEqual(["focus-order", "palette-audit"]);
    expect(usage.record).toHaveBeenCalledWith(expect.objectContaining({
      model: "local-tutor", inputTokens: 710, outputTokens: 180, succeeded: true,
    }));
    expect(fetcher).toHaveBeenCalledTimes(1);
  } finally { vi.unstubAllGlobals(); }
});
