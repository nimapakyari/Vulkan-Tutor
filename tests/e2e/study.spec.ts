import { clickActivity } from "./activity-pointer";
import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Locator } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import type { Course } from "../../src/types";

import { demoOrigin as target } from "../demo-origin.mjs";
const headers = { origin: target };
async function expectBottomSheet(dialog: Locator) {
  await expect.poll(() => dialog.evaluate((node) => {
    const { left, right, bottom } = node.getBoundingClientRect();
    return [left, right - innerWidth, bottom - innerHeight].map(Math.round);
  })).toEqual([0, 0, 0]);
}
async function createCourse(request: APIRequestContext, question: string) {
  const courseId = randomUUID();
  const response = await request.post("/api/learn", { headers, data: { requestId: courseId, question, options: { size: "short" } } });
  expect(response.status()).toBe(202);
  await expect.poll(async () => (await (await request.get("/api/course/" + courseId)).json()).build?.state).toBe("complete");
  return { id: courseId, view: await (await request.get("/api/course/" + courseId)).json() };
}
test("builds in the background, survives reload, and keeps lesson questions in the lesson", async ({ request, page }) => {
  const initialCourses = (await (await request.get("/api/course-builds")).json()).courses.length;
  await page.goto("/");
  await page.getByRole("button", { name: /^(New course|Create your first course)$/ }).click();
  const setup = page.getByRole("dialog", { name: /^(New course|Course plan)$/ });
  await expect(setup).toBeVisible();
  await expect(page).toHaveURL(target + "/");
  await expect(setup.getByLabel("Course length")).toBeVisible();
  await expect(setup.getByLabel("Teaching language")).toHaveCount(0);
  await expect(setup.getByRole("switch", { name: "Search the web" })).toBeChecked();
  expect((await setup.getByRole("switch", { name: "Search the web" }).boundingBox())!.width).toBeLessThan(60);
  await setup.getByRole("switch", { name: "Search the web" }).uncheck();
  await expect(setup.getByRole("combobox", { name: /provider|model/i })).toHaveCount(0);
  await setup.getByLabel("Course length").selectOption("short");
  await setup.getByRole("textbox", { name: "What would you like to learn?" }).fill("Teach me IELTS chart writing");
  await setup.getByRole("button", { name: "Preview plan" }).click();
  const path = setup.getByRole("list", { name: "Planned lessons" });
  await expect(path.locator("details")).toHaveCount(2);
  await expect(page.locator("[data-course-id]:not([data-plan-phase])")).toHaveCount(initialCourses);
  await expect(setup.getByRole("checkbox", { name: "Select all" })).toBeChecked();
  await path.getByRole("checkbox", { name: /^Select lesson 2:/ }).uncheck();
  await expect(setup.getByText("1 of 2 selected")).toBeVisible();
  await path.locator("summary").filter({ hasText: "Comparing figures" }).click();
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
  const { course: pausedCourse } = await (await request.get("/api/course/" + courseId)).json();
  await page.goto("/?course=" + courseId);
  await expect(page).toHaveURL(pausedCourse.lessonCount ? target + "/?course=" + courseId : target + "/");
  if (pausedCourse.lessonCount) await page.getByRole("link", { name: "Back to dashboard" }).click();
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: /Resume build for/ }).click();
  await expect(row.locator(".library-course")).toBeEnabled();
  await row.locator(".library-course").click();
  await expect(page.getByRole("heading", { name: /Comparing figures|Writing an overview/ })).toBeVisible();
  const lessonPicker = page.getByRole("button", { name: "Choose lesson" });
  await lessonPicker.click();
  await expect(page.getByRole("menuitem")).toHaveCount(2);
  await page.keyboard.press("Escape");
  const markComplete = page.getByRole("button", { name: "Mark lesson complete" });
  await markComplete.click();
  await expect(markComplete).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(markComplete).toHaveAttribute("aria-pressed", "true");
  await lessonPicker.click();
  await expect(page.getByRole("menu").getByText("1 of 2 completed")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("textbox", { name: "Ask about this lesson" }).fill("What does a difference measure?");
  await page.getByRole("button", { name: "Send lesson question" }).click();
  await expect(page.getByLabel("Tutor answer")).toContainText("A difference measures");
  await lessonPicker.click();
  await expect(page.getByRole("menuitem")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Next lesson" }).click();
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
  await expect(page.getByRole("button", { name: "Add lessons", exact: true })).toHaveCount(0);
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
  await page.getByRole("button", { name: "Practice options" }).click();
  await expect(page.getByRole("menuitem", { name: "Save practice" })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "Rebuild in English" })).toHaveCount(0);
  const previousActivity = (await (await request.get("/api/course/" + id)).json()).lesson.activities[0].id;
  await page.getByRole("menuitem", { name: "Try another example" }).click();
  await expect.poll(async () => {
    const response = await request.get("/api/course/" + id);
    return (await response.json()).lesson.activities[0]?.id;
  }).not.toBe(previousActivity);
  await page.getByRole("button", { name: "Course memory" }).click();
  await page.getByText("Recent answers").click();
  await expect(page.getByText("Needs practice · Independent")).toBeVisible();
  await page.getByRole("button", { name: "Suggest a course change" }).click();
  await expect(page.getByRole("button", { name: "Apply proposal" })).toBeVisible();
  const unchanged = await (await request.get("/api/course/" + id)).json();
  expect(unchanged.lessons.map((lesson: { id: string }) => lesson.id)).toEqual(view.lessons.map((lesson: { id: string }) => lesson.id));
  await page.getByRole("button", { name: "Apply proposal" }).click();
  await expect.poll(async () => (await (await request.get("/api/course/" + id)).json()).lessons.length).toBe(3);
});

test("opens a follow-up by request, records its answer and restores it without rebuilding the lesson", async ({ request, page }) => {
  const { id, view } = await createCourse(request, "IELTS change vocabulary");
  const originalActivities = view.lesson.activities.map(({ id }: { id: string }) => id);
  let builds = 0;
  page.on("request", (event) => {
    if (event.method() === "POST" && /\/questions\/[^/]+\/practice$/.test(event.url())) builds += 1;
  });
  await page.setViewportSize({ width: 390, height: 860 });
  await page.goto("/?course=" + id);
  const question = page.getByRole("textbox", { name: "Ask about this lesson" });
  await question.fill("When should I use rose by instead of rose to?");
  await page.getByRole("button", { name: "Send lesson question" }).click();
  const exchange = page.locator(".lesson-exchange").filter({ hasText: "When should I use rose by instead of rose to?" });
  const create = exchange.getByRole("button", { name: "Practise this idea" });
  await expect(create).toBeVisible();
  await create.scrollIntoViewIfNeeded();
  await expect(create).toBeInViewport();
  expect(builds).toBe(0);
  const ready = page.waitForResponse((response) => response.request().method() === "POST" && /\/questions\/[^/]+\/practice$/.test(response.url()));
  await create.click();
  const created = await ready;
  expect(created.status()).toBe(200);
  const artifact = (await created.json()).practice.activity;
  const frame = exchange.frameLocator("iframe.activity-frame");
  await expect(frame.getByText("The total rose from 30 to 46. What number goes after by?")).toBeVisible();
  const recorded = page.waitForResponse((response) => response.url().endsWith("/api/attempt"));
  await clickActivity(frame.getByRole("button", { name: "46", exact: true }));
  expect((await recorded).status()).toBe(200);
  await expect(frame.getByText("46 is the final value, so it follows to.")).toBeVisible();
  const hide = exchange.getByRole("button", { name: "Hide follow-up practice" });
  await hide.press("Enter");
  await expect(exchange.locator("iframe")).toHaveCount(0);
  await page.reload();
  const [restored] = await Promise.all([
    page.waitForResponse((response) => response.request().method() === "GET" && response.url() === created.url()),
    exchange.getByRole("button", { name: "Open follow-up practice" }).click(),
  ]);
  expect(restored.status()).toBe(200);
  await expect(frame.getByRole("button", { name: "16", exact: true })).toBeVisible();
  expect(builds).toBe(1);
  const read = await request.get(new URL(created.url()).pathname);
  expect((await read.json()).practice.activity.id).toBe(artifact.id);
  const current = await (await request.get("/api/course/" + id)).json();
  expect(current.lesson.activities.map(({ id }: { id: string }) => id)).toEqual(originalActivities);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("supports cancelling a follow-up while retaining the tutor’s answer", async ({ request, page }) => {
  const { id } = await createCourse(request, "IELTS change vocabulary");
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/questions/*/practice", async (route) => {
    await held;
    await route.abort().catch(() => undefined);
  });
  try {
    await page.goto("/?course=" + id);
    await page.getByRole("textbox", { name: "Ask about this lesson" }).fill("What if the number decreases?");
    await page.getByRole("button", { name: "Send lesson question" }).click();
    await page.getByRole("button", { name: "Practise this idea" }).click();
    await expect(page.getByRole("status").getByText("Preparing a fresh example…")).toBeVisible();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.getByRole("button", { name: "Practise this idea" })).toBeFocused();
    await expect(page.getByLabel("Tutor answer")).toBeVisible();
    await expect(page.locator(".lesson-exchange iframe")).toHaveCount(0);
  } finally { release(); }
});

test("grows the lesson question field up to five lines before it scrolls", async ({ page, request }) => {
  const { id } = await createCourse(request, "Explain a loop boundary");
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto("/?course=" + id);
  const input = page.getByRole("textbox", { name: "Ask about this lesson" });
  const measure = () => input.evaluate((field) => ({ height: field.clientHeight, scroll: field.scrollHeight }));
  await input.fill("First question");
  const single = await measure();
  await input.fill("First\nSecond\nThird\nFourth\nFifth");
  const five = await measure();
  expect(five.height).toBeGreaterThan(single.height * 2);
  expect(five.scroll).toBeLessThanOrEqual(five.height + 1);
  await input.fill(["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth"].join("\n"));
  const eight = await measure();
  expect(eight.height).toBe(five.height);
  expect(eight.scroll).toBeGreaterThan(eight.height);
});

test("keeps a newer question draft when the tutor request fails", async ({ request, page }) => {
  const { id } = await createCourse(request, "IELTS draft recovery");
  const fail = Promise.withResolvers<void>();
  await page.route("**/api/lesson-question", async (route) => {
    await fail.promise;
    await route.fulfill({ status: 500, json: { error: "The tutor disconnected." } });
  });
  await page.goto("/?course=" + id);
  const input = page.getByRole("textbox", { name: "Ask about this lesson" });
  await input.fill("What should I compare?");
  await page.getByRole("button", { name: "Send lesson question" }).click();
  await input.fill("How should I describe a decrease?");
  fail.resolve();
  await expect(page.getByRole("alert")).toHaveText("The tutor disconnected.");
  await expect(input).toHaveValue("How should I describe a decrease?");
});

test("keeps lesson navigation ahead of an older generation refresh", async ({ request, page }) => {
  const { id } = await createCourse(request, "IELTS navigation");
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
        ...course, title: "IELTS updated", latestLessonId: "newly-ready",
      } : course),
    } });
  });
  await page.route((url) => url.pathname === "/api/course/" + id && url.searchParams.has("lesson"), async (route) => {
    await view.promise;
    await route.continue();
  });
  const refreshing = page.waitForRequest("**/api/course-builds?course=" + id);
  await page.goto("/?course=" + id);
  await refreshing;
  const next = page.waitForRequest((req) => req.url().includes("/api/course/" + id + "?lesson="));
  await page.getByRole("button", { name: "Next lesson" }).click();
  await next;
  feed.resolve();
  await expect(page.locator(".lesson-course-name")).toHaveText("IELTS updated");
  view.resolve();
  await expect(page.getByRole("heading", { name: "Writing an overview", exact: true })).toBeVisible();
});

test("explores lesson material and persists a separate course quiz", async ({ request, page }) => {
  const { id, view } = await createCourse(request, "IELTS change vocabulary");
  expect(view.lesson.activities[0].validation.keyCheck).toBe("scene-numeric");
  await page.goto("/?course=" + id);
  const lessonActivity = page.locator("#lesson-pane .inline-practice").frameLocator("iframe");
  const slider = lessonActivity.getByRole("slider", { name: "Explore the increase" });
  await slider.press("ArrowRight");
  await expect(lessonActivity.getByText("12 + 19 = 31")).toBeVisible();
  const openQuiz = page.getByRole("button", { name: "Course quiz", exact: true });
  await openQuiz.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Course quiz" });
  await expect(dialog.getByRole("spinbutton", { name: "Exact question count" })).toHaveValue("8");
  await expect(dialog.getByRole("radio", { name: "Challenge", exact: true })).toBeChecked();
  await dialog.getByRole("button", { name: "Lesson 2", exact: true }).click();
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
  await expect(dialog.getByText("Lesson 2", { exact: true })).toBeVisible();
  await expect(dialog.frameLocator("iframe").getByRole("button", { name: "Check answer" })).toBeVisible();
  await dialog.getByRole("button", { name: "Quiz setup" }).click();
  await expect(dialog.getByRole("spinbutton", { name: "Exact question count" })).toHaveValue("7");
  await expect(dialog.getByRole("textbox", { name: "Optional instructions" })).toHaveValue("Practice the difference between a change and a final total.");
  await expect(dialog.getByRole("radio", { name: "Review", exact: true })).toBeChecked();
});

test("keeps a one-lesson text-only plan focused and leaves practice optional", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  await page.getByRole("button", { name: /^(New course|Create your first course)$/ }).click();
  const dialog = page.getByRole("dialog", { name: /^(New course|Course plan)$/ });
  await dialog.getByLabel("What would you like to learn?").fill("Teach me ten English words for a trip");
  await dialog.getByRole("button", { name: "Preview plan" }).click();
  await expect(dialog.getByRole("list", { name: "Planned lessons" }).locator("details")).toHaveCount(1);
  const accepted = page.waitForResponse((response) => response.url().endsWith("/api/learn") && response.status() === 202);
  await dialog.getByRole("button", { name: "Build course" }).click();
  const { course } = await (await accepted).json();
  const row = page.locator(`[data-course-id="${course.id}"] .library-course`);
  await expect(row).toBeEnabled();
  await row.click();
  await expect(page.getByRole("heading", { name: "Words for a trip" })).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await expect(page.getByRole("button", { name: "Practice", exact: true })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Ask about this lesson" })).toBeVisible();
});
test("fits a narrow viewport and restores keyboard focus", async ({ request, page }) => {
  const { id } = await createCourse(request, "IELTS comparisons");
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?course=" + id);
  await expect(page.getByText("rose by 20", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Choose lesson" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Choose lesson" })).toBeFocused();
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(violations.map((violation) => ({ id: violation.id, nodes: violation.nodes.map((node) => node.target) }))).toEqual([]);
});
test("keeps the reading surface clear and saves a selection through a floating bookmark", async ({ request, page }) => {
  const { id } = await createCourse(request, "IELTS references");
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
  await page.getByRole("button", { name: "Structures", exact: true }).click();
  await expect(page.getByRole("dialog").getByText("rose by 20", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Go to lesson" }).click();
  await expect(section).toBeFocused();
  await selectExample();
  const saved = page.waitForResponse((response) => response.url().endsWith("/saved") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Quick save selection" }).click();
  expect((await (await saved).json()).item).toMatchObject({ category: "structure", excerpt: "rose by 20" });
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
  await expect(page.getByRole("textbox", { name: "Ask about this lesson" })).toBeVisible();
  const lesson = page.getByRole("region", { name: "Lesson", exact: true });
  await expect(lesson.getByText("rose by 20", { exact: true })).toBeVisible();
  await expect.poll(() => lesson.evaluate((pane) => pane.scrollHeight - pane.clientHeight)).toBeGreaterThan(120);
  await expect(lesson.frameLocator("iframe").getByRole("button", { name: "Check answer" })).toBeVisible();
  await expect(lesson.getByRole("button", { name: "Mark lesson complete" })).toBeVisible();
});

test("keeps the top bar and a long Saved dialog usable on a compact screen", async ({ request, page, browserName }) => {
  const id = randomUUID();
  const response = await request.post("/api/learn", { headers,
    data: { requestId: id, question: "Teach me IELTS comparisons", options: { size: "deep" } } });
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
  const newCourse = page.getByRole("dialog", { name: /^(New course|Course plan)$/ });
  await expectBottomSheet(newCourse);
  await expect(newCourse.getByRole("button", { name: "Preview plan" })).toBeInViewport({ ratio: 1 });
  await expect(newCourse.getByLabel("Course length")).toBeVisible();
  await expect(newCourse.getByRole("switch", { name: "Search the web" })).toHaveCount(1);
  await expect(newCourse.getByRole("button", { name: "Preview plan" })).toBeInViewport({ ratio: 1 });
  expect(await newCourse.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "New course", exact: true })).toBeFocused();
  await page.goto("/?course=" + id);
  const add = page.getByRole("banner").getByRole("button", { name: "Add lessons" });
  await expect(add).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "What should this course cover next?" })).toBeFocused();
  await expectBottomSheet(page.getByRole("dialog", { name: "Add lessons" }));
  await page.keyboard.press("Escape");
  await expect(add).toBeFocused();
  const draft = page.getByRole("textbox", { name: "Ask about this lesson" });
  const nextLesson = page.getByRole("button", { name: "Next lesson" });
  const inputBounds = await draft.boundingBox();
  const nextBounds = await nextLesson.boundingBox();
  expect(nextBounds!.x).toBeGreaterThan(inputBounds!.x + inputBounds!.width);
  expect(Math.abs(nextBounds!.y + nextBounds!.height / 2 - (inputBounds!.y + inputBounds!.height / 2))).toBeLessThan(12);
  await draft.focus();
  if (browserName === "chromium") {
    await page.keyboard.press("Tab");
    await expect(nextLesson).toBeFocused();
    await page.keyboard.press("Enter");
  } else await page.keyboard.press("Alt+ArrowRight");
  await expect(page.getByRole("heading", { name: "Writing an overview", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Choose lesson" }).click();
  await expect(page.getByRole("menuitem")).toHaveCount(9);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Course quiz" }).click();
  const quiz = page.getByRole("dialog", { name: "Course quiz" });
  await expectBottomSheet(quiz);
  await expect(quiz.locator(".dialog-footer").getByRole("button", { name: "Build quiz" })).toBeInViewport();
  await page.keyboard.press("Escape");
  const savedTrigger = page.getByRole("button", { name: "Saved", exact: true });
  await savedTrigger.click();
  const saved = page.getByRole("dialog", { name: "Saved" });
  const header = saved.getByRole("heading", { name: "Saved", exact: true });
  await expect(header).toBeVisible();
  await expectBottomSheet(saved);
  await expect(saved.getByText("A worked example", { exact: true })).toBeVisible();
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
  await expect(page.getByRole("textbox", { name: "Ask about this lesson" })).toBeVisible();
  await expect(reading.getByRole("heading", { level: 1 })).toHaveCount(0);
  await expect(reading.locator(".lesson-skeleton")).toBeVisible();
  renderer.resolve();
  await expect(reading.getByRole("article")).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Back to dashboard" })).toBeVisible();
  const dock = page.locator(".composer-dock");
  const bounds = await reading.boundingBox();
  const dockBounds = await dock.boundingBox();
  expect(dockBounds!.x).toBeGreaterThanOrEqual(bounds!.x);
  expect(dockBounds!.x + dockBounds!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width + 1);
  const picker = page.getByRole("button", { name: "Choose lesson" });
  await expect(picker).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("complementary", { name: "Lesson sidebar" })).toHaveCount(0);
  await expect(page.getByRole("banner").getByRole("button", { name: "Saved", exact: true })).toBeVisible();
  await picker.press("Enter");
  const second = page.getByRole("menuitem", { name: /Writing an overview/ });
  await expect(second.getByText("02", { exact: true })).toBeVisible();
  await expect(second.getByText("Writing an overview", { exact: true })).toBeVisible();
  await second.press("Enter");
  await expect(page.getByRole("heading", { name: "Writing an overview", exact: true })).toBeFocused();
  await picker.click();
  await expect(second).toHaveAttribute("aria-current", "step");
  await page.keyboard.press("Escape");
  await expect(picker).toBeFocused();
  await page.reload();
  await expect(picker).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await expect(page).toHaveURL(target + "/");
  await expect(page.getByRole("heading", { name: "What are you curious about?" })).toBeFocused();
  await page.locator(`[data-course-id="${id}"] .library-course`).click();
  await expect(page.getByRole("heading", { name: "Writing an overview", exact: true })).toBeFocused();
});

test("shows a pending extension as the last lesson menu entry", async ({ request, page }) => {
  const { id, view } = await createCourse(request, "IELTS chart short practice");
  const submit = Promise.withResolvers<void>();
  await page.route("**/api/learn", async (route) => { await submit.promise; await route.continue(); });
  await page.goto("/?course=" + id);
  const banner = page.getByRole("banner");
  await banner.getByRole("button", { name: "Add lessons" }).click();
  const dialog = page.getByRole("dialog", { name: "Add lessons" });
  await dialog.getByRole("textbox").fill("Practise a fresh chart overview");
  const accepted = page.waitForResponse((response) => response.url().endsWith("/api/learn") && response.status() === 202);
  await dialog.getByRole("button", { name: "Add lessons", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(banner.getByRole("status")).toHaveCount(0);
  await banner.getByRole("button", { name: "Choose lesson" }).click();
  const last = page.getByRole("menuitem").last();
  await expect(last).toHaveClass(/lesson-building-row/);
  await expect(last).toBeDisabled();
  await page.keyboard.press("Escape");
  submit.resolve();
  expect((await (await accepted).json()).course.id).toBe(id);
  await expect.poll(async () => (await (await request.get("/api/course/" + id)).json()).course.lessonCount)
    .toBeGreaterThan(view.course.lessonCount);
});

test("keeps extra lessons queued after reload until the approved path finishes", async ({ request, page }) => {
  const question = "Teach IELTS chart writing";
  const options = { size: "short", language: "en" };
  const plan = await request.post("/api/course-plans", { headers, data: { question, options } });
  const { outline } = await plan.json();
  outline.lessons.push({ ...outline.lessons.at(-1), title: "Make one more comparison precise" });
  const courseId = randomUUID();
  const build = await request.post("/api/learn", { headers, data: { requestId: courseId, question, options, outline } });
  expect(build.status()).toBe(202);
  const read = async () => (await request.get("/api/course/" + courseId)).json();
  await expect.poll(async () => (await read()).course.buildSettled).toBe(1);
  await page.goto("/?course=" + courseId);
  await expect.poll(async () => (await read()).course.buildSettled).toBe(2);
  await expect.poll(async () => (await read()).course.buildState).toBe("waiting");

  const extension = "Add practice comparing seasonal train visits";
  await page.getByRole("banner").getByRole("button", { name: "Add lessons" }).click();
  const dialog = page.getByRole("dialog", { name: "Add lessons" });
  await dialog.getByRole("textbox").fill(extension);
  await dialog.getByRole("button", { name: "Add lessons", exact: true }).click();
  const queued = page.getByText("Extra lessons queued", { exact: true });
  const picker = page.getByRole("button", { name: "Choose lesson" });
  await picker.click();
  await expect(queued).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(target + "/?course=" + courseId);
  await picker.click();
  await expect(queued).toBeVisible();
  await page.keyboard.press("Escape");
  expect((await read()).build.question).toBe(question);
  await page.getByRole("button", { name: "Next lesson" }).click();
  await expect.poll(async () => (await read()).build.question, { timeout: 15_000 }).toBe(extension);
  await expect.poll(async () => (await read()).course.lessonCount).toBeGreaterThan(outline.lessons.length);
});

test("keeps build actions in the lesson menu at mobile and desktop widths", async ({ request, page }) => {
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
  const picker = header.getByRole("button", { name: "Choose lesson" });
  const build = page.getByRole("menuitem", { name: "Build all lessons" });
  const pause = page.getByRole("menuitem", { name: "Pause build" });
  for (const width of [1440, 960, 715, 390, 320]) {
    await page.setViewportSize({ width, height: 740 });
    const bar = await header.locator(".workspace-controls").boundingBox();
    const reading = await page.locator(".lesson-inner").boundingBox();
    expect(Math.abs(bar!.x - reading!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(bar!.width - reading!.width)).toBeLessThanOrEqual(1);
  }
  await picker.click();
  await expect(build).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const accepted = page.waitForResponse((response) => response.url().endsWith("/finish") && response.ok());
  await build.press("Enter");
  expect((await (await accepted).json()).build.finishInBackground).toBe(1);
  await picker.click();
  await expect(page.getByRole("menuitem").last()).toContainText(outline.lessons[2].title);
  await pause.click();
  await expect.poll(async () => (await read()).build.state).toBe("stopped");
  const checkpoint = (await read()).build.ready;
  expect(checkpoint).toBeGreaterThanOrEqual(2);
  expect(checkpoint).toBeLessThan(outline.lessons.length);
  await picker.click();
  await build.click();
  await picker.click();
  await expect(pause).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await expect(page).toHaveURL(target + "/");
  await expect.poll(async () => (await read()).build.state, { timeout: 20_000 }).toBe("complete");
  expect((await read()).course.buildSettled).toBe(outline.lessons.length);
});

test("centers course creation and adjacent Settings in an empty dashboard", async ({ page }) => {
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
  await expect(actions.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
  for (const { width, height } of [{ width: 1440, height: 820 }, { width: 390, height: 810 }]) {
    await page.setViewportSize({ width, height });
    const group = (await actions.boundingBox())!;
    expect(Math.abs(group.x + group.width / 2 - width / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(group.y + group.height / 2 - height / 2)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
  }
});

test("keeps a 20-lesson plan compact and its actions reachable on a small screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto("/");
  await page.getByRole("button", { name: "New course", exact: true }).click();
  const setup = page.getByRole("dialog", { name: "New course" });
  await setup.getByRole("textbox", { name: "What would you like to learn?" }).fill("Teach me English grammar in exactly 20 lessons.");
  await setup.getByRole("button", { name: "Preview plan" }).click();
  const plan = page.getByRole("dialog", { name: "Course plan" });
  const list = plan.getByRole("region", { name: "Scroll through planned lessons" });
  const rows = list.locator("details");
  await expect(rows).toHaveCount(20);
  expect(await list.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  await rows.nth(0).locator("summary").click();
  await rows.nth(1).locator("summary").click();
  await expect(list.locator("details[open]")).toHaveCount(1);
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
  const builder = page.getByRole("dialog", { name: /^(New course|Course plan)$/ });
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
  await expect(page.locator(".library-studio, .library-resume, .library-wordmark")).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: "Search courses" })).toBeVisible();
  await expect(page.locator(".app-shell")).toHaveCSS("background-color", "rgb(248, 247, 243)");
  const button = (await create.boundingBox())!;
  expect(button.x).toBeGreaterThanOrEqual(16);
  expect(button.y + button.height).toBeLessThan((await page.getByRole("searchbox", { name: "Search courses" }).boundingBox())!.y);
  const row = page.locator(`[data-course-id="${id}"]`);
  await expect(row).toBeVisible();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  const actions = row.getByRole("button", { name: /^Delete course:/ });
  await actions.press("Enter");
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
