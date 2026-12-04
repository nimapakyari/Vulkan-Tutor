import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createStore } from "../server/adapters/sqlite/store.mjs";
import { programmingAssessmentRoutes } from "../server/modules/subjects/programming/arrayAssessment.mjs";
import { arrayChapterVersion, referenceArrayChapter } from "../server/modules/subjects/programming/referenceChapter.mjs";
import { lessonChapter } from "../shared/practice/courseChapters.ts";

async function assess(store, courseId, update) {
  const request = Readable.from(update ? [JSON.stringify(update)] : []);
  request.method = update ? "POST" : "GET";
  const url = new URL("/api/course/" + courseId + "/programming-assessment/" + encodeURIComponent(courseId + ":1"), "http://localhost");
  let status, data;
  await programmingAssessmentRoutes({ request, url, store, response: {
    writeHead(code) { status = code; },
    end(payload) { data = JSON.parse(payload); },
  } });
  return { status, data };
}

describe("optional array assessment", () => {
  it("resumes a scoped draft, checks answers on submission and prevents stale overwrites", async () => {
    const store = createStore(":memory:");
    try {
      const courseId = "array-course";
      const question = "Teach arrays in 16 lessons";
      const options = { subjectModule: { id: "programming", version: 1, track: "arrays" }, referenceChapter: arrayChapterVersion };
      const { plan, lessons } = referenceArrayChapter(question, options);
      store.builds.enqueue({ id: courseId, courseId, question, options, provider: "demo", outline: plan });
      expect((await assess(store, courseId)).status).toBe(409);
      for (const [index, lesson] of lessons.entries()) {
        store.saveLesson({ ...lesson, id: "array-" + index, courseId, question,
          chapter: lessonChapter(plan, courseId, index), activities: [] });
      }
      const opened = await assess(store, courseId);
      expect(opened.status).toBe(200);
      const { version, questions, session } = opened.data;
      expect(questions.map(({ kind }) => kind)).toEqual(["cell", "choice", "order", "number", "number"]);
      expect(questions.every(item => !("key" in item) && !("explanation" in item) && !("expected" in item))).toBe(true);
      expect(session).toEqual({ revision: 0, position: 0, answers: [null, null, null, null, null], result: null });

      const draft = { version, revision: 0, position: 1, answers: [1, null, null, null, null], submit: false };
      const saved = await assess(store, courseId, draft);
      expect(saved.data.session).toEqual({ revision: 1, position: 1, answers: draft.answers, result: null });
      expect((await assess(store, courseId)).data.session).toEqual(saved.data.session);
      expect((await assess(store, courseId, draft)).status).toBe(409);

      const completed = await assess(store, courseId, {
        version, revision: 1, position: 4, answers: [1, "exclusive", [3, 2, 1], 4, 5], submit: true,
      });
      expect(completed.data.session.result.map(({ correct }) => correct)).toEqual([true, true, true, false, true]);
      expect(completed.data.session.result[3].expected).toBe(5);
      expect(questions[3].lessonPosition).toBe(11);
      expect(store.programmingAssessments.read(courseId, courseId + ":1", version).result[3]).not.toHaveProperty("expected");
      expect((await assess(store, courseId, { ...draft, revision: 2 })).status).toBe(409);
      expect((await assess(store, courseId)).data.session).toEqual(completed.data.session);

      store.removeCourse(courseId);
      expect(store.programmingAssessments.read(courseId, courseId + ":1", version)).toBeUndefined();
      expect((await assess(store, courseId)).status).toBe(404);
    } finally {
      store.close();
    }
  });
});
