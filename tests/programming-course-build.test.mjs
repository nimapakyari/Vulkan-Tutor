import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";
import { createStore } from "../server/adapters/sqlite/store.mjs";
import { generationRoutes } from "../server/modules/generation/routes.mjs";
import { startCourseWorker } from "../server/modules/generation/worker.mjs";
import { courseSubjectOptions } from "../server/modules/subjects/index.mjs";
import { referenceArrayChapter } from "../server/modules/subjects/programming/referenceChapter.mjs";
import { resolveTeachingLanguage } from "../shared/course/teachingLanguage.ts";
import { buildCourseOpeningPrompt, buildCoursePlanPrompt, buildCourseSectionPrompt } from "../server/modules/generation/prompts.mjs";

const arraysProfile = { id: "programming", version: 1, track: "arrays" };

it("defaults to English independently of the request script and honors explicit teaching-language choices", () => {
  expect(resolveTeachingLanguage("محاسبهٔ حد و مشتق رو یادم بده")).toBe("en");
  expect(resolveTeachingLanguage("آموزش زبان فارسی")).toBe("en");
  expect(resolveTeachingLanguage("Teach French in Persian")).toBe("fa");
  expect(resolveTeachingLanguage("آرایه‌های پویا را به فارسی آموزش بده")).toBe("fa");
  expect(resolveTeachingLanguage("Build a course in Farsi", "en")).toBe("en");
  expect(resolveTeachingLanguage("Build a course in English", "fa")).toBe("fa");
  expect(resolveTeachingLanguage("Teach Python, not in Persian")).toBe("en");
  expect(resolveTeachingLanguage("Give me exercises in Persian grammar")).toBe("en");
  const question = "ریاضی را از صفر یادم بده";
  expect(buildCoursePlanPrompt(question)).toContain("Respond in natural English.");
  expect(buildCoursePlanPrompt(question, undefined, { language: "fa" })).toContain("Respond in natural Persian.");

  const french = { id: "english", version: 1, track: "general", targetLanguage: "fr" };
  const opening = buildCourseOpeningPrompt("Teach French in Persian", undefined, { language: "fa", subjectModule: french });
  expect(opening).toContain("Use natural Persian (fa) for the plan");
  expect(opening).toContain("Use French for the language being demonstrated");
  expect(opening).toContain('lang:"fa"');
  const { plan } = referenceArrayChapter("Teach arrays in Persian", { subjectModule: arraysProfile });
  expect(buildCourseSectionPrompt({ question, options: { language: "en" } }, plan, 1, 1)).toContain("Respond in natural Persian.");
  const legacyPlan = { ...plan };
  delete legacyPlan.language;
  expect(referenceArrayChapter("آرایه را یادم بده", { subjectModule: arraysProfile }, legacyPlan)?.plan.language).toBe("fa");
});

it("chooses a programming profile from the learning goal and honors manual and existing course modes", () => {
  expect(courseSubjectOptions("آرایه‌های پویا از صفر در ۱۶ درس")).toMatchObject({
    language: "en", subjectModule: arraysProfile, lessonCount: 16, lessonCountMode: "exact",
  });
  expect(courseSubjectOptions("آرایه را به فارسی یادم بده")).toMatchObject({
    language: "fa", subjectModule: arraysProfile,
  });
  expect(courseSubjectOptions("فارسی یادم بده")).toMatchObject({
    language: "en", subjectModule: { id: "english", targetLanguage: "fa" },
  });
  expect(courseSubjectOptions("آموزش زبان فرانسه به فارسی")).toMatchObject({
    language: "fa", subjectModule: { id: "english", targetLanguage: "fr" },
  });
  expect(courseSubjectOptions("Learn arrays in 12 short lessons")).toMatchObject({
    subjectModule: arraysProfile, lessonCount: 12, lessonCountMode: "exact",
  });
  expect(referenceArrayChapter("Learn arrays in 12 short lessons", courseSubjectOptions("Learn arrays in 12 short lessons"))).toBeUndefined();
  expect(referenceArrayChapter("Teach arrays in Rust only", { subjectModule: arraysProfile, lessonCount: 16 })).toBeUndefined();
  expect(courseSubjectOptions("Teach Python in English").subjectModule).toMatchObject({ id: "programming", track: "general" });
  expect(courseSubjectOptions("Learn English for software engineer interviews").subjectModule).toMatchObject({ id: "english" });
  expect(courseSubjectOptions("Learn antenna arrays").subjectModule).toBeUndefined();
  expect(courseSubjectOptions("Ask for a return ticket", { subjectMode: "english", language: "fa" })).toMatchObject({
    language: "fa", subjectModule: { id: "english", track: "general" },
  });
  expect(courseSubjectOptions("IELTS writing", { subjectMode: "english" }).subjectModule).toMatchObject({ id: "english", track: "ielts-academic" });
  expect(courseSubjectOptions("Learn French", { subjectMode: "english" }).subjectModule.targetLanguage).toBeUndefined();
  expect(courseSubjectOptions("Learn arrays", { subjectMode: "general" }).subjectModule).toBeUndefined();
  expect(courseSubjectOptions("Teach memoization", { subjectMode: "programming" }).subjectModule).toMatchObject({ id: "programming", track: "general" });
  expect(courseSubjectOptions("Learn arrays", { subjectMode: "programming" }).subjectModule).toEqual(arraysProfile);
  expect(courseSubjectOptions("Learn arrays", { subjectMode: "programming" }, null).subjectModule).toBeUndefined();
  expect(courseSubjectOptions("Learn English", { subjectMode: "general" }, arraysProfile).subjectModule).toEqual(arraysProfile);
});

it("previews and builds the approved array chapter through normal routes and publishes it atomically after verification", async () => {
  const store = createStore(":memory:");
  const firstBuildBlocked = Promise.withResolvers();
  const registry = {
    select: vi.fn(() => ({ provider: "fixture", model: "fixture" })),
    selectionFor: vi.fn(options => options),
    generate: vi.fn(),
  };
  let firstBuild = true;
  const preparePractice = vi.fn(async (lesson, options) => {
    expect(options).toMatchObject({ requireVerified: true, allowRepair: false });
    const index = lesson.chapter.position;
    if (firstBuild && index === 7) {
      await firstBuildBlocked.promise;
      return [{ id: randomUUID(), validation: { state: "verified" } }];
    }
    return lesson.scenePlan.recipes.map(recipe => ({ id: randomUUID(), title: recipe.title, validation: { state: "verified" } }));
  });
  const courseWorker = startCourseWorker(store, registry, preparePractice);
  const shutdownSignal = new AbortController().signal;
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    void generationRoutes({ request, response, url, store, registry, courseWorker, shutdownSignal }).catch(error => {
      response.writeHead(500);
      response.end(error.message);
    });
  });
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const post = (path, body) => fetch(origin + path, { method: "POST", body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" } });
    const options = { buildAll: false, research: false };
    const question = "آرایه‌های پویا از صفر در ۱۶ درس";
    const preview = await post("/api/course-plans", { question, options });
    expect(preview.status).toBe(200);
    const { outline } = await preview.json();
    expect(outline.subjectModule).toEqual(arraysProfile);
    expect(outline).toMatchObject({ title: "Arrays and operation costs", language: "en" });
    expect(outline.chapters).toMatchObject([{ lessonCount: 16 }]);
    expect(outline.lessons).toHaveLength(16);
    expect(outline.lessons.every(lesson => lesson.scenePlan.kind === "array-lab" && lesson.scenePlan.count === 2)).toBe(true);
    expect(registry.select).not.toHaveBeenCalled();

    const id = randomUUID();
    const request = { requestId: id, question, options, outline };
    const queued = await post("/api/learn", request);
    expect(queued.status).toBe(202);
    const { build } = await queued.json();
    expect(build).toMatchObject({ targetReady: 16, options: { referenceChapter: "arrays-v1", language: "en", subjectModule: arraysProfile } });
    await vi.waitFor(() => expect(preparePractice).toHaveBeenCalledTimes(7));
    expect(store.courseView(id).lessons).toHaveLength(0);
    firstBuildBlocked.resolve();
    await vi.waitFor(() => expect(store.builds.get(id).state).toBe("failed"));
    expect(store.courseView(id).lessons).toHaveLength(0);

    firstBuild = false;
    expect((await post(`/api/course-builds/${id}/retry`, {})).status).toBe(200);
    await vi.waitFor(() => expect(store.builds.get(id)).toMatchObject({ state: "complete", ready: 16, practiceReady: 16 }));
    expect((await post("/api/learn", request)).status).toBe(202);
    const course = store.courseView(id);
    expect(course.course.subjectModule).toEqual(arraysProfile);
    expect(course.course.teachingLanguage).toBe("en");
    expect(course.lessons.toReversed().map(lesson => lesson.title)).toEqual(outline.lessons.map(lesson => lesson.title));
    for (const lesson of course.lessons) {
      const saved = store.read(lesson.id);
      expect(saved.activities).toHaveLength(2);
      expect(saved.scenePlan.language).toBe("en");
    }
    const persianQuestion = question + " به فارسی";
    const [localizedPreview, overriddenPreview] = await Promise.all([
      post("/api/course-plans", { question: persianQuestion, options }),
      post("/api/course-plans", { question: persianQuestion, options: { ...options, language: "en" } }),
    ]);
    expect((await localizedPreview.json()).outline).toMatchObject({ title: "آرایه و هزینهٔ عملیات", language: "fa" });
    expect((await overriddenPreview.json()).outline).toMatchObject({ title: "Arrays and operation costs", language: "en" });
    const directId = randomUUID();
    expect((await post("/api/learn", { requestId: directId, question: persianQuestion, options })).status).toBe(202);
    await vi.waitFor(() => expect(store.builds.get(directId)).toMatchObject({ state: "complete", ready: 16 }));
    const persianCourse = store.courseView(directId);
    expect(persianCourse.course).toMatchObject({ title: "آرایه و هزینهٔ عملیات", teachingLanguage: "fa" });
    expect(store.read(persianCourse.lessons.at(-1).id).scenePlan.language).toBe("fa");
    expect(registry.generate).not.toHaveBeenCalled();

    const rustLesson = { title: "Rust fixed-size types", objective: "Identify the length in a Rust array type" };
    registry.generate.mockResolvedValueOnce(":::plan " + JSON.stringify({ ...outline, title: "Rust arrays", lessons: [
      rustLesson, ...outline.lessons.slice(1).map(lesson => ({ title: lesson.title, objective: lesson.objective })),
    ] }));
    const rust = await post("/api/course-plans", { question: "Teach arrays in Rust only", options: { ...options, lessonCount: 16 } });
    expect(rust.status).toBe(200);
    expect((await rust.json()).outline).toMatchObject({ title: "Rust arrays", subjectModule: arraysProfile });
    expect(registry.generate.mock.calls[0][2]).toContain("Teach arrays in Rust only");

    const replacement = { title: "Simplify the first prediction", objective: "Identify the first position with a fresh input" };
    registry.generate.mockResolvedValueOnce(":::plan " + JSON.stringify({ title: outline.title, goal: outline.goal, lessons: [replacement] }));
    const refinement = await post("/api/course-plans", { question, options, outline, refinement: { instruction: "Use a simpler first example", lessonIndices: [0] } });
    expect(refinement.status).toBe(200);
    const revised = (await refinement.json()).outline;
    expect(revised.lessons[0]).toMatchObject(replacement);
    expect(revised.lessons.slice(1)).toEqual(outline.lessons.slice(1));
    expect(revised.subjectModule).toEqual(arraysProfile);
    expect(referenceArrayChapter(question, courseSubjectOptions(question, options), revised)).toBeUndefined();
  } finally {
    firstBuildBlocked.resolve();
    await courseWorker.close();
    await new Promise(resolve => server.close(resolve));
    store.close();
  }
});
