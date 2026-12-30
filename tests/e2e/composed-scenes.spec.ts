import { clickActivity } from "./activity-pointer";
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

test("a learner can resize two real headings while keeping their reading positions", async ({ page }) => {
  const frame = await openScene(page, compileSceneRecipe({
    v: 1, kind: "composed-scene", lang: "en", title: "Increase emphasis",
    prompt: "Give Transit the larger size.",
    controls: [{ type: "choice", id: "heading", label: "Larger heading",
      options: [{ label: "Both equal", value: 0 }, { label: "Transit", value: 1 }] }],
    marks: [
      { id: "travel", shape: "label", label: "Transit", at: [-4, 0, 0], textScale: "1 + heading * 0.6" },
      { id: "cost", shape: "label", label: "Fares", at: [4, 0, 0], textScale: 1 },
    ],
    readings: [{ label: "Size ratio", value: "1 + heading * 0.6", precision: 1, unit: "× the original type size" }],
    goal: { when: "heading === 1", success: "Transit now has the stronger size cue.", hint: "Try giving Transit the larger size." },
    tests: [{ control: "heading", action: "option", option: 1, reading: 0, expect: 1.6, passes: true }],
  }));
  const travel = frame.locator("svg text").filter({ hasText: /^Transit$/ });
  const cost = frame.locator("svg text").filter({ hasText: /^Fares$/ });
  const fontSize = (label: typeof travel) => label.evaluate(element => parseFloat(getComputedStyle(element).fontSize));
  const headingRatio = async () => (await fontSize(travel)) / (await fontSize(cost));
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await clickActivity(frame.getByRole("radio", { name: "Both equal" }));
    await expect.poll(headingRatio).toBeCloseTo(1);
    await clickActivity(frame.getByRole("radio", { name: "Transit", exact: true }));
    await expect.poll(headingRatio).toBeCloseTo(1.6);
    const [left, right] = await Promise.all([travel.boundingBox(), cost.boundingBox()]);
    expect(left!.x + left!.width).toBeLessThan(right!.x);
    await frame.getByRole("button", { name: "Check", exact: true }).click();
    await expect(frame.getByText("Transit now has the stronger size cue.")).toBeVisible();
    await expect(frame.getByText("× the original type size", { exact: true })).toBeVisible();
    expect(await frame.locator("body").evaluate(node => node.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("a composed 3D scene changes geometry and supports named views", async ({ page }) => {
  const frame = await openScene(page, compileSceneRecipe(hinge));
  await expect(frame.locator("#composition-reading-0")).toHaveText("90");
  const pin = frame.getByRole("button", { name: "Pin readings to compare" });
  await pin.click();
  await frame.getByRole("button", { name: "Side" }).click();
  await expect(frame.getByRole("button", { name: "Side" })).toHaveAttribute("aria-pressed", "true");
  await frame.getByRole("slider", { name: "Pose" }).press("End");
  await expect(frame.locator("#composition-reading-0")).toHaveText("180");
  await expect(frame.locator("#composition-pinned-0")).toHaveText("90 →");
  await pin.click();
  await expect(frame.locator("#composition-pinned-0")).toBeHidden();
  await frame.getByRole("button", { name: "Check" }).click();
  await expect(frame.locator("#composition-feedback")).toHaveText("The links line up.");
  const renderer = await frame.locator(".composition-stage").getAttribute("data-renderer");
  if (renderer === "webgl") await expect(frame.locator("#composition-canvas canvas")).toBeVisible();
  else await expect(frame.locator("[data-joint=tip]")).toBeVisible();
});

test("keeps check and reset compact, visually separate and keyboard focusable at both widths", async ({ page, browserName }) => {
  const frame = await openScene(page, compileSceneRecipe(hinge));
  const check = frame.getByRole("button", { name: "Check", exact: true });
  const reset = page.getByRole("button", { name: "Start over", exact: true });
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(check).toHaveCSS("border-top-width", "1px");
    await expect(check).toHaveCSS("box-shadow", "none");
    await expect(check).toHaveCSS("min-block-size", "44px");
    const [resetBox, checkBox] = await Promise.all([reset.boundingBox(), check.boundingBox()]);
    expect(checkBox!.y - resetBox!.y - resetBox!.height).toBeGreaterThanOrEqual(11);
    await expect(frame.locator("#composition-reset")).toBeHidden();
    expect(await frame.locator("body").evaluate(node => node.scrollWidth)).toBeLessThanOrEqual(width);
  }
  if (browserName === "webkit") await check.focus();
  else {
    await reset.focus();
    await expect(reset).toBeFocused();
    await frame.getByRole("slider", { name: "Pose" }).focus();
    await page.keyboard.press("Tab");
  }
  await expect(check).toBeFocused();
  await expect(check).toHaveCSS("outline-style", "solid");
  await check.press("Enter");
  await expect(frame.locator("#composition-feedback")).toHaveText("Extend the moving link.");
});

test("a measured gap and its guide follow the same hinge on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 370, height: 800 });
  const frame = await openScene(page, compileSceneRecipe({
    v: 1, kind: "composed-scene", lang: "en", title: "Close a hinge", view: "3d", extent: 2,
    prompt: "Fold the moving edge until its tip meets the reference point.",
    controls: [{ type: "range", id: "fold", label: "Fold angle of the moving edge (in degrees)", min: 0, max: 90, start: 0, step: 5 }],
    marks: [{ id: "hinge", shape: "group", rotate: [0, "fold", 0] },
      { id: "moving", shape: "path", parent: "hinge", points: [[0, 0, 0], [1, 0, 0]] },
      { id: "mate", shape: "sphere", at: [0, 0, -1], size: [.1, .1, .1], color: "amber" }],
    measures: [{ id: "gap", kind: "distance", anchors: [["moving", 1], "mate"], guide: true },
      { id: "angle", kind: "angle", anchors: [["moving", 1], "hinge", "mate"], axis: "y", guide: true }],
    readings: [{ label: "Gap", value: "gap", precision: 2 }, { label: "Remaining turn", value: "angle", precision: 0, unit: "°" }],
    goal: { when: "gap < .01", success: "Both tips meet.", hint: "Close the remaining gap." },
    tests: [{ control: "fold", action: "max", reading: 0, expect: 0, passes: true }],
  }));
  const reading = frame.locator("#composition-reading-0");
  await expect(reading).toHaveText("1.41");
  await expect(frame.locator(".composition-reading--measure dt").first()).toHaveText("Gap");
  const arc = frame.locator('[data-measure="angle"] .composition-measure-arc');
  await expect(arc).toBeVisible();
  await expect(frame.locator("#composition-reading-1")).toHaveText("90");
  const endpoints = frame.locator('[data-measure="gap"] circle');
  await expect(endpoints).toHaveCount(2);
  const gap = () => endpoints.evaluateAll(items => Math.hypot(
    Number(items[0].getAttribute("cx")) - Number(items[1].getAttribute("cx")),
    Number(items[0].getAttribute("cy")) - Number(items[1].getAttribute("cy"))));
  expect(await gap()).toBeGreaterThan(30);
  await frame.getByRole("button", { name: "Check" }).click();
  await expect(frame.locator("#composition-feedback")).toHaveText("Close the remaining gap.");
  await frame.getByRole("slider", { name: "Fold" }).press("End");
  await expect(reading).toHaveText("0.00");
  await expect(arc).toHaveCount(0);
  await expect.poll(gap).toBeLessThan(.01);
  await frame.getByRole("button", { name: "Side" }).click();
  await expect(reading).toHaveText("0.00");
  await frame.getByRole("button", { name: "Check" }).click();
  await expect(frame.locator("#composition-feedback")).toHaveText("Both tips meet.");
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(reading).toHaveText("1.41");
  expect(await frame.locator("body").evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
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
  const focus = frame.getByRole("button", { name: "Focus on model" });
  const stage = frame.locator(".composition-stage");
  const span = () => frame.locator("[data-joint=tip]").evaluate((joint) => {
    const base = joint.parentElement!.querySelector("[data-joint=base]")!;
    return Math.hypot(Number(joint.getAttribute("cx")) - Number(base.getAttribute("cx")),
      Number(joint.getAttribute("cy")) - Number(base.getAttribute("cy")));
  });
  await expect(stage).not.toHaveAttribute("data-orbiting", "");
  const overview = await span();
  await focus.click();
  await expect(focus).toHaveAttribute("aria-pressed", "true");
  await expect(stage).toHaveAttribute("data-focused", "true");
  await expect.poll(span).toBeGreaterThan(overview * 1.15);
  await expect(frame.locator("#composition-reading-0")).toHaveText("180");
  await focus.click();
  await expect.poll(span).toBeCloseTo(overview);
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
  await frame.getByRole("radio", { name: "Back" }).click();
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
  await page.getByRole("button", { name: "Start over" }).click();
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
  await page.setViewportSize({ width: 1224, height: 900 });
  const activity = compileSceneRecipe({
    v: 1, kind: "composed-scene", lang: "en", title: "Look at the highlighted part", prompt: "Select a dot to inspect its value.",
    view: "flat", extent: 5,
    controls: [{ type: "choice", id: "dot", label: "Dot", options: [
      { label: "Left", value: 3, target: "left" }, { label: "Right", value: 5, target: "right" },
    ] }],
    marks: [{ id: "left", shape: "sphere", at: [-2, 0, 0], opacity: "dot === 3 ? 1 : .4" },
      { id: "right", shape: "sphere", at: [2, 0, 0], opacity: "dot === 5 ? 1 : .4" }],
    readings: [{ label: "Value", value: "dot", precision: 0 }],
    goal: { when: "dot === 5", success: "You found the right dot.", hint: "Try the other dot." },
    tests: [{ control: "dot", action: "option", option: 1, reading: 0, expect: 5 }],
  });
  const frame = await openScene(page, activity);
  await frame.locator('[data-mark="right"] circle').click();
  const left = frame.getByRole("radio", { name: "Left" });
  const right = frame.getByRole("radio", { name: "Right" });
  await expect(right).toBeChecked();
  await expect(frame.locator("#composition-reading-0")).toHaveText("5");
  await expect(frame.locator('[data-mark="right"]')).toHaveAttribute("data-selected", "");
  await expect(frame.locator('[data-mark="right"]')).toHaveAttribute("opacity", "1");
  await expect(frame.locator('[data-mark="left"]')).toHaveAttribute("opacity", "0.4");
  await right.press("ArrowRight");
  await expect(left).toBeFocused();
  await expect(left).toBeChecked();
  await left.press("End");
  await expect(right).toBeChecked();
  await frame.getByRole("button", { name: "Check" }).click();
  await expect(frame.locator("#composition-feedback")).toHaveText("You found the right dot.");
  const layout = () => frame.locator("main").evaluate(main => {
    const box = (attr: string) => main.querySelector("[" + attr + "]")!.getBoundingClientRect();
    const figure = box("data-any-figure");
    const controls = box("data-any-controls");
    const readings = box("data-any-result");
    return {
      beside: controls.left >= figure.right && readings.left === controls.left,
      stacked: controls.top >= figure.bottom && readings.top >= controls.bottom,
      fits: main.scrollWidth <= main.clientWidth,
    };
  });
  await expect.poll(layout).toMatchObject({ beside: true, fits: true });
  await page.setViewportSize({ width: 360, height: 800 });
  await expect.poll(layout).toMatchObject({ stacked: true, fits: true });
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(left).toBeChecked();
  await expect(frame.locator("#composition-feedback")).toBeHidden();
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

test("keeps a shallow diagram compact and opaque foreground pieces in view between tested positions", async ({ page }) => {
  await page.setViewportSize({ width: 940, height: 900 });
  const frame = await openScene(page, compileSceneRecipe({
    v: 1, kind: "composed-scene", lang: "en", title: "Inspect overlapping pieces", prompt: "Slide the upper piece.",
    extent: 8, controls: [{ type: "range", id: "slide", label: "Slide", min: 0, max: 4, start: 0 }],
    marks: [
      { id: "back", shape: "polygon", points: [[-5,-.5,0],[5,-.5,0],[5,.5,0],[-5,.5,0]],
        color: "amber" },
      { id: "front", shape: "box", at: ["slide", "slide === 1 ? 10 : 0", 1], size: [2, 1.5, .1],
        color: "blue" },
      { id: "overlay", shape: "polygon", points: [[-3,-.75,2],[-1,-.75,2],[-1,.75,2],[-3,.75,2]],
        color: "teal", material: "glass" },
    ],
    readings: [{ label: "Position", value: "slide", precision: 0 }],
    tests: [{ control: "slide", action: "max", reading: 0, expect: 4 }],
  }));
  const surface = frame.locator("#composition-plane");
  const front = frame.locator('[data-mark="front"]');
  const box = (await surface.boundingBox())!;
  expect(box.height / box.width).toBeLessThan(.45);
  expect(await frame.locator("#composition-art > [data-mark]").evaluateAll(nodes => nodes.map(node => node.getAttribute("data-mark"))))
    .toEqual(["back", "front", "overlay"]);
  expect(await front.locator("polygon").first().evaluate(node => getComputedStyle(node).fillOpacity)).toBe("1");
  expect(await frame.locator('[data-mark="overlay"] polygon').evaluate(node => getComputedStyle(node).fillOpacity)).toBe("0.42");
  const positions = frame.getByRole("radiogroup", { name: "Slide" });
  await positions.getByRole("radio", { name: "0" }).press("ArrowRight");
  await expect(positions.getByRole("radio", { name: "1" })).toBeFocused();
  await expect(positions.getByRole("radio", { name: "1" })).toBeChecked();
  await expect(frame.locator("#composition-reading-0")).toHaveText("1");
  const moved = (await front.boundingBox())!;
  expect(moved.y).toBeGreaterThan(box.y);
  expect(moved.y + moved.height).toBeLessThan(box.y + box.height);
  expect((await surface.boundingBox())!.height).toBeCloseTo(box.height);
});

test("selects a tick directly and preserves the same answer through a moving scale and keyboard choice", async ({ page }) => {
  await page.setViewportSize({ width: 350, height: 800 });
  const frame = await openScene(page, compileSceneRecipe({
    v: 1, kind: "composed-scene", lang: "en", title: "Read a moving scale", prompt: "Select the seventh tick.",
    extent: 8,
    controls: [
      { type: "range", id: "shift", label: "Shift the lower scale", start: 0, min: 0, max: 2 },
      { type: "tick", id: "selected", label: "Choose a tick", scale: "lower" },
    ],
    marks: [
      { id: "upper", shape: "scale", color: "slate", scale: { kind: "linear", from: 0, to: 10, step: 1,
        start: [-5, 1, 0], end: [5, 1, 0], tick: .5 } },
      { id: "lower", shape: "scale", color: "teal", at: ["shift", 0, 0],
        scale: { kind: "linear", from: 0, to: 10, step: 1, start: [-5, 0, 0], end: [5, 0, 0], tick: .5, side: -1,
          labelSide: "opposite" } },
    ],
    measures: [{ id: "position", kind: "delta", axis: "x", anchors: [["upper", 0], ["lower", "selected"]] }],
    readings: [{ label: "Selected", value: "selected", precision: 0 }, { label: "Position", value: "position", precision: 0 }],
    goal: { when: "selected === 7", success: "You selected tick 7.", hint: "Look at the lower scale." },
    tests: [{ control: "selected", action: "option", option: 7, reading: 0, expect: 7 }],
  }));
  const choice = frame.getByRole("combobox", { name: "Choose a tick" });
  const selectedTick = frame.locator('[data-tick="lower:7"]');
  await expect(frame.locator("[data-tick]")).toHaveCount(11);
  await expect(frame.locator('[data-mark="upper"] .composition-scale-tick')).toHaveCount(2);
  const [start, tip] = (await selectedTick.locator(".composition-scale-tick").getAttribute("points"))!
    .split(" ").map(point => point.split(",").map(Number));
  const surface = frame.locator("#composition-plane");
  const box = (await surface.boundingBox())!;
  const view = await surface.evaluate(svg => {
    const { x, y, width, height } = (svg as SVGSVGElement).viewBox.baseVal;
    return { x, y, width, height };
  });
  await page.mouse.click(box.x + ((start[0] + tip[0]) / 2 - view.x) * box.width / view.width,
    box.y + ((start[1] + tip[1]) / 2 - view.y) * box.height / view.height);
  await expect(choice).toHaveValue("7");
  await expect(selectedTick).toHaveAttribute("data-selected", "");
  const before = await selectedTick.locator(".composition-scale-tick").getAttribute("points");
  await frame.getByRole("radiogroup", { name: "Shift the lower scale" }).getByRole("radio", { name: "2" }).click();
  await expect(selectedTick.locator(".composition-scale-tick")).not.toHaveAttribute("points", before!);
  await expect(choice).toHaveValue("7");
  await expect(frame.locator("#composition-reading-1")).toHaveText("9");
  await choice.press("ArrowRight");
  await expect(frame.locator('[data-tick="lower:8"]')).toHaveAttribute("data-selected", "");
  await choice.press("ArrowLeft");
  await frame.getByRole("button", { name: "Check" }).click();
  await expect(frame.locator("#composition-feedback")).toHaveText("You selected tick 7.");
  expect(await frame.locator("body").evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  const label = frame.locator(".composition-scale-label").first();
  const phoneFont = Number(await label.getAttribute("font-size"));
  await page.setViewportSize({ width: 900, height: 800 });
  await expect.poll(async () => Number(await label.getAttribute("font-size"))).toBeLessThan(phoneFont);
  await expect(choice).toHaveValue("7");
});

test("revolves, extrudes and sweeps a changing solid, with repeatable playback", async ({ page }) => {
  await page.route("**/activity-libs/three.js", route => route.abort());
  const frame = await openScene(page, compileSceneRecipe({
    v: 1, kind: "composed-scene", lang: "en", title: "Compare three solid operations", view: "3d", extent: 5,
    prompt: "Change the section depth, then inspect the end from the side.",
    controls: [{ type: "range", id: "level", label: "Depth", min: 1, max: 3, start: 1, step: .25 }],
    marks: [
      { id: "turn", shape: "lathe", at: [-3, 0, 0], points: [[0, -1, 0], [1, -1, 0], ["level / 2", 1, 0], [0, 1, 0]] },
      { id: "profile", shape: "extrude", points: [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [0, 0, 0], [-1, 1, 0]], depth: "level" },
      { id: "sweep", shape: "tube", at: [3, 0, 0], radius: .28, endRadius: .12, points: [[0, -1, 0], [1, 0, 0], [0, 1, "level / 2"]] },
    ],
    playback: { control: "level", seconds: 1 },
    readings: [{ label: "Depth", value: "level", precision: 2 }],
    goal: { when: "level >= 2.5", success: "The depth reaches the target.", hint: "Increase the depth." },
    tests: [{ control: "level", action: "max", reading: 0, expect: 3, passes: true }],
  }));
  const sweep = frame.locator("[data-mark=sweep] polygon").first();
  const before = await sweep.getAttribute("points");
  await frame.getByRole("button", { name: "Side" }).click();
  await expect(sweep).not.toHaveAttribute("points", before ?? "");
  await expect(frame.locator("[data-mark=turn] polygon").first()).toBeVisible();
  await expect(frame.locator("[data-mark=profile] polygon").first()).toBeVisible();
  const play = frame.locator("#composition-play");
  for (let i = 0; i < 2; i++) {
    await play.click();
    await expect(play).toHaveAttribute("aria-label", "Pause");
    await expect(play).toHaveAttribute("aria-label", "Play");
    await expect(frame.locator("#composition-reading-0")).toHaveText("3.00");
  }
  await frame.getByRole("button", { name: "Check" }).click();
  await expect(frame.locator("#composition-feedback")).toHaveText("The depth reaches the target.");
});

test("plays edited cue timing on demand and keeps audio available with reduced motion", async ({ page }) => {
  await page.addInitScript(() => {
    const observed = { pitches: [] as { hz: number; time: number }[] };
    Object.defineProperty(window, "observedCueAudio", { value: observed });
    const Audio = window.AudioContext;
    if (!Audio) return;
    const create = Audio.prototype.createOscillator;
    Audio.prototype.createOscillator = function () {
      const tone = create.call(this);
      const set = tone.frequency.setValueAtTime.bind(tone.frequency);
      tone.frequency.setValueAtTime = (hz, time) => {
        observed.pitches.push({ hz, time });
        return set(hz, time);
      };
      return tone;
    };
  });
  const scene = compileSceneRecipe({
    v: 1, kind: "composed-scene", lang: "en", title: "Listen to two events", prompt: "Delay the second cue and play the result.",
    controls: [
      { type: "range", id: "time", label: "Timeline", min: 0, max: 4, step: 1, start: 0 },
      { type: "choice", id: "second", label: "Second event", options: [{ label: "Early", value: 1 }, { label: "Later", value: 3 }] },
    ],
    playback: { control: "time", seconds: 1.6, cues: [{ at: 0, midi: 60 }, { at: "second", midi: 67 }] },
    marks: [{ id: "cursor", shape: "box", at: ["time - 2", 0, 0] },
      { id: "cue", shape: "sphere", at: ["second - 2", 1, 0] }],
    readings: [{ label: "Current beat", value: "time", precision: 0 }],
    tests: [{ control: "time", action: "max", reading: 0, expect: 4 }],
  });
  const frame = await openScene(page, scene);
  const pitches = () => frame.locator("body").evaluate(() =>
    (window as Window & { observedCueAudio?: { pitches: { hz: number; time: number }[] } }).observedCueAudio?.pitches ?? []);
  await frame.getByRole("radio", { name: "Later" }).click();
  await expect.poll(pitches).toHaveLength(0);
  await frame.getByRole("button", { name: "Play sequence" }).click();
  await expect.poll(pitches).toHaveLength(2);
  const events = await pitches();
  expect(events[1].time - events[0].time).toBeCloseTo(1.2, 1);
  expect(events.map(event => Math.round(event.hz))).toEqual([262, 392]);
  await expect(frame.locator("#composition-reading-0")).toHaveText("4");
  await expect(frame.getByRole("button", { name: "Play sequence" })).toBeVisible();
  await page.getByRole("button", { name: "Start over" }).click();
  // Start over mounts a clean frame, including its AudioContext observer.
  await expect.poll(pitches).toHaveLength(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await frame.getByRole("button", { name: "Play sound" }).click();
  await expect.poll(pitches).toHaveLength(2);
  expect((await pitches()).map(event => Math.round(event.hz))).toEqual([262, 392]);
  await expect(frame.getByRole("button", { name: "Play sound" })).toBeVisible();
  await expect(frame.locator("#composition-reading-0")).toHaveText("0");
});
