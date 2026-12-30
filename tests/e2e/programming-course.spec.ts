import { expect, test } from "@playwright/test";
import type { ArrayAssessment } from "../../shared/contracts/programmingAssessment";
import type { Course, CourseView, Lesson } from "../../src/types";

test("finishing the last array lesson opens the chapter ending and offers optional assessment", async ({ page }) => {
  const courseId = "array-course";
  const chapterId = courseId + ":1";
  const finalLesson: Lesson = {
    id: "last-array-lesson", courseId, title: "Work and input size", objective: "Compare how work grows.",
    question: "Study arrays.", body: "Count the shifts before comparing inputs.", completed: false,
    activities: [], questions: [],
    chapter: { id: chapterId, title: "Arrays and operation cost", objective: "Trace array operations.", count: 16, position: 16 },
  };
  const course: Course = {
    id: courseId, title: "Arrays and operation cost", subject: "computing",
    subjectModule: { id: "programming", version: 1, track: "arrays" }, referenceChapter: "arrays-v1", teachingLanguage: "en",
    latestLessonId: finalLesson.id, resumeLessonId: finalLesson.id, resumeTitle: finalLesson.title, resumeLessonNumber: 16,
    lessonCount: 16, completedLessonCount: 0, buildState: "complete", goal: "Study arrays.", nextStep: "Try a larger input.", updated: 1,
  };
  const view: CourseView = {
    course, lesson: finalLesson, build: null, memory: { notes: [], skills: [], profile: [] },
    lessons: [finalLesson, ...Array.from({ length: 15 }, (_, index) => ({
      ...finalLesson, id: "array-" + (15 - index), title: "Array lesson " + (15 - index),
      chapter: { ...finalLesson.chapter!, position: 15 - index },
    }))],
  };
  await page.route("**/api/bootstrap?*", route => route.fulfill({ json: { view, courses: [course], voice: false } }));
  await page.route(new RegExp("/api/course/" + courseId + "(?:\\?|$)"), route => route.fulfill({ json: view }));
  await page.route("**/api/lesson/" + finalLesson.id + "/completion", async route => {
    expect(route.request().postDataJSON()).toEqual({ completed: true });
    finalLesson.completed = true;
    course.completedLessonCount = 1;
    await route.fulfill({ json: { completed: true, completedLessonCount: 1 } });
  });
  const assessment: ArrayAssessment = { version: 1, language: "en",
    questions: [{ id: "index", kind: "cell", skill: "Index", prompt: "Select the first value.", values: [9, 3] }],
    session: { revision: 0, position: 0, answers: [null], result: null },
  };
  let saves = 0;
  await page.route("**/programming-assessment/*", route => {
    if (route.request().method() === "POST") {
      if (saves++ === 0) return route.fulfill({ status: 503, json: { error: "Connection interrupted." } });
      expect(route.request().postDataJSON().answers).toEqual([0]);
      assessment.session.answers = [0];
      assessment.session.revision = 1;
    }
    return route.fulfill({ json: assessment });
  });

  await page.setViewportSize({ width: 390, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?course=" + courseId + "&lesson=" + finalLesson.id);
  await page.getByRole("button", { name: "Finish chapter", exact: true }).click();

  const ending = page.getByRole("region", { name: "You’ve reached the end of the chapter" });
  await expect(ending).toBeVisible();
  await expect(ending).toContainText("1 of 16 lessons completed");
  await expect(ending).toHaveClass("study-ending");
  await expect(ending.getByText("Try a larger input.")).toHaveCount(0);
  await expect(ending.getByRole("button", { name: "Back to lesson" })).toHaveCount(0);
  await ending.getByRole("button", { name: "Optional chapter assignment" }).click();
  const assessmentDialog = page.getByRole("dialog", { name: "Array chapter assessment" });
  await expect(assessmentDialog.getByRole("heading", { name: "Select the first value." })).toBeVisible();
  await assessmentDialog.getByRole("button", { name: "Index 0: 9" }).click();
  await assessmentDialog.getByRole("button", { name: "Save and close" }).click();
  await expect(assessmentDialog.getByRole("alert")).toContainText("Connection interrupted.");
  await expect(assessmentDialog.getByRole("button", { name: "Index 0: 9" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(({ courseId, chapterId }) => JSON.parse(localStorage.getItem(
    "assessment-draft/" + courseId + "/" + chapterId) ?? "null"), { courseId, chapterId })).toEqual({ 0: 0 });
  await assessmentDialog.getByRole("button", { name: "Retry save" }).click();
  await expect(assessmentDialog).toBeHidden();
  await ending.getByRole("button", { name: "Back to home", exact: true }).click();
  await expect(page.getByRole("heading", { name: "What are you curious about?" })).toBeVisible();
});

test("finishes a Persian programming chapter and opens its scoped assessment", async ({ page }) => {
  const courseId = "graph-course";
  const chapterId = courseId + ":1";
  const lesson: Lesson = { id: "graph-lesson", courseId, title: "مسیر کم‌هزینه", objective: "مقایسهٔ وزن مسیرها",
    question: "گراف را به فارسی یاد بگیر", body: "وزن یال‌ها را جمع کن.", completed: false, activities: [], questions: [],
    chapter: { id: chapterId, title: "گراف وزن‌دار", objective: "مسیر را مقایسه کن", count: 1, position: 1 } };
  const course: Course = { id: courseId, title: "ساختار گراف", subject: "computing",
    subjectModule: { id: "programming", version: 1, track: "general" }, teachingLanguage: "fa",
    latestLessonId: lesson.id, resumeLessonId: lesson.id, resumeTitle: lesson.title, resumeLessonNumber: 1,
    lessonCount: 1, completedLessonCount: 0, buildState: "complete", goal: lesson.objective, nextStep: "", updated: 1 };
  const view: CourseView = { course, lesson, build: null, memory: { notes: [], skills: [], profile: [] }, lessons: [lesson] };
  await page.route("**/api/bootstrap?*", route => route.fulfill({ json: { view, courses: [course], voice: false } }));
  await page.route("**/api/course/" + courseId + "/quiz?*", route => {
    expect(new URL(route.request().url()).searchParams.get("lessonNumbers")).toBe("1");
    return route.fulfill({ json: { quiz: null } });
  });
  await page.route(new RegExp("/api/course/" + courseId + "(?:\\?|$)"), route => route.fulfill({ json: view }));
  await page.route("**/api/lesson/" + lesson.id + "/completion", route => {
    lesson.completed = true;
    course.completedLessonCount = 1;
    return route.fulfill({ json: { completed: true, completedLessonCount: 1 } });
  });
  await page.goto("/?course=" + courseId + "&lesson=" + lesson.id);
  await page.getByRole("button", { name: "پایان فصل", exact: true }).click();
  const ending = page.getByRole("region", { name: "فصل کامل شد" });
  await expect(ending).toBeVisible();
  await ending.getByRole("button", { name: "تمرین اختیاری فصل" }).click();
  const dialog = page.getByRole("dialog", { name: "ارزیابی فصل" });
  await expect(dialog).toHaveAttribute("dir", "rtl");
  await expect(dialog.getByRole("button", { name: "ساخت آزمون" })).toBeVisible();
  await dialog.getByRole("button", { name: "بستن پنجره" }).click();
  await ending.getByRole("button", { name: "پایان دوره", exact: true }).click();
  const courseEnding = page.getByRole("region", { name: "دوره کامل شد" });
  await expect(courseEnding).toHaveClass("study-ending");
  await expect(courseEnding).toHaveAttribute("dir", "rtl");
  await expect(courseEnding.getByRole("button", { name: "بازگشت به درس" })).toHaveCount(0);
  await courseEnding.getByRole("button", { name: "بازگشت به خانه" }).click();
  await expect(page.getByRole("heading", { name: "What are you curious about?" })).toBeVisible();
});
