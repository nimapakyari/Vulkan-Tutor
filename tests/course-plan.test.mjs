import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { courseOptionsSchema, courseSizes } from "../shared/contracts/course.ts";
import { completeCourseChapters } from "../shared/course/chapters.ts";
import { coursePlanningPreferences } from "../shared/course/teaching.ts";
import { courseChapters } from "../shared/practice/courseChapters.ts";
import { sceneRecipeSchema } from "../shared/contracts/scene.ts";
import { createApi } from "../server/api.mjs";
import { createStore } from "../server/adapters/sqlite/store.mjs";
import { startCourseWorker } from "../server/modules/generation/worker.mjs";
import { lessonTools } from "../server/modules/generation/writerTools.mjs";
import { courseSubjectOptions } from "../server/modules/subjects/index.mjs";
import { readCourseLessonBlocks, readCourseOutline } from "../server/modules/generation/prompts.mjs";

it("ignores old private review metadata while reading a lesson", () => {
  const source = ':::lesson 1\nA complete explanation of current.\n:::review {"private":true}\n:::end';
  expect(readCourseLessonBlocks(source).get(1)).toEqual({ body: "A complete explanation of current.", recipe: undefined });
});

const initial = {
  title: "Connected circuits", goal: "Explain what affects current",
  lessons: ["Read a circuit", "Predict a change", "Explain the result"].map((title) => ({
    title, objective: "Explain current in a simple circuit", practiceBrief: "", nextStep: "Compare another circuit",
  })),
};

it("chooses the skill over the language of instruction and sizes an interview path separately from a single technique", () => {
  expect(courseSubjectOptions("Teach an English learner to combine two simple sentences").subjectModule?.id).toBe("english");
  expect(courseSubjectOptions("Teach geometry to English learners").subjectModule).toBeUndefined();
  expect(courseSubjectOptions("Teach SwiftUI state by building an iOS app").subjectModule?.id).toBe("programming");
  expect(courseSubjectOptions("Learn algorithms for coding interviews").programmingScope).toBe("path");
  expect(courseSubjectOptions("Teach binary search for my interview").programmingScope).toBe("focused");
  expect(courseSubjectOptions("Teach me SwiftUI in exactly one complete lesson")).toMatchObject({ lessonCount: 1, lessonCountMode: "exact" });
});

it("budgets tool schemas across a mixed batch and always retains an approved tool", () => {
  const profile = { id: "programming", version: 1, track: "general" };
  const code = { title: "Chart the results", learning: { runnableExercise: "python" } };
  const quiet = { title: "Recursion", learning: { delivery: "explain" } };
  expect(lessonTools("computing", profile, [code, quiet])).toEqual([]);
  const kinds = lessonTools("computing", profile, [
    { title: "Explore binary search" }, { title: "Handle a queue" }, { title: "Trace SwiftUI updates" },
    { title: "Follow a chain", scenePlan: { kind: "cascade-lab" } },
  ]);
  expect(kinds).toEqual(expect.arrayContaining(["binary-search", "buffer-trace", "transition-lab", "cascade-lab"]));
  expect(kinds.length).toBeLessThanOrEqual(9);
});

it.each([false, true])("writes an explicit single page in one turn, retaining the plan on a truncated body (truncated %s)", async truncated => {
  const store = createStore(":memory:");
  const id = randomUUID();
  const plan = { title: "State in SwiftUI", goal: "Predict the displayed value",
    chapters: [{ title: "State", objective: "Follow one tap", lessonCount: 1 }],
    lessons: [{ title: "Trace a tap", objective: "Predict the count displayed after one tap",
      topics: ["SwiftUI", "state"], minutes: 2, learning: { delivery: "explain", phase: "model", transfer: "Explain a second tap" } }] };
  const body = "One tap increases the count from 1 to 2. The label reads the updated count.";
  const block = ":::lesson 1\n" + body + "\n:::end";
  const requests = [];
  const worker = startCourseWorker(store, { selectionFor: () => ({ provider: "fixture" }),
    async generate(_selection, task, prompt) {
      requests.push({ task, prompt });
      if (requests.length > 1) return block;
      return ":::plan " + JSON.stringify(plan) + "\n" + (truncated ? ":::lesson 1\nOnly a fragment" : block);
    } });
  try {
    store.builds.enqueue({ id, courseId: id, question: "Explain local SwiftUI state in one lesson", provider: "fixture",
      options: { research: false, buildAll: true } });
    worker.wake();
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ state: "complete", ready: 1 }));
    expect(requests.map(row => row.task)).toEqual(truncated ? ["course", "course"] : ["course"]);
    expect(requests[0].prompt).toContain("one self-contained page");
    expect(store.read(id).body).toBe(body);
  } finally { await worker.close(); store.close(); }
});

it("respects explicit counts for all subjects without forcing ranges or session frequency", () => {
  expect(courseSubjectOptions("Teach portrait photography in 24 lessons")).toMatchObject({ lessonCount: 24, lessonCountMode: "exact" });
  expect(courseSubjectOptions("نقاشی در ۱۲ درس", { subjectMode: "general" })).toMatchObject({ lessonCount: 12, lessonCountMode: "exact" });
  expect(courseSubjectOptions("A 12-lesson guitar course", { lessonCount: 7 })).toMatchObject({ lessonCount: 7 });
  expect(courseSubjectOptions("A 12-lesson guitar course", { size: "short" })).not.toHaveProperty("lessonCount");
  expect(courseSubjectOptions("Teach design in around 14 lessons")).toMatchObject({ lessonCount: 14, lessonCountMode: "approximate" });
  expect(courseSubjectOptions("فیزیک در حدود ۱۵ درس")).toMatchObject({ lessonCount: 15, lessonCountMode: "approximate" });
  expect(courseSubjectOptions("A complete Python course in 8 to 12 lessons")).not.toHaveProperty("programmingScope");
  for (const question of ["History in 5–10 lessons", "Drawing, up to 8 lessons", "Physics, 4 lessons per week", "Present perfect in at most 5 lessons",
    "Guitar\n\nLearning preferences\nStudy time — 7 lessons", "آموزش سینما در ۱۰ تا ۱۵ درس"]) {
    expect(courseSubjectOptions(question)).not.toHaveProperty("lessonCount");
  }
});

it("keeps requested proficiency independent of lesson count", () => {
  const long = coursePlanningPreferences({ lessonCount: 60, depth: "foundation" });
  expect(long).toContain("Plan exactly 60 lessons.");
  expect(long).toContain("at least 3 chapters");
  expect(long).toContain("first principles");
  expect(long).not.toContain("advanced practice");
  const short = coursePlanningPreferences({ lessonCount: 1, depth: "advanced" });
  expect(short).toContain("Plan exactly 1 lesson.");
  expect(short).toContain("technical depth");
  expect(short).not.toContain("overview");
});

it("repairs small chapter sums only for fresh compact roadmaps with an exact target", () => {
  const parse = (counts, courseOptions, lessons) => readCourseOutline(JSON.stringify({
    ...initial, lessons, chapters: counts.map((lessonCount, i) => ({ title: "Skill " + i, objective: "Check output", lessonCount })),
  }), undefined, { completeChapters: true, courseOptions });
  const exact = { lessonCount: 30 };
  const longer = parse([10, 9, 10], exact, [initial.lessons[0]]);
  expect(longer.chapters.map(item => item.lessonCount)).toEqual([10, 10, 10]);
  expect(longer.lessons).toHaveLength(30);
  expect(longer.lessons[0]).toMatchObject(initial.lessons[0]);
  expect(longer.lessons[29]).toMatchObject({ deferred: true, deferredTitle: true });
  expect(parse([10, 12, 10], exact).lessons).toHaveLength(30);
  expect(parse([20, 9], exact).chapters.map(item => item.lessonCount)).toEqual([20, 10]);
  expect(parse([10, 10, 9], { ...exact, lessonCountMode: "approximate" }).lessons).toHaveLength(29);
  expect(parse([10, 10, 9], exact, initial.lessons).lessons).toHaveLength(29);
  expect(parse([10, 10, 4], exact).lessons).toHaveLength(24);
  expect(parse([20, 20], { lessonCount: 41 }).lessons).toHaveLength(40);
});

it("keeps guided practice and transfer together when a course omits chapter boundaries", () => {
  const lessons = ["model", "guided", "guided", "transfer", "model", "transfer"].map((phase, i) =>
    ({ title: "Step " + i, objective: "Demonstrate " + i, learning: { phase } }));
  const chapters = completeCourseChapters({ title: "Circuits", lessons }).chapters;
  expect(chapters.map(item => item.lessonCount)).toEqual([4, 2]);
  expect(chapters[0].objective).toBe("Demonstrate 3");
  const chosen = [{ title: "A whole circuit", objective: "Design it", lessonCount: 6 }];
  expect(completeCourseChapters({ title: "Circuits", lessons, chapters: chosen }).chapters).toEqual(chosen);
  for (const count of [1, 7, 19, 125, 300, 499, 500]) {
    const result = completeCourseChapters({ title: "Circuits", lessons: Array.from({ length: count }, (_, i) => lessons[i % lessons.length]) });
    expect(result.chapters.every(chapter => chapter.lessonCount >= 1 && chapter.lessonCount <= 20)).toBe(true);
    expect(result.chapters.reduce((sum, chapter) => sum + chapter.lessonCount, 0)).toBe(count);
  }
});

it("keeps actionable course follow-ups and preserves a valid plan if suggestions are malformed", () => {
  const followUps = [
    { title: "Budget a battery", goal: "Use measured current to predict how long a battery can run a small circuit." },
    { title: "Find a wiring failure", goal: "Identify the failed component from a sequence of voltage readings." },
  ];
  const parse = topics => readCourseOutline(JSON.stringify({ ...initial, followUps: topics }));
  expect(parse(followUps).followUps).toEqual(followUps);
  expect(parse([followUps[0], followUps[0]]).followUps).toBeUndefined();
  expect(parse([followUps[0], followUps[0]]).lessons).toHaveLength(3);
});

it("supports English and Persian teaching settings separately from the language under study", () => {
  expect(courseOptionsSchema.safeParse({}).success).toBe(true);
  expect(courseOptionsSchema.safeParse({ language: "en" }).success).toBe(true);
  expect(courseOptionsSchema.safeParse({ language: "fa" }).success).toBe(true);
  expect(courseOptionsSchema.safeParse({ language: "fr" }).success).toBe(false);
  const scene = { v: 1, lang: "en", kind: "word", title: "Platform", exampleLang: "en", term: "platform",
    examples: [{ cue: "Departing", line: "Which platform is it?", gloss: "the area beside the track", icon: "train" },
      { cue: "Waiting", line: "Meet me on the platform.", gloss: "the area beside the track", icon: "person" }] };
  expect(sceneRecipeSchema.safeParse(scene).success).toBe(true);
  expect(sceneRecipeSchema.safeParse({ ...scene, lang: "fr" }).success).toBe(false);
  const french = { ...scene, exampleLang: "fr", term: "Quai",
    examples: [{ cue: "Departing", line: "Le train part du quai deux.", gloss: "departure platform", icon: "train" },
      { cue: "Meeting", line: "Retrouve-moi sur le quai.", gloss: "a place to meet", icon: "person" }] };
  expect(sceneRecipeSchema.safeParse(french).success).toBe(true);
  expect(sceneRecipeSchema.safeParse({ ...french, lang: "fa" }).success).toBe(true);
});

it("rejects malformed numeric fields in a plan", () => {
  expect(readCourseOutline(':::plan {"lessons":[{"minutes":nine}]}')).toBeNull();
});

it("keeps a compact 400-lesson roadmap in twenty bounded chapters", () => {
  const chapters = Array.from({ length: 20 }, (_, index) => ({ title: "Chapter " + (index + 1),
    objective: "Build and test the next subsystem.", lessonCount: 20 }));
  const titles = Array.from({ length: 400 }, (_, index) => "Design decision " + (index + 1));
  const outline = readCourseOutline(":::plan " + JSON.stringify({ ...initial, chapters, lessons: titles }));
  expect(outline.lessons).toHaveLength(400);
  expect(outline.lessons[399]).toMatchObject({ title: "Design decision 400", deferred: true });
  expect(courseChapters(outline).at(-1)).toMatchObject({ number: 20, start: 380, end: 400 });
  const compact = readCourseOutline(JSON.stringify({ title: initial.title, goal: initial.goal, chapters }));
  expect(compact.lessons).toHaveLength(400);
  expect(compact.lessons[399]).toMatchObject({ title: "Lesson 400", deferred: true, deferredTitle: true });
  expect(readCourseOutline(JSON.stringify({ ...initial, chapters, lessons: [...titles, "Extra decision"] }))).toBeNull();
  expect(courseSizes.short).toMatchObject({ min: 1, max: 5 });
  expect(courseSizes.standard).toMatchObject({ min: 5, max: 15 });
});

it("expands only the chapter being built and preserves its order and global prerequisites", async () => {
  const store = createStore(":memory:");
  const id = randomUUID();
  const first = initial.lessons[0];
  const blueprint = readCourseOutline(JSON.stringify({
    ...initial,
    chapters: [{ title: "Read a circuit", objective: "Explain the relationship.", lessonCount: 1 },
      { title: "Changing resistance", objective: "Apply the method to different circuits.", lessonCount: 2 }],
    lessons: [first, { title: "Lesson 2", objective: "Lesson 2", deferred: true, deferredTitle: true }, "Explain the result"],
  }));
  const expanded = { ...initial, lessons: initial.lessons.slice(1).map(lesson => ({
    ...lesson, learning: { phase: "guided", prerequisites: [1], transfer: "Explain current in a different circuit." },
  })) };
  const calls = [];
  const registry = {
    selectionFor: () => ({ provider: "fixture" }),
    async generate(_selection, task, prompt) {
      calls.push({ task, prompt });
      if (task === "course-plan") return ":::plan " + JSON.stringify(expanded);
      const lesson = /Write only lessons (\d+) through/.exec(prompt);
      return ":::lesson " + lesson[1] + "\nExplain how current responds to the change in resistance.\n:::end";
    },
  };
  const worker = startCourseWorker(store, registry);
  try {
    store.builds.enqueue({ id, courseId: id, question: "Explain current in simple circuits", provider: "fixture",
      options: { size: "deep", buildAll: false, research: false }, outline: blueprint });
    worker.wake();
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ ready: 1, state: "waiting" }));
    expect(calls.map(call => call.task)).toEqual(["course"]);
    expect(store.builds.get(id).outline.lessons[1].deferred).toBe(true);
    expect(store.courseView(id).lessons[0].chapter).toMatchObject({ title: "Read a circuit", count: 1 });
    store.builds.attend(id, 1);
    worker.wake();
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ ready: 2, state: "waiting" }));
    expect(calls.map(call => call.task)).toEqual(["course", "course-plan", "course"]);
    expect(calls[1].prompt).toContain('Lessons to expand: [{"number":2},{"number":3,"title":"Explain the result"}]');
    expect(store.builds.get(id).outline.lessons[1].title).toBe("Predict a change");
    expect(store.builds.get(id).outline.lessons[1].learning.prerequisites).toEqual([1]);
    expect(store.courseView(id).lessons[0].chapter).toMatchObject({ title: "Changing resistance", position: 1, count: 2 });
    store.builds.finishAll(id);
    worker.wake();
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ ready: 3, state: "complete" }));
    expect(calls.map(call => call.task)).toEqual(["course", "course-plan", "course", "course"]);
    expect(store.courseView(id).lessons[0].chapter.position).toBe(2);
  } finally { await worker.close(); store.close(); }
});

it("keeps turn labels flexible for one workshop and preserves multiple approved groups", () => {
  const scenePlan = { kind: "language-lab", form: "run", action: "Speak, write and rewrite the report.", observation: "Compare the two tenses." };
  const groups = [["Present Perfect"], ["Past Simple"]];
  const outline = { ...initial, lessons: [
    { ...initial.lessons[0], scenePlan: { ...scenePlan, groups: [["One grammar concept can be practiced across several speaking and writing turns."]] } },
    { ...initial.lessons[1], scenePlan: { ...scenePlan, count: 2, groups } },
  ] };
  const parsed = readCourseOutline(":::plan " + JSON.stringify(outline));
  expect(parsed.lessons[0].scenePlan).toEqual(scenePlan);
  expect(parsed.lessons[1].scenePlan.groups).toEqual(groups);
});

it("waits at chapter boundaries and splits a single instruction by where its changes apply", async () => {
  const stateDir = await mkdtemp(join(tmpdir(), "vulkan-chapter-build-"));
  const generated = [];
  const initialChapters = initial.lessons.map(({ title, objective }) => ({ title, objective, lessonCount: 1 }));
  const secondOnly = "Use a toggle switch as the worked example in this chapter.";
  const continuing = "Use accessible controls in all the remaining lessons.";
  const laterOnly = "In later chapters only, include a wiring diagram.";
  const courseInstruction = `${secondOnly} ${continuing} ${laterOnly} Replan the remaining path.`;
  const future = [{ title: "Test a switch", objective: "Check accessible switch feedback.", lessonCount: 1 },
    { title: "Design a control", objective: "Design an accessible circuit control.", lessonCount: 1 }];
  const api = createApi({ directory: process.cwd(), stateDir, providerAdapters: [{
    id: "fixture", name: "Fixture", available: true, defaultModel: "fixture", local: false,
    models: [{ id: "fixture", name: "Fixture", efforts: [], speeds: [] }],
    async run(prompt, update) {
      generated.push(prompt);
      const lesson = /Write only lessons (\d+) through/.exec(prompt);
      const expanding = /Expand the listed lessons from chapter (\d+), "([^"]+)"/.exec(prompt);
      const result = lesson ? `:::lesson ${lesson[1]}\nExplain how the input changes the output.\n:::end` :
        expanding ? JSON.stringify({ ...initial, lessons: [{ title: expanding[2], objective: "Test one control." }] }) :
        prompt.includes('Return one JSON object with directions') ? JSON.stringify(
          { directions: [{ scope: "chapter", text: secondOnly }, { scope: "remaining", text: continuing },
            { scope: "later", text: laterOnly }], path: { scope: "remaining", chapters: future } }) :
        JSON.stringify({ ...initial, chapters: initialChapters });
      update(result);
      return result;
    },
  }] });
  const server = createServer((request, response) => api(request, response, () => response.end()));
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const origin = "http://127.0.0.1:" + server.address().port;
    const post = (path, data) => fetch(origin + path, { method: "POST", body: JSON.stringify(data),
      headers: { origin, "Content-Type": "application/json" } });
    const id = randomUUID();
    const course = "/api/course/" + id;
    const chapter = "/api/course-builds/" + id + "/chapter";
    const read = async () => (await fetch(origin + course)).json();
    expect((await post("/api/learn", { requestId: id, question: "Teach me circuits",
      options: { size: "short", research: false, buildAll: false, provider: "fixture", model: "fixture" } })).status).toBe(202);
    await vi.waitFor(async () => expect((await read()).build).toMatchObject({ state: "waiting", ready: 1, practiceReady: 1 }));
    expect((await read()).course).toMatchObject({ buildChapterMode: 1, buildOpeningTotal: 1 });
    expect((await post(chapter, { start: 0 })).status).toBe(409);
    const first = (await read()).lesson;
    expect((await post("/api/lesson/" + first.id + "/completion", { completed: true })).status).toBe(200);
    expect((await post("/api/course-builds/" + id + "/activity", { lessonId: first.id })).status).toBe(204);
    expect((await read()).build).toMatchObject({ state: "waiting", ready: 1, targetReady: 1 });
    expect((await post(chapter, { start: 1, instruction: courseInstruction })).status).toBe(202);
    await vi.waitFor(async () => expect((await read()).build).toMatchObject({ state: "waiting", ready: 2 }));
    const middle = (await read());
    expect(middle.build.outline.chapters.map(({ title }) => title)).toEqual([initialChapters[0].title, ...future.map(({ title }) => title)]);
    expect(middle.lesson).toMatchObject({ id: first.id, body: first.body, completed: true });
    expect((await post(chapter, { start: 2 })).status).toBe(202);
    await vi.waitFor(async () => expect((await read()).build).toMatchObject({ state: "complete", ready: 3 }));
    const prompts = generated.filter(value => /Write only lessons [23] through|Expand the listed lessons from chapter [23]/.test(value));
    expect(prompts).toHaveLength(4);
    for (const prompt of prompts) {
      expect(prompt).toContain(continuing);
      if (/Write only lessons 2 through|Expand the listed lessons from chapter 2/.test(prompt)) {
        expect(prompt).toContain(secondOnly);
        expect(prompt).not.toContain(laterOnly);
      } else {
        expect(prompt).not.toContain(secondOnly);
        expect(prompt).toContain(laterOnly);
      }
    }
  } finally {
    await api.close();
    await new Promise(resolve => server.close(resolve));
    await rm(stateDir, { recursive: true, force: true });
  }
});

it.each([[1, false], [3, false], [3, true]])("starts a single-chapter course with %i lessons, transient timeout %s", async (count, timeout) => {
  const store = createStore(":memory:");
  const id = randomUUID();
  const tasks = [];
  const plan = { ...initial, lessons: initial.lessons.slice(0, count) };
  const worker = startCourseWorker(store, {
    selectionFor: () => ({ provider: "demo" }),
    async generate(_selection, task) {
      tasks.push(task);
      if (timeout && tasks.length === 1) throw new DOMException("Deadline reached", "TimeoutError");
      return task === "course-plan" ? ":::plan " + JSON.stringify(plan) :
        ":::lesson 1\nExplain how current responds to a changing resistance.\n:::end";
    },
  });
  try {
    store.builds.enqueue({ id, courseId: id, question: "Teach me circuits", provider: "demo",
      options: { size: "short", research: false, buildAll: false, chapterSteps: true } });
    worker.wake();
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({
      ready: 1, practiceReady: 1, state: count === 1 ? "complete" : "waiting",
    }));
    expect(store.courseView(id).lesson.title).toBe(plan.lessons[0].title);
    expect(store.course(id).buildChapterMode).toBeNull();
    expect(tasks).toEqual(timeout ? ["course-plan", "course-plan", "course"] : ["course-plan", "course"]);
    if (count > 1) expect(store.builds.attend(id, 1)).toBe(true);
  } finally { await worker.close(); store.close(); }
});

it.each([false, true])("starts the entire first chapter for new courses with a supplied plan: %s", (planned) => {
  const store = createStore(":memory:");
  try {
    const id = randomUUID();
    const outline = readCourseOutline(JSON.stringify({ ...initial, chapters: [
      { title: "First steps", objective: "Read a simple circuit.", lessonCount: 2 },
      { title: "Apply it", objective: "Explain an unfamiliar circuit.", lessonCount: 1 },
    ] }));
    const options = { buildAll: false, chapterSteps: true, openAfterChapter: true };
    store.builds.enqueue({ id, courseId: id, question: "Teach circuits", provider: "fixture",
      options, outline: planned ? outline : undefined });
    const owner = randomUUID();
    const now = Date.now();
    const job = store.builds.take(owner, now, now + 60_000);
    if (!planned) expect(store.builds.plan(job, owner, outline)).toBe(true);
    expect(store.builds.get(id)).toMatchObject({ targetReady: 2, ready: 0 });
    expect(store.course(id)).toMatchObject({ buildOpeningTotal: 2, buildSettled: 0 });
  } finally { store.close(); }
});

it("batches later background lessons within a chapter and recovers a missing lesson without redoing settled work", async () => {
  const store = createStore(":memory:");
  const id = randomUUID();
  const requested = [];
  const preparing = [];
  const lessons = [...initial.lessons,
    { ...initial.lessons[0], title: "Check the prediction" },
    { ...initial.lessons[0], title: "Apply the method to an unfamiliar circuit" },
  ].map(lesson => ({ ...lesson, practiceBrief: "Explain the result using current and resistance." }));
  const outline = { ...initial, lessons, chapters: [
    { title: "Current and resistance", objective: initial.goal, lessonCount: 4 },
    { title: "Transfer the skill", objective: "Apply the principle to a new circuit.", lessonCount: 1 },
  ] };
  const block = number => `:::lesson ${number}\nExplain how current responds to a changing resistance.\n:::end`;
  const worker = startCourseWorker(store, {
    selectionFor: () => ({ provider: "fixture" }),
    async generate(_selection, task, prompt, update) {
      expect(task).toBe("course");
      const [, first, last] = /Write only lessons (\d+) through (\d+)/.exec(prompt).map(Number);
      requested.push([first, last]);
      if (first === 2) {
        update(block(2) + "\n:::lesson 3\nThis block was cut off.");
        throw new Error("The connection dropped");
      }
      const raw = Array.from({ length: last - first + 1 }, (_, index) => block(first + index)).join("\n");
      update(raw);
      return raw;
    },
  }, async () => {
    const { ready, practiceReady } = store.builds.get(id);
    preparing.push([ready, practiceReady]);
  });
  try {
    store.builds.enqueue({ id, courseId: id, question: "Teach me circuits", outline, provider: "fixture",
      options: { size: "short", research: false, buildAll: true } });
    worker.wake();
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ state: "complete", ready: 5, practiceReady: 5 }));
    expect(requested).toEqual([[1, 1], [2, 3], [3, 4], [5, 5]]);
    expect(preparing).toEqual([[1, 0], [2, 1], [3, 2], [4, 3], [5, 4]]);
    expect(store.courseView(id).lessons.toReversed().map(lesson => lesson.title)).toEqual(lessons.map(lesson => lesson.title));
  } finally { await worker.close(); store.close(); }
});

it("keeps a background build aimed at the full revised plan if it starts during chapter refinement", async () => {
  const directory = await mkdtemp(join(tmpdir(), "vulkan-chapter-finish-"));
  const store = createStore(join(directory, "test.sqlite"));
  const id = randomUUID();
  const parse = outline => readCourseOutline(":::plan " + JSON.stringify(outline));
  const outline = parse({ ...initial, chapters: initial.lessons.map(({ title, objective }) => ({ title, objective, lessonCount: 1 })) });
  try {
    store.builds.enqueue({ id, courseId: id, question: "Teach me circuits", provider: "fixture",
      options: { size: "short", buildAll: false, chapterSteps: true }, outline });
    expect(store.builds.stageChapter(store.builds.get(id), courseChapters(outline)[0], "Add a final diagnosis chapter.")).toBe(true);
    const owner = randomUUID();
    const now = Date.now();
    const job = store.builds.take(owner, now, now + 60_000);
    expect(store.builds.finishAll(id)).toBe(true);
    const extra = { title: "Diagnose a circuit", objective: "Verify which component failed." };
    const revised = parse({ ...outline, chapters: [...outline.chapters, { ...extra, lessonCount: 1 }], lessons: [...outline.lessons, extra] });
    expect(store.builds.applyChapter(job, owner, 0, 1, revised, { ...job.options, chapterRequest: undefined })).toBe(true);
    expect(store.builds.get(id)).toMatchObject({ finishInBackground: 1, targetReady: 4 });
  } finally {
    store.close();
    await rm(directory, { recursive: true, force: true });
  }
});

it("previews and revises without generating lessons, then persists the approved path and progress", async () => {
  const stateDir = await mkdtemp(join(tmpdir(), "any-approval-"));
  const generated = [];
  const api = createApi({ directory: process.cwd(), stateDir, providerAdapters: [{
    id: "fixture", name: "Fixture", available: true, defaultModel: "fixture", local: false,
    models: [{ id: "fixture", name: "Fixture", efforts: [], speeds: [] }],
    async run(prompt, update) {
      generated.push(prompt);
      const draft = generated.length === 1 ? initial : { ...initial, title: "Unexpected new title",
        lessons: initial.lessons.map((lesson) => ({ ...lesson, title: `Revised ${lesson.title}` })) };
      if (prompt.includes("Revise only lesson numbers 2.")) {
        draft.lessons = [{ ...draft.lessons[1], learning: {
          phase: "guided", prerequisites: [1, 3], recallFrom: 1, transfer: "Predict current in an unfamiliar circuit.",
        } }];
      }
      const lesson = prompt.match(/Write only lessons (\d+) through/);
      const result = lesson ? `:::lesson ${lesson[1]}\nIncrease resistance and explain why current decreases at fixed voltage.\n:::end\n` :
        `:::plan ${JSON.stringify(draft)}\n`;
      update(result);
      return result;
    },
  }] });
  const server = createServer((request, response) => api(request, response, () => response.end()));
  try {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const post = (path, data) => fetch(origin + path, { method: "POST", body: JSON.stringify(data),
      headers: { origin, "Content-Type": "application/json" } });
    const get = async (path) => (await fetch(origin + path)).json();
    const question = "Teach me simple circuits";
    const options = { provider: "fixture", model: "fixture", research: false };
    const draft = await post("/api/course-plans", { question, options });
    expect(draft.status).toBe(200);
    const { outline } = await draft.json();
    expect(outline.lessons).toHaveLength(3);
    const revised = await post("/api/course-plans", { question, options, outline,
      refinement: { lessonIndex: 1, instruction: "Revise only the second lesson" } });
    expect(revised.status).toBe(200);
    const { outline: approved } = await revised.json();
    expect(approved.title).toBe(outline.title);
    expect(approved.lessons.map(({ title }) => title)).toEqual(["Read a circuit", "Revised Predict a change", "Explain the result"]);
    expect(approved.lessons[1].learning).toMatchObject({ prerequisites: [1], recallFrom: 1 });
    expect(generated[1]).toContain("Return exactly 1 replacement lesson.");
    expect(generated[1]).not.toContain("The chapter counts must sum to the lesson count.");
    const subset = await post("/api/course-plans", { question, options, outline,
      refinement: { lessonIndices: [2, 0], instruction: "Revise the outside lessons" } });
    expect(subset.status).toBe(200);
    expect((await subset.json()).outline.lessons.map(({ title }) => title))
      .toEqual(["Revised Read a circuit", "Predict a change", "Revised Explain the result"]);
    expect((await get("/api/bootstrap")).courses).toEqual([]);
    expect(generated).toHaveLength(3);

    const courseId = randomUUID();
    expect((await post("/api/learn", { requestId: courseId, question, options, outline: approved })).status).toBe(202);
    const coursePath = "/api/course/" + courseId;
    await vi.waitFor(async () => expect((await get(coursePath)).build).toMatchObject({ ready: 1, state: "waiting" }));
    const firstView = await get(coursePath);
    expect(firstView.lesson).toMatchObject({ completed: false, activities: [] });
    expect((await post(`/api/lesson/${firstView.lesson.id}/completion`, { completed: true })).status).toBe(200);
    expect((await get(coursePath)).course.completedLessonCount).toBe(1);

    expect((await post(`/api/course-builds/${courseId}/activity`, { lessonId: firstView.lesson.id })).status).toBe(204);
    await vi.waitFor(async () => expect((await get(coursePath)).build).toMatchObject({ ready: 2, state: "waiting" }));
    const secondView = await get(coursePath);
    expect(secondView.lessons.map(({ title }) => title)).toEqual(["Revised Predict a change", "Read a circuit"]);
    expect(secondView.lessons[1].completed).toBe(true);
    expect(generated).toHaveLength(5);
  } finally {
    server.close();
    server.closeAllConnections();
    await api.close();
    await rm(stateDir, { recursive: true, force: true });
  }
});
