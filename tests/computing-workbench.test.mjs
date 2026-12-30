import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { createApi } from "../server/api.mjs";
import { computingWorkbenchSchema, deriveComputingWorkbench } from "../shared/contracts/computingWorkbench.ts";
import { canvasSchema } from "../shared/contracts/canvas.ts";
import { createPracticeValidator } from "../server/adapters/browser/validatePractice.mjs";
import { checkTeachingScene } from "../server/modules/practice/artifact.mjs";
import { canvasGoalReady } from "../server/modules/practice/recipeCanvas.mjs";
import { sceneRecipeDirections } from "../server/modules/practice/recipePrompt.mjs";
import { aiEngineeringGallery, workbenchGallery } from "../previews/storybook/stories/computingWorkbenchData.mjs";
import { canvasGallery } from "../previews/storybook/stories/programmingGalleryData.mjs";
import { programmingSubject } from "../server/modules/subjects/programming/index.mjs";
import { programmingEvidence, programmingReferences } from "../server/modules/subjects/programming/learningContext.mjs";
import { programmingRequest } from "../shared/subjectModules/programming.ts";

const graph = { type: "shortest-path", nodes: [["A", 16, 50], ["B", 50, 22], ["C", 50, 78], ["D", 83, 50]],
  edges: [[0, 3, 9], [0, 1, 2], [1, 3, 3], [0, 2, 1], [2, 3, 4]],
  start: 0, end: 3, metric: "weight" };
const recipe = model => ({ kind: "computing-workbench", v: 1, lang: "en", title: "Work through a state",
  prompt: "Follow the input or calculate the requested result.", model });

it("grades all equivalent weighted paths and distinguishes hop count", () => {
  expect(deriveComputingWorkbench(graph, "en").paths).toEqual([[0, 1, 3], [0, 2, 3]]);
  expect(deriveComputingWorkbench({ ...graph, metric: "hops" }, "en").paths).toEqual([[0, 3]]);
  expect(computingWorkbenchSchema.safeParse(recipe({ ...graph, edges: [[0, 1, 2], [1, 2, 1], [2, 0, 1]] })).success).toBe(false);
});

it("checks grid dimensions, bit width, and trace answers against the model", () => {
  const product = { type: "matrix-grid", left: [[1, 2], [3, 4]], right: [[2, 3], [4, 5]], row: 0, column: 1 };
  expect(deriveComputingWorkbench(product, "en").answer).toBe("13");
  expect(computingWorkbenchSchema.safeParse(recipe({ ...product, right: [[5, 6], [3, 4], [1, 2]] })).success).toBe(false);
  const binary = { type: "binary-grid", width: 4, left: 7, right: 1, operation: "add" };
  expect(deriveComputingWorkbench(binary, "en")).toMatchObject({ answer: "1000", equation: "0111 + 0001 = 1000", note: "Carry 0 · Signed overflow 1" });
  expect(computingWorkbenchSchema.safeParse(recipe({ ...binary, left: 16 })).success).toBe(false);
  const optimizer = { type: "descent-trace", start: 2, rate: 0.25, steps: 4 };
  const draft = { ...recipe(optimizer), prediction: { frame: 1, field: 2, options: ["0", "1", "4"] } };
  expect(computingWorkbenchSchema.safeParse(draft).success).toBe(true);
  expect(computingWorkbenchSchema.safeParse({ ...draft, prediction: { ...draft.prediction, options: ["0", "4"] } }).success).toBe(false);
});

it("binds a named Canvas piece across rules and rejects contradictory links", () => {
  const nodes = [["Queue", "queue", 16, 50, undefined, 0], ["Mail", "cloud", 84, 50, undefined, 1],
    ["Worker", "code", 44, 30, undefined, 2], ["Worker", "code", 58, 60, undefined, 3]];
  const rules = [{ op: "name", piece: "code", name: "Worker" }, { op: "link", from: 0, to: "code", present: true },
    { op: "link", from: "code", to: 1, present: true }];
  expect(canvasGoalReady(rules, nodes, [[0, 2], [3, 1]])).toBe(false);
  expect(canvasGoalReady(rules, nodes, [[0, 3], [3, 1]])).toBe(true);
  expect(canvasSchema.safeParse({ v: 1, kind: "canvas", lang: "en", title: "Wire two nodes",
    task: "Connect input and output.", mode: "flow", intent: "exercise", edit: { connect: true },
    nodes: nodes.slice(0, 2).map(node => node.slice(0, 4)),
    goal: { rules: [{ op: "link", from: 0, to: 1, present: true }, { op: "link", from: 0, to: 1, present: false }],
      success: "Connected.", hint: "Check direction." } }).success).toBe(false);
});

it("offers the same schema during lesson authoring", () => {
  const kinds = programmingSubject.toolKinds({ track: "general" }, "graphs and matrices");
  expect(kinds).toContain("computing-workbench");
  expect(sceneRecipeDirections(["computing-workbench"])).toContain("decision-path");
});

it("routes explicit AI engineering topics into programming without treating ordinary rag as an acronym", () => {
  for (const topic of ["MCP from scratch", "Teach me RAG", "Vector search and embeddings", "ارزیابی مدل‌های زبانی"]) {
    expect(programmingRequest(topic)).toMatchObject({ id: "programming", track: "general" });
  }
  expect(programmingRequest("How should I wash a rag?")).toBeUndefined();
  expect(programmingReferences("MCP").some(reference => reference.url.includes("2026-07-28"))).toBe(true);
});

it("includes scores exactly at the evaluation threshold and separates false positives from false negatives", () => {
  const model = {
    type: "evaluation-experiment", thresholds: [0.5, 0.6],
    examples: [["positive", 0.6, true], ["negative", 0.5, false], ["miss", 0.4, true], ["reject", 0.3, false]]
      .map(([label, score, positive]) => ({ label, score, positive })),
    goal: { minRecall: 0.5, maxFalsePositives: 0 },
  };
  const { trials } = deriveComputingWorkbench(model, "en");
  expect(trials.map(run => run.trials[0].goalMet)).toEqual([false, true]);
  expect(trials[1].trials[0].metrics.map(({ value }) => value)).toEqual([1, 0.5, 1, 0, 1, 2]);
});

it("shows matching JSON-RPC messages only after the learner approves the simulated tool call", () => {
  const model = {
    type: "mcp-experiment", target: "tool",
    resource: { uri: "learning://readings", title: "Readings", text: "12, 14, 19" },
    prompt: { name: "mean_explanation", title: "Explain the mean", text: "Explain how averages work." },
    tool: { name: "mean_readings", title: "Calculate the mean", operation: "mean", inputs: [12, 14, 19] },
  };
  const [blocked, approved] = deriveComputingWorkbench(model, "en").trials[2].trials;
  expect(blocked).toMatchObject({ metrics: [{ value: 0 }], goalMet: false });
  expect(blocked.packets.every(({ to }) => to !== "server")).toBe(true);
  const [request, result] = approved.packets.slice(1).map(({ payload }) => JSON.parse(payload));
  expect(request).toMatchObject({ method: "tools/call", params: { _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28" } } });
  expect(result).toMatchObject({ id: request.id, result: { resultType: "complete", content: [{ text: "15" }] } });
});

it.each(["normal", "partial timeout", "empty timeout", "long chapter"])("builds a programming chapter through the course API (%s)", async mode => {
  let interrupted = false;
  const scratch = join(process.cwd(), ".demo-state", "e2e");
  await mkdir(scratch, { recursive: true });
  const stateDir = await mkdtemp(join(scratch, "workbench-course-"));
  const prompts = [];
  const exercises = [
    { ...recipe(graph), title: "Select a weighted path", prompt: "Choose a route from A to D with the least total weight." },
    { ...recipe({ type: "binary-grid", width: 4, left: 7, right: 1, operation: "add" }),
      title: "Enter a bit sum", prompt: "Add the rows and enter the lowest four bits." },
  ];
  if (mode === "long chapter") exercises.push(...exercises.map(item => ({ ...item, title: item.title + " again" })));
  const plan = { title: "Represent decisions", goal: "Calculate outcomes in graphs and binary arithmetic.", subject: "computing",
    chapters: [{ title: "Read inputs", objective: "Calculate two bounded outcomes.", lessonCount: exercises.length }],
    lessons: exercises.map(({ title, prompt }, index) => ({ title,
      objective: ["Choose a low-cost path in a graph.", "Calculate the result of binary addition."][index % 2],
      scenePlan: { kind: "computing-workbench", form: "assemble", action: prompt, observation: "Check the computed result." } })) };
  const api = createApi({ directory: process.cwd(), stateDir, providerAdapters: [{ id: "workbench-fixture", name: "Fixture",
    available: true, local: true, defaultModel: "fixture", models: [{ id: "fixture", name: "Fixture", efforts: [], speeds: [] }],
    async run(prompt, update) {
      prompts.push(prompt);
      const range = /Write only lessons (\d+) through (\d+)/u.exec(prompt);
      const answer = range ? exercises.slice(Number(range[1]) - 1, Number(range[2])).map((exercise, index) =>
        [":::lesson " + (Number(range[1]) + index),
          "Use the supplied values to reason about the result. Check the calculation one step at a time.",
          "", "<!-- any:practice -->", ":::scene " + JSON.stringify(exercise), ":::end"].join("\n")).join("\n") :
        ":::plan " + JSON.stringify(plan);
      if (range && mode.endsWith("timeout") && !interrupted) {
        interrupted = true;
        if (mode === "partial timeout") update(answer.split(":::lesson 2")[0] + ":::lesson 2\nUnfinished");
        throw new DOMException("Deadline reached", "TimeoutError");
      }
      update(answer);
      return answer;
    },
  }] });
  const server = createServer((request, response) => api(request, response, () => response.end()));
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const origin = "http://127.0.0.1:" + server.address().port;
    const post = (path, body) => fetch(origin + path, { method: "POST", body: JSON.stringify(body),
      headers: { origin, "Content-Type": "application/json" } });
    const requestId = randomUUID();
    const question = "Teach shortest paths in data structures and binary arithmetic in " + exercises.length + " lessons";
    const options = { provider: "workbench-fixture", model: "fixture", research: false, buildAll: true };
    const preview = await post("/api/course-plans", { question, options });
    expect(preview.status).toBe(200);
    const { outline } = await preview.json();
    expect(outline.subjectModule.id).toBe("programming");
    expect((await post("/api/learn", { requestId, question, options, outline })).status).toBe(202);
    const id = "/api/course/" + requestId;
    const view = await vi.waitFor(async () => {
      const data = await (await fetch(origin + id)).json();
      expect(data.course?.buildState).toBe("complete");
      return data;
    }, { timeout: 20_000, interval: 100 });
    expect(view.lessons).toHaveLength(exercises.length);
    const ranges = prompts.flatMap(prompt => prompt.match(/Write only lessons \d+ through \d+/gu) ?? []);
    const expected = mode === "long chapter" ? ["Write only lessons 1 through 3", "Write only lessons 4 through 4"] :
      ["Write only lessons 1 through 2"];
    if (mode === "empty timeout") expected.push("Write only lessons 1 through 1");
    if (mode.endsWith("timeout")) expected.push("Write only lessons 2 through 2");
    expect(ranges).toEqual(expected);
    expect(prompts.some(prompt => prompt.includes('type:"shortest-path"') && prompt.includes(expected[0]))).toBe(true);
    for (const lesson of view.lessons) {
      const opened = await (await fetch(origin + id + "?lesson=" + lesson.id)).json();
      expect(opened.lesson.activities[0]).toMatchObject({ recipe: { kind: "computing-workbench" }, validation: { state: "verified" } });
    }
  } finally {
    await api.close();
    await new Promise(resolve => server.close(resolve));
    await rm(stateDir, { recursive: true, force: true });
  }
}, 25_000);

it("keeps Unicode round trips and causal attention independent of future values", () => {
  const text = "a‌";
  const tokenizer = { type: "token-trace", source: text, merges: [["E2", "80"], ["E280", "8C"]] };
  const tokens = deriveComputingWorkbench(tokenizer, "fa");
  expect(tokens.frames.map(frame => frame.values[2])).toEqual(["4", "3", "2", "2"]);
  expect(tokens.frames.at(-1).values[0]).toBe(text);
  const model = { type: "attention-trace", query: 0, tokens: [{ label: "we", q: [1, 0], k: [1, 0], v: [1, 2] },
    { label: "code", q: [1, 1], k: [1, 1], v: [5, 6] }] };
  const output = deriveComputingWorkbench(model, "en");
  model.tokens[1].v = [99, -99];
  expect(output.frames[2].matrix.rows[0]).toEqual(["1", "0"]);
  expect(deriveComputingWorkbench(model, "en").frames.at(-1).values).toEqual(output.frames.at(-1).values);
  const decoder = { type: "decoder-trace", prefix: [0, 1, 2], temperature: 1, topK: 3, seed: 11 };
  const decoded = deriveComputingWorkbench(decoder, "en");
  expect(decoded).toEqual(deriveComputingWorkbench(decoder, "en"));
  expect(decoded.frames[3].matrix.rows[0]).toContain(decoded.frames.at(-1).values[1]);
});

it("updates the network deterministically and keeps held-out inputs separate", () => {
  const config = { type: "training-trace", train: [[0, 0, 0], [1, 0, 1], [0, 1, 1], [1, 1, 1]],
    test: [[0.1, 0.1, 0], [0.9, 0.9, 1]], hidden: 3, rate: 0.7, epochs: 7, seed: 11 };
  const run = deriveComputingWorkbench(config, "en");
  expect(run.frames).toHaveLength(8);
  expect(Number(run.frames.at(-1).values[0])).toBeLessThan(Number(run.frames[0].values[0]));
  expect(run.frames).toEqual(deriveComputingWorkbench(config, "en").frames);
  expect(computingWorkbenchSchema.safeParse({ ...recipe({ ...config, test: [[0, 0, 0]] }), mode: "demonstrate" }).success).toBe(false);
});

it("uses programming-specific prior evidence and topic sources without copying prior answers", () => {
  const course = (id, title) => ({ id, title, subjectModule: { id } });
  const store = { courses: () => [course("programming", "Structures"), course("english", "Vocabulary")],
    records: { evidence: id => [{ id: id === "programming" ? 19 : 23, skill: "Graph paths", question: "Choose a path", answer: "Private draft",
      help: "hint", correct: true }, { id: 21, skill: "Cooking", question: "Mix a sauce", correct: true }] } };
  expect(programmingEvidence(store, "Choose the first view for a SwiftUI app")).toEqual([]);
  const evidence = programmingEvidence(store, "Learn the shortest path on a graph");
  expect(evidence).toEqual([{ evidenceId: 19, course: "Structures", skill: "Graph paths", result: "success-with-unknown-or-used-help" }]);
  expect(programmingReferences("trace a decision tree")[0].url).toBe("https://scikit-learn.org/stable/modules/tree.html");
  const arraySources = programmingReferences("JavaScript array indices").map(ref => ref.title);
  expect(arraySources).toContain("MDN · Array");
  expect(arraySources).not.toContain("WHATWG HTML · Event loops");
  expect(programmingReferences("JavaScript microtasks")[0].title).toContain("Event loops");
});

describe("compiled workbench activities", () => {
  const validator = createPracticeValidator(process.cwd());
  afterAll(() => validator.close());
  for (const language of ["en", "fa"]) {
    for (const activity of [...aiEngineeringGallery(language), ...workbenchGallery(language), ...canvasGallery(language).slice(1, 3)]) {
      it(`solves ${activity.title} in the course sandbox`, async () => {
        expect(() => checkTeachingScene(activity)).not.toThrow();
        expect(await validator.validate(activity)).toBeTruthy();
      }, 15_000);
    }
  }
});
