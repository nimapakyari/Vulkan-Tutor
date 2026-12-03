import { expect, test, type Page } from "@playwright/test";
import { compileSceneRecipe } from "../../server/modules/practice/recipe.mjs";

async function openScene(page: Page, activity: ReturnType<typeof compileSceneRecipe>) {
  const id = "composition-e2e";
  const course = { id, title: "Composition practice", latestLessonId: id, resumeLessonId: id, lessonCount: 1, goal: "", updated: 1 };
  const lesson = { id, courseId: id, title: "An active model", body: "<!-- any:practice -->", question: "Test a model",
    objective: "Change a visual model", activities: [{ ...activity, id: "composition-one" }], questions: [] };
  const view = { course, lesson, lessons: [lesson], build: null, memory: { notes: [], skills: [], profile: [] } };
  await page.route("**/api/bootstrap?*", route => route.fulfill({ json: { view, courses: [course], voice: false } }));
  await page.route(/\/api\/course-builds(?:\?.*)?$/, route => route.fulfill({ json: { build: null, courses: [course] } }));
  await page.route("**/api/course/" + id + "*", route => route.fulfill({ json: view }));
  await page.goto("/?course=" + id);
  return page.frameLocator("iframe.activity-frame");
}

const hinge = {
  v: 1, kind: "composed-scene", lang: "en", title: "Compare two joint angles", view: "3d", extent: 4,
  prompt: "Change the pose and rotate to inspect the two links.",
  controls: [{ type: "range", id: "pose", label: "Pose", min: 0, max: 1, start: 0, step: .1 }],
  rig: { joints: { base: [1, 0, 0], pivot: [0, 0, 0], tip: [0, 1, 0] },
    links: [["base", "pivot"], ["pivot", "tip"]], drive: "pose",
    frames: [{ pose: {} }, { pose: { tip: [-1, 0, 0] } }],
    measures: [{ id: "angle", joints: ["base", "pivot", "tip"] }] },
  marks: [{ id: "anchor", joint: "tip", shape: "sphere", size: [.35, .35, .35], color: "amber" },
    { id: "jointName", joint: "tip", shape: "label", label: "Moving joint", at: [0, .35, 0] }],
  readings: [{ label: "Angle", value: "angle", unit: "°", precision: 0 }],
  goal: { when: "angle >= 175", success: "The links line up.", hint: "Extend the moving link." },
  tests: [{ control: "pose", action: "max", reading: 0, expect: 180 }],
};

test("a composed 3D scene changes geometry and supports named views", async ({ page }) => {
  const frame = await openScene(page, compileSceneRecipe(hinge));
  await expect(frame.locator("#composition-reading-0")).toHaveText("90");
  await frame.getByRole("button", { name: "Side" }).click();
  await expect(frame.getByRole("button", { name: "Side" })).toHaveAttribute("aria-pressed", "true");
  await frame.getByRole("slider", { name: "Pose" }).press("End");
  await expect(frame.locator("#composition-reading-0")).toHaveText("180");
  await frame.getByRole("button", { name: "Check" }).click();
  await expect(frame.locator("#composition-feedback")).toHaveText("The links line up.");
  const renderer = await frame.locator(".composition-stage").getAttribute("data-renderer");
  if (renderer === "webgl") await expect(frame.locator("#composition-canvas canvas")).toBeVisible();
  else await expect(frame.locator("[data-joint=tip]")).toBeVisible();
});

test("the 3D composition falls back to an orbitable projection when the renderer is unavailable", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.route("**/activity-libs/three.js", route => route.abort());
  const frame = await openScene(page, compileSceneRecipe(hinge));
  await expect(frame.locator(".composition-stage")).toHaveAttribute("data-renderer", "svg");
  const tip = frame.locator("[data-joint=tip]");
  await expect(tip).toBeVisible();
  const x = await tip.getAttribute("cx");
  const y = await tip.getAttribute("cy");
  await frame.getByRole("button", { name: "Top" }).click();
  await expect(tip).not.toHaveAttribute("cy", y!);
  await frame.getByRole("slider", { name: "Pose" }).press("End");
  await expect(frame.locator("#composition-reading-0")).toHaveText("180");
  await expect(tip).not.toHaveAttribute("cx", x!);
  expect(await frame.locator("body").evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
});

test("dragging across a grid and changing sides updates the same drawn path", async ({ page }) => {
  const activity = compileSceneRecipe({
    v: 1, kind: "composed-scene", lang: "en", title: "Alternate surfaces", prompt: "Draw a route, then choose its other surface.",
    view: "flat", extent: 5, grid: true,
    controls: [{ type: "pad", id: "pen", label: "Draw a line", start: [0, 0], step: 1, trace: true, side: "side" },
      { type: "choice", id: "side", label: "Surface", options: [{ label: "Front", value: 0 }, { label: "Back", value: 1 }] }],
    readings: [{ label: "Segments", value: "penSteps", precision: 0 }, { label: "Length", value: "penLength", precision: 0 }],
    tests: [{ control: "pen", action: "right", reading: 0, expect: 1 }],
  });
  const frame = await openScene(page, activity);
  const surface = frame.getByRole("group", { name: /Draw a line/ });
  await surface.press("ArrowRight");
  await expect(frame.locator(".composition-trace")).toHaveCount(1);
  await frame.getByRole("combobox", { name: "Surface" }).selectOption("1");
  await expect(frame.locator(".composition-trace")).toHaveCount(0);
  await surface.press("ArrowUp");
  await expect(frame.locator(".composition-trace")).toHaveCount(1);
  const bounds = await surface.boundingBox();
  expect(bounds).not.toBeNull();
  const box = bounds!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .64, box.y + box.height * .6, { steps: 5 });
  await page.mouse.up();
  await expect(frame.locator("#composition-reading-0")).not.toHaveText("2");
  await frame.getByRole("button", { name: "Reset" }).click();
  await expect(frame.locator("#composition-reading-0")).toHaveText("0");
});

test("authored actions change the visible arrangement on every press", async ({ page }) => {
  const activity = compileSceneRecipe({
    v: 1, kind: "composed-scene", lang: "en", title: "Swap positions", prompt: "Swap the pieces to inspect the new arrangement.",
    view: "flat", state: [["left", -2], ["right", 2]],
    controls: [{ type: "action", id: "swap", label: "Swap", set: [["left", "right"], ["right", "left"]] }],
    marks: [{ id: "blue", shape: "box", at: ["left", 0, 0] }, { id: "amber", shape: "sphere", at: ["right", 0, 0], color: "amber" }],
    readings: [{ label: "Signed gap", value: "right - left", precision: 0 }],
    tests: [{ control: "swap", action: "press", reading: 0, expect: -4 }],
  });
  const frame = await openScene(page, activity);
  const marker = frame.locator('[data-mark="amber"] circle');
  const before = await marker.getAttribute("cx");
  const swap = frame.getByRole("button", { name: "Swap" });
  await swap.press("Enter");
  await expect(frame.locator("#composition-reading-0")).toHaveText("-4");
  await expect(marker).not.toHaveAttribute("cx", before!);
  await swap.click();
  await expect(marker).toHaveAttribute("cx", before!);
});

test("choosing a visible object updates its matching accessible choice", async ({ page }) => {
  const activity = compileSceneRecipe({
    v: 1, kind: "composed-scene", lang: "en", title: "Look at the highlighted part", prompt: "Select a dot to inspect its value.",
    view: "flat", extent: 5,
    controls: [{ type: "choice", id: "dot", label: "Dot", options: [
      { label: "Left", value: 3, target: "left" }, { label: "Right", value: 5, target: "right" },
    ] }],
    marks: [{ id: "left", shape: "sphere", at: [-2, 0, 0] }, { id: "right", shape: "sphere", at: [2, 0, 0] }],
    readings: [{ label: "Value", value: "dot", precision: 0 }],
    tests: [{ control: "dot", action: "option", option: 1, reading: 0, expect: 5 }],
  });
  const frame = await openScene(page, activity);
  await frame.locator('[data-mark="right"] circle').click();
  await expect(frame.getByRole("combobox", { name: "Dot" })).toHaveValue("1");
  await expect(frame.locator("#composition-reading-0")).toHaveText("5");
  await expect(frame.locator('[data-mark="right"]')).toHaveAttribute("data-selected", "");
});

test("an SVG projection changes viewpoints without fetching Three.js", async ({ page }) => {
  let threeRequests = 0;
  page.on("request", request => { if (request.url().endsWith("/activity-libs/three.js")) threeRequests++; });
  const frame = await openScene(page, compileSceneRecipe({ ...hinge, view: "projection" }));
  await expect(frame.locator(".composition-stage")).toHaveAttribute("data-renderer", "svg");
  const tip = frame.locator("[data-joint=tip]");
  const initial = await tip.getAttribute("cy");
  await frame.getByRole("button", { name: "Top" }).click();
  await expect(tip).not.toHaveAttribute("cy", initial!);
  await frame.getByRole("slider", { name: "Pose" }).press("End");
  await expect(frame.locator("#composition-reading-0")).toHaveText("180");
  expect(threeRequests).toBe(0);
});
