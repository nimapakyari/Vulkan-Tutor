import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { createStore } from "../server/adapters/sqlite/store.mjs";
import { startCourseWorker } from "../server/modules/generation/worker.mjs";

const plan = { title: "Rust", goal: "Reason about borrowing",
  lessons: ["Reading borrows", "Mutable borrows", "Constrained borrows"].map((title) => ({
    title, objective: "Predict a compiler error", practiceBrief: "Reason about a distinct code snippet", nextStep: "Change the reference lifetime",
  })),
};
const write = (index) => `:::lesson ${index}\nFollow the reference lifetime and predict what happens for a new owned value.\n:::end\n`;

it("starts first practice alongside later lessons and retries it without rewriting committed text", async () => {
  const store = createStore(":memory:");
  const options = { provider: "demo", model: "fixture-model", size: "short" };
  const id = "opening";
  const practice = Promise.withResolvers();
  const activity = { id: "practice", title: "Trace a borrow", skill: "borrowing", html: "<p>Trace it</p>",
    validation: { state: "verified", keyCheck: "behavior" } };
  const generate = vi.fn(async (_selection, _task, prompt) => {
    if (!prompt.includes("Write only lessons")) return ":::plan " + JSON.stringify(plan) + "\n" + write(1);
    expect(buildPractice).toHaveBeenCalledOnce();
    return write(2) + write(3);
  });
  const buildPractice = vi.fn(async (lesson) => {
    if (buildPractice.mock.calls.length === 1) return practice.promise;
    store.savePractice(lesson, [activity]);
    return [activity];
  });
  store.builds.enqueue({ id, courseId: id, question: "Start borrowing", provider: options.provider,
    previousId: null, previousActivity: null, options });
  const worker = startCourseWorker(store, { selectionFor: (saved) => saved, generate }, buildPractice);
  try {
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({
      state: "building", ready: 3, message: "Preparing the first practice",
    }));
    practice.reject(new Error("Simulated practice failure"));
    await vi.waitFor(() => expect(store.builds.get(id).state).toBe("failed"));
    expect(store.builds.retry(id)).toBe(true);
    worker.wake();
    await vi.waitFor(() => expect(store.builds.get(id).state).toBe("complete"));
    expect(generate).toHaveBeenCalledTimes(2);
    expect(store.read(id).activities).toEqual([activity]);
  } finally {
    practice.resolve([]);
    await worker.close();
    store.close();
  }
});

it("commits a partial batch before failure and resumes only the remaining lesson after restart", async () => {
  const temp = mkdtempSync(join(tmpdir(), "any-worker-"));
  const database = join(temp, "test.sqlite");
  let store = createStore(database);
  let worker;
  const options = { provider: "demo", model: "fixture-model", size: "short" };
  const courseId = "rust";
  const requests = [];
  const selectionFor = (saved) => saved;
  try {
    store.builds.enqueue({ id: courseId, courseId, question: "Start borrowing", provider: options.provider,
      previousId: null, previousActivity: null, options });
    worker = startCourseWorker(store, {
      selectionFor,
      async generate(selection, task, prompt, update) {
        expect(selection).toEqual(options);
        expect(task).toBe("course");
        requests.push(prompt.match(/Write only lessons \d+ through \d+/)?.[0] ?? "opening");
        if (requests.length === 1) return ":::plan " + JSON.stringify(plan) + "\n" + write(1);
        if (requests.length === 2) {
          update(":::lesson 2\nFollow the reference lifetime");
          update(write(2));
        }
        throw new Error("Simulated provider outage");
      },
    });
    await vi.waitFor(() => expect(store.builds.get(courseId).state).toBe("failed"));
    const checkpoint = store.courseView(courseId);
    expect(checkpoint.build.ready).toBe(2);
    expect(checkpoint.lessons.map((lesson) => lesson.title)).toEqual(["Mutable borrows", "Reading borrows"]);
    expect(requests).toEqual(["opening", "Write only lessons 2 through 3", "Write only lessons 3 through 3", "Write only lessons 3 through 3"]);
    await worker.close();
    worker = undefined;
    store.close();
    store = createStore(database);
    expect(store.builds.retry(courseId)).toBe(true);
    worker = startCourseWorker(store, {
      selectionFor,
      async generate(selection, _task, prompt) {
        expect(selection).toEqual(options);
        expect(prompt).toContain("Write only lessons 3 through 3");
        return write(3);
      },
    });
    await vi.waitFor(() => expect(store.builds.get(courseId).state).toBe("complete"));
    const final = store.courseView(courseId);
    expect(final.lessons.slice(1).map((lesson) => lesson.id)).toEqual(checkpoint.lessons.map((lesson) => lesson.id));
  } finally {
    await worker?.close();
    store.close();
    rmSync(temp, { recursive: true, force: true });
  }
});

it("writes only the approved lesson in reach and cancels background work on leave", async () => {
  const store = createStore(":memory:");
  const id = "approved";
  const approved = { ...plan, lessons: plan.lessons.map((lesson, index) => index === 0 ? { ...lesson, practiceBrief: "" } : lesson) };
  let lessonTwoCalls = 0;
  const generate = vi.fn(async (_selection, _task, prompt, _update, { signal }) => {
    const number = Number(prompt.match(/Write only lessons (\d+) through \1/)?.[1]);
    expect(number).toBeGreaterThan(0);
    if (number === 2 && ++lessonTwoCalls === 1) {
      return new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
    }
    return write(number);
  });
  const preparePractice = vi.fn(async () => { throw new Error("Scene unavailable"); });
  store.builds.enqueue({ id, courseId: id, question: "Start borrowing", provider: "demo", outline: approved });
  const worker = startCourseWorker(store, { selectionFor: (saved) => saved, generate }, preparePractice);
  try {
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ state: "waiting", ready: 1 }));
    expect(store.course(id)).toMatchObject({ buildState: "waiting", lessonCount: 1 });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(preparePractice).not.toHaveBeenCalled();
    expect(store.builds.attend(id, store.lessonPosition(id, id))).toBe(true);
    worker.wake();
    await vi.waitFor(() => expect(lessonTwoCalls).toBe(1));
    expect(store.builds.leave(id)).toBe(true);
    worker.abort(id);
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ state: "waiting", ready: 1 }));
    expect(store.builds.attend(id, 1)).toBe(true);
    worker.wake();
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ state: "waiting", ready: 2, practiceReady: 2 }));
    expect(preparePractice).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledTimes(3);
    const next = store.courseView(id).lessons[0];
    expect(store.builds.attend(id, store.lessonPosition(id, next.id))).toBe(true);
    worker.wake();
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ state: "complete", ready: 3 }));
    expect(store.courseView(id).lessons).toHaveLength(3);
  } finally {
    await worker.close();
    store.close();
  }
});

it("finishes the approved plan in the background after the reader leaves and the worker restarts", async () => {
  const temp = mkdtempSync(join(tmpdir(), "any-finish-plan-"));
  const database = join(temp, "test.sqlite");
  const id = "finish-approved";
  let store = createStore(database);
  let worker;
  let interruption = true;
  const generate = vi.fn(async (_selection, _task, prompt, _update, { signal }) => {
    const number = Number(prompt.match(/Write only lessons (\d+) through \1/)?.[1]);
    if (number === 2 && interruption) {
      return new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
    }
    return write(number);
  });
  const registry = { selectionFor: (saved) => saved, generate };
  try {
    store.builds.enqueue({ id, courseId: id, question: "Start borrowing", provider: "demo", outline: plan });
    worker = startCourseWorker(store, registry);
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ state: "waiting", ready: 1 }));
    expect(store.builds.finishAll(id)).toBe(true);
    expect(store.builds.finishAll(id)).toBe(false);
    worker.wake();
    await vi.waitFor(() => expect(generate).toHaveBeenCalledTimes(2));
    expect(store.builds.leave(id)).toBe(false);
    await worker.close();
    worker = undefined;
    store.close();
    store = createStore(database);
    expect(store.builds.get(id)).toMatchObject({ state: "queued", ready: 1, targetReady: 3, finishInBackground: 1 });
    expect(store.course(id)).toMatchObject({ buildState: "queued", buildFinishing: 1 });
    interruption = false;
    worker = startCourseWorker(store, registry);
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ state: "complete", ready: 3, practiceReady: 3 }));
    expect(store.courseView(id).lessons.map(({ title }) => title).reverse()).toEqual(plan.lessons.map(({ title }) => title));
    expect(generate).toHaveBeenCalledTimes(4);
  } finally {
    await worker?.close();
    store.close();
    rmSync(temp, { recursive: true, force: true });
  }
});

it("stages a revision across cancellation, then applies every approved lesson atomically", async () => {
  const store = createStore(":memory:");
  const courseId = "revision-course";
  const ids = ["selected-first", "preserved", "selected-last"];
  for (const id of ids) {
    store.saveLesson({ id, courseId, question: "Original course", title: id, body: "Original " + id,
      objective: "Learn the original concept.", activities: [] });
  }
  store.completeLesson(ids[0], true);
  const jobId = "revision-job";
  const targets = [ids[0], ids[2]].map((id) => ({ id, version: store.read(id).version }));
  const outline = { title: "Same course", goal: "Apply the revised approach.", lessons: [
    { title: "First revised lesson", objective: "Use a revised first example.", practiceBrief: "" },
    { title: "Last revised lesson", objective: "Apply the revised last example.", practiceBrief: "" },
  ] };
  store.builds.enqueue({ id: jobId, courseId, question: "Revise the examples", provider: "demo", options: { revision: targets }, outline }, store.course(courseId));
  let go = Promise.withResolvers();
  const generate = vi.fn(async (_selection, _task, prompt, _update, { signal }) => {
    const position = Number(prompt.match(/Write only lessons (\d+) through \1/)?.[1]);
    if (position === 2) {
      await Promise.race([go.promise, new Promise((_resolve, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason), { once: true }))]);
    }
    return ":::lesson " + position + "\nA complete revised worked example for the selected concept.\n:::end\n";
  });
  let worker = startCourseWorker(store, { selectionFor: (options) => options, generate });
  try {
    await vi.waitFor(() => expect(store.builds.get(jobId)).toMatchObject({ state: "building", ready: 1 }));
    expect(store.read(ids[0]).body).toBe("Original " + ids[0]);
    expect(store.builds.stop(jobId)).toBe(true);
    worker.abort(jobId);
    await worker.close();
    expect(store.builds.get(jobId)).toMatchObject({ state: "stopped", ready: 1 });
    expect(store.read(ids[2]).body).toBe("Original " + ids[2]);
    expect(store.builds.retry(jobId)).toBe(true);
    go.resolve();
    worker = startCourseWorker(store, { selectionFor: (options) => options, generate });
    await vi.waitFor(() => expect(store.builds.get(jobId)).toMatchObject({ state: "complete", ready: 2 }));
    expect(store.courseView(courseId).lessons.map(({ id }) => id)).toEqual(ids.toReversed());
    expect(store.read(ids[0])).toMatchObject({ completed: true, title: "First revised lesson" });
    expect(store.read(ids[1]).body).toBe("Original " + ids[1]);
    expect(store.read(ids[2]).title).toBe("Last revised lesson");
    expect(generate.mock.calls.filter(([, , prompt]) => prompt.includes("Write only lessons 1 through 1"))).toHaveLength(1);
  } finally {
    go.resolve();
    await worker.close();
    store.close();
  }
});

it("retries a completed lesson block missing the approved runnable exercise", async () => {
  const store = createStore(":memory:");
  const id = "required-code-cases";
  const outline = { title: "Python", goal: "Fix a list total.", subject: "computing", lessons: [
    { title: "Repair the base case", objective: "Handle an empty list.", learning: { phase: "transfer", transfer: "Repair a sum.", runnableExercise: "python" } },
  ] };
  const fence = String.fromCharCode(96).repeat(3);
  const code = [
    ":::lesson 1", fence + "task-python", "Fix the sum.", "--- starter ---", "def total(xs): return xs[0]", "--- cases ---",
    JSON.stringify([{ name:"empty", check:"print(total([]))", expected:"0" }, { name:"two", check:"print(total([1, 2]))", expected:"3" }]),
    fence, ":::end",
  ].join("\n");
  const generate = vi.fn().mockResolvedValueOnce(":::lesson 1\nPractice is only described here.\n:::end\n").mockResolvedValueOnce(code);
  store.builds.enqueue({ id, courseId: id, question: "Teach Python", provider: "demo", outline });
  const worker = startCourseWorker(store, { selectionFor: (saved) => saved, generate });
  try {
    await vi.waitFor(() => expect(store.builds.get(id).state).toBe("complete"));
    expect(generate).toHaveBeenCalledTimes(2);
    expect(store.read(id).body).toContain("--- cases ---");
  } finally {
    await worker.close();
    store.close();
  }
});
