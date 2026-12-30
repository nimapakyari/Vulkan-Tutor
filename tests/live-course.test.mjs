import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";
import { createStore } from "../server/adapters/sqlite/store.mjs";
import { startCourseWorker } from "../server/modules/generation/worker.mjs";
import { generationRoutes } from "../server/modules/generation/routes.mjs";
import { createScheduler } from "../server/modules/generation/scheduler.mjs";
import { prepareLiveOutline } from "../server/modules/generation/liveCourse.mjs";

const block = index => `:::lesson ${index}\nUse the new evidence in step ${index} to decide which option fits.\n:::end`;
const plan = {
  title: "Use evidence", goal: "Make a choice using evidence.",
  chapters: [
    { title: "Read a record", objective: "Check two bookings", lessonCount: 2 },
    { title: "Choose an option", objective: "Recommend the best option", lessonCount: 2 },
  ],
  lessons: ["Check names", "Identify duplicates", "Choose one", "Justify a trade-off"].map(title => ({
    title, objective: title, learning: { phase: "model", delivery: "explain", transfer: "Explain the decision in a new case." },
  })),
};

it.each(["english", "programming", "general"])("releases one %s lesson per deliberate advance, including chapter changes", async subjectMode => {
  const store = createStore(":memory:");
  const id = randomUUID();
  const options = { live: true, subjectMode, research: false,
    lessonCount: 4, lessonCountMode: "exact", buildAll: true };
  const registry = {
    select: () => ({ provider: "fixture", model: "fixture" }),
    selectionFor: options => options,
    generate: vi.fn(async (_selection, task) => {
      if (task !== "course") throw new Error("Unrequested planning call");
      const step = store.builds.get(id).ready + 1;
      return step === 1 ? ":::plan " + JSON.stringify(plan) + "\n" + block(1) : block(step);
    }),
  };
  const courseWorker = startCourseWorker(store, registry);
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    void generationRoutes({ request, response, url, store, registry, courseWorker }).catch(error => {
      response.writeHead(500);
      response.end(error.message);
    });
  });
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const origin = "http://127.0.0.1:" + server.address().port;
    const post = (path, body) => fetch(origin + path, { method: "POST", body: JSON.stringify(body),
      headers: { origin, "Content-Type": "application/json" } });
    const request = { requestId: id, question: "Compare two sets of booking records", options };
    const free = store.live.start({id,goal:request.question});
    store.live.save(free,{...free.state,draft:"unsent learner text",next:"Check cancelled tickets"},
      {id:randomUUID(),created:Date.now(),skill:"Count bookings",stage:"retry",mistake:"Dropped duplicate tickets",
        message:"private prior answer",answer:"Check your count."});
    const path = "/api/course-builds/" + id;
    expect((await post("/api/learn", request)).status).toBe(202);
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ state: "waiting", ready: 1, targetReady: 1 }));
    expect((await post("/api/learn", request)).status).toBe(202);
    expect((await post(path + "/activity", { lessonId: id })).status).toBe(204);
    expect((await post(path + "/finish", {})).status).toBe(409);
    expect(store.builds.get(id)).toMatchObject({ state: "waiting", targetReady: 1 });
    vi.spyOn(store.live, "context").mockReturnValue([{ skill: "Compare bookings", stage: "retry", mistake: "Wrong date" }]);
    for (let ready = 1; ready < 4; ready++) {
      const current = store.course(id).latestLessonId;
      // Duplicate requests and stale visits must not cascade into the next page.
      const advance = lessonId => post(path + "/activity", { lessonId, intent: "continue" });
      await Promise.all([advance(current), advance(current), advance(id)]);
      await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({
        ready: ready + 1, targetReady: ready + 1, state: ready === 3 ? "complete" : "waiting",
      }));
      expect(store.read(store.course(id).latestLessonId).chapter.position).toBe(1 + (ready % 2));
    }
    expect(registry.generate).toHaveBeenCalledTimes(4);
    expect(registry.generate.mock.calls[0][2]).toContain("Live course.");
    expect(registry.generate.mock.calls[0][2]).toContain("Dropped duplicate tickets");
    expect(registry.generate.mock.calls[0][2]).toContain("Check cancelled tickets");
    expect(registry.generate.mock.calls[0][2]).not.toMatch(/unsent learner text|private prior answer/);
    expect(store.builds.get(id).question).toBe(request.question);
    expect(registry.generate.mock.calls[1][2]).toContain("Wrong date");
    expect(registry.generate.mock.calls[1][2]).toContain("Write only lessons 2");
  } finally {
    await new Promise(resolve => server.close(resolve));
    await courseWorker.close();
    store.close();
  }
});

it("links each outcome only to matching references from the evidence packet", () => {
  const result = prepareLiveOutline({ ...plan,
    references: [{ title: "Bookings report", supplied: true }, { title: "Routes and fares" }],
    chapters: [{ ...plan.chapters[0], sources: [{ index: 1, reason: "a made-up citation" }] }, plan.chapters[1]],
  });
  expect(result.chapters[0].sources).toEqual([{ index: 0, reason: expect.stringMatching(/bookings/i) }]);
  expect(result.chapters[1].sources).toEqual([]);
  expect(result.chapters[1].checkpoint).toBe(plan.lessons.at(-1).learning.transfer);
});

it("preempts local background work and returns its restarted result after the live turn", async () => {
  const schedule = createScheduler();
  const local = { id: "local", local: true };
  const events = [];
  const started = Promise.withResolvers();
  const course = schedule(local, "course", undefined, signal => {
    events.push("course");
    if (events.length > 1) return "lesson";
    started.resolve();
    return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
  });
  await started.promise;
  const live = schedule(local, "live", undefined, () => events.push("live"));
  expect(await Promise.all([course, live])).toEqual(["lesson", 2]);
  expect(events).toEqual(["course", "live", "course"]);
});

it("respects cancellation during preemption and lets hosted live calls bypass busy course workers", async () => {
  const schedule = createScheduler();
  const abort = new AbortController();
  const local = { id: "local", local: true };
  const interrupted = schedule(local, "practice", abort.signal, () => "unexpected completion");
  const live = schedule(local, "live", undefined, () => "response");
  abort.abort(new Error("user canceled"));
  await expect(interrupted).rejects.toThrow("user canceled");
  expect(await live).toBe("response");

  const remote = { id: "remote", local: false };
  const hold = Promise.withResolvers();
  const busy = [1, 2].map(() => schedule(remote, "course", undefined, () => hold.promise));
  expect(await schedule(remote, "live", undefined, () => "reply")).toBe("reply");
  hold.resolve();
  await Promise.all(busy);
});

it("plans just the requested deferred position, keeps completed lessons after a failed expansion and retries with evidence", async () => {
  const store = createStore(":memory:");
  const id = randomUUID();
  const options = { provider: "fixture", model: "fixture", subjectMode: "english", size: "auto",
    lessonCount: 22, lessonCountMode: "exact", live: true, research: false };
  const chapters = plan.chapters.map(chapter => ({ ...chapter, lessonCount: 11 }));
  const partial = { title: plan.title, goal: plan.goal, chapters };
  let fail = true;
  const expansion = [];
  const registry = {
    selectionFor: options => options,
    generate: vi.fn(async (_selection, task, prompt) => {
      if (task === "course-plan") {
        if (prompt.startsWith("Design only")) return JSON.stringify(partial);
        if (!store.builds.get(id).ready) return ":::plan " + JSON.stringify({ ...plan, chapters: undefined, lessons: [plan.lessons[0]] });
        expansion.push(prompt);
        if (fail) return ":::plan {}";
        return ":::plan " + JSON.stringify({ ...plan, chapters: undefined, lessons: [plan.lessons[1]] });
      }
      return block(store.builds.get(id).ready + 1);
    }),
  };
  store.builds.enqueue({ id, courseId: id, question: "English vocabulary in context", provider: "fixture", options,
    previousId: null, previousActivity: null });
  const worker = startCourseWorker(store, registry);
  try {
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ state: "waiting", ready: 1 }));
    expect(store.builds.get(id).outline.lessons).toHaveLength(22);
    const original = store.read(id).body;
    vi.spyOn(store.live, "context").mockReturnValue([{ skill: "Compare bookings", stage: "retry", mistake: "Wrong date" }]);
    store.builds.attend(id, 1);
    worker.wake();
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ state: "failed", ready: 1 }));
    fail = false;
    store.builds.retry(id);
    worker.wake();
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ state: "waiting", ready: 2 }));
    expect(store.read(id).body).toBe(original);
    const updated = store.builds.get(id).outline;
    expect(updated.lessons[1].title).toBe(plan.lessons[1].title);
    expect(updated.lessons.slice(2).every(step => step.deferred)).toBe(true);
    expect(expansion).toHaveLength(3);
    for (const prompt of expansion) {
      expect(prompt).toContain('Lessons to expand: [{"number":2}]');
      expect(prompt).toContain("Wrong date");
    }
  } finally {
    await worker.close();
    store.close();
  }
});

it("keeps the approved roadmap when a local writer restarts with a different opening", async () => {
  const store = createStore(":memory:");
  const id = randomUUID();
  const options = { provider: "fixture", model: "fixture", subjectMode: "general", size: "short", live: true, research: false };
  store.builds.enqueue({ id, courseId: id, question: "Compare booking records", provider: "fixture",
    options, previousId: null, previousActivity: null });
  const generate = vi.fn(async (_selection, _task, prompt, preview) => {
    if (prompt.includes("Write only lessons 1 through 1")) return block(1);
    preview(":::plan " + JSON.stringify(plan) + "\n");
    return ":::plan " + JSON.stringify({ ...plan, title: "Budgeting" }) + "\n" + block(1).replace("new evidence", "new budget");
  });
  const worker = startCourseWorker(store, { selectionFor: options => options, generate });
  try {
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ state: "waiting", ready: 1 }));
    expect(store.builds.get(id).outline.title).toBe(plan.title);
    expect(store.read(id).body).toContain("new evidence");
    expect(generate).toHaveBeenCalledTimes(2);
  } finally {
    await worker.close();
    store.close();
  }
});

it("resumes a deep course from the saved first lesson plan after a writer timeout", async () => {
  const store = createStore(":memory:");
  const id = randomUUID();
  const options = { provider: "fixture", model: "fixture", subjectMode: "general", live: true, size: "deep", research: false };
  store.builds.enqueue({ id, courseId: id, question: "Compare records", provider: "fixture", options,
    previousId: null, previousActivity: null });
  let fail = true;
  const generate = vi.fn(async (_, task, prompt) => {
    if (prompt.startsWith("Design only")) return JSON.stringify({ ...plan, lessons: undefined });
    if (task === "course-plan") return ":::plan " + JSON.stringify({ ...plan, chapters: undefined, lessons: [plan.lessons[0]] });
    if (fail) throw new DOMException("Interrupted", "TimeoutError");
    return block(1);
  });
  const worker = startCourseWorker(store, { selectionFor: opts => opts, generate });
  try {
    await vi.waitFor(() => expect(store.builds.get(id).state).toBe("failed"));
    expect(store.builds.get(id).outline.lessons[0].title).toBe(plan.lessons[0].title);
    fail = false;
    store.builds.retry(id);
    worker.wake();
    await vi.waitFor(() => expect(store.builds.get(id).ready).toBe(1));
    expect(generate.mock.calls.filter(([, task]) => task === "course-plan")).toHaveLength(2);
  } finally {
    await worker.close();
    store.close();
  }
});
