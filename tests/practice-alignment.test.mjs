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
