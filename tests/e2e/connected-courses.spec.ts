import { clickActivity } from "./activity-pointer";
import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import type { CourseOutline, CourseRevisionProposal } from "../../shared/contracts/course";
import type { CourseView } from "../../src/types";
import { compileSceneRecipe } from "../../server/modules/practice/recipe.mjs";

import { demoOrigin as origin } from "../demo-origin.mjs";
const headers = { origin };
const read = async (request: APIRequestContext, id: string, lesson?: string) => {
  const response = await request.get("/api/course/" + id + (lesson ? "?lesson=" + lesson : ""));
  expect(response.ok()).toBe(true);
  return await response.json() as CourseView;
};

async function buildStudioCourse(request: APIRequestContext) {
  const id = randomUUID();
  const question = "Teach me Interaction Design and HCI in 2 lessons";
  const options = { size: "short", research: false };
  const proposal = await request.post("/api/course-plans", { headers, data: { question, options } });
  expect(proposal.status()).toBe(200);
  const { outline } = await proposal.json() as { outline: CourseOutline };
  expect(outline.subject).toBe("arts");
  const queued = await request.post("/api/learn", { headers, data: { requestId: id, question, options, outline } });
  expect(queued.status()).toBe(202);
  expect((await request.post("/api/course-builds/" + id + "/finish", { headers, data: {} })).ok()).toBe(true);
  await expect.poll(async () => (await read(request, id)).build?.state, { timeout: 32_000 }).toBe("complete");
  return { id, view: await read(request, id) };
}

test("continues across subjects, links cards in the flat library and keeps the child after deletion", async ({ page, request }) => {
  test.setTimeout(45_000);
  const { id, view } = await buildStudioCourse(request);
  await page.setViewportSize({ width: 390, height: 810 });
  await page.goto("/");
  const parent = page.locator(`[data-course-id="${id}"]`);
  await expect(parent).toHaveAttribute("data-subject", "arts");
  await parent.getByRole("button", { name: /^Create a follow-up course from/ }).press("Enter");
  const builder = page.getByRole("dialog", { name: /^(What would you like to learn\?|Course plan)$/ });
  await expect(builder.getByLabel("Continue from")).toHaveValue(id);
  await builder.getByRole("textbox", { name: "What would you like to learn?" }).fill("Teach me IELTS chart writing for the usability study");
  await builder.getByLabel("Course length").selectOption("short");
  await builder.getByRole("button", { name: "Preview plan" }).click();
  await expect(builder.getByText("Continues", { exact: false })).toContainText(view.course.title);
  const accepted = page.waitForResponse((response) => response.url().endsWith("/api/learn") && response.status() === 202);
  await builder.getByRole("button", { name: "Build course" }).click();
  const response = await accepted;
  const { course } = await response.json();
  expect(course.parentCourseId).toBe(id);
  const child = page.locator(`[data-course-id="${course.id}"]`);
  await expect(child).toHaveAttribute("data-subject", "language");
  await page.reload();
  await expect(child.getByRole("button", { name: /^From / })).toContainText(view.course.title);
  await expect(page.getByRole("button", { name: "Course map" })).toHaveCount(0);
  await expect(page.locator(".library-shelf")).toHaveCount(1);
  await expect(child).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("searchbox", { name: "Search courses" }).fill("IELTS Writing Lab");
  await expect(parent).toHaveCount(0);
  await child.getByRole("button", { name: /^From / }).press("Enter");
  await expect(parent.locator(".library-course")).toBeFocused();
  const duplicate = await request.post("/api/learn", { headers, data: response.request().postDataJSON() });
  expect(duplicate.status()).toBe(202);
  expect((await duplicate.json()).course.id).toBe(course.id);
  expect((await request.delete("/api/course/" + id, { headers })).ok()).toBe(true);
  await page.reload();
  await expect(child.getByRole("button", { name: /^From / })).toHaveCount(0);
  expect((await read(request, course.id)).course.parentCourseId).toBeNull();
});

test("generates a real multi-scene HCI lesson and revises only the selected lesson with its progress intact", async ({ page, request }) => {
  test.setTimeout(50_000);
  const { id, view } = await buildStudioCourse(request);
  const ordered = view.lessons.toReversed();
  expect(ordered).toHaveLength(2);
  const original = (await read(request, id, ordered[0].id)).lesson!;
  const untouched = (await read(request, id, ordered[1].id)).lesson!;
  expect(original.activities).toHaveLength(2);
  expect(original.activities.every((item) => item.validation?.state === "verified")).toBe(true);
  await page.goto("/?course=" + id + "&lesson=" + original.id);
  const aiming = page.frameLocator('iframe[title="Distance and target width"]');
  const model = aiming.locator("#studio-value-0");
  await expect(model).toHaveText("2.58 bits");
  await expect(page.getByRole("row").filter({ hasText: "Feedback acknowledges the action." }).getByRole("cell")).toHaveCount(2);
  await expect(page.locator('td mark[data-tone="amber"]')).toHaveText("Pending");
  await aiming.getByRole("slider", { name: "Target width" }).press("End");
  await expect(model).toHaveText("1.75 bits");
  await expect(aiming.locator("#studio-setting-1")).toHaveText("76");
  await clickActivity(aiming.getByRole("button", { name: "Start" }));
  await clickActivity(aiming.getByRole("button", { name: "Select target" }));
  await expect(aiming.locator("#studio-clock")).toHaveText(/\d+ ms/);
  const feedback = page.frameLocator('iframe[title="Feedback after an action"]');
  await clickActivity(feedback.getByRole("button", { name: "Clear feedback" }));
  await clickActivity(feedback.getByRole("button", { name: "Send request" }));
  await expect(feedback.locator("#studio-message")).toHaveText("Reservation saved.");
  const resultContrast = await aiming.locator("#scene-result").evaluate((node) => {
    const style = getComputedStyle(node);
    const luminance = (color: string) => (color.match(/[\d.]+/g) ?? []).slice(0, 3)
      .map((part) => Number(part) / 255)
      .map((channel) => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
      .reduce((total, value, index) => total + value * [.2126, .7152, .0722][index], 0);
    return (luminance(style.backgroundColor) + .05) / (luminance(style.color) + .05);
  });
  expect(resultContrast).toBeGreaterThanOrEqual(4.5);
  expect((await request.post("/api/lesson/" + original.id + "/completion", { headers, data: { completed: true } })).ok()).toBe(true);
  const save = await request.post("/api/course/" + id + "/saved", { headers, data: {
    lessonId: original.id, kind: "quote", heading: "Finding the action", excerpt: "A traveller wants to reserve a ticket with one hand.",
  } });
  expect(save.status()).toBe(201);
  const { item: saved } = await save.json();
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await page.setViewportSize({ width: 390, height: 810 });
  const card = page.locator(`[data-course-id="${id}"]`);
  await card.getByRole("button", { name: /^Revise course:/ }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Revise course" });
  await expect.poll(() => dialog.evaluate((node) => {
    const { left, right, bottom } = node.getBoundingClientRect();
    return [left, right - innerWidth, bottom - innerHeight].map(Math.round);
  })).toEqual([0, 0, 0]);
  await dialog.getByRole("checkbox", { name: /^Select lesson 2:/ }).uncheck();
  const instruction = "Compare a ticket kiosk with a mobile confirmation screen.";
  await dialog.getByRole("textbox", { name: "What would you like to change?" }).fill(instruction);
  const proposalResponse = page.waitForResponse((response) => response.url().endsWith("/revisions/preview") && response.status() === 200);
  await dialog.getByRole("button", { name: "Preview changes" }).click();
  await dialog.getByRole("button", { name: "Continue in background" }).click();
  await expect(dialog).toBeHidden();
  const proposal = await (await proposalResponse).json() as CourseRevisionProposal;
  expect(proposal.targets.map(({ id }) => id)).toEqual([original.id]);
  await card.getByRole("button", { name: /^Revise course:/ }).click();
  await expect(dialog.getByRole("heading", { name: "Proposed changes" })).toBeFocused();
  await expect(dialog.getByText(instruction, { exact: true })).toBeVisible();
  await page.reload();
  await card.getByRole("button", { name: /^Revise course:/ }).click();
  await expect(dialog.getByText(instruction, { exact: true })).toBeVisible();
  expect((await read(request, id, original.id)).lesson?.body).toBe(original.body);
  const stale = await request.post("/api/course/" + id + "/revisions/apply", { headers, data: {
    ...proposal, instruction, requestId: randomUUID(), targets: [{ id: original.id, version: "0".repeat(20) }],
  } });
  expect(stale.status()).toBe(409);
  const queued = page.waitForResponse((response) => response.url().endsWith("/revisions/apply") && response.status() === 202);
  await dialog.getByRole("button", { name: "Apply changes" }).click();
  const applied = await queued;
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await read(request, id)).build?.state, { timeout: 32_000 }).toBe("complete");
  const fresh = (await read(request, id, original.id)).lesson!;
  expect(fresh).toMatchObject({ id: original.id, completed: true, objective: instruction });
  expect(fresh.body).not.toBe(original.body);
  expect((await read(request, id, untouched.id)).lesson?.body).toBe(untouched.body);
  const preserved = await request.get("/api/course/" + id + "/saved/" + saved.id);
  expect(preserved.status()).toBe(200);
  expect((await preserved.json()).item.lessonVersion).toBe(original.version);
  const replay = await request.post("/api/course/" + id + "/revisions/apply", { headers, data: applied.request().postDataJSON() });
  expect(replay.status()).toBe(202);
  expect((await replay.json()).build.id).toBe((await applied.json()).build.id);
});

test("keeps the guitar TAB and note controls clear of the tutor launcher", async ({ page }) => {
  const id = "guitar-layout-fixture";
  const activity = compileSceneRecipe({ v: 1, kind: "guitar-score", lang: "en", title: "Read four notes",
    prompt: "Tap one note on each of the four different strings.", tempo: 82, beats: 4,
    measures: [[1, 2, 5, 6].map((string) => ({ string, fret: 0, duration: "quarter" }))],
  });
  const course = { id, title: "Guitar notation", goal: "Read TAB.", lessonCount: 1, latestLessonId: id, resumeLessonId: id,
    resumeTitle: "Staff and TAB", updated: 1, completedLessonCount: 0, resumeLessonNumber: 1, nextStep: null };
  const lesson = { id, courseId: id, title: "Staff and TAB", body: "Follow the notes on their corresponding strings.\n\n<!-- any:practice -->",
    question: "Read TAB.", objective: "Find the lowest string.", activities: [{ ...activity, id: "score-layout" }], questions: [] };
  const view = { course, lessons: [lesson], lesson, build: null, memory: { notes: [], skills: [], profile: [] } };
  await page.route("**/api/bootstrap?*", (route) => route.fulfill({ json: { courses: [course], view, voice: false } }));
  await page.route("**/api/course-builds?*", (route) => route.fulfill({ json: { courses: [course], build: null } }));
  await page.route("**/api/course/" + id + "*", (route) => route.fulfill({ json: view }));
  await page.goto("/?course=" + id);
  const frame = page.frameLocator('iframe[title="Read four notes"]');
  const lowest = frame.getByRole("button", { name: /E2, String 6/i });
  await expect(frame.locator("#guitar-score-bars")).toHaveAttribute("data-engraved", "true");
  for (const viewport of [{ width: 1280, height: 660 }, { width: 320, height: 700 }]) {
    await page.setViewportSize(viewport);
    await lowest.scrollIntoViewIfNeeded();
    await expect(lowest).toBeInViewport();
    const dock = (await page.getByRole("button", { name:"Open lesson tutor" }).boundingBox())!;
    const note = (await lowest.boundingBox())!;
    expect(note.x + note.width <= dock.x || note.y + note.height <= dock.y || note.y >= dock.y + dock.height).toBe(true);
    const fits = await frame.locator(".guitar-score-bar svg").evaluate((node) => {
      const svg = node as SVGSVGElement;
      const glyphs = [...svg.querySelectorAll<SVGGraphicsElement>('[id*="guitar-notation-tab-"]')];
      return glyphs.length === 4 && glyphs.every((glyph) => {
        const { y, height } = glyph.getBBox();
        return height > 0 && y + height <= svg.viewBox.baseVal.height;
      });
    });
    expect(fits).toBe(true);
    await lowest.press("Enter");
    await expect(frame.locator("#guitar-score-result")).toHaveAttribute("data-pitch", "E2");
  }
});
