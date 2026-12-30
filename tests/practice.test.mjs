import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { taskIdFor } from "../shared/practice/taskEvidence.ts";
import { lessonTaskParts } from "../shared/practice/lessonTasks.ts";
import { expect, it, vi } from "vitest";
import { chromium } from "playwright";
import { createApi } from "../server/api.mjs";
import { createStore } from "../server/adapters/sqlite/store.mjs";
import { checkAnswerFixture, createPracticeValidator } from "../server/adapters/browser/validatePractice.mjs";
import { runDemo } from "../server/adapters/ai/demo.mjs";
import { createPracticeBuilder } from "../server/modules/practice/builder.mjs";
import { compileCourseQuiz } from "../server/modules/practice/recipeCourseQuiz.mjs";
import { resolveQuizCalculations } from "../server/modules/practice/quizCalculations.mjs";
import { checkTeachingScene, readPractice } from "../server/modules/practice/artifact.mjs";
import { demoTeachingGrowth } from "../server/adapters/ai/demoScene.mjs";
import { readCoaching } from "../server/modules/practice/coach.mjs";
import { questionPracticeRoutes } from "../server/modules/practice/questionPractice.mjs";
import { learnerRoutes } from "../server/modules/learner/routes.mjs";
import { buildCourseQuizPrompt, readCourseQuizSet } from "../server/modules/generation/prompts.mjs";
import { quizOptionsSchema } from "../shared/contracts/course.ts";
import { run } from "../shared/practice/code.ts";
import { singleSceneAnchor } from "../shared/practice/slots.ts";

it("answers with the complete saved excerpt only in its original lesson", async () => {
  const store = createStore(":memory:");
  const lesson = { id: "original", courseId: "course", title: "Optics", question: "Study lenses",
    body: "Trace rays through a lens.", activities: [] };
  store.saveLesson(lesson);
  store.saveLesson({ ...lesson, id: "other", title: "Colour" });
  const excerpt = "| Measurement | Value |\n| --- | --- |\n" +
    "| Distance | \\(f = 2\\) |\n".repeat(90) + "| Final case | \\(f = 17\\) |";
  const note = "Which measurement will be affected? ".repeat(35).trim();
  const item = store.saved.save(store.read(lesson.id), { kind: "quote", heading: "Focal lengths", excerpt, note });
  const prompts = [];
  const server = createServer((request, response) => void learnerRoutes({
    request, response, url: new URL(request.url, "http://localhost"), store, conversations: new Map(),
    registry: { selectionFor: () => ({}), generate: (_selection, _lane, prompt) => {
      prompts.push(prompt);
      return "Use the final case in the saved table.";
    } },
  }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const path = `http://127.0.0.1:${server.address().port}/api/lesson-question`;
  const ask = lessonId => fetch(path, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lessonId, question: "Explain the final case.", savedItemId: item.id }) });
  try {
    expect((await ask("other")).status).toBe(404);
    expect(prompts).toHaveLength(0);
    const response = await ask("original");
    expect(response.status).toBe(200);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain(JSON.stringify({ heading: "Focal lengths", excerpt, note }));
    const { turn } = await response.json();
    expect(turn).toMatchObject({ question: "Explain the final case.", savedHeading: "Focal lengths" });
    expect(store.questions("original")).toEqual([expect.objectContaining({ id: turn.id, savedHeading: "Focal lengths" })]);
  } finally {
    await new Promise(resolve => server.close(resolve));
    store.close();
  }
});

it("keeps a single teaching anchor and rejects a scene without a model or with excessive copy", () => {
  const marker = "<!-- any:practice -->";
  expect(singleSceneAnchor("## Model\n\nTry the slider.\n\nNow compare.")).toBe(
    "## Model\n\nTry the slider.\n\n" + marker + "\n\nNow compare.");
  expect(singleSceneAnchor("One.\n\n<!-- any:practice 1 -->\n\nTwo.\n\n<!-- any:practice 2 -->"))
    .toBe("One.\n\n" + marker + "\n\nTwo.");
  const [scene] = readPractice(demoTeachingGrowth).activities;
  expect(() => checkTeachingScene(scene)).not.toThrow();
  expect(() => checkTeachingScene({ ...scene, html: scene.html.replace(/<svg[\s\S]+?<\/svg>/, "") })).toThrow(/visible object/);
  expect(() => checkTeachingScene({ ...scene, html: scene.html.replace("</label>", " extra".repeat(36) + "</label>") }))
    .toThrow(/36 words/);
  expect(() => checkTeachingScene({ ...scene, html: scene.html.replace("<figure ", "<h2>" + scene.title + "</h2><figure ") }))
    .toThrow(/already displays the activity title/);
});

it("rejects cramped custom toolbar controls before they enter the lesson", async () => {
  const [scene] = readPractice(demoTeachingGrowth).activities;
  const html = scene.html.replace("<div data-any-controls>", '<div data-any-controls><button type="button" style="min-block-size:20px;block-size:20px">Apply</button>');
  const validator = createPracticeValidator(process.cwd());
  try {
    await expect(validator.validate({ ...scene, html })).rejects.toThrow(/44px touch height/);
  } finally { await validator.close(); }
}, 15_000);

it("runs edited JavaScript examples locally with fresh bindings and bounded syntax", () => {
  const source = 'const start = 6; let scale = 7; console.log("Result:", start * scale);';
  expect(run(source)).toEqual({ output: ["Result: 42"], error: null });
  expect(run(source.replace("scale = 7", "scale = 8"))).toEqual({ output: ["Result: 48"], error: null });
  expect(run("console.log(scale)").error).toContain("hasn’t been defined yet");
  expect(run("let start = 1; start += 2;").error).toContain("Try a const or let");
  expect(run(" ".repeat(4001)).error).toContain("4,000 characters");
});

it("checks numeric fixtures independently of the model's expected value", () => {
  const manifest = { check: "chart", question: "How much did it increase?", answer: "22", wrong: "52",
    numbers: [52, 30], operation: "difference", mode: "exact" };
  expect(checkAnswerFixture(manifest)).toBe("independent");
  expect(() => checkAnswerFixture({ ...manifest, answer: "21" })).toThrow(/independent/);
});

it("releases a stalled verifier and opens a fresh browser for the next activity", async () => {
  const opening = Promise.withResolvers();
  const close = vi.fn(async () => {});
  const launch = vi.spyOn(chromium, "launch")
    .mockResolvedValueOnce({ close, newContext: async () => {
      opening.resolve();
      return new Promise(() => {});
    } })
    .mockResolvedValueOnce({ close, newContext: async () => { throw new Error("Reached the new browser"); } });
  const validator = createPracticeValidator(process.cwd());
  const [activity] = readPractice(demoTeachingGrowth).activities;
  const abort = new AbortController();
  try {
    const stalled = validator.validate(activity, abort.signal);
    await opening.promise;
    abort.abort(new Error("Lesson cancelled"));
    await expect(stalled).rejects.toThrow("Lesson cancelled");
    expect(close).toHaveBeenCalledOnce();
    await expect(validator.validate(activity)).rejects.toThrow("Reached the new browser");
    expect(launch).toHaveBeenCalledTimes(2);
  } finally {
    await validator.close();
    launch.mockRestore();
  }
});

it("keeps only writing edits that quote the submitted answer", () => {
  const edit = { original: "Free buses helps", revision: "Free buses help", reason: "The subject is plural." };
  const raw = JSON.stringify({ verdict: "met", feedback: "Your position is clear.", hint: "Fix agreement first.",
    edits: [{ ...edit, original: "A sentence the learner did not write" }, edit, edit] });
  expect(readCoaching(raw, "Free buses helps workers get to interviews.")).toEqual({ verdict: "unscored",
    feedback: "Your position is clear.", hint: "Fix agreement first.", edits: [edit] });
});

it("honors an exact quiz count and keeps question types constrained by the chosen format", async () => {
  const options = quizOptionsSchema.parse({ questionCount: 17, difficulty: "progressive", format: "mixed", instruction: "Use fresh examples." });
  const prompt = buildCourseQuizPrompt({ title: "Changes", language: "en" }, [], {}, undefined, options);
  expect(prompt).toContain('Requested focus: "Use fresh examples."');
  const raw = await runDemo(prompt, () => {}, {});
  const parsed = readCourseQuizSet(raw, options, "en");
  expect(readCourseQuizSet(raw.replace(":::quiz ", ":::quiz\n"), options, "en")).toEqual(parsed);
  expect(parsed.questions).toHaveLength(17);
  expect(new Set(parsed.questions.map(({ type }) => type))).toEqual(new Set(["fill", "choice", "multiple", "match", "order"]));
  expect(() => readCourseQuizSet(raw, { ...options, questionCount: 7 }, "en")).toThrow(/exactly 7/);
  expect(() => readCourseQuizSet(raw, { ...options, format: "fill" }, "en")).toThrow(/format/);
});

it("computes each numeric quiz key from named inputs, including decimal rounding", () => {
  const numeric = { type: "numeric", prompt: "Subtract the readings and round to two decimal places.",
    reason: "Subtract the initial reading from the final reading.", unit: "m",
    calculation: { inputs: [["initial", 2], ["final", 3.005]], expression: "final - initial", decimals: 2 } };
  const negative = { ...numeric, prompt: "Invert the subtraction.", calculation: { ...numeric.calculation, expression: "initial - final" } };
  const questions = [numeric, negative];
  const options = quizOptionsSchema.parse({ format: "numeric", questionCount: 2 });
  const parsed = readCourseQuizSet(":::quiz " + JSON.stringify({ lang: "en", questions }), options, "en");
  expect(resolveQuizCalculations(parsed.questions).map(({ answer }) => answer)).toEqual([1.01, -1.01]);
  expect(compileCourseQuiz(parsed).interaction.steps[0].value).toBe("1.01");
  for (const expression of ["initial / (final - final)", "initial / (final / (final - final))", "1.01", "initial < final", "initial + absent"]) {
    const invalid = { ...negative, calculation: { ...negative.calculation, expression } };
    expect(() => compileCourseQuiz({ lang: "en", questions: [numeric, invalid] })).toThrow(/Question 2 has an invalid calculation/);
  }
  const multiStep = { ...numeric, calculation: {
    inputs: [["front", 292], ["back", 309], ["focus", 300], ["n", 10], ["k", .003]],
    expression: "(front-focus/(1+k*n)+focus/(1-k*n)-back-abs(front-focus/(1+k*n)-(focus/(1-k*n)-back)))/2",
    decimals: 2,
  } };
  expect(resolveQuizCalculations([multiStep])[0].answer).toBe(.28);
});

it("aborts a cancelled lesson follow-up and keeps the course’s practice slot reusable", async () => {
  const store = createStore(":memory:");
  store.saveLesson({ id: "one", courseId: "course", question: "Explain changes", title: "Changes",
    body: "Compare two values.", activities: [] });
  store.saveQuestion("one", { id: "turn", question: "What does rose by mean?", answer: "It gives the change.", created: Date.now() });
  const practices = new Map();
  const started = Promise.withResolvers();
  const cancelled = Promise.withResolvers();
  const shutdown = new AbortController();
  const abort = new AbortController();
  let calls = 0;
  const registry = { selectionFor: () => ({}), generate: (_selection, _task, _prompt, _update, { signal }) => {
    if (++calls > 1) return Promise.resolve(':::skip {"reason":"A definition is enough here."}');
    return new Promise((_, reject) => {
      signal.addEventListener("abort", () => { cancelled.resolve(); reject(signal.reason); }, { once: true });
      started.resolve();
    });
  } };
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    void questionPracticeRoutes({ request, response, url, store, registry, practices, shutdownSignal: shutdown.signal });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const path = `http://127.0.0.1:${server.address().port}/api/lesson/one/questions/turn/practice`;
  const build = { method: "POST", body: "{}" };
  try {
    const initial = fetch(path, { ...build, signal: abort.signal }).catch((error) => error);
    await started.promise;
    expect((await fetch(path, build)).status).toBe(429);
    abort.abort();
    expect((await initial).name).toBe("AbortError");
    await cancelled.promise;
    expect(await (await fetch(path)).json()).toEqual({ practice: null });
    const saved = { practice: { state: "skipped", reason: "A definition is enough here." } };
    expect(await (await fetch(path, build)).json()).toEqual(saved);
    expect(await (await fetch(path, build)).json()).toEqual(saved);
    expect(calls).toBe(2);
  } finally {
    shutdown.abort();
    await new Promise((done) => server.close(done));
    store.close();
  }
});

const comparisonIntent = { mode: "2d", experience: "explore", medium: "diagram" };
const comparisonLesson = {
  id: "one", courseId: "course", question: "Compare two positions", title: "Positions on a plane",
  body: "Start with the first example.\n\n<!-- any:practice 1 -->\n\nCompare a second example.\n\n<!-- any:practice 2 -->",
  activities: [],
  scenePlan: { count: 2, form: "inspect", action: "Compare the two positions", observation: "The circle changes position",
    sceneSlots: [
      { scene: comparisonIntent, action: "Inspect the left offset", observation: "The circle is left of center" },
      { scene: comparisonIntent, action: "Inspect the right offset", observation: "The circle is right of center" },
    ] },
};

function comparisonScene(title, x) {
  return { v: 1, title, presentation: { mode: "2d", viewBox: [-5, -3, 10, 6] },
    nodes: [{ id: "circle", kind: "sphere", position: [x, 0, 0], size: [4, 4, 1], color: "#588aca" }] };
}

it("publishes the verified scene when a companion activity fails", async () => {
  const store = createStore(":memory:");
  store.saveLesson(comparisonLesson);
  const generate = vi.fn(async (_selection, _task, prompt) => JSON.stringify(prompt.includes("Inspect the right offset") ?
    comparisonScene("Right offset", 2) : comparisonScene("Left offset", -2)));
  const prepare = createPracticeBuilder({
    store, practices: new Map(),
    registry: { selectionFor: () => ({}), generate },
    validator: { async validate(activity) {
      if (activity.title === "Right offset") throw new Error("The keyboard route did not work.");
      return { state: "verified", keyCheck: "scene" };
    } },
  });
  try {
    const activities = await prepare(comparisonLesson, { requireVerified: true });
    expect(generate.mock.calls.map(([, task]) => task)).toEqual(["practice", "practice", "repair"]);
    expect(generate.mock.calls[2][2]).toContain("The keyboard route did not work.");
    expect(activities).toMatchObject([
      { title: "Left offset", validation: { state: "verified" } },
      { validation: { state: "fallback", keyCheck: "scene-build-incomplete" } },
    ]);
    expect(store.read(comparisonLesson.id).activities).toEqual(activities);
  } finally { store.close(); }
});

it("keeps numbered inline practice aligned when a scene is unverifiable", async () => {
  const store = createStore(":memory:");
  store.saveLesson(comparisonLesson);
  const generate = vi.fn(async (_selection, _task, prompt) => JSON.stringify(prompt.includes("Inspect the right offset") ?
    comparisonScene("Right offset", 2) : { ...comparisonScene("Left offset", -2), nodes: [] }));
  const prepare = createPracticeBuilder({
    store, practices: new Map(),
    registry: { selectionFor: () => ({}), generate },
    validator: { async validate() {
      return { state: "verified", keyCheck: "scene" };
    } },
  });
  try {
    const activities = await prepare(comparisonLesson);
    expect(generate.mock.calls.map(([, task]) => task)).toEqual(["practice", "repair", "practice"]);
    expect(activities).toMatchObject([
      { validation: { state: "fallback", keyCheck: "scene-build-incomplete" } },
      { title: "Right offset", validation: { state: "verified" } },
    ]);

    const stored = store.read(comparisonLesson.id);
    expect(stored.body).toBe(comparisonLesson.body);
    expect(stored.activities).toEqual(activities);
    generate.mockResolvedValueOnce(JSON.stringify(comparisonScene("Repaired left offset", -2)));
    const repaired = await prepare(stored, { sceneIndex: 0, instructions: "Restore the missing circle." });
    expect(repaired[0]).toMatchObject({ title: "Repaired left offset", validation: { state: "verified" } });
    expect(repaired[1]).toEqual(activities[1]);
    expect(generate).toHaveBeenCalledTimes(4);
    expect(store.read(comparisonLesson.id).activities).toEqual(repaired);
  } finally { store.close(); }
});

it("binds practice evidence to the saved task and keeps personal code and trials out of memory", async () => {
  const stateDir = mkdtempSync(join(tmpdir(), "any-task-"));
  const store = createStore(join(stateDir, "any.sqlite"));
  const fence = String.fromCharCode(96).repeat(3);
  const cases = [{ name: "Normal", check: "print(f([1]))", expected: "1" }, { name: "Empty list", check: "print(f([]))", expected: "0" }];
  const body = [fence + "task-python", "Fix f", "--- starter ---", "def f(xs): return 1", "--- cases ---", JSON.stringify(cases), fence,
    fence + "task-solve", "Two plus two?", "--- answer ---", "4", fence,
    fence + "task-choice", "Which is larger?", "--- choices ---", '{"options":["2","3"],"answer":1,"reason":"3 exceeds 2"}', fence].join("\n");
  const [code, sum, choice] = lessonTaskParts(body).filter(item => item.kind).map(taskIdFor);
  store.saveLesson({ id: "one", courseId: "course", question: "Teach me", title: "Lists", objective: "Count entries", body, activities: [] });
  store.close();
  const api = createApi({ directory: process.cwd(), stateDir });
  const server = createServer((request, response) => api(request, response, () => response.end()));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const submit = (taskId, result) => fetch(origin + "/api/task-attempt", {
    method: "POST", headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify({ lessonId: "one", taskId, result }),
  });
  try {
    const checks = { kind: "tests", passed: [true, false] };
    for (const bad of [submit(code, { ...checks, source: "my private buffer" }), submit(code, { ...checks, passed: [true, false, true] }),
      submit("task-stale", checks), submit(choice, { kind: "choice", index: 2 })]) expect((await bad).status).toBe(400);
    const report = await (await submit(code, checks)).json();
    expect(report.memory.evidence).toMatchObject([{ skill: "Count entries", correct: false, help: "unknown", misconception: "Check: Empty list" }]);
    expect(JSON.stringify(report.memory)).not.toContain("print(");
    expect((await (await submit(sum, { kind: "number", value: 4 })).json()).memory.evidence[0].correct).toBe(true);
    expect((await (await submit(choice, { kind: "choice", index: 0 })).json()).memory.evidence[0].correct).toBe(false);
  } finally {
    await new Promise(done => server.close(done));
    await api.close();
    rmSync(stateDir, { recursive: true, force: true });
  }
});

it("tries one repair and does not commit an invalid activity as verified", async () => {
  const stateDir = mkdtempSync(join(tmpdir(), "any-bad-practice-"));
  const models = [{ id: "fixture", name: "Fixture", efforts: [], speeds: [] }];
  const invalid = { ...comparisonScene("Incomplete scene draft", 0), nodes: [] };
  const run = vi.fn(async () => JSON.stringify(invalid));
  const store = createStore(join(stateDir, "any.sqlite"));
  store.saveLesson({ id: "one", courseId: "course", question: "Explain positions", title: "Positions", objective: "Compare a position with the center",
    body: "Compare the center of the circle with the center of the view.", activities: [],
    scenePlan: { scene: comparisonIntent, form: "inspect", action: "Locate the circle", observation: "The circle has a position in the view" } });
  store.close();
  const api = createApi({ directory: process.cwd(), stateDir,
    providerAdapters: [{ id: "broken-exercise", name: "Broken exercise", available: true, local: true, defaultModel: "fixture", models, run }] });
  const server = createServer((request, response) => api(request, response, () => response.end()));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  try {
    const response = await fetch(origin + "/api/practice", {
      method: "POST", headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({ lessonId: "one", provider: "broken-exercise" }),
    });
    expect(response.status).toBe(200);
    const { activities } = await response.json();
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1][0]).toMatch(/Previous candidate failed this check: "nodes: .*1.* items?"/u);
    expect(activities).toMatchObject([{ validation: { state: "fallback", keyCheck: "scene-build-incomplete" } }]);
    expect(activities[0].html).not.toContain(invalid.title);
    const { lesson } = await (await fetch(origin + "/api/course/course?lesson=one")).json();
    expect(lesson.activities).toEqual(activities);
  } finally {
    await new Promise((done) => server.close(done));
    await api.close();
    rmSync(stateDir, { recursive: true, force: true });
  }
});

it("continues inline and scene reviews in the lesson conversation with the submitted text intact", async () => {
  const stateDir = mkdtempSync(join(tmpdir(), "vulkan-conversation-"));
  const store = createStore(join(stateDir, "any.sqlite"));
  const exercise = "Compare the two values.";
  const task = { id: "one", courseId: "course", title: "Changes", question: "Compare changes",
    body: ["## Compare", "```task-write", exercise, "```"].join("\n"),
    activities: [{ id: "scene", skill: "comparisons", title: "Compare a chart", html: "<p>Chart</p>", recipe: { kind: "writing" } }] };
  store.saveLesson(task);
  store.saveLesson({ ...task, id: "two", title: "Forecasts", activities: [] });
  store.builds.enqueue({ id: "build", courseId: "course", question: "Compare changes", provider: "fixture" }, store.course("course"));
  store.builds.stop("build");
  store.close();
  const draft = "The figure rose by ten.";
  const run = vi.fn(async () => "Give the chart unit as well.");
  const api = createApi({ directory: process.cwd(), stateDir, providerAdapters: [{ id: "fixture", name: "Fixture",
    available: true, local: true, defaultModel: "fixture", models: [{ id: "fixture", name: "Fixture", efforts: [], speeds: [] }], run }] });
  const server = createServer((request, response) => api(request, response, () => response.end()));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const post = async (path, body) => {
    const response = await fetch(origin + path, { method: "POST", headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({ lessonId: "one", provider: "fixture", ...body }) });
    expect(response.status).toBe(200);
    return response.json();
  };
  try {
    const inline = await post("/api/lesson-question", { question: "Review my answer",
      exercise: { intent: "review", prompt: exercise, draft } });
    expect(inline.turn).toMatchObject({ question: draft, exercise, answer: "Give the chart unit as well." });
    const answer = "Exports grow. " + "The comparison covers both years. ".repeat(100);
    const feedback = { verdict: "unscored", feedback: "You compared both years.", hint: "Check the tense.",
      edits: [{ original: "Exports grow", revision: "Exports grew", reason: "The reporting period ended." }] };
    run.mockResolvedValueOnce(JSON.stringify(feedback));
    const scene = await post("/api/coach", { activityIndex: 0, activityId: "scene", prompt: exercise,
      rubric: "Compare both years.", answer, writing: { focus: "short", language: "en", draftLanguage: "en" } });
    expect(run.mock.calls.at(-1)[0]).toContain(draft);
    expect(scene.turn.question).toBe(answer.trim());
    expect(scene.turn.answer).toContain(feedback.hint);
    expect(scene.turn.answer).toContain("Exports grow → Exports grew");
    expect(scene.turn.answer).toContain(feedback.edits[0].reason);
    const followup = await post("/api/lesson-question", { question: "Why did you change my verb?" });
    expect(run.mock.calls.at(-1)[0]).toContain("Exports grew");
    expect(run.mock.calls.at(-1)[0]).toContain(answer.trim());
    const read = async id => (await (await fetch(origin + "/api/course/course?lesson=" + id)).json()).lesson.questions;
    expect((await read("one")).map(({ id }) => id)).toEqual([inline.turn.id, scene.turn.id, followup.turn.id]);
    expect(await read("two")).toEqual([]);
  } finally {
    await new Promise(done => server.close(done));
    await api.close();
    rmSync(stateDir, { recursive: true, force: true });
  }
});
