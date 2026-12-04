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
  await page.route("**/programming-assessment/*", route => route.fulfill({ json: assessment }));

  await page.setViewportSize({ width: 390, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?course=" + courseId + "&lesson=" + finalLesson.id);
  await page.getByRole("button", { name: "Finish chapter", exact: true }).click();

  const ending = page.getByRole("region", { name: "Chapter complete" });
  await expect(ending).toBeVisible();
  await expect(ending).toContainText("1 of 16 lessons completed");
  await expect(ending.getByText("Try a larger input.")).toHaveCount(0);
  await ending.getByRole("button", { name: "Optional chapter assessment" }).click();
  const assessmentDialog = page.getByRole("dialog", { name: "Array chapter assessment" });
  await expect(assessmentDialog.getByRole("heading", { name: "Select the first value." })).toBeVisible();
  await assessmentDialog.getByRole("button", { name: "Save and close" }).click();
  await expect(assessmentDialog).toBeHidden();
  await ending.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByRole("heading", { name: "What are you curious about?" })).toBeVisible();
});
