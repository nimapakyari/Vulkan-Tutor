import { mockLiveLesson } from "./liveLessonFixture";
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
  await parent.locator(".course-card-art").click();
  await expect(page.getByRole("button", { name: "Course map" })).toBeVisible();
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await parent.getByRole("button", { name: /^Actions for / }).press("Enter");
  await page.getByRole("menuitem", { name: "Create a follow-up course" }).press("Enter");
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
  await expect(page.getByRole("searchbox", { name: "Search courses" })).toHaveCount(0);
  await expect(parent).toBeVisible();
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

test("opens the first lesson directly, shows details on demand and navigates a single course map", async ({ page }) => {
  const sessions = await mockLiveLesson(page);
  const id = "chapter-example";
  const course = { id, title: "Light and lenses", latestLessonId: "second", resumeLessonId: "first", lessonCount: 2, goal: "", updated: 1 };
  const lessons = [
    { id: "second", title: "Focus an image", chapter: { id: "2", title: "Lenses", objective: "Focus detail at different distances.", count: 1, position: 1 } },
    { id: "first", title: "Trace the ray", chapter: { id: "1", title: "Light", objective: "Follow a ray through a model.", count: 1, position: 1 } },
  ].map(lesson => ({ ...lesson, courseId: id, body: "Use \\(f = 2\\) to focus the light.\n\n| Property | Value |\n| --- | --- |\n| Focal length | \\(f = 2\\) |", question: "Study light and lenses.",
    objective: lesson.chapter.objective, questions: [], activities: [] }));
  const view = (lessonId: string | null) => ({ course, lesson: lessons.find(({ id }) => id === lessonId) ?? lessons[1], lessons,
    references: [{ title: "Optics reference", url: "https://example.org/optics", excerpt: "Light rays converge at a focus." }],
    build: null, memory: { notes: [], skills: [], profile: [] } });
  await page.route("**/api/bootstrap?*", route => route.fulfill({ json: { view: view(null), courses: [course], voice: false } }));
  await page.route("**/api/course/" + id + "*", route =>
    route.fulfill({ json: view(new URL(route.request().url()).searchParams.get("lesson")) }));
  await page.route("**/api/course/" + id + "/quiz?*", route => route.fulfill({ json: { quiz: null } }));
  const saved: { id: string; courseId: string; lessonTitle: string; note: string; kind: string; heading: string; excerpt: string; lessonId: string; category: string }[] = [];
  await page.route("**/api/course/" + id + "/saved", async route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { items: saved } });
    const item = { ...route.request().postDataJSON(), id: "saved-" + (saved.length + 1), courseId: id, lessonTitle: lessons[0].title, note: "" };
    saved.push(item);
    return route.fulfill({ status: 201, json: { item } });
  });
  await page.route(/\/api\/course-builds(?:\?.*)?$/, route => route.fulfill({ json: { build: null, courses: [course] } }));
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/?course=" + id);
  await expect(page.getByRole("heading", { name: "Trace the ray" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Chapter overview" })).toHaveCount(0);
  await page.getByRole("button", {name:"Course map"}).click();
  const map = page.locator(".lv-roadmap");
  await expect(map).toContainText("Follow a ray through a model.");
  await expect(map).toHaveCSS("width", "320px");
  await map.getByText("Sources · 1", {exact:true}).click();
  await expect(map.getByRole("link", {name:"Optics reference"})).toHaveAttribute("href", "https://example.org/optics");
  await map.getByText("Source excerpt", {exact:true}).click();
  await expect(map.getByText("Light rays converge at a focus.")).toBeVisible();
  const light = map.locator(".lv-space-planet").filter({ hasText: "Light" });
  const lenses = map.locator(".lv-space-planet").filter({ hasText: "Lenses" });
  await expect(light).toHaveAttribute("aria-current", "step");
  await light.press("ArrowRight");
  await expect(lenses).toBeFocused();
  await lenses.press("Enter");
  await expect(lenses).toHaveAttribute("aria-pressed", "true");
  await expect(light).toHaveAttribute("aria-current", "step");
  await map.locator(".lv-orbit-steps").getByRole("button", { name: /Focus an image/ }).click();
  await expect(page.getByRole("heading",{name:"Focus an image"})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const scopedQuiz = page.waitForRequest(request => request.url().includes("/quiz?"));
  await page.getByRole("button", { name: "Course map" }).click();
  await map.getByRole("button", { name: "Create quiz" }).click();
  const quiz = page.getByRole("dialog", { name: "Course quiz" });
  await quiz.getByRole("button", {name:"Light",exact:true}).click();
  await expect(quiz.getByRole("button", { name: "Lesson 2" })).toHaveAttribute("aria-pressed", "true");
  await expect(quiz.getByRole("button", { name: "Lesson 1" })).toHaveAttribute("aria-pressed","false");
  await expect(quiz.getByLabel("Exact question count")).toBeVisible();
  expect(new URL((await scopedQuiz).url()).searchParams.get("lessonNumbers")).toBe("2");
  await page.keyboard.press("Escape");
  await expect(quiz).toBeHidden();
  const tutor = page.getByRole("region", { name: "Live teacher" });
  const question = tutor.getByRole("textbox", { name: "Ask Vulkan" });
  await question.fill("How does this affect the image?");

  const formula = page.locator("#lesson-pane p").filter({ hasText: /to focus the light/ }).first();
  await formula.scrollIntoViewIfNeeded();
  await formula.evaluate(node => {
    const selection = getSelection()!;
    const range = document.createRange();
    range.selectNodeContents(node);
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await page.getByRole("button", { name: "Quick save selection" }).click();
  await expect.poll(() => saved[0]?.excerpt).toBe("Use \\(f = 2\\) to focus the light.");
  const cell = page.getByRole("cell", { name: "Focal length" });
  await cell.scrollIntoViewIfNeeded();
  await cell.evaluate(node => {
    const range = document.createRange();
    range.selectNodeContents(node.firstChild ?? node);
    const selection = getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await expect(page.getByRole("group", { name: "Save selected text" })).toBeVisible();
  await page.getByRole("button", { name: "Save table" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved to this course." })).toBeVisible();
  await page.getByRole("banner").getByRole("button", { name: "Saved", exact: true }).click();
  const notebook = page.getByRole("dialog", { name: "Saved" });
  await expect(notebook.getByRole("heading", { name: "Lenses" })).toBeVisible();
  await expect(notebook.getByRole("table").getByRole("cell", { name: "Focal length" })).toBeVisible();
  await expect(notebook.getByRole("table").locator(".katex")).toBeVisible();
  await notebook.getByRole("listitem").filter({ has: page.getByRole("table") }).getByRole("button", { name: "Ask Vulkan" }).click();
  await expect(question).toHaveValue("How does this affect the image?");
  const removeContext = tutor.getByRole("button", { name: "Remove saved context" });
  await expect(removeContext).toBeInViewport({ ratio: 1 });
  await page.route("**/api/live/sessions/*/turns", async route => {
    const data = route.request().postDataJSON();
    expect(data).toMatchObject({ message:"How does this affect the image?",savedItemId:"saved-2",fromLesson:true });
    const session = sessions.get("second")!;
    expect(session.lessonId).toBe("second");
    await route.fulfill({ contentType:"application/x-ndjson", body:JSON.stringify({
      kind:"ready", sessionId:session.id, turnId:data.id, seq:1, boardRevision:data.revision,
      payload:{...session,draft:"",prompt:"The table gives the focal length as two.",revision:data.revision+1}
    })+"\n" });
  });
  await tutor.getByRole("button", { name: "Send question" }).click();
  await expect(page.locator(".lesson-exchange .lv-speech")).toContainText("The table gives the focal length as two.");
  await expect(removeContext).toBeInViewport({ ratio: 1 });
  await removeContext.click();
  await expect(removeContext).toHaveCount(0);
});

test("starts a planned chapter with one instruction field and enters the first ready lesson", async ({ page }) => {
  const id = "build-chapter";
  const instruction = "Use a hands-on example with a magnifying glass in this module.";
  const chapters = [{ title: "Light", objective: "Follow a ray through a model.", lessonCount: 1 },
    { title: "Lenses", objective: "Focus detail at different distances.", lessonCount: 1 }];
  const lesson = { id: "first", title: "Trace the ray", chapter: { id: id + ":1", title: "Light", objective: chapters[0].objective, count: 1, position: 1 },
    courseId: id, body: "Trace the path and compare it with your prediction.", question: "Study light and lenses.", questions: [], activities: [] };
  let state = "waiting";
  let ready = false;
  const course = () => ({ id, title: "Light and lenses", latestLessonId: ready ? lesson.id : null, resumeLessonId: null,
    lessonCount: Number(ready), buildId: id, buildState: state, buildSettled: Number(ready), buildChapterMode: 1, goal: "", updated: 1 });
  const build = () => ({ id, ready: Number(ready), paced: 1, practiceReady: Number(ready), options: { chapterSteps: true }, state, outline: {
    title: "Light and lenses", goal: "Explain refraction.", chapters, lessons: [{ title: lesson.title }, { title: "Focus an image" }],
  } });
  const view = () => ({ course: course(), lesson: ready ? lesson : null, lessons: ready ? [lesson] : [],
    build: build(), memory: { notes: [], skills: [], profile: [] } });
  await page.route("**/api/bootstrap?*", route => route.fulfill({ json: { view: view(), courses: [course()], voice: false } }));
  await page.route("**/api/course/" + id + "*", route => route.fulfill({ json: view() }));
  await page.route(/\/api\/course-builds(?:\?.*)?$/, route => {
    if (state === "building") { ready = true; state = "waiting"; }
    return route.fulfill({ json: { build: build(), courses: [course()] } });
  });
  await page.route("**/api/course-builds/" + id + "/chapter", route => {
    expect(route.request().postDataJSON()).toEqual({ start: 0, instruction });
    state = "building";
    return route.fulfill({ json: { build: build(), courses: [course()] } });
  });
  await page.route("**/api/lesson/first/completion", route => route.fulfill({ json: { completed: true, completedLessonCount: 1 } }));
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto("/?course=" + id);
  const overview = page.getByRole("region", { name: "Chapter overview" });
  await expect(overview.getByRole("heading", { name: "Light", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: lesson.title })).toHaveCount(0);
  await overview.getByRole("button", { name: "Add instructions" }).click();
  await expect(overview.getByRole("textbox")).toHaveCount(1);
  await overview.getByRole("textbox").fill(instruction);
  await overview.getByRole("button", { name: "Build chapter" }).click();
  await expect(page.getByRole("heading", { name: lesson.title })).toBeFocused();
  await page.getByRole("button", { name: "Finish chapter" }).click();
  await page.getByRole("button", { name: "Next chapter" }).click();
  await expect(overview.getByRole("heading", { name: "Lenses", exact: true })).toBeVisible();
  await expect(overview.getByRole("button", { name: "Build chapter" })).toBeEnabled();
  await overview.getByRole("button", { name: "Back to lesson" }).click();
  await expect(page.getByRole("heading", { name: lesson.title })).toBeVisible();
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
  const picker = page.getByRole("combobox", {name:"Preview interaction"});
  await picker.selectOption({label:"Distance and target width"});
  const aiming = page.frameLocator('iframe[title="Distance and target width"]');
  const model = aiming.locator("#studio-value-0");
  await expect(model).toHaveText("2.58 bits");
  expect(original.body).toContain("Feedback acknowledges the action.");
  expect(original.body).toContain("Pending");
  await aiming.getByRole("slider", { name: "Target width" }).press("End");
  await expect(model).toHaveText("1.75 bits");
  await expect(aiming.locator("#studio-setting-1")).toHaveText("76");
  await clickActivity(aiming.getByRole("button", { name: "Start" }));
  await clickActivity(aiming.getByRole("button", { name: "Select target" }));
  await expect(aiming.locator("#studio-clock")).toHaveText(/\d+ ms/);
  const resultContrast = await aiming.locator("#scene-result").evaluate((node) => {
    const style = getComputedStyle(node);
    const luminance = (color: string) => (color.match(/[\d.]+/g) ?? []).slice(0, 3)
      .map((part) => Number(part) / 255)
      .map((channel) => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4)
      .reduce((total, value, index) => total + value * [.2126, .7152, .0722][index], 0);
    const background = luminance(style.backgroundColor);
    const foreground = luminance(style.color);
    return (Math.max(background, foreground) + .05) / (Math.min(background, foreground) + .05);
  });
  expect(resultContrast).toBeGreaterThanOrEqual(4.5);
  await picker.selectOption({label:"Feedback after an action"});
  const feedback = page.frameLocator('iframe[title="Feedback after an action"]');
  await clickActivity(feedback.getByRole("button", { name: "Clear feedback" }));
  await clickActivity(feedback.getByRole("button", { name: "Send request" }));
  await expect(feedback.locator("#studio-message")).toHaveText("Reservation saved.");

  expect((await request.post("/api/lesson/" + original.id + "/completion", { headers, data: { completed: true } })).ok()).toBe(true);
  const save = await request.post("/api/course/" + id + "/saved", { headers, data: {
    lessonId: original.id, kind: "quote", heading: "Finding the action", excerpt: "A traveller wants to reserve a ticket with one hand.",
  } });
  expect(save.status()).toBe(201);
  const { item: saved } = await save.json();
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await page.setViewportSize({ width: 390, height: 810 });
  const card = page.locator(`[data-course-id="${id}"]`);
  const actions = card.getByRole("button", { name: /^Actions for / });
  await actions.press("Enter");
  await page.getByRole("menuitem", { name: "Revise course", exact: true }).press("Enter");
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
  await actions.click();
  await page.getByRole("menuitem", { name: "Revise course", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: "Proposed changes" })).toBeFocused();
  await expect(dialog.getByText(instruction, { exact: true })).toBeVisible();
  await page.reload();
  await actions.click();
  await page.getByRole("menuitem", { name: "Revise course", exact: true }).click();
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
  await mockLiveLesson(page);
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
    const dock = (await page.getByRole("region", { name:"Live teacher" }).boundingBox())!;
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

test("keeps a new course locked until its first chapter is ready and opens the first lesson directly", async ({ page }) => {
  const id = "opening-chapter-ready";
  const chapter = { id: id + ":1", title: "Light", objective: "Follow a ray.", count: 2 };
  const lessons = [
    { id: "first", title: "Trace a ray", chapter: { ...chapter, position: 1 } },
    { id: "second", title: "Compare two rays", chapter: { ...chapter, position: 2 } },
  ].map(lesson => ({ ...lesson, courseId: id, question: "Study light.", body: "Follow the rays.", activities: [], questions: [] }));
  let ready = false;
  const course = () => ({ id, title: "Light and lenses", latestLessonId: ready ? "second" : "first",
    resumeLessonId: "first", lessonCount: ready ? 2 : 1, buildOpeningTotal: 2, buildId: id,
    buildState: ready ? "waiting" : "building", buildSettled: ready ? 2 : 1, buildChapterMode: 1, goal: "", updated: 1 });
  const outline = { title: "Light and lenses", goal: "Trace light.", chapters: [
    { title: "Light", objective: chapter.objective, lessonCount: 2 },
    { title: "Lenses", objective: "Focus a ray.", lessonCount: 1 },
  ], lessons: [...lessons, { title: "Focus a ray" }] };
  const snapshot = () => ({ course: course(), lesson: lessons[0], lessons: ready ? [...lessons].reverse() : [lessons[0]],
    build: { id, outline, state: course().buildState, practiceReady: course().buildSettled },
    memory: { notes: [], skills: [], profile: [] } });
  await page.route("**/api/bootstrap?*", route => route.fulfill({
    json: { view: new URL(route.request().url()).searchParams.has("course") ? snapshot() : null, courses: [course()], voice: false },
  }));
  await page.route("**/api/course/" + id + "*", route => route.fulfill({ json: snapshot() }));
  await page.route(/\/api\/course-builds(?:\?.*)?$/, route => route.fulfill({ json: { courses: [course()], build: snapshot().build } }));
  await page.goto("/?course=" + id);
  await expect(page.locator('[data-course-id="' + id + '"] .library-course')).toBeDisabled();
  await expect(page.getByRole("button", { name: "Build chapter", exact: true })).toHaveCount(0);
  ready = true;
  await page.goto("/");
  await page.locator('[data-course-id="' + id + '"] .library-course').click();
  await expect(page.getByRole("heading", { name: "Trace a ray" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Chapter overview" })).toHaveCount(0);
});
