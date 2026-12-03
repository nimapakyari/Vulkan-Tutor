import { defaultSceneStepMs } from "../../../shared/contracts/sceneSpec.ts";

const timeout = 3500;
const state = root => root.evaluate(element => element.getSceneState?.());
const paint = locator => locator.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

export async function verifySceneTools(root, surface, spec, signal) {
  const { prediction, compare, layers, magnifier, crossSection, trials, moments, allocation, branches } = spec.interactions ?? {};
  const reset = () => root.locator("#scene-reset").click({ timeout });
  if (prediction) {
    const area = root.locator("[data-scene-prediction-overlay]");
    if (await area.locator('[data-prediction-line="result"]').count()) throw new Error("Keep the reference hidden until the learner has drawn a prediction.");
    const reveal = root.getByRole("button", { name: "Compare with result" });
    if (await reveal.isEnabled()) throw new Error("Enable the comparison after a sketch is recorded.");
    await root.getByRole("button", { name: "Draw prediction" }).click({ timeout });
    const box = await area.boundingBox({ timeout });
    if (!box || !box.width || !box.height) throw new Error("The learner needs a visible drawing area.");
    const mouse = root.page().mouse;
    await mouse.move(box.x + box.width * .32, box.y + box.height * .4);
    await mouse.down();
    try { await mouse.move(box.x + box.width * .65, box.y + box.height * .6, { steps: 4 }); }
    finally { await mouse.up(); }
    if (((await state(root)).prediction?.strokes[0]?.length ?? 0) < 2 || !await area.locator('[data-prediction-line="sketch"]').count()) {
      throw new Error("Drawing must record and display the learner's sketch.");
    }
    await reveal.click({ timeout });
    if (!(await state(root)).prediction?.revealed || !await area.locator('[data-prediction-line="result"]').count()) {
      throw new Error("The comparison must show the authored path alongside the saved prediction.");
    }
    await reset();
    await root.getByRole("button", { name: "Draw prediction" }).click({ timeout });
    await area.press("Enter", { timeout });
    await area.press("ArrowRight", { timeout });
    await area.press("Enter", { timeout });
    if (!(await state(root)).prediction?.strokes.length) throw new Error("Keep the prediction reachable with the keyboard.");
    await reset();
  }
  if (compare) {
    const control = root.locator("#scene-compare");
    const clip = root.locator('[data-scene-compare-clip="before"]').first();
    await control.press("Home", { timeout });
    await paint(surface);
    const start = await clip.getAttribute("width");
    await control.press("End", { timeout });
    await paint(surface);
    const end = await clip.getAttribute("width");
    if (start === end || (await state(root)).compare !== 100 || !await root.locator('[data-scene-compare-clip="after"]').count()) {
      throw new Error("Moving the boundary must change the visible portions of the two views.");
    }
    await reset();
  }
  if (layers) {
    const control = id => root.locator(`#scene-layer-${id}`);
    for (const { id } of layers) await control(id).setChecked(true, { timeout });
    await paint(surface);
    const baseline = await surface.innerHTML();
    for (const { id } of layers) {
      signal.throwIfAborted();
      await control(id).uncheck({ timeout });
      await paint(surface);
      if ((await state(root)).layers?.[id] !== false || await surface.innerHTML() === baseline) {
        throw new Error(`Toggling layer ${id} must visibly change its part of the drawing.`);
      }
      await control(id).check({ timeout });
    }
    await reset();
  }
  if (magnifier) {
    await root.locator("#scene-magnifier").click({ timeout });
    const lens = root.locator("[data-scene-magnifier]");
    await lens.waitFor({ state: "attached", timeout });
    const before = await lens.innerHTML();
    await root.locator("#scene-viewport").press("ArrowRight", { timeout });
    if (before === await lens.innerHTML()) throw new Error("The magnifier must move with the keyboard and enlarge a different area.");
    await reset();
  }
  if (crossSection) {
    const control = root.locator(`#scene-parameter-${crossSection.parameter}`);
    const read = () => surface.evaluate(canvas => canvas.getSceneSection?.());
    await control.press("Home", { timeout });
    await paint(surface);
    const first = await read();
    await control.press("End", { timeout });
    await paint(surface);
    const last = await read();
    if (!first?.meshes || !last?.meshes || first.coordinate === last.coordinate) {
      throw new Error("Moving the plane must update the clipping of the selected 3D meshes.");
    }
    await reset();
  }
  if (trials) {
    const run = root.locator("#scene-run-trial");
    await run.click({ timeout });
    const first = await state(root);
    await run.click({ timeout });
    const second = await state(root);
    const rows = await root.locator("[data-scene-trial-value]").evaluateAll(items => items.map(item => Number(item.dataset.sceneTrialValue)));
    if (first.trials?.length !== 1 || second.trials?.length !== 2 || JSON.stringify(rows) !== JSON.stringify(second.trials) ||
        (trials.sample && second.values[trials.sample] !== first.values[trials.sample] + 1)) {
      throw new Error("Each trial must retain its real numeric result, and a sample input must advance between runs.");
    }
    await reset();
  }
  if (moments) {
    const mark = root.locator("#scene-mark-moment");
    const play = root.locator("#scene-play");
    await play.waitFor({ state: "visible", timeout });
    const firstHold = spec.timeline[0].durationMs ?? defaultSceneStepMs;
    await root.evaluate((element, markDelay) => new Promise(resolve => {
      const play = element.querySelector("#scene-play");
      play.click();
      setTimeout(() => {
        element.querySelector("#scene-mark-moment").click();
        play.click();
        resolve();
      }, markDelay);
    }), Math.min(120, Math.floor(firstHold / 3)));
    const saved = (await state(root)).moments?.[0];
    const bookmark = root.locator("#scene-moment-1");
    if (saved?.step !== 0 || saved.offset <= 0 || saved.offset > firstHold || !await bookmark.isVisible()) {
      throw new Error("Marking during playback must keep a timestamp within the visible step.");
    }
    await root.locator("#scene-back").click({ timeout });
    await bookmark.press("Enter", { timeout });
    if ((await state(root)).step !== saved.step || await play.getAttribute("aria-label") !== "Resume demonstration") {
      throw new Error("Selecting a marked moment must return to its step and be ready to resume from that point.");
    }
    await mark.click({ timeout });
    if ((await state(root)).moments?.length !== 1) {
      throw new Error("Marking the restored position must retain the original timestamp within the step.");
    }
    await reset();
  }
  if (allocation) {
    const input = root.locator(`#scene-parameter-${allocation.parameter}`);
    const values = () => root.locator("[data-scene-allocation-value]").evaluateAll(items => items.map(item => Number(item.dataset.sceneAllocationValue)));
    await input.press("Home", { timeout });
    const first = await values();
    await input.press("End", { timeout });
    const second = await values();
    const fixed = shares => shares.length === 2 && shares.every(Number.isFinite) && Math.abs(shares[0] + shares[1] - allocation.total) < 1e-8;
    if (!fixed(first) || !fixed(second) || first[0] === second[0]) throw new Error("Redistributing shares must preserve the declared total.");
    await reset();
  }
  if (branches) {
    const input = root.locator(`#scene-parameter-${branches.parameter}`);
    const pin = root.locator("#scene-pin-branch");
    const read = () => root.locator(".vk-scene-branches tbody tr").evaluateAll(rows => rows.map(row =>
      Array.from(row.querySelectorAll("td"), cell => cell.dataset.sceneBranchValue)));
    const initial = await read();
    let alternative;
    for (const key of ["Home", "End", "ArrowLeft"]) {
      await input.press(key, { timeout });
      alternative = await read();
      if (alternative.slice(1).some(([pinned, current]) => pinned && current && pinned !== current)) break;
    }
    if (initial.length !== branches.outcomes.length + 1 || initial.some(([pinned, current]) => !pinned || pinned !== current) ||
        !alternative?.slice(1).some(([pinned, current]) => pinned && current && pinned !== current) ||
        alternative.some(([pinned], index) => pinned !== initial[index][0])) {
      throw new Error("Keep the reference decision fixed and show a different model outcome for at least one alternative.");
    }
    await pin.click({ timeout });
    const equal = await read();
    if (equal.some(([pinned, current], index) => pinned !== current || current !== alternative[index][1])) {
      throw new Error("Pinning a reference must put both paths at the same decision and outcome.");
    }
    await reset();
  }
  for (const { id, parameter } of spec.nodes.filter(node => node.kind === "unfold-box")) {
    const control = root.locator(`#scene-parameter-${parameter}`);
    const read = () => surface.evaluate((canvas, id) => canvas.getSceneUnfoldGeometry?.(id), id);
    await control.press("Home", { timeout });
    await paint(surface);
    const folded = await read();
    await control.press("End", { timeout });
    await paint(surface);
    const open = await read();
    if (!folded || !open || folded.length !== 6 || open.length !== 6 || !(thickness(folded) > 1e-5) || !(thickness(open) <= 1e-5)) {
      throw new Error("The unfolding slider must move all six faces from a box into one plane.");
    }
    await reset();
  }
}

function thickness(faces) {
  const [origin, a, b] = faces[0];
  const [ax, ay, az] = a.map((value, dimension) => value - origin[dimension]);
  const [bx, by, bz] = b.map((value, dimension) => value - origin[dimension]);
  const normal = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  const size = Math.hypot(...normal);
  if (!size) return NaN;
  return Math.max(...faces.flat().map(point => Math.abs(point.reduce((sum, value, dimension) => sum +
    (value - origin[dimension]) * normal[dimension], 0)) / size));
}
