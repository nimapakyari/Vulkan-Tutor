import { expect, test } from "@playwright/test";

test("places only the approved reference image in a lesson", async ({ page }) => {
  const id = "image-reference-fixture";
  const course = { id, title: "Looking closely", latestLessonId: id, resumeLessonId: id, lessonCount: 1, goal: "", updated: 1 };
  const lesson = { id, courseId: id, title: "Follow color through a painting", question: "Study composition", objective: "Notice repetition",
    activities: [], questions: [], body: "Compare the warm colors.\n\n<!-- any:reference-image -->\n\n![Unapproved picture](https://example.net/tracker.jpg)" };
  const view = { course, lesson, lessons: [lesson], build: null, memory: { notes: [], skills: [], profile: [] }, references: [{
    title: "The Bedroom", url: "https://commons.wikimedia.org/wiki/File:The_Bedroom.jpg", excerpt: "Museum reproduction.",
    image: { source: "bedroom", alt: "The Bedroom by Vincent van Gogh", width: 330, height: 261, credit: "Art Institute of Chicago · Public domain" },
  }] };
  let unapprovedRequests = 0;
  await page.route("https://example.net/**", route => { unapprovedRequests++; return route.abort(); });
  await page.route("**/api/bootstrap?*", route => route.fulfill({ json: { view, courses: [course], voice: false } }));
  await page.route("**/api/course/" + id + "*", route => route.fulfill({ json: view }));
  await page.goto("/?course=" + id);
  const photo = page.getByRole("img", { name: "The Bedroom by Vincent van Gogh" });
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByRole("link", { name: "Art Institute of Chicago · Public domain" })).toHaveAttribute("href", view.references[0].url);
  await expect(page.getByRole("img", { name: "Unapproved picture" })).toHaveCount(0);
  expect(unapprovedRequests).toBe(0);
});
