import { clickActivity } from "./activity-pointer";
import { mockLiveLesson } from "./liveLessonFixture";
import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Locator } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import type { Course } from "../../src/types";

import { demoOrigin as target } from "../demo-origin.mjs";
const headers = { origin: target };
// These scenarios exercise the archived lesson reader and its existing material.
test.beforeEach(async ({page})=>{
  await page.addInitScript(()=>{
    const course=new URLSearchParams(location.search).get("course");
    if (window===window.top && course) localStorage.setItem("course/teacher/"+course,"off");
  });
});
async function expectBottomSheet(dialog: Locator) {
  await expect.poll(() => dialog.evaluate((node) => {
    const { left, right, bottom } = node.getBoundingClientRect();
    return [left, right - innerWidth, bottom - innerHeight].map(Math.round);
  })).toEqual([0, 0, 0]);
}
async function createCourse(request: APIRequestContext, question: string, size = "short") {
  const courseId = randomUUID();
  const response = await request.post("/api/learn", { headers, data: { requestId: courseId, question, options: { size } } });
  expect(response.status()).toBe(202);
  await expect.poll(async () => (await (await request.get("/api/course/" + courseId)).json()).build?.state, { timeout: 15_000 }).toBe("complete");
  return { id: courseId, view: await (await request.get("/api/course/" + courseId)).json() };
}
test("queues a direct course and finishes its lessons after the browser tab closes", async ({ request, page }) => {
  await page.addInitScript(() => {
    if (window === window.top) localStorage.setItem("vulkan/preferences/v1", JSON.stringify({ course: { buildAll: true } }));
  });
  await page.goto("/");
  await page.getByRole("button", { name: /^(New course|Create your first course)$/ }).click();
  const dialog = page.getByRole("dialog", { name: "What would you like to learn?" });
  await dialog.getByLabel("What would you like to learn?").fill("Teach IELTS chart writing");
  await dialog.getByLabel("Course length").selectOption("short");
  const direct = dialog.getByRole("button", { name: "Build course" });
  await dialog.getByRole("button", { name: "Preview plan" }).press("Tab");
  await expect(direct).toBeFocused();
  await expect(direct).toHaveAccessibleDescription("Start writing all lessons in the background.");
  await expect(dialog.getByRole("tooltip")).toContainText("Start writing");
  const queued = page.waitForResponse((response) => response.url().endsWith("/api/learn") && response.status() === 202);
  await direct.press("Enter");
  const response = await queued;
  expect(response.request().postDataJSON().outline).toBeUndefined();
  const { build } = await response.json();
  expect(build.finishInBackground).toBe(1);
  await page.close();
  await expect.poll(async () => (await (await request.get("/api/course/" + build.courseId)).json()).build,
    { timeout: 20_000 }).toMatchObject({ state: "complete", ready: 2, practiceReady: 2 });
});

test("builds in the background, survives reload, and keeps lesson questions in the lesson", async ({ request, page }) => {
  await page.addInitScript(() => {
    if (window === window.top) localStorage.setItem("vulkan/preferences/v1", JSON.stringify({ course: { buildAll: true } }));
  });
  const initialCourses = (await (await request.get("/api/course-builds")).json()).courses.length;
  await page.goto("/");
  await page.getByRole("button", { name: /^(New course|Create your first course)$/ }).click();
  const setup = page.getByRole("dialog", { name: /^(What would you like to learn\?|Course plan)$/ });
  await expect(setup).toBeVisible();
  await expect(page).toHaveURL(target + "/");
  await expect(setup.getByLabel("Course length")).toBeVisible();
  await expect(setup.getByRole("combobox", { name: "Explanation depth" })).toBeVisible();
  await expect(setup.getByRole("combobox", { name: "Teaching language" })).toHaveCount(0);
  await expect(setup.getByRole("button", { name: "Tailor my course" })).toHaveCount(0);
  await setup.getByRole("button", { name: "Advanced" }).click();
  await expect(setup.getByRole("combobox", { name: "Teaching language" })).toHaveValue("");
  await expect(setup.getByRole("switch", { name: "Search the web" })).toBeChecked();
  expect((await setup.getByRole("switch", { name: "Search the web" }).boundingBox())!.width).toBeLessThan(60);
  await setup.getByRole("switch", { name: "Search the web" }).uncheck();
  await expect(setup.getByRole("combobox", { name: /provider|model/i })).toHaveCount(0);
  await setup.getByLabel("Course length").selectOption("short");
  await setup.getByRole("textbox", { name: "What would you like to learn?" }).fill("Teach me to compare chart figures");
  await expect(setup.getByRole("button", { name: "Enhance prompt" })).toBeVisible();
  await expect(setup.getByRole("button", { name: /Tailor my course/ })).toBeVisible();
  await setup.getByRole("button", { name: "Preview plan" }).click();
  const path = setup.getByRole("list", { name: "Planned lessons" });
  await expect(path.locator("details")).toHaveCount(2);
  await expect(page.locator("[data-course-id]:not([data-plan-phase])")).toHaveCount(initialCourses);
  await expect(setup.getByRole("checkbox", { name: "Select all" })).toBeChecked();
  await path.getByRole("checkbox", { name: /^Select lesson 1:/ }).uncheck();
  await expect(setup.getByText("1 of 2 selected")).toBeVisible();
  await path.locator("summary").filter({ hasText: "Writing an overview" }).click();
  await expect(path.locator("details[open]").getByText("Drag the end of the line.", { exact: true })).toBeVisible();
  await setup.getByLabel("What would you like to change?").fill("Practice a fresh train comparison");
  await setup.getByRole("button", { name: "Revise selected lessons" }).click();
  await expect(path.getByText("Practice a fresh train comparison", { exact: true })).toBeVisible();
  const accepted = page.waitForResponse((response) => response.url().endsWith("/api/learn") && response.status() === 202);
  await setup.getByRole("button", { name: "Build course" }).click();
  const { course } = await (await accepted).json();
  const courseId = course.id;
  await expect(setup).toBeHidden();
  await expect(page).toHaveURL(target + "/");
  const row = page.locator('[data-course-id="' + courseId + '"]');
  await expect(row.locator(".library-course")).toBeDisabled();
  await expect(row.locator(".course-row-status .loader-grid")).toBeVisible();
  await row.getByRole("button", { name: /Stop build for/ }).click();
  await expect(row.getByRole("button", { name: /Resume build for/ })).toBeVisible();
  const canOpenPausedCourse = await row.locator(".library-course").isEnabled();
  await page.goto("/?course=" + courseId);
  await expect(page).toHaveURL(canOpenPausedCourse ? target + "/?course=" + courseId : target + "/");
  if (canOpenPausedCourse) await page.getByRole("link", { name: "Back to dashboard" }).click();
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: /Resume build for/ }).click();
  await expect(row.locator(".library-course")).toBeEnabled({ timeout: 20_000 });
  await row.locator(".library-course").click();
  await expect(page.getByRole("heading", { name: "Comparing figures", exact: true })).toBeVisible();
  const lessonPicker = page.getByRole("button", { name: "Course map" });
  const steps = page.locator(".lv-orbit-steps > li > button:first-child");
  await lessonPicker.click();
  await expect(steps).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(page.locator(".lv-roadmap")).toBeHidden();
  await page.getByRole("button", { name: "Continue", exact: true }).press("Enter");
  await expect(page.getByRole("heading", { name: "Writing an overview", exact: true })).toBeVisible();
  await lessonPicker.click();
  await page.locator(".lv-orbit-steps").getByRole("button", { name: /Comparing figures/ }).click();
  await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Mark lesson incomplete" })).toBeVisible();
  await lessonPicker.click();
  await expect(page.locator(".lv-roadmap").getByText("1 done · 1 left")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.getByRole("textbox", { name: "Ask Vulkan" }).fill("What does a difference measure?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.locator(".lv-speech")).toContainText("Sales rose by six tickets");
  await expect(page.getByRole("button", { name:"Back to lesson" })).toHaveCount(0);
  await lessonPicker.click();
  await expect(steps).toHaveCount(2);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Writing an overview", exact: true })).toBeVisible();
  const teaching = page.frameLocator("iframe");
  await expect(page.locator(".inline-practice")).toHaveCount(1);
  await teaching.getByRole("slider", { name: "Explore the increase" }).press("ArrowRight");
  await expect(teaching.getByText("12 + 19 = 31", { exact: true })).toBeVisible();
  await expect(page.locator(".lesson-flow")).toHaveAttribute("data-motion", "next");
  await expect(page.locator(".lesson-flow h1")).toHaveCSS("animation-name", "lesson-arrive");
  await expect(page.locator(".lesson-flow")).toHaveCSS("transform", "none");
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "What are you curious about?" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Add lesson", exact: true })).toHaveCount(0);
});
test("checks answers, offers a new example, and asks before updating the course", async ({ page, request }) => {
  const { id, view } = await createCourse(request, "Rust edge-case checking");
  await page.goto("/?course=" + id);
  const practice = page.frameLocator("iframe");
  const check = practice.getByRole("button", { name: "Check answer" });
  const answer = practice.getByLabel("What is the new total?");
  await expect(page.locator(".activity-mount")).toHaveAttribute("aria-busy", "false");
  await check.press("Enter");
  await expect(practice.getByRole("status")).toContainText("Enter a prediction");
  await answer.fill("15");
  await clickActivity(check);
  await expect(practice.getByRole("status")).toContainText("Add the change");
  await answer.fill("30");
  await answer.press("Enter");
  await expect(practice.getByRole("status")).toHaveText("Correct.");
  const hint = practice.getByRole("button", { name: "Hint", exact: true });
  const position = await check.boundingBox();
  await hint.press("Enter");
  await expect(practice.getByRole("status")).toHaveText("Start at 12.");
  await expect(answer).toHaveValue("30");
  await expect(hint).toBeFocused();
  expect(Math.abs((await check.boundingBox())!.y - position!.y)).toBeLessThan(2);
  await page.setViewportSize({ width: 390, height: 810 });
  await page.getByRole("button", { name: "Course map", exact: true }).click();
  await expect(page.locator(".lv-roadmap").getByRole("button", { name: "Save practice" })).toHaveCount(0);
  await expect(page.locator(".lv-roadmap").getByRole("button", { name: "Rebuild in English" })).toHaveCount(0);
  const previousActivity = (await (await request.get("/api/course/" + id)).json()).lesson.activities[0].id;
  await page.locator(".lv-roadmap").getByRole("button", { name: "Revise interactive" }).click();
  const revise = page.getByRole("dialog", { name: "Revise interactive" });
  await revise.getByRole("textbox", { name: "What should change?" }).fill("Use a clearer comparison with a different example.");
  await revise.getByRole("button", { name: "Rebuild interactive" }).click();
  await expect.poll(async () => {
    const response = await request.get("/api/course/" + id);
    return (await response.json()).lesson.activities[0]?.id;
  }).not.toBe(previousActivity);
  await expect(page.getByRole("button", { name: "Course memory" })).toHaveCount(0);
  await page.getByRole("banner").getByRole("button", { name: "Course map", exact: true }).click();
  await page.locator(".lv-roadmap").getByRole("button", { name: /^Add lesson/ }).last().click();
  await page.getByRole("button", { name: "Suggest a course change" }).click();
  await expect(page.getByRole("button", { name: "Apply proposal" })).toBeVisible();
  const unchanged = await (await request.get("/api/course/" + id)).json();
  expect(unchanged.lessons.map((lesson: { id: string }) => lesson.id)).toEqual(view.lessons.map((lesson: { id: string }) => lesson.id));
  await page.getByRole("button", { name: "Apply proposal" }).click();
  await expect.poll(async () => (await (await request.get("/api/course/" + id)).json()).lessons.length).toBe(3);
});

test("keeps the live tutor in the lesson on mobile and reopens the conversation after reload", async ({ request, page }) => {
  const { id } = await createCourse(request, "IELTS change vocabulary");
  await page.setViewportSize({ width:390, height:850 });
  await page.goto("/?course=" + id);
  const panel = page.getByRole("region", { name:"Live teacher" });
  const input = panel.getByRole("textbox", { name:"Ask Vulkan" });
  const question = "What does a difference measure?";
  const answer = "Sales rose by six tickets";
  await expect(input).toBeInViewport({ratio:1});
  await panel.getByRole("button", {name:"More teaching tools"}).click();
  await expect(page.getByRole("menuitem", {name:"New example"})).toBeVisible();
  await page.keyboard.press("Escape");
  await input.fill(question);
  await input.press("Enter");
  await expect(page.locator(".lesson-exchange .lv-speech")).toContainText(answer);
  await expect(page.getByRole("region", {name:"Lesson",exact:true})).toBeVisible();
  await input.press("Escape");
  await expect(input).toBeFocused();
  await expect(page.locator(".lesson-exchange .lv-speech")).toBeVisible();
  await page.reload();
  await expect(panel.getByRole("button", {name:"Reopen live reply"})).toHaveCount(0);
  await expect(page.locator(".lesson-exchange .lv-speech")).toContainText(answer);
  await page.getByRole("banner").getByRole("button",{name:"Saved",exact:true}).click();
  await page.getByRole("button",{name:"This lesson",exact:true}).click();
  const notes = page.locator(".course-notes");
  await notes.getByText("Recent conversation").click();
  await expect(notes.locator(".ln-turn")).toContainText(question);
  await expect(notes.locator(".ln-turn")).toContainText(answer);
});

test("keeps dark live controls, formulas and earlier rich replies readable in the notebook", async ({ request, page }) => {
  const { id, view } = await createCourse(request, "IELTS change vocabulary");
  const response = Promise.withResolvers<void>();
  const answer = [
    "## Compare the values",
    "Use **the difference**, or `end - start`. This is ==blue|change==.",
    "> Measure both values in the same units.",
    "| Starting value | Ending value |\n| --- | --- |\n| 18 | 24 |",
    "\\[\\frac{24-18}{18} = \\frac{1}{3}\\]",
    "```js\nconst change = 24 - 18;\n```",
    "[Read the source](/api/course/test/sources/note?page=1&part=1)",
  ].join("\n\n");
  await page.route("**/api/bootstrap?*", async route => {
    const original = await route.fetch();
    const data = await original.json();
    data.view.lesson.questions = [{id:"dark-tutor-turn",question:"How do I compare these values?",answer,created:1}];
    await route.fulfill({response:original,json:data});
  });
  await page.route("**/api/live/sessions/*/turns", async route => {
    await response.promise;
    await route.continue();
  });
  await page.setViewportSize({ width: 1440, height: 840 });
  await page.goto("/?course=" + id);
  const panel = page.getByRole("region", { name: "Live teacher" });
  const box = panel.getByRole("textbox", { name: "Ask Vulkan" });
  await expect(page.getByRole("heading", { name:view.lesson.title, level:1 })).toBeVisible();
  await expect(panel).toHaveCSS("color-scheme", "dark");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await box.focus();
  await expect(box).toBeFocused();
  const contrast = (target = panel) => target.evaluate(node => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    const luminance = (colors: string[]) => {
      context.clearRect(0, 0, 1, 1);
      for (const color of colors) {
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
      }
      return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map(channel => channel / 255)
        .map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
        .reduce((sum, channel, index) => sum + channel * [.2126, .7152, .0722][index], 0);
    };
    // Notebook replies use translucent fills over the lesson surface.
    const surfaceColors = (start: Element) => {
      const colors = [];
      for (let surface: Element | null = start; surface; surface = surface.parentElement) {
        const color = getComputedStyle(surface).backgroundColor;
        if (color !== "rgba(0, 0, 0, 0)") colors.unshift(color);
      }
      return colors;
    };
    const check = (selector: string, surface?: string, pseudo?: string) => {
      const element = node.querySelector(selector);
      if (!element) return;
      const sample = surface ? node.querySelector(surface)! : element;
      const colors = surfaceColors(sample);
      const fg = luminance([...colors,getComputedStyle(element, pseudo).color]);
      const bg = luminance(colors);
      return { label: selector + (pseudo ?? ""), ratio: (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05) };
    };
    return { dark: luminance(surfaceColors(node)), text: [
      check(".lv-controls button", ".lv-compose"), check(".lv-controls [aria-label='More teaching tools']", ".lv-compose"),
      check("textarea", ".lv-compose"), check("textarea", ".lv-compose", "::placeholder"),
      check(".learner-question"), check(".katex", ".katex-display"), check("mark"),
      check(".tutor-answer th"), check(".tutor-answer pre code", ".tutor-answer pre"), check(".tutor-answer a"),
    ].filter(ratio => ratio !== undefined) };
  });
  const initial = await contrast();
  expect(initial.dark).toBeLessThan(.06);
  expect(initial.text).toHaveLength(4);
  for (const { label, ratio } of initial.text) expect.soft(ratio, label).toBeGreaterThanOrEqual(4.5);
  await box.fill("How can I compare these values?");
  await box.press("Enter");
  await expect(panel.getByRole("status")).toContainText("Preparing reply");
  await expect(page.locator(".lesson-exchange .lv-speech")).toHaveAttribute("aria-busy","true");
  response.resolve();
  await expect(page.locator(".lesson-exchange .lv-speech")).toContainText("Sales rose by six tickets");
  await expect(page.locator(".lesson-exchange .lv-speech")).toHaveAttribute("aria-busy","false");
  const audit = await new AxeBuilder({ page }).include(".lv-inline").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(audit.violations.map(({ id }) => id)).toEqual([]);
  await page.getByRole("banner").getByRole("button",{name:"Saved",exact:true}).click();
  await page.getByRole("button",{name:"This lesson",exact:true}).click();
  const notes = page.locator(".course-notes");
  await notes.getByText("Earlier questions").click();
  await expect(notes.getByLabel("Tutor answer")).toBeVisible();
  await expect(notes.getByRole("heading", { name: "Compare the values" })).toBeVisible();
  await expect(notes.locator(".tutor-answer .katex-display")).toBeVisible();
  await expect(notes.getByRole("link", { name: "Read the source" })).toBeVisible();
  const reply = await contrast(notes);
  expect(reply.text.length).toBeGreaterThanOrEqual(6);
  for (const { label, ratio } of reply.text) expect.soft(ratio, label).toBeGreaterThanOrEqual(4.5);
  await page.setViewportSize({ width: 320, height: 760 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(notes.locator(".live-notebook")).toHaveCSS("animation-name", "none");
  expect(await notes.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Close dialog" }).click();
  await box.press("Escape");
  await expect(box).toBeFocused();
});

test("builds and restores a quiz for individually selected lessons", async ({ request, page }) => {
  const { id, view } = await createCourse(request, "Chart change calculations", "standard");
  await page.goto("/?course=" + id);
  const create = page.getByRole("button", { name: "Course map", exact: true });
  await create.click();
  await page.locator(".lv-roadmap").getByRole("button", { name: "Create quiz" }).click();
  const dialog = page.getByRole("dialog", { name: "Course quiz" });
  const picks = dialog.getByRole("group", { name: "Lessons covered" });
  const count = view.lessons.length;
  expect(count).toBeGreaterThanOrEqual(3);
  await expect(picks.locator('.quiz-lesson-picks button[aria-pressed="true"]')).toHaveCount(count);
  for (const number of [2, ...Array.from({ length: count - 3 }, (_, index) => index + 4)]) {
    await picks.getByRole("button", { name: "Lesson " + number, exact: true }).click();
  }
  const created = page.waitForResponse(response => response.request().method() === "POST" && response.url().endsWith("/quiz"));
  await dialog.getByRole("button", { name: "Build quiz" }).click();
  const reply = await created;
  expect(reply.request().postDataJSON().lessonNumbers).toEqual([1, 3]);
  expect((await reply.json()).quiz.lessonNumbers).toEqual([1, 3]);
  const stored = await (await request.get("/api/course/" + id + "/quiz?lessonNumbers=3,1")).json();
  expect(stored.quiz.lessonNumbers).toEqual([1, 3]);
  const other = await (await request.get("/api/course/" + id + "/quiz?startLesson=1&endLesson=3")).json();
  expect(other.quiz).toBeNull();
  await expect(dialog.getByText("2 selected lessons", { exact: true })).toBeVisible();
});

test("checks sequenced steps, matched pairs and several correct answers inside the quiz", async ({ request, page }) => {
  const { id } = await createCourse(request, "Chart change calculations");
  await page.goto("/?course=" + id);
  await page.getByRole("button", { name: "Course map", exact: true }).click();
  await page.locator(".lv-roadmap").getByRole("button", { name: "Create quiz" }).click();
  const dialog = page.getByRole("dialog", { name: "Course quiz" });
  await dialog.getByLabel("Exact question count").fill("5");
  await dialog.getByRole("button", { name: "Build quiz" }).click();
  const quiz = dialog.frameLocator("iframe");
  const check = () => clickActivity(quiz.getByRole("button", { name: "Check answer" }));
  const next = () => clickActivity(quiz.getByRole("button", { name: "Next question" }));
  await quiz.getByRole("textbox").fill("30");
  await check();
  await next();
  await clickActivity(quiz.getByRole("button", { name: "32", exact: true }));
  await check();
  await next();
  for (const step of ["Identify the initial and final values", "Find the difference", "Write the amount after by"]) {
    await clickActivity(quiz.getByRole("button", { name: step }));
  }
  await expect(quiz.locator("#quiz-sequence")).toHaveText("Identify the initial and final values → Find the difference → Write the amount after by");
  await check();
  await expect(quiz.locator("#quiz-feedback")).toHaveAttribute("data-result", "correct");
  await next();
  await quiz.getByRole("combobox", { name: "Initial value" }).selectOption({ label: "12" });
  await quiz.getByRole("combobox", { name: "Increase" }).selectOption({ label: "24" });
  await quiz.getByRole("combobox", { name: "Final value" }).selectOption({ label: "36" });
  await check();
  await expect(quiz.locator("#quiz-feedback")).toHaveAttribute("data-result", "correct");
  await next();
  await clickActivity(quiz.getByRole("button", { name: "It went up by 26." }));
  await clickActivity(quiz.getByRole("button", { name: "It rose to 38." }));
  await check();
  await expect(quiz.locator("#quiz-feedback")).toHaveAttribute("data-result", "correct");
  await clickActivity(quiz.getByRole("button", { name: "See results" }));
  await expect(quiz.locator("#quiz-score")).toHaveText("5 / 5");
});

test("celebrates only when the last unfinished lesson is done and returns to a completed card", async ({ request, page }) => {
  const { id, view } = await createCourse(request, "Chart writing");
  const ordered = view.lessons.toReversed();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 610 });
  await page.goto("/?course=" + id);
  await page.getByRole("button", { name: "Course map" }).click();
  await page.locator(".lv-orbit-steps").getByRole("button", { name: new RegExp(ordered[1].title) }).click();
  await page.getByRole("button", { name: "Finish chapter" }).click();
  const partial = page.getByRole("region", { name: "You’ve reached the end of the chapter" });
  await expect(partial).toContainText("1 of 2 lessons completed");
  await expect(partial.getByRole("button", { name: "Finish course" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Course complete" })).toHaveCount(0);
  await page.getByRole("button", { name: "Course map" }).click();
  await page.locator(".lv-orbit-steps").getByRole("button", { name: new RegExp(ordered[0].title) }).click();
  await expect(page.locator(".activity-mount").first()).toHaveAttribute("aria-busy","false");
  await page.getByRole("button", { name: "Finish course" }).press("Enter");
  const ending = page.getByRole("region", { name: "Course complete" });
  await expect(ending.getByRole("heading", { name: "Course complete" })).toBeFocused();
  expect(view.followUps).toHaveLength(2);
  for (const { title, goal } of view.followUps) {
    const option = ending.getByRole("button", { name: title, exact: true });
    await expect(option).toBeVisible();
    await expect(option).toHaveAccessibleDescription(goal);
  }
  await expect(ending.getByRole("button", { name: "Back to home", exact: true })).toBeInViewport({ ratio: 1 });
  await expect(ending.locator(".study-ending-confetti")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await expect(ending.getByRole("heading", { name: "What to learn next" })).toBeVisible();
  await ending.getByRole("button", { name: "Back to home", exact: true }).click();
  const card = page.locator(`[data-course-id="${id}"]`);
  await expect(card).toHaveAttribute("data-completed", "true");
  await card.locator(".course-card-art").click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Finish chapter" }).click();
  await expect(page.getByRole("heading", { name: "Chapter complete" })).toBeVisible();
  await page.getByRole("button", { name: "Finish course" }).click();
  const second = view.followUps[1];
  await ending.getByRole("button", { name: second.title, exact: true }).press("Enter");
  const draft = page.getByRole("dialog", { name: "What would you like to learn?" });
  await expect(draft.getByRole("textbox", { name: "What would you like to learn?" })).toHaveValue(second.goal);
  await expect(draft.getByRole("combobox", { name: /Continue from/ })).toHaveValue(id);
});

test("opens course completion after the final build settles", async ({ page }) => {
  await mockLiveLesson(page);
  const id = "settling-last-lesson";
  let completed = false;
  let built = false;
  const course = () => ({ id, title: "Optics", latestLessonId: id, resumeLessonId: id, lessonCount: 1,
    buildId: id, buildState: built ? "complete" : "building", buildTotal: 1, buildSettled: 1,
    completedLessonCount: Number(completed), goal: "Use a lens", updated: 1 });
  const build = () => ({ id, state: built ? "complete" : "building", ready: 1, practiceReady: 1, paced: 1,
    outline: { title: "Optics", goal: "Use a lens", lessons: [{ title: "Place a lens" }] } });
  const lesson = () => ({ id, courseId: id, title: "Place a lens", completed, body: "Trace rays from the object through the lens.",
    objective: "Position a lens", questions: [], activities: [] });
  const view = () => ({ course: course(), lesson: lesson(), lessons: [lesson()], build: build(), memory: { notes: [], skills: [], profile: [] } });
  await page.route("**/api/generation/events*", route => route.abort());
  await page.route("**/api/bootstrap?*", route => route.fulfill({ json: { view: view(), courses: [course()], voice: false } }));
  await page.route("**/api/course/" + id + "*", route => route.fulfill({ json: view() }));
  await page.route(/\/api\/course-builds(?:\?.*)?$/, route => route.fulfill({ json: { build: build(), courses: [course()] } }));
  await page.route("**/api/lesson/" + id + "/completion", route => {
    completed = true;
    return route.fulfill({ json: { completed, completedLessonCount: 1 } });
  });
  await page.goto("/?course=" + id);
  await page.getByRole("button", { name: "Finish course" }).press("Enter");
  await expect(page.getByRole("button", { name: "Mark lesson incomplete" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Course complete" })).toHaveCount(0);
  built = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  const ending = page.getByRole("region", { name: "Course complete" });
  await expect(ending.getByRole("heading", { name: "Course complete" })).toBeFocused();
});

test("grows the lesson question field up to five lines before it scrolls", async ({ page, request }) => {
  const { id } = await createCourse(request, "Explain a loop boundary");
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/?course=" + id);
  const input = page.getByRole("textbox", { name: "Ask Vulkan" });
  const measure = () => input.evaluate((field) => ({ height: field.clientHeight, scroll: field.scrollHeight }));
  const viewport = page.locator(".lv-compose");
  await input.fill("First question");
  const single = await measure();
  await input.fill("First\nSecond\nThird\nFourth\nFifth");
  const five = await measure();
  expect(five.height).toBeGreaterThan(single.height * 2);
  expect(five.scroll).toBeLessThanOrEqual(five.height + 1);
  await expect(input).toBeInViewport({ratio:1});
  await input.fill(["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth"].join("\n"));
  const eight = await measure();
  expect(eight.height).toBe(five.height);
  expect(eight.scroll).toBeGreaterThan(eight.height);
  const clearances = await viewport.evaluate(form => {
    const bounds = form.getBoundingClientRect();
    const button = form.querySelector("button[type=submit]")!.getBoundingClientRect();
    return [bounds.right - button.right, bounds.bottom - button.bottom];
  });
  expect(Math.min(...clearances)).toBeGreaterThanOrEqual(6);
});

test("keeps a newer question draft when the tutor request fails", async ({ request, page }) => {
  const { id } = await createCourse(request, "IELTS draft recovery");
  const fail = Promise.withResolvers<void>();
  const pending = Promise.withResolvers<void>();
  let attempts = 0;
  await page.route("**/api/live/sessions/*/turns", async (route) => {
    if (++attempts > 1) {
      pending.resolve();
      await fail.promise;
    }
    await route.fulfill({ status: 500, json: { error: "The tutor disconnected." } });
  });
  await page.goto("/?course=" + id);
  const input = page.getByRole("textbox", { name: "Ask Vulkan" });
  await input.fill("What should I compare?");
  await page.getByRole("button", { name: "Send question" }).click();
  await expect(page.getByRole("alert")).toContainText("The tutor disconnected.");
  await expect(input).toHaveValue("What should I compare?");
  await input.press("Enter");
  await pending.promise;
  await expect(page.getByRole("button", {name:"Pause reply"})).toBeVisible();
  await input.fill("How should I describe a decrease?");
  fail.resolve();
  // Editing cancels the older turn. Its late error must not replace the new draft.
  await expect(page.getByRole("button", {name:"Send question"})).toBeEnabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(input).toHaveValue("How should I describe a decrease?");
});

test("keeps lesson navigation ahead of an older generation refresh", async ({ request, page }) => {
  const { id } = await createCourse(request, "Chart navigation");
  const feed = Promise.withResolvers<void>();
  const view = Promise.withResolvers<void>();
  let firstRefresh = true;
  await page.route("**/api/course-builds?course=" + id, async (route) => {
    if (!firstRefresh) {
      await view.promise;
      await route.continue();
      return;
    }
    firstRefresh = false;
    const data = await (await route.fetch()).json();
    await feed.promise;
    await route.fulfill({ json: {
      ...data, courses: data.courses.map((course: Course) => course.id === id ? {
        ...course, title: "Chart course updated", latestLessonId: "newly-ready",
      } : course),
    } });
  });
  const lessonRequest = (url: URL) => url.pathname === "/api/course/" + id && url.searchParams.has("lesson");
  await page.route(lessonRequest, async (route) => {
    await view.promise;
    await route.continue();
  });
  const refreshing = page.waitForRequest("**/api/course-builds?course=" + id);
  await page.goto("/?course=" + id);
  await refreshing;
  const next = page.waitForRequest((req) => lessonRequest(new URL(req.url())));
  await page.getByRole("button", { name: "Course map" }).click();
  await page.locator(".lv-orbit-steps").getByRole("button", { name: /Writing an overview/ }).click();
  await next;
  feed.resolve();
  await expect(page.locator(".lesson-picker-course")).toHaveText("Chart course updated");
  view.resolve();
  await expect(page.getByRole("heading", { name: "Writing an overview", exact: true })).toBeVisible();
});

test("explores lesson material and persists a separate course quiz", async ({ request, page }) => {
  const { id, view } = await createCourse(request, "Chart change calculations");
  expect(view.lesson.activities[0].validation.keyCheck).toBe("scene-numeric");
  await page.goto("/?course=" + id);
  const lessonActivity = page.locator("#lesson-pane .inline-practice").frameLocator("iframe");
  const slider = lessonActivity.getByRole("slider", { name: "Explore the increase" });
  await slider.press("ArrowRight");
  await expect(lessonActivity.getByText("12 + 19 = 31")).toBeVisible();
  const openQuiz = page.getByRole("banner").getByRole("button", { name: "Course map", exact: true });
  await openQuiz.press("Enter");
  await page.locator(".lv-roadmap").getByRole("button", { name: "Create quiz" }).click();
  const dialog = page.getByRole("dialog", { name: "Course quiz" });
  await expect(dialog.getByRole("spinbutton", { name: "Exact question count" })).toHaveValue("8");
  await expect(dialog.getByRole("radio", { name: "Challenge", exact: true })).toBeChecked();
  await expect(dialog.getByRole("button", { name: "Lesson 2", exact: true })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Lesson 1", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Lesson 1", exact: true })).toHaveAttribute("aria-pressed", "false");
  await dialog.getByRole("spinbutton", { name: "Exact question count" }).fill("7");
  await dialog.getByRole("textbox", { name: "Optional instructions" }).fill("Practice the difference between a change and a final total.");
  await dialog.getByRole("radio", { name: "Review", exact: true }).press("Space");
  await dialog.getByRole("button", { name: "Build quiz" }).click();
  const quiz = dialog.frameLocator("iframe");
  const studyInk = await page.locator("html").evaluate((element) => getComputedStyle(element).color);
  await expect(quiz.locator("#quiz-question")).toHaveCSS("color", studyInk);
  await expect(quiz.getByText("Question 1 of 7")).toBeVisible();
  await quiz.getByLabel("What is the new total?").fill("30");
  await clickActivity(quiz.getByRole("button", { name: "Check answer" }));
  await clickActivity(quiz.getByRole("button", { name: "Next question" }));
  await expect(quiz.getByText("Question 2 of 7")).toBeVisible();
  await expect(quiz.getByRole("group", { name: "Answer options" }).getByRole("button")).toHaveCount(4);
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(openQuiz).toBeFocused();
  const after = await (await request.get("/api/course/" + id)).json();
  expect(after.lesson.activities[0].id).toBe(view.lesson.activities[0].id);
  await page.reload();
  await openQuiz.click();
  await page.locator(".lv-roadmap").getByRole("button", { name: "Create quiz" }).click();
  await expect(dialog.getByText("Lesson 2", { exact: true })).toBeVisible();
  await expect(dialog.frameLocator("iframe").getByRole("button", { name: "Check answer" })).toBeVisible();
  await dialog.getByRole("button", { name: "Quiz setup" }).click();
  await expect(dialog.getByRole("spinbutton", { name: "Exact question count" })).toHaveValue("7");
  await expect(dialog.getByRole("textbox", { name: "Optional instructions" })).toHaveValue("Practice the difference between a change and a final total.");
  await expect(dialog.getByRole("radio", { name: "Review", exact: true })).toBeChecked();
});

test("adds units to numeric practice and keeps open responses available for revision and tutor feedback", async ({ request, page }) => {
  const { id } = await createCourse(request, "Chart change calculations");
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/?course=" + id);
  await page.getByRole("banner").getByRole("button", { name: "Course map", exact: true }).press("Enter");
  await page.locator(".lv-roadmap").getByRole("button", { name: "Create quiz" }).click();
  const dialog = page.getByRole("dialog", { name: "Course quiz" });
  const quiz = dialog.frameLocator("iframe");
  const type = dialog.getByLabel("Answer format");
  await dialog.getByRole("spinbutton", { name: "Exact question count" }).fill("1");
  await type.selectOption("numeric");
  const generated = page.waitForResponse(response => response.url().endsWith("/quiz") && response.request().method() === "POST");
  await dialog.getByRole("button", { name: "Build quiz" }).press("Enter");
  expect(await (await generated).json()).toMatchObject({ quiz: { activity: { validation: { keyCheck: "quiz-calculation" } } } });
  const numeric = quiz.getByRole("textbox", { name: /How far did they run/ });
  await expect(numeric).toHaveAttribute("inputmode", "decimal");
  await expect(numeric).toHaveAccessibleDescription("m");
  await numeric.fill("about eighteen");
  await quiz.getByRole("button", { name: "Check answer" }).press("Enter");
  await expect(numeric).toHaveAttribute("aria-invalid", "true");
  await expect(numeric).toBeFocused();
  await numeric.fill("18.0");
  await quiz.getByRole("button", { name: "Check answer" }).press("Enter");
  await expect(quiz.getByText("That’s right")).toBeVisible();
  await quiz.getByRole("button", { name: "See results" }).press("Enter");
  await expect(quiz.getByText("1 / 1")).toBeVisible();

  await dialog.getByRole("button", { name: "Quiz setup" }).press("Enter");
  await type.selectOption("explain");
  await dialog.getByRole("button", { name: "Build quiz" }).press("Enter");
  const draft = quiz.getByRole("textbox", { name: /misleading/ });
  const criteria = quiz.getByText("Distinguish the final value", { exact: false });
  await expect(criteria).toHaveCount(0);
  await draft.fill("The value rose to 30. The increase was 18 because we started at 12.");
  await quiz.getByRole("button", { name: "Review response" }).press("Enter");
  await expect(criteria).toBeVisible();
  await expect(draft).toBeEditable();
  await quiz.getByRole("button", { name: "Ask Vulcan for feedback" }).press("Enter");
  await expect(quiz.getByText(/The reasoning matches the rule/)).toBeVisible();
  await quiz.getByRole("button", { name: "See results" }).press("Enter");
  await expect(quiz.getByText("1 response reviewed")).toBeVisible();
  expect(await quiz.locator("body").evaluate(node => node.scrollWidth)).toBeLessThanOrEqual(320);
});

test("keeps a one-lesson text-only plan focused and leaves practice optional", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  await page.getByRole("button", { name: /^(New course|Create your first course)$/ }).click();
  const dialog = page.getByRole("dialog", { name: /^(What would you like to learn\?|Course plan)$/ });
  await dialog.getByLabel("What would you like to learn?").fill("Teach me ten English words for a trip");
  await dialog.locator(".course-advanced-toggle").click();
  await dialog.getByLabel("Lesson delivery").selectOption("chapter");
  await dialog.getByRole("button", { name: "Preview plan" }).click();
  await expect(dialog.getByRole("list", { name: "Planned lessons" }).locator("details")).toHaveCount(1);
  const accepted = page.waitForResponse((response) => response.url().endsWith("/api/learn") && response.status() === 202);
  await dialog.getByRole("button", { name: "Build course" }).click();
  const { course } = await (await accepted).json();
  await page.evaluate(id=>localStorage.setItem("course/teacher/"+id,"off"),course.id);
  const row = page.locator(`[data-course-id="${course.id}"] .library-course`);
  await expect(row).toBeEnabled();
  await row.click();
  await expect(page.getByRole("heading", { name: "Words for a trip" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Chapter overview" })).toHaveCount(0);
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await expect(page.getByRole("button", { name: "Practice", exact: true })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Ask Vulkan" })).toBeInViewport();
});
test("fits a narrow viewport and restores keyboard focus", async ({ request, page }) => {
  const { id } = await createCourse(request, "IELTS comparisons");
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?course=" + id);
  await expect(page.getByText("rose by 20", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Course map" }).click();
  await expect(page.locator(".lv-roadmap")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Course map" })).toBeFocused();
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })) }))).toEqual([]);
});
test("keeps the reading surface clear and saves a selection through a floating bookmark", async ({ request, page }) => {
  const { id } = await createCourse(request, "Chart references");
  await page.goto("/?course=" + id);
  const code = page.locator("#lesson-pane code").getByText("rose by 20", { exact: true });
  await expect(code).toBeVisible();
  const section = page.locator("[data-lesson-section]").first();
  await expect(page.getByRole("button", { name: "Save section", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save selection", exact: true })).toHaveCount(0);
  const selectExample = () => code.evaluate((node) => {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(node);
    selection?.removeAllRanges();
    selection?.addRange(range);
  });
  await selectExample();
  await page.getByRole("button", { name: "Save selection", exact: true }).click();
  await page.getByRole("button", { name: "Add a note" }).click();
  await page.getByRole("textbox", { name: /^Note/ }).fill("Distinguish by and to");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Saved", exact: true }).click();
  await page.getByRole("button", { name: "Key notes", exact: true }).click();
  await page.getByText("Saved excerpt", { exact: true }).click();
  await expect(page.getByRole("dialog").getByText("rose by 20", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Go to lesson" }).click();
  await expect(section).toBeFocused();
  await selectExample();
  const saved = page.waitForResponse((response) => response.url().endsWith("/saved") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Quick save selection" }).click();
  expect((await (await saved).json()).item).toMatchObject({ category: "note", excerpt: "rose by 20" });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Saved to this course." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sources", exact: true })).toHaveCount(0);
});

test("rejects unsupported models and replays durable generation events by ID", async ({ request }) => {
  const options = { provider: "demo", model: "missing-model" };
  const response = await request.post("/api/learn", { headers, data: { requestId: randomUUID(), question: "IELTS", options } });
  expect(response.status()).toBe(422);
  expect((await response.json()).error).toContain("Choose a model");
  const { id } = await createCourse(request, "IELTS comparisons");
  const controller = new AbortController();
  const stream = await fetch(target + "/api/generation/events", { headers: { "Last-Event-ID": "0" }, signal: controller.signal });
  const reader = stream.body!.pipeThrough(new TextDecoderStream()).getReader();
  try {
    let lines = "";
    while (!lines.includes(id) || !lines.includes('"kind":"lesson.ready"')) {
      const { value, done } = await reader.read();
      if (done) break;
      lines += value;
    }
    expect(lines.match(/id: [0-9]+/g)?.length).toBeGreaterThan(1);
    expect(lines).toContain("event: generation");
    expect(lines).toContain(id);
  } finally { await reader.cancel(); controller.abort(); }
});

test("keeps activities in the single reading pane and controls reachable at 200 percent text", async ({ request, page }) => {
  const { id } = await createCourse(request, "IELTS complete sentences");
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto("/?course=" + id);
  await expect(page.locator("#practice-pane, .study-divider")).toHaveCount(0);
  expect((await page.locator("#lesson-pane").boundingBox())!.width).toBeGreaterThan(950);
  await page.setViewportSize({ width: 360, height: 780 });
  await page.addStyleTag({ content: "html { font-size: 200% } .lesson-copy { font-size: 2rem }" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await expect(page.getByRole("textbox", { name: "Ask Vulkan" })).toBeInViewport();
  const lesson = page.getByRole("region", { name: "Lesson", exact: true });
  await expect(lesson.getByText("rose by 20", { exact: true })).toBeVisible();
  await expect.poll(() => lesson.evaluate((pane) => pane.scrollHeight - pane.clientHeight)).toBeGreaterThan(120);
  const activity = lesson.frameLocator("iframe");
  const change = activity.getByRole("slider", { name: "Explore the increase" });
  await expect(change).toBeVisible();
  await change.press("ArrowRight");
  await expect(activity.getByText("12 + 19 = 31", { exact: true })).toBeVisible();
  await expect(lesson.getByRole("button", { name: "Continue", exact: true })).toBeVisible();
});

test("keeps the top bar and a long Saved dialog usable on a compact screen", async ({ request, page, browserName }) => {
  const id = randomUUID();
  const response = await request.post("/api/learn", { headers,
    data: { requestId: id, question: "Teach me chart comparisons in 9 lessons", options: { size: "deep" } } });
  expect(response.status()).toBe(202);
  await expect.poll(async () => (await (await request.get("/api/course/" + id)).json()).build.state, { timeout: 12_000 }).toBe("complete");
  const { lesson } = await (await request.get("/api/course/" + id)).json();
  await request.post("/api/course/" + id + "/saved", { headers, data: {
    kind: "quote", lessonId: lesson.id, heading: "A worked example",
    excerpt: "A long selected sentence. ".repeat(200),
    note: "A note that takes several lines. ".repeat(100),
  } });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 510 });
  await page.goto("/");
  await page.getByRole("button", { name: "New course", exact: true }).click();
  const newCourse = page.getByRole("dialog", { name: /^(What would you like to learn\?|Course plan)$/ });
  await expectBottomSheet(newCourse);
  await expect(newCourse.getByRole("button", { name: "Preview plan" })).toBeInViewport({ ratio: 1 });
  await expect(newCourse.getByLabel("Course length")).toBeVisible();
  await newCourse.getByRole("button", { name: "Advanced" }).click();
  await expect(newCourse.getByRole("switch", { name: "Search the web" })).toHaveCount(1);
  await expect(newCourse.getByRole("button", { name: "Preview plan" })).toBeInViewport({ ratio: 1 });
  expect(await newCourse.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "New course", exact: true })).toBeFocused();
  await page.goto("/?course=" + id);
  const startChapter = page.getByRole("button", { name: "Start chapter", exact: true });
  await expect(startChapter.or(page.getByRole("button", { name: "Continue", exact: true })).first()).toBeVisible();
  if (await startChapter.isVisible()) await startChapter.click();
  const banner = page.getByRole("banner");
  const actions = banner.getByRole("button", { name: "Course map" });
  await expect(actions).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await actions.focus();
  await page.keyboard.press("Enter");
  await page.locator(".lv-roadmap").getByRole("button", { name: /^Add lesson/ }).last().press("Enter");
  await expect(page.getByRole("textbox", { name: "What should this lesson cover?" })).toBeFocused();
  await expectBottomSheet(page.getByRole("dialog", { name: "Add lesson" }));
  await page.keyboard.press("Escape");
  await expect(actions).toBeFocused();
  const composer = page.getByRole("textbox", { name: "Ask Vulkan" });
  const nextLesson = page.getByRole("button", { name: "Continue", exact: true });
  const picker = banner.getByRole("button", { name: "Course map" });
  await expect(composer).toBeInViewport({ratio:1});
  await expect(banner.getByRole("button", { name: "Next lesson" })).toHaveCount(0);
  expect((await nextLesson.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(picker).toHaveAccessibleDescription(/Lesson 1 .*Comparing figures/);
  await expect(banner.locator(".lesson-picker-number")).toHaveCount(0);
  await expect(banner.getByRole("button", {name:"Course map"})).toBeInViewport({ratio:1});
  await expect(banner.locator(".lesson-picker-caption")).toBeVisible();
  await nextLesson.press("Enter");
  await expect(page.getByRole("heading", { name: "Writing an overview", exact: true })).toBeFocused();
  await picker.click();
  const map = page.locator(".lv-roadmap");
  await expect(map).toBeVisible();
  const chapters = map.getByRole("group", { name: "Chapter milestones" }).locator(".lv-space-planet");
  const steps = map.locator(".lv-orbit-steps > li");
  let total = 0;
  if (await chapters.count()) {
    for (const chapter of await chapters.all()) {
      await chapter.click();
      total += await steps.count();
    }
  } else total = await steps.count();
  expect(total).toBe(9);
  await page.keyboard.press("Escape");
  await actions.click();
  await page.locator(".lv-roadmap").getByRole("button", { name: "Create quiz" }).click();
  const quiz = page.getByRole("dialog", { name: "Course quiz" });
  await expectBottomSheet(quiz);
  await expect(quiz.locator(".dialog-footer").getByRole("button", { name: "Build quiz" })).toBeInViewport();
  await page.keyboard.press("Escape");
  const savedTrigger = banner.getByRole("button", { name: "Saved", exact: true });
  await savedTrigger.click();
  const saved = page.getByRole("dialog", { name: "Saved" });
  const header = saved.getByRole("heading", { name: "Saved", exact: true });
  await expect(header).toBeVisible();
  await expectBottomSheet(saved);
  await expect(saved.getByText("A worked example", { exact: true })).toBeVisible();
  const edit = saved.getByRole("button", { name: "Edit saved item" });
  await edit.click();
  const note = saved.getByRole("textbox", { name: /^Note/ });
  await expect(note).toBeFocused();
  await note.press("Escape");
  await expect(edit).toBeFocused();
  expect(await saved.evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth + 1)).toBe(true);
  const body = saved.locator(".dialog-body");
  expect(await body.evaluate((node) => node.scrollHeight > node.clientHeight && node.scrollWidth <= node.clientWidth + 1)).toBe(true);
  const headerOffset = () => header.evaluate((node) => node.getBoundingClientRect().top - node.closest("dialog")!.getBoundingClientRect().top);
  const start = await headerOffset();
  await body.evaluate((node) => { node.scrollTop = node.scrollHeight; });
  expect(await body.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  expect(Math.abs(await headerOffset() - start)).toBeLessThan(1);
  await page.keyboard.press("Escape");
  await expect(savedTrigger).toBeFocused();
});

test("puts lesson navigation in the header and keeps the question dock inside the lesson", async ({ request, page }) => {
  const { id } = await createCourse(request, "IELTS chart landmarks");
  await page.setViewportSize({ width: 1440, height: 820 });
  const bootstrap = Promise.withResolvers<void>();
  const renderer = Promise.withResolvers<void>();
  await page.route("**/api/bootstrap?*", async (route) => {
    await bootstrap.promise;
    await route.continue();
  }, { times: 1 });
  await page.route(/\/assets\/(LessonContent|Markdown)-[^/]+\.js$/, async (route) => {
    await renderer.promise;
    await route.continue();
  });
  await page.goto("/?course=" + id, { waitUntil: "domcontentloaded" });
  const reading = page.getByRole("region", { name: "Lesson", exact: true });
  await expect(reading).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("button", { name: "New course", exact: true })).toHaveCount(0);
  bootstrap.resolve();
  await expect(reading.locator(".lesson-skeleton")).toBeVisible();
  await expect(reading.getByRole("heading", { level: 1 })).toHaveCount(0);
  renderer.resolve();
  await expect(page.getByRole("textbox", { name:"Ask Vulkan" })).toBeVisible();
  await expect(reading.getByRole("article")).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Back to dashboard" })).toBeVisible();
  const dock = page.locator(".lv-compose");
  const bounds = await reading.boundingBox();
  const dockBounds = await dock.boundingBox();
  expect(dockBounds!.x).toBeGreaterThanOrEqual(bounds!.x);
  expect(dockBounds!.x + dockBounds!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width + 1);
  const picker = page.getByRole("button", { name: "Course map" });
  await expect(picker).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("complementary", { name: "Lesson sidebar" })).toHaveCount(0);
  await expect(page.getByRole("banner").getByRole("button", { name: "Saved", exact: true })).toBeVisible();
  await picker.press("Enter");
  const second = page.locator(".lv-orbit-steps").getByRole("button", { name: /Writing an overview/ });
  await expect(second.getByText("2", { exact: true })).toBeVisible();
  await expect(second.getByText("Writing an overview", { exact: true })).toBeVisible();
  await second.press("Enter");
  await expect(page.getByRole("heading", { name: "Writing an overview", exact: true })).toBeFocused();
  await picker.click();
  await expect(second).toHaveAttribute("aria-current", "step");
  await page.keyboard.press("Escape");
  await expect(picker).toBeFocused();
  await picker.click();
  await page.locator(".lv-orbit-steps").getByRole("button", {name:/Comparing figures/}).click();
  await expect(reading.getByRole("heading", { name: "Comparing figures" })).toBeVisible();
  await picker.click();
  await second.click();
  await expect(reading.getByRole("heading", { name: "Writing an overview" })).toBeFocused();
  await page.reload();
  await expect(picker).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await expect(page).toHaveURL(target + "/");
  await expect(page.getByRole("heading", { name: "What are you curious about?" })).toBeFocused();
  await page.locator(`[data-course-id="${id}"] .library-course`).click();
  await expect(page.getByRole("heading", { name: "Writing an overview", exact: true })).toBeFocused();
});

test("shows a pending extension as a course map status", async ({ request, page }) => {
  const { id, view } = await createCourse(request, "Teach me chart short practice");
  const submit = Promise.withResolvers<void>();
  await page.route("**/api/learn", async (route) => { await submit.promise; await route.continue(); });
  await page.goto("/?course=" + id);
  await page.getByRole("button", { name: "Course map" }).click();
  await page.locator(".lv-orbit-steps").getByRole("button", { name: /Writing an overview/ }).click();
  const footer = page.locator(".lesson-completion");
  await expect(footer.getByText("Preparing the next lesson")).toHaveCount(0);
  await expect(footer.getByRole("button", { name: "Finish chapter" })).toBeVisible();
  const banner = page.getByRole("banner");
  await page.getByRole("banner").getByRole("button", { name: "Course map", exact: true }).click();
  await page.locator(".lv-roadmap").getByRole("button", { name: /^Add lesson/ }).last().click();
  const dialog = page.getByRole("dialog", { name: "Add lesson" });
  await dialog.getByRole("textbox").fill("Practise a fresh chart overview");
  const accepted = page.waitForResponse((response) => response.url().endsWith("/api/learn") && response.status() === 202);
  await dialog.getByRole("button", { name: "Add lesson", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(banner.getByRole("status")).toHaveCount(0);
  await expect(footer.getByRole("status")).toHaveText("Preparing the next lesson");
  await footer.getByRole("button", { name: "Finish chapter" }).click();
  await expect(page.getByRole("region", { name: "You’ve reached the end of the chapter" })).toContainText("1 of 2 lessons completed");
  await banner.getByRole("button", { name: "Course map" }).click();
  await page.locator(".lv-orbit-steps").getByRole("button", { name: /Writing an overview/ }).click();
  await expect(footer.getByRole("button", { name: "Mark lesson incomplete" })).toBeVisible();
  await expect(footer.getByRole("button", { name: "Continue", exact: true })).toHaveCount(0);
  await banner.getByRole("button", { name: "Course map" }).click();
  await expect(page.locator(".lv-roadmap").getByRole("status")).toHaveText("Extra lessons queued");
  await page.keyboard.press("Escape");
  submit.resolve();
  expect((await (await accepted).json()).course.id).toBe(id);
  await expect.poll(async () => (await (await request.get("/api/course/" + id)).json()).course.lessonCount)
    .toBeGreaterThan(view.course.lessonCount);
  await expect(footer.getByRole("button", { name: "Continue", exact: true })).toBeVisible();
  await expect(footer.getByText("Preparing the next lesson")).toHaveCount(0);
});

test("keeps extra lessons queued after reload until the approved path finishes", async ({ request, page }) => {
  const question = "Teach chart writing";
  const options = { size: "short", language: "en" };
  const plan = await request.post("/api/course-plans", { headers, data: { question, options } });
  const { outline } = await plan.json();
  outline.lessons.push({ ...outline.lessons.at(-1), title: "Make one more comparison precise" });
  outline.chapters.at(-1).lessonCount++;
  const courseId = randomUUID();
  const build = await request.post("/api/learn", { headers, data: { requestId: courseId, question, options, outline } });
  expect(build.status()).toBe(202);
  const read = async () => (await request.get("/api/course/" + courseId)).json();
  await expect.poll(async () => (await read()).course.buildSettled).toBe(1);
  await page.goto("/?course=" + courseId);
  await expect.poll(async () => (await read()).course.buildSettled).toBe(2);
  await expect.poll(async () => (await read()).course.buildState).toBe("waiting");

  const extension = "Add practice comparing seasonal train visits";
  await page.getByRole("banner").getByRole("button", { name: "Course map", exact: true }).click();
  await page.locator(".lv-roadmap").getByRole("button", { name: /^Add lesson/ }).last().click();
  const dialog = page.getByRole("dialog", { name: "Add lesson" });
  await dialog.getByRole("textbox").fill(extension);
  await dialog.getByRole("button", { name: "Add lesson", exact: true }).click();
  const queued = page.getByText("Extra lessons queued", { exact: true });
  const picker = page.getByRole("button", { name: "Course map" });
  await picker.click();
  await expect(queued).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(target + "/?course=" + courseId);
  await picker.click();
  await expect(queued).toBeVisible();
  await page.keyboard.press("Escape");
  expect((await read()).build.question).toBe(question);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect.poll(async () => (await read()).build.question, { timeout: 15_000 }).toBe(extension);
  await expect.poll(async () => (await read()).course.lessonCount).toBeGreaterThan(outline.lessons.length);
});

test("keeps build actions in the full-screen map at mobile and desktop widths", async ({ request, page }) => {
  const question = "Teach IELTS chart writing";
  const options = { size: "standard", language: "en" };
  const { outline } = await (await request.post("/api/course-plans", { headers, data: { question, options } })).json();
  const id = randomUUID();
  const queued = await request.post("/api/learn", { headers, data: { requestId: id, question, options, outline } });
  expect(queued.status()).toBe(202);
  const read = async () => (await request.get("/api/course/" + id)).json();
  await expect.poll(async () => (await read()).course.buildSettled).toBe(1);
  await page.goto("/?course=" + id);
  await expect.poll(async () => (await read()).course.buildSettled).toBe(2);
  await expect.poll(async () => (await read()).course.buildState).toBe("waiting");
  const header = page.getByRole("banner");
  const picker = header.getByRole("button", { name: "Course map" });
  const build = page.locator(".lv-roadmap").getByRole("button", { name: "Build all lessons" });
  const pause = page.locator(".lv-roadmap").getByRole("button", { name: "Pause build" });
  for (const width of [1440, 960, 715, 390, 320]) {
    await page.setViewportSize({ width, height: 740 });
    // Sample both boxes in the same frame once responsive layout settles.
    await expect.poll(() => page.evaluate(() => {
      const bar = document.querySelector(".workspace-controls")!.getBoundingClientRect();
      const reading = document.querySelector(".lesson-inner")!.getBoundingClientRect();
      return Math.max(Math.abs(bar.x - reading.x), Math.abs(bar.width - reading.width));
    })).toBeLessThanOrEqual(1);
    await picker.click();
    await expect(build).toBeVisible();
    const menu = page.locator(".lv-roadmap");
    await expect(menu).toBeVisible();
    const bounds = await menu.evaluate((node) => {
      const { left, right, width } = node.getBoundingClientRect();
      return { left, right, width, overflow: node.scrollWidth - node.clientWidth };
    });
    expect(bounds.overflow).toBeLessThanOrEqual(1);
    expect(Math.abs(bounds.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(bounds.right - width)).toBeLessThanOrEqual(1);
    if (width !== 320) {
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
    }
  }
  await expect(build).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const accepted = page.waitForResponse((response) => response.url().endsWith("/finish") && response.ok());
  await build.press("Enter");
  expect((await (await accepted).json()).build.finishInBackground).toBe(1);
  await picker.click();
  await expect(page.locator(".lv-orbit-steps")).toBeVisible();
  const chapters = page.getByRole("group", { name: "Chapter milestones" }).locator(".lv-space-planet");
  if (await chapters.count()) await chapters.last().click();
  await expect(page.locator(".lv-orbit-steps > li > button:first-child").last())
    .toContainText(outline.lessons.at(-1).title);
  await pause.click();
  await expect.poll(async () => (await read()).build.state).toBe("stopped");
  const checkpoint = (await read()).build.ready;
  expect(checkpoint).toBeGreaterThanOrEqual(2);
  expect(checkpoint).toBeLessThan(outline.lessons.length);
  await picker.click();
  await expect(build).toHaveCount(0);
  await page.locator(".lv-roadmap").getByRole("button", { name: "Resume build" }).click();
  await picker.click();
  await expect(pause).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await expect(page).toHaveURL(target + "/");
  await expect.poll(async () => (await read()).build.state, { timeout: 20_000 }).toBe("complete");
  expect((await read()).course.buildSettled).toBe(outline.lessons.length);
});

test("centers course creation and adjacent Settings in an empty dashboard", async ({ page }) => {
  await page.route("**/api/live/sessions", route => route.fulfill({ json: [] }));
  const bootstrap = Promise.withResolvers<void>();
  await page.setViewportSize({ width: 1440, height: 820 });
  await page.route("**/api/bootstrap?*", async (route) => {
    await bootstrap.promise;
    await route.fulfill({ json: { courses: [], view: null, voice: false } });
  });
  await page.route("**/api/course-builds", (route) => route.fulfill({ json: { courses: [], build: null } }));
  await page.goto("/");
  await expect(page.getByRole("status", { name: "Loading courses" })).toBeVisible();
  await expect(page.locator(".library-placeholder:visible")).toHaveCount(2);
  bootstrap.resolve();
  const create = page.getByRole("button", { name: "New course", exact: true });
  await expect(create).toBeEnabled();
  await expect(page.getByRole("status", { name: "Loading courses" })).toBeHidden();
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.locator(".library-empty, .library-studio")).toHaveCount(0);
  const actions = page.locator(".dashboard-launch");
  await expect(actions.getByRole("button")).toHaveCount(2);
  await expect(actions.getByRole("button", { name: "Live session" })).toBeVisible();
  await expect(actions.getByRole("button", { name: "New course" })).toBeVisible();
  const tools = page.locator(".dashboard-tools");
  await expect(tools.getByRole("button")).toHaveCount(3);
  await expect(tools.getByRole("button", { name: "Switch to light mode" })).toBeVisible();
  await expect(tools.getByRole("button", { name: "Mute sound" })).toBeVisible();
  await expect(tools.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
  for (const { width, height } of [{ width: 1440, height: 820 }, { width: 390, height: 810 }]) {
    await page.setViewportSize({ width, height });
    const group = (await actions.boundingBox())!;
    expect(Math.abs(group.x + group.width / 2 - width / 2)).toBeLessThanOrEqual(1);
    const wordmark = (await page.locator(".library-wordmark").boundingBox())!;
    expect(Math.abs(wordmark.x + wordmark.width / 2 - width / 2)).toBeLessThanOrEqual(1);
    const heading = (await page.getByRole("heading", { name: "What are you curious about?" }).boundingBox())!;
    expect(group.y).toBeGreaterThan(heading.y + heading.height);
    expect(group.y + group.height).toBeLessThan(height);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
  }
});

for (const { label, width, height, reducedMotion } of [
  { label: "desktop", width: 1440, height: 820, reducedMotion: "no-preference" },
  { label: "phone", width: 390, height: 810, reducedMotion: "no-preference" },
  { label: "reduced motion", width: 390, height: 810, reducedMotion: "reduce" },
] as const) test(`switches between the empty dashboard and course library on ${label}`, async ({ page }) => {
  const title = "Making a paper booklet";
  let courses: Course[] = [];
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion });
  await page.route("**/api/bootstrap?*", route => route.fulfill({ json: { courses, view: null, voice: false } }));
  await page.route("**/api/course-builds", route => route.fulfill({ json: { courses, build: null } }));
  await page.route("**/api/learn", route => {
    const { requestId: id } = route.request().postDataJSON();
    const course = { id, title, goal: title, updated: 1, latestLessonId: null, lessonCount: 0 };
    courses = [course];
    return route.fulfill({ status: 202, json: { course, build: { id } } });
  });
  await page.route("**/api/course/*", route => {
    if (route.request().method() === "DELETE") courses = [];
    return route.fulfill({ json: { courses } });
  });
  await page.goto("/");
  const create = page.getByRole("button", { name: "New course", exact: true });
  const library = page.getByRole("main", { name: "What are you curious about?" });
  const field = page.locator(".library-hero .dashboard-field");
  const initialField = await field.elementHandle();
  await expect(library).toHaveAttribute("data-empty", "true");
  const expectedMotion = reducedMotion === "no-preference";

  async function recordShift() {
    return page.evaluate(animate => {
      const shell = document.querySelector(".course-library")!;
      const parts = [...shell.querySelectorAll(".library-brand, #library-title, .dashboard-launch, .dashboard-field")];
      return new Promise<{ moved: boolean[]; connected: boolean }>(resolve => {
        const moved = parts.map(() => false);
        const beganEmpty = shell.hasAttribute("data-empty");
        const deadline = performance.now() + 2600;
        function frame() {
          parts.forEach((element, index) => {
            if (getComputedStyle(element).transform !== "none") moved[index] = true;
          });
          if ((shell.hasAttribute("data-empty") !== beganEmpty && (!animate || moved.every(Boolean))) || performance.now() >= deadline) {
            resolve({ moved, connected: parts.every(element => element.isConnected) });
          } else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
    }, expectedMotion);
  }

  await create.click();
  const input = page.getByRole("textbox", { name: "What would you like to learn?" });
  await input.fill(title);
  const setup = page.getByRole("dialog", { name: "What would you like to learn?" });
  await setup.locator(".course-advanced-toggle").click();
  await setup.getByLabel("Lesson delivery").selectOption("chapter");
  const arrival = recordShift();
  await input.press("Enter");
  await expect(page.getByRole("button", { name: new RegExp(title) }).first()).toBeVisible();
  expect(await arrival).toEqual({ moved: Array(4).fill(expectedMotion), connected: true });
  await expect(library).not.toHaveAttribute("data-empty");

  await page.getByRole("button", { name: "Actions for " + title }).click();
  await page.getByRole("menuitem", { name: "Delete course", exact: true }).click();
  const returning = recordShift();
  await page.getByRole("dialog", { name: `Delete ${title}?` }).getByRole("button", { name: "Delete course", exact: true }).click();
  expect(await returning).toEqual({ moved: Array(4).fill(expectedMotion), connected: true });
  await expect(library).toHaveAttribute("data-empty", "true");
  await expect(library.getByRole("region", { name: "Your courses" })).toHaveCount(0);
  await expect(create).toBeFocused();
  expect(await initialField!.evaluate(element => element === document.querySelector(".library-hero .dashboard-field"))).toBe(true);
});

test("keeps a 20-lesson plan compact and its actions reachable on a small screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto("/");
  await page.getByRole("button", { name: "New course", exact: true }).click();
  const setup = page.getByRole("dialog", { name: "What would you like to learn?" });
  await setup.getByRole("textbox", { name: "What would you like to learn?" }).fill("Teach me English grammar in exactly 20 lessons.");
  await setup.getByRole("button", { name: "Preview plan" }).click();
  const plan = page.getByRole("dialog", { name: "Course plan" });
  const body = plan.locator(".dialog-body");
  const list = body.locator(".course-plan-lessons");
  const rows = list.locator(".course-plan-steps details");
  await expect(rows).toHaveCount(20);
  expect(await body.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  await expect(list).toHaveCSS("overflow-y", "visible");
  await rows.nth(0).locator("summary").click();
  await rows.nth(1).locator("summary").click();
  await expect(list.locator(".course-plan-steps details[open]")).toHaveCount(1);
  const lastChapter = list.locator(".course-plan-chapter").last();
  if (await lastChapter.count() && await lastChapter.getAttribute("open") === null) {
    await lastChapter.locator(":scope > summary").click();
  }
  await rows.last().locator("summary").click();
  await expect(rows.last()).toHaveAttribute("open", "");
  await expect(plan.getByRole("button", { name: "Build course" })).toBeInViewport({ ratio: 1 });
});

test("keeps first plans and revisions running when the builder is dismissed", async ({ page, request }) => {
  const plan = Promise.withResolvers<void>();
  const revision = Promise.withResolvers<void>();
  await page.route("**/api/course-plans", async (route) => {
    await (route.request().postDataJSON().refinement ? revision : plan).promise;
    await route.continue();
  });
  await page.goto("/");
  await page.getByRole("button", { name: /^(New course|Create your first course)$/ }).click();
  const builder = page.getByRole("dialog", { name: /^(What would you like to learn\?|Course plan)$/ });
  await builder.getByRole("textbox", { name: "What would you like to learn?" }).fill("Teach me IELTS chart writing");
  await builder.getByLabel("Course length").selectOption("short");
  await builder.getByRole("button", { name: "Preview plan" }).click();
  await builder.getByRole("button", { name: "Close dialog" }).click();
  await expect(builder).toBeHidden();
  const draftId = await page.locator('[data-plan-phase="plan"]').getAttribute("data-course-id");
  const row = page.locator(`[data-course-id="${draftId}"]`);
  await expect(row.locator(".plan-row-status")).toHaveText("Planning course");
  expect((await request.get("/api/course/" + draftId)).status()).toBe(404);
  await row.locator(".library-course").click();
  await expect(builder.getByRole("button", { name: "Planning…" })).toBeDisabled();
  await builder.getByRole("button", { name: "Continue in background" }).click();
  await expect(builder).toBeHidden();
  plan.resolve();
  await expect(row).toHaveAttribute("data-plan-phase", "approval");
  await row.locator(".library-course").click();
  await builder.getByLabel("What would you like to change?").fill("Practice a fresh train comparison");
  await builder.getByRole("button", { name: "Revise plan", exact: true }).click();
  await builder.getByRole("button", { name: "Continue in background" }).click();
  await expect(builder).toBeHidden();
  await expect(row.locator(".plan-row-status")).toHaveText("Revising plan");
  revision.resolve();
  await expect(row).toHaveAttribute("data-plan-phase", "approval");
  await page.reload();
  await row.locator(".library-course").click();
  await builder.locator("summary").filter({ hasText: "Comparing figures" }).click();
  await expect(builder.getByText("Practice a fresh train comparison", { exact: true })).toBeVisible();
  const queued = page.waitForResponse((response) => response.url().endsWith("/api/learn") && response.status() === 202);
  await builder.getByRole("button", { name: "Build course" }).click();
  expect((await (await queued).json()).course.id).toBe(draftId);
  await expect(builder).toBeHidden();
  await expect(row).toHaveCount(1);
  await expect(row.locator(".plan-row-status")).toHaveCount(0);
});

test("places course creation above the library and restores focus after cancelling a course action", async ({ request, page }) => {
  const { id } = await createCourse(request, "English IELTS chart writing");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 390, height: 810 });
  await page.goto("/");
  const create = page.getByRole("button", { name: "New course", exact: true });
  await expect(create).toBeVisible();
  await expect(page.getByRole("heading", { name: "Courses", exact: true })).toHaveCount(0);
  await expect(page.locator(".library-studio img, .course-count")).toHaveCount(0);
  await expect(page.locator(".dashboard-field")).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator(".library-studio, .library-resume")).toHaveCount(0);
  await expect(page.locator(".library-hero-title .library-wordmark")).toHaveText("Vulkan");
  await expect(page.getByRole("searchbox", { name: "Search courses" })).toHaveCount(0);
  const collection = page.getByRole("region", { name: "Your courses" });
  await expect(collection).toBeVisible();
  const dashboardSurface = await page.locator(".app-shell").evaluate(shell => {
    const reference = document.createElement("span");
    reference.style.backgroundColor = getComputedStyle(shell).getPropertyValue("--dashboard-surface").trim();
    return reference.style.backgroundColor;
  });
  await expect(page.locator(".app-shell")).toHaveCSS("background-color", dashboardSurface);
  const button = (await create.boundingBox())!;
  expect(button.x).toBeGreaterThanOrEqual(16);
  expect(button.y + button.height).toBeLessThan((await collection.boundingBox())!.y);
  const row = page.locator(`[data-course-id="${id}"]`);
  await expect(row).toBeVisible();
  const actions = row.getByRole("button", { name: /^Actions for / });
  await actions.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Course actions");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await actions.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Create a follow-up course" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Delete course", exact: true }).press("Enter");
  const confirmation = page.getByRole("dialog", { name: /^Delete / });
  await expect(confirmation.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(actions).toBeFocused();
  await expect(row).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("keeps appearance settings after reload and quiets the dashboard animation", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await expect(settings).toBeVisible();
  await expect(settings.getByRole("combobox", { name: "Default provider" })).toBeEnabled();
  await settings.getByRole("switch", { name: "Motion", exact: true }).uncheck();
  await settings.getByRole("switch", { name: "Translucent surfaces", exact: true }).uncheck();
  await settings.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeFocused();
  await page.reload();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(settings.getByRole("switch", { name: "Motion", exact: true })).not.toBeChecked();
  await expect(settings.getByRole("switch", { name: "Translucent surfaces", exact: true })).not.toBeChecked();
  await settings.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-workspace-motion", "reduced");
  await expect(page.locator(".dashboard-field[data-animated]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New course", exact: true })).toBeVisible();
});

test("keeps lesson tools and the map usable during an inline live reply", async ({ request, page }) => {
  const { id } = await createCourse(request, "Chart landmarks");
  await page.setViewportSize({ width: 1640, height: 820 });
  await page.goto("/?course=" + id);
  const panel = page.getByRole("region", {name:"Live teacher"});
  const input = panel.getByRole("textbox", {name:"Ask Vulkan"});
  const header = page.getByRole("banner");
  const track = () => page.evaluate(() => [".workspace-controls", ".lesson-inner"].map(selector => {
    const { left, right } = document.querySelector(selector)!.getBoundingClientRect();
    return { left, right };
  }));
  const next = page.getByRole("button", { name:"Continue",exact:true });
  const picker = header.getByRole("button", { name:"Course map" });
  await expect(next).toBeVisible();
  expect((await next.boundingBox())!.width).toBeGreaterThanOrEqual(44);
  await expect(header.getByRole("button", { name:"Previous lesson" })).toHaveCount(0);
  await expect(header.getByRole("button", { name:"Next lesson" })).toHaveCount(0);
  await expect(header.getByRole("button", { name:"Choose lesson" })).toHaveCount(0);
  const iconControls = header.locator('[data-control="glass"]:visible');
  await expect(iconControls).toHaveCount(5);
  await expect(header.getByRole("button", {name:"Course map"})).toBeVisible();
  for (const control of await iconControls.all()) await expect(control).toHaveCSS("width", "48px");
  const closed = await track();
  await input.fill("How can I compare the totals?");
  await input.press("Enter");
  await expect(page.locator(".lesson-exchange .lv-speech")).toContainText("Sales rose by six tickets");
  await expect.poll(track).toEqual(closed);
  const reading = page.getByRole("region", {name:"Lesson",exact:true});
  await expect.poll(async () => {
    const [lesson, tutor] = await Promise.all([reading.boundingBox(),panel.boundingBox()]);
    return Boolean(lesson && tutor && lesson.y + lesson.height <= tutor.y + 1);
  }).toBe(true);
  await expect(header.getByRole("button", { name:"Saved" })).toBeVisible();
  await expect(header.getByRole("button", { name:"Reading settings" })).toBeVisible();
  await expect(page.locator(".lesson-reading")).toBeVisible();
  await expect(page.locator(".lesson-reading .lesson-turn")).toBeVisible();
  const divider = page.getByRole("separator", {name:"Reading width"});
  await divider.press("ArrowLeft");
  await expect(divider).toHaveAttribute("aria-valuenow","54");
  await divider.press("Enter");
  await expect(divider).toHaveAttribute("aria-valuenow","56");
  await expect(page.locator(".lesson-exchange .lv-speech")).toBeVisible();
  await page.frameLocator("iframe.activity-frame").locator("body").click();
  await expect(page.locator(".lesson-exchange .lv-speech")).toBeVisible();
  await picker.click();
  await expect(page.locator(".lv-roadmap")).toBeVisible();
  await expect(page.locator(".picker-next-slot")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator(".lesson-exchange .lv-speech")).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await input.focus();
  await expect(input).toBeFocused();
  await expect(next).toBeVisible();
  await expect(header.getByRole("button", {name:"Saved"})).toBeVisible();
  await expect(page.locator(".workspace-lesson-actions")).toHaveCSS("opacity","1");
  await expect.poll(track).toEqual(closed);
});
