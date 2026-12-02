import { describe, expect, it } from "vitest";
import { createStore } from "../server/adapters/sqlite/store.mjs";
import { readCourseOutline, readCourseSection } from "../server/modules/generation/prompts.mjs";
import { readingDirection, groupBidi, textRuns } from "../src/features/study/bidi";
import { checkPractice } from "../shared/practice/check";

const id = "course-1";
const plan = {
  title: "Rust fixtures", goal: "Trace output", memory: [],
  lessons: [1, 2].map((i) => ({ title: "Step " + i, objective: "Trace a value", practiceBrief: "New case", nextStep: "Compare a case" })),
};
const build = { id, courseId: id, question: "Trace the program", provider: "codex", previousId: null, previousActivity: null };

describe("Any's existing study contract", () => {
  it("keeps the queued request and retries from the first unfinished lesson", () => {
    const store = createStore(":memory:");
    store.builds.enqueue(build);
    expect(store.builds.enqueue(build).build?.id).toBe(id);
    expect(store.courses()).toHaveLength(1);
    const job = store.builds.take("first", 0, 100)!;
    store.builds.plan(job, "first", plan);
    store.saveLesson({ ...plan.lessons[0], id: "lesson-1", courseId: id, question: build.question, body: "A worked example.", activities: [] },
      { observedAt: 1, build: { id, owner: "first", index: 0, finished: false } });
    store.builds.fail(id, "first", "Retry lesson 2");
    expect(store.builds.retry(id)).toBe(true);
    expect(store.builds.take("second", 101, 201)?.ready).toBe(1);
    expect(store.courseView(id)?.lesson?.id).toBe("lesson-1");
    expect(store.courseView(id)?.lessons).toHaveLength(1);
  });

  it("reads complete lesson blocks while a later block is streaming", () => {
    expect(readCourseOutline(":::plan " + JSON.stringify(plan))?.lessons).toHaveLength(2);
    expect([...readCourseSection(":::lesson 1\nThe whole first lesson.\n:::end\n:::lesson 2\nPending")])
      .toEqual([[1, "The whole first lesson."]]);
  });

  it("reads English prose left to right and checks numeric answers", () => {
    expect(readingDirection("Rust uses static types")).toBe("ltr");
    const grade = (answer: string) => checkPractice({ question: "What is stored?", answer, expected: "70" }, () => {});
    expect(["", "73", "70"].map((v) => grade(v).status)).toEqual(["empty", "incorrect", "correct"]);
  });
});
