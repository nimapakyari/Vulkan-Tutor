import { expect, test, vi } from "vitest";
import { alignPractice } from "../server/modules/generation/practiceAlignment.mjs";
import { compactStudyContext } from "../server/modules/generation/context.mjs";
import { createStore } from "../server/adapters/sqlite/store.mjs";

const signal = new AbortController().signal;
const lesson = { courseTitle:"Textile workshop", courseGoal:"Fit a new pattern", question:"Teach pattern design", body:"Compare the result with your sketch." };

test("repairs a missing width control and preserves an explicitly verbal or text-only goal", async () => {
  const objective = "Adjust cuff width while keeping the elbow fixed.";
  const review = vi.fn();
  const result = await alignPractice(lesson, {objective}, review, signal);
  expect(result.scenePlan).toMatchObject({kind:"illustration",behavior:"shapeEdit"});
  expect(result.body).toContain("<!-- any:practice -->");
  expect(await alignPractice(lesson, {objective:"Explain how to adjust cuff width."}, review, signal)).toBe(lesson);
  const written = { ...lesson, question:"Text-only lesson, please." };
  expect(await alignPractice(written, {objective}, review, signal)).toBe(written);
  const sequence = { ...lesson, scenePlan: { count: 2, kind: "worked" } };
  expect(await alignPractice(sequence, { objective }, review, signal)).toBe(sequence);
  expect(review).not.toHaveBeenCalled();
});

test("reviews an unfamiliar physical task with the subject context and preserves a lesson on review failure", async () => {
  const objective = "Position a marker at the confluence on a map.";
  const plan = {kind:"canvas",form:"adjust",action:objective,observation:"The confluence joins both tributaries."};
  const review = vi.fn(async () => JSON.stringify({decision:"repair",plan}));
  const result = await alignPractice(lesson, {objective}, review, signal);
  expect(review).toHaveBeenCalledOnce();
  expect(review.mock.calls[0][0]).toContain(lesson.courseGoal);
  expect(result.scenePlan).toMatchObject(plan);
  expect(await alignPractice(lesson,{objective},async () => "{",signal)).toBe(lesson);
  const writing = await alignPractice(lesson,{objective:"Draft a clear email."},review,signal);
  expect(writing.body).toContain("task-write");
});

test("retrieves a related discussion from the same course and a late section of a long lesson", () => {
  const store = createStore(":memory:");
  try {
    for (const [id, courseId] of [["a","one"],["b","one"],["c","two"]]) {
      store.saveLesson({ id,courseId,title:id,question:"Learn curves",body:"Compare slopes.",activities:[] });
    }
    store.saveQuestion("a", {id:"q1",created:1,question:"What changes a tangent at the endpoint?",answer:"A handle changes its direction."});
    store.saveQuestion("c", {id:"q2",created:2,question:"What is a tangent?",answer:"Unrelated course marker."});
    const context = store.context("one","tangent endpoint","b");
    expect(context.dialogue).toHaveLength(1);
    expect(context.dialogue[0].answer).toContain("handle");
    const study = compactStudyContext(context,{id:"b",title:"Curves",body:"General background. ".repeat(600) + "\n\n## Endpoint tangent\nMove the final control point."},null,"endpoint tangent");
    expect(study.lesson.body).toContain("final control point");
    expect(study.lesson.body.length).toBeLessThan(6500);
  } finally { store.close(); }
});

test("the review sees composed curves and cannot downgrade them to an unrelated renderer", async () => {
  const objective = "Adjust the angle and measure the changing slope.";
  const recipe = { v: 1, kind: "composed-scene", lang: "en", title: "Graph a slope", view: "flat", extent: 5,
    prompt: "Change the slope of a plotted line.",
    controls: [{ type: "range", id: "slope", label: "Slope", min: 0, max: 2, start: 1, step: 1 }],
    marks: [{ id: "line", shape: "path", curve: { parameter: "t", from: -2, to: 2, samples: 32, at: ["t", "t * slope", 0] } }],
    readings: [{ label: "At x = 2", value: "2 * slope", precision: 0 }],
    tests: [{ control: "slope", action: "max", reading: 0, expect: 4 }] };
  const scenePlan = { kind: "composed-scene", form: "adjust", action: objective, observation: "The plotted line changes slope.", recipe };
  const lesson = { question: objective, body: "Make the line steeper.\n\n<!-- any:practice -->", scenePlan };
  let reviewed;
  const checked = await alignPractice(lesson, { objective }, async prompt => {
    reviewed = prompt;
    return JSON.stringify({ decision: "repair", plan: { ...scenePlan, kind: "parameter-lab" } });
  }, new AbortController().signal);
  expect(reviewed).toContain('"curve":{"parameter":"t"');
  expect(checked).toBe(lesson);
  const corrected = await alignPractice(lesson, { objective }, async () => JSON.stringify({
    decision: "patch", reason: "Name the quantity being read",
    patch: [{ op: "set", path: ["readings", 0, "label"], value: "Line height at x = 2" }],
  }), signal);
  expect(corrected.scenePlan.recipe.readings[0].label).toBe("Line height at x = 2");
  expect(corrected.scenePlan.recipe.marks).toMatchObject(recipe.marks);
  expect(corrected.scenePlan.repairHint).toBeUndefined();
  const rejected = await alignPractice(lesson, { objective }, async () => JSON.stringify({
    decision: "patch", reason: "Verify the updated output",
    patch: [{ op: "set", path: ["tests", 0, "expect"], value: 42 }],
  }), signal);
  expect(rejected.scenePlan.recipe).toBeUndefined();
  expect(rejected.scenePlan.repairHint).toContain("formula computes");
  expect(rejected.scenePlan.priorDraft).toBe(recipe);
  const missing = { ...lesson, scenePlan: { ...scenePlan, recipe: undefined } };
  expect(await alignPractice(missing, { objective }, () => { throw new Error("The composer should repair the missing recipe."); },
    new AbortController().signal)).toBe(missing);
});

test("retains the response length and removes empty scene slots when using a writing fallback", async () => {
  const objective = "Write a 3–5-sentence paragraph with one claim and two facts.";
  const transfer = "Use the school timetable to explain shorter queues.";
  const result = await alignPractice({ question: "English", body: "First, compare the two schedules.\n\n<!-- any:practice -->" },
    { objective, learning: { transfer } }, vi.fn(), signal);
  expect(result.body).toContain("task-write\n" + objective + " " + transfer);
  expect(result.body).not.toContain("any:practice");
  expect(await alignPractice(result, { objective }, vi.fn(), signal)).toBe(result);
});
