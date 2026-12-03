import { sceneConnectionKey } from "../../../shared/contracts/sceneSpec.ts";
import { createSceneState } from "../../../shared/practice/scene/state.ts";
import { sceneCanOrbit } from "../../../shared/practice/scene/layout.ts";
import { verifyHistogram } from "./verifyHistogram.mjs";
import { verifySceneTools } from "./verifySceneTools.mjs";

const timeout = 3500;

async function sceneState(root) {
  return root.evaluate(element => element.getSceneState?.());
}

async function availableOptions(select) {
  if (!await select.isVisible() || !await select.isEnabled({ timeout })) return [];
  return select.evaluate(element => [...element.options].filter(option => option.value &&
    !option.matches(":disabled") && !option.closest("[hidden]") && getComputedStyle(option).display !== "none").map(option => option.value));
}

async function verifyPartPicker(root, expected) {
  const picker = root.locator("#scene-part");
  const options = await availableOptions(picker);
  if (expected && !options.includes(expected)) throw new Error(`Make the part ${expected} available in the scene's selector.`);
  if (!options.length) return false;
  const current = (await sceneState(root)).selected;
  const next = expected ?? options.find(value => value !== current) ?? options[0];
  await picker.selectOption(next, { timeout });
  if ((await sceneState(root)).selected !== next) throw new Error("Selecting an available part must update the scene.");
  return true;
}

async function verifyChartInspection(root) {
  for (const panel of await root.locator("[data-chart-inspector]").all()) {
    const select = panel.locator("select");
    const id = await panel.getAttribute("data-chart-inspector");
    const points = root.locator(`[data-scene-data-chart="${id}"] [data-chart-point]`);
    const plotted = new Set(await points.evaluateAll(elements => elements.map(element => element.dataset.chartPoint)));
    const options = (await availableOptions(select)).filter(value => plotted.has(value));
    if (!options.length) continue;
    const current = await select.inputValue({ timeout });
    const next = options.find(value => value !== current) ?? options[0];
    await select.selectOption(next, { timeout });
    const selection = points.and(root.locator(`[data-chart-point="${next}"][data-chart-current]`));
    const reading = panel.getByRole("status");
    if (await panel.getAttribute("data-chart-selection") !== next || !await selection.count() ||
        !await reading.isVisible() || !(await reading.innerText({ timeout })).trim()) {
      throw new Error("Choosing a chart point must reveal its plotted readings.");
    }
    return true;
  }
  return false;
}

function svgLayoutIssue(element, medium) {
  const stage = element.parentElement.getBoundingClientRect();
  const matrix = element.getScreenCTM();
  if (medium !== "photo" && matrix && element.viewBox.baseVal.width * matrix.a < stage.width * .58) {
    return "The drawing uses less than 58% of its available width. Recompose the visual across the stage instead of using a narrow poster.";
  }
  if (medium === "photo") {
    const photo = element.querySelector("image")?.getBoundingClientRect();
    if (!photo || photo.width < 160 || photo.height < 130) return "Make the sourced photo the main, readable visual in the scene.";
    const pins = [...element.querySelectorAll("g[data-node]:not(:has(image))")];
    if (!pins.length || pins.some(pin => {
      const box = pin.getBoundingClientRect();
      const x = box.left + box.width / 2, y = box.top + box.height / 2;
      return x < photo.left || x > photo.right || y < photo.top || y > photo.bottom ||
        document.elementFromPoint(x, y)?.closest("[data-node]") !== pin;
    })) return "Each photo marker needs to be visible and directly selectable on the photograph.";
  }
  const labels = [];
  const inside = (box, dx = 0, dy = 0) => box.left + dx >= stage.left - 2 && box.right + dx <= stage.right + 2 &&
    box.top + dy >= stage.top - 2 && box.bottom + dy <= stage.bottom + 2;
  const overlaps = (a, b, dx = 0, dy = 0) => {
    const x = Math.min(a.right + dx, b.right) - Math.max(a.left + dx, b.left);
    const y = Math.min(a.bottom + dy, b.bottom) - Math.max(a.top + dy, b.top);
    return x > 2 && y > 2 && x * y > Math.min(a.width * a.height, b.width * b.height) * .18;
  };
  function offer(entry, options, obstacles = []) {
    if (!entry.id || !matrix?.a || !matrix.d) return [];
    return options.filter(([dx, dy]) => inside(entry.box, dx, dy) && !obstacles.some(({ box }) => overlaps(entry.box, box, dx, dy)))
      .sort(([ax, ay], [bx, by]) => Math.hypot(ax, ay) - Math.hypot(bx, by))
      .map(([dx, dy]) => ({ id: entry.id, x: dx / matrix.a, y: -dy / matrix.d }));
  }
  for (const node of element.querySelectorAll("text")) {
    if (!node.textContent.trim() || getComputedStyle(node).visibility === "hidden" || node.getAttribute("opacity") === "0") continue;
    const box = node.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    const text = node.textContent.slice(0, 60);
    const current = { box, text, id: node.dataset.sceneText };
    if (box.height < 9) return `The label “${text}” is too small to read at this viewport.`;
    if (!inside(box)) {
      const dx = Math.max(0, stage.left + 3 - box.left) + Math.min(0, stage.right - 3 - box.right);
      const dy = Math.max(0, stage.top + 3 - box.top) + Math.min(0, stage.bottom - 3 - box.bottom);
      return { issue: `The label “${text}” is clipped by the stage.`, shifts: offer(current, [[dx, dy]], labels) };
    }
    for (const prior of labels) {
      if (overlaps(box, prior.box)) {
        const shifts = [[current, prior], [prior, current]].sort(([a], [b]) => b.text.length - a.text.length)
          .flatMap(([entry, other]) => offer(entry, [
            [0, other.box.top - entry.box.bottom - 3], [0, other.box.bottom - entry.box.top + 3],
            [other.box.left - entry.box.right - 3, 0], [other.box.right - entry.box.left + 3, 0],
          ], [...labels.filter(label => label !== entry), ...(entry === prior ? [current] : [])]));
        return { issue: `Separate the overlapping labels “${prior.text}” and “${text}”. Put explanatory text in the inspector.`, shifts };
      }
    }
    labels.push(current);
  }
  return "";
}

async function picture(surface, svg) {
  if (!svg) {
    await surface.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    return surface.screenshot({ timeout });
  }
  return surface.evaluate(async element => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const copy = element.cloneNode(true);
    copy.querySelectorAll("text,title,desc").forEach(node => node.remove());
    return copy.innerHTML;
  });
}

async function verifyRuler(root, surface, spec, renderer, signal) {
  if (spec.presentation.mode === "3d" && renderer !== "webgl") {
    throw new Error("Measuring between 3D surfaces requires the native WebGL view.");
  }
  const tool = root.getByRole("button", { name: "Measure distance" });
  if (!await tool.count() || !await tool.isEnabled({ timeout })) throw new Error("Show an available measurement tool for the scene.");
  await tool.click({ timeout });
  await surface.scrollIntoViewIfNeeded({ timeout });
  const box = await surface.boundingBox({ timeout });
  const bounds = await surface.evaluate(element => {
    if (element instanceof HTMLCanvasElement) return element.getSceneFraming?.();
    const matrix = element.getScreenCTM();
    if (!matrix) return null;
    const { x, y, width, height } = element.viewBox.baseVal;
    const start = new DOMPoint(x, y).matrixTransform(matrix);
    const end = new DOMPoint(x + width, y + height).matrixTransform(matrix);
    const rect = element.getBoundingClientRect();
    return { left: (start.x - rect.left) / rect.width, right: (end.x - rect.left) / rect.width,
      top: (start.y - rect.top) / rect.height, bottom: (end.y - rect.top) / rect.height };
  });
  if (!box || !bounds) throw new Error("Keep the measurable subject visible within the scene.");
  const clamp = value => Math.max(.02, Math.min(.98, value));
  const mouse = root.page().mouse;
  const successful = [];
  const columns = [.5, .68, .32, .83, .17];
  const rows = [.5, .33, .67, .18, .82];
  let points = [];
  candidate: for (const row of rows) {
    for (const column of columns) {
      signal.throwIfAborted();
      const x = clamp(bounds.left + (bounds.right - bounds.left) * column);
      const y = clamp(bounds.top + (bounds.bottom - bounds.top) * row);
      await mouse.click(box.x + x * box.width, box.y + y * box.height);
      points = (await sceneState(root)).ruler;
      if (points?.length === 1) successful[0] = [x, y];
      if (points?.length === 2) { successful[1] = [x, y]; break candidate; }
    }
  }
  if (points?.length !== 2) throw new Error("Make two distinct points directly reachable with the scene ruler.");
  const [a, b] = points;
  const { scale = 1, unit, calibration } = spec.interactions.ruler;
  const distance = Math.hypot(...a.map((value, index) => value - b[index]));
  const expected = distance * scale;
  const readout = root.locator("#scene-ruler-reading");
  const value = Number(await readout.getAttribute("data-scene-ruler-value"));
  if (!await readout.isVisible() || !(value > 0) || Math.abs(value - expected) > 1e-8 * Math.max(1, expected) ||
      !(await readout.innerText()).includes(unit ?? "scene units")) {
    throw new Error("Show the measured distance from the two chosen points with the declared scale and unit.");
  }
  const overlay = root.locator("[data-scene-ruler-line]");
  await overlay.waitFor({ state: "attached", timeout });
  if (!await overlay.evaluate(line => {
    const length = Math.hypot(line.x1.baseVal.value - line.x2.baseVal.value, line.y1.baseVal.value - line.y2.baseVal.value);
    return length > 0 && getComputedStyle(line).stroke !== "none" && getComputedStyle(line).visibility !== "hidden";
  })) throw new Error("Draw the measured segment between the two selected points.");
  if (calibration !== undefined) {
    await root.locator("#scene-calibrate-ruler").click({ timeout });
    const calibrated = await sceneState(root);
    if (calibrated.ruler?.length || !Number.isFinite(calibrated.rulerScale) ||
        Math.abs(calibrated.rulerScale - calibration / distance) > 1e-8 * Math.max(1, calibration / distance)) {
      throw new Error("Calibrate must update the scale from the selected reference and clear the measurement.");
    }
    await surface.scrollIntoViewIfNeeded({ timeout });
    const currentBox = await surface.boundingBox({ timeout });
    if (!currentBox) throw new Error("Keep the calibrated scene visible.");
    for (const [x, y] of successful) await mouse.click(currentBox.x + x * currentBox.width, currentBox.y + y * currentBox.height);
    const raw = await readout.getAttribute("data-scene-ruler-value");
    const reading = Number(raw);
    if (raw === null || !Number.isFinite(reading) || Math.abs(reading - calibration) > Math.max(1e-6, calibration * .03)) {
      throw new Error("A new measurement must use the calibrated scale.");
    }
  }
  await root.locator("#scene-viewport").press("Escape", { timeout });
  await root.locator("#scene-reset").click({ timeout });
}

async function verifyChartBrush(root, spec, chart, initial, signal) {
  const { id, xDomain: [xmin, xmax] } = chart;
  const panel = root.locator(`[data-scene-chart-range="${id}"]`);
  if (!await panel.isVisible()) throw new Error(`Show visible range controls for ${id}.`);
  const start = panel.getByRole("combobox", { name: "Range start" });
  const end = panel.getByRole("combobox", { name: "Range end" });
  if (!await start.count() || !await end.count() || !await start.isEnabled({ timeout }) || !await end.isEnabled({ timeout })) {
    throw new Error("Provide keyboard-accessible selectors for both ends of the chart range.");
  }
  const summary = panel.locator("[data-scene-range-summary]");
  const initialText = await summary.innerText({ timeout });
  const highlight = root.locator(`[data-scene-brush-range="${id}"]`);
  const highlightBounds = () => highlight.evaluate(async node => {
    const svg = node.ownerSVGElement;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const current = svg?.querySelector(`[data-scene-brush-range="${node.dataset.sceneBrushRange}"]`);
    return current && `${current.getAttribute("x")},${current.getAttribute("width")}`;
  });
  const startingHighlight = await highlightBounds();
  if (!startingHighlight) throw new Error("Highlight the selected range within the chart.");
  const plot = root.locator(`[data-scene-data-chart="${id}"] > rect:first-child`);
  await plot.scrollIntoViewIfNeeded({ timeout });
  const box = await plot.boundingBox({ timeout });
  if (!box || box.width < 18 || box.height < 12) throw new Error("Make the chart plot wide enough to select a meaningful range.");
  const model = createSceneState(spec, initial);
  const baseline = JSON.stringify(model.chartStats(id));
  const available = await start.locator("option").evaluateAll(options => options.map(option => Number(option.value)));
  const data = [...new Set(chart.series.flatMap(series => series.visible !== undefined && !model.evaluate(series.visible) ? [] :
    series.points.filter(([, value]) => Number.isFinite(model.evaluate(value))).map(([x]) => x)))].sort((a, b) => a - b);
  if (data.length < 2) throw new Error("Give the learner at least two visible sample positions to compare the range statistics.");
  const first = data[0], last = data.at(-1), middle = data[Math.floor((data.length - 1) / 2)];
  const ranges = [[first, middle], [middle, last], [first, last], [first, first], [last, last]];
  const pixel = value => box.x + Math.max(1, Math.min(box.width - 1, (value - xmin) / (xmax - xmin) * box.width));
  const mouse = root.page().mouse;
  let chosen;
  for (const [from, to] of ranges) {
    signal.throwIfAborted();
    model.dispatch({ type: "chart-range", chart: id, from, to });
    const stats = model.chartStats(id);
    if (!stats.some(series => series.count) || JSON.stringify(stats) === baseline) continue;
    let x1 = pixel(from), x2 = pixel(to);
    if (x2 - x1 < 5) {
      const prior = available.findLast(value => value < from);
      const next = available.find(value => value > to);
      if (prior !== undefined) x1 = pixel(from - (from - prior) / 3);
      if (next !== undefined) x2 = pixel(to + (next - to) / 3);
    }
    if (x2 - x1 < 5) continue;
    const y = box.y + box.height / 2;
    await mouse.move(x1, y);
    await mouse.down();
    try { await mouse.move(x2, y, { steps: 4 }); }
    finally { await mouse.up(); }
    const actual = (await sceneState(root)).chartRanges?.[id];
    if (actual?.[0] !== from || actual[1] !== to) continue;
    const selected = await summary.innerText({ timeout });
    if (selected === initialText || !stats.some(({ count }) => count && selected.includes(`${count} ${count === 1 ? "value" : "values"}`))) continue;
    const updatedHighlight = await highlightBounds();
    if (!updatedHighlight || updatedHighlight === startingHighlight) continue;
    chosen = { from, to, selected };
    break;
  }
  if (!chosen) throw new Error("Dragging across the chart must select a data interval and update the displayed statistics.");
  await root.locator("#scene-reset").click({ timeout });
  await start.selectOption(String(chosen.from), { timeout });
  await end.selectOption(String(chosen.to), { timeout });
  if (await summary.innerText({ timeout }) !== chosen.selected) {
    throw new Error("The range selectors must reveal the same statistics as dragging the plot.");
  }
  await root.locator("#scene-reset").click({ timeout });
}

export async function verifySceneArtifact(frame, { spec, experience, medium, reviewLayout, affordances }, signal) {
  signal.throwIfAborted();
  const root = frame.locator("#vulkan-scene-root");
  await frame.locator("#vulkan-scene-root:is([data-scene-ready]:not([data-scene-ready=false]),[data-scene-error])").waitFor({ timeout });
  const failure = await root.getAttribute("data-scene-error");
  if (failure) throw new Error(failure);
  const missing = await root.getAttribute("data-scene-missing-assets");
  if (missing) throw new Error("The scene could not load its assets: " + missing);
  const renderer = await root.getAttribute("data-renderer");
  if (spec.presentation.mode === "3d") {
    const orbitEnabled = await root.locator("#scene-viewport").getAttribute("data-camera");
    if (Boolean(orbitEnabled) !== sceneCanOrbit(spec)) throw new Error("Camera controls must match the intended interaction.");
    if (renderer === "webgl") await root.locator("canvas").first().waitFor({ state: "visible", timeout });
    else if (!["svg", "projection"].includes(renderer) || spec.presentation.fallback !== "projection") {
      throw new Error("The requested native 3D view could not be verified.");
    }
  } else if (renderer !== "svg") throw new Error("The requested SVG view could not be verified.");
  if (renderer !== "webgl") await root.locator(".vk-scene-stage svg").first().waitFor({ state: "visible", timeout });
  const svgRenderer = renderer !== "webgl";
  const surface = root.locator(svgRenderer ? "#scene-viewport svg" : "#scene-viewport canvas").first();
  const companions = await root.locator("[data-companion-plot] svg:visible").all();
  const measurements = root.locator("[data-scene-measurement]");
  const charts = spec.nodes.filter(node => node.kind === "data-chart");
  const histograms = charts.filter(chart => chart.histogram);
  const ordinaryMarks = charts.filter(chart => !chart.histogram).map(({ id }) =>
    `[data-scene-data-chart="${id}"] [data-chart-series] :is(circle,rect,polyline)`).join(",");
  if (ordinaryMarks && !await root.locator(ordinaryMarks).count()) {
    throw new Error("Put data marks inside the chart's displayed domains.");
  }
  if (affordances?.companionPlot && companions.length === 0) throw new Error("Show the companion plot beside the 3D model.");
  if (affordances?.measurements && !await measurements.count()) throw new Error("Show the numeric measurements in the scene.");
  if (reviewLayout && svgRenderer) {
    const issue = await surface.evaluate(svgLayoutIssue, medium);
    if (issue) throw typeof issue === "string" ? new Error(issue) : Object.assign(new Error(issue.issue), { labelShifts: issue.shifts });
  }
  if (reviewLayout && !svgRenderer) {
    const outline = await surface.evaluate(element => element.getSceneFraming?.());
    const visibleSpan = (start, end) => Math.min(1, end) - Math.max(0, start);
    if (!Number.isFinite(outline?.left) || visibleSpan(outline.left, outline.right) <= 0 || visibleSpan(outline.top, outline.bottom) <= 0 ||
        Math.max(visibleSpan(outline.left, outline.right), visibleSpan(outline.top, outline.bottom)) < .29) {
      throw Object.assign(new Error("Make the main 3D subject readable in the frame. Use a presentation.view preset to fit the visible objects automatically."),
        { sceneFraming: true });
    }
  }
  if (reviewLayout) {
    for (const plot of companions) {
      const issue = await plot.evaluate(svgLayoutIssue, "chart");
      if (issue) throw new Error(typeof issue === "string" ? issue : issue.issue);
    }
  }
  if (await frame.locator("body").evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2)) {
    throw new Error("The scene scrolls sideways.");
  }
  const initial = await sceneState(root);
  if (!initial) throw new Error("The scene runtime did not expose a readable state.");
  const brushes = charts.filter(chart => chart.brush);
  if (affordances?.ruler && !spec.interactions?.ruler) throw new Error("Provide the requested two-point ruler.");
  if (affordances?.chartRange && !brushes.length) throw new Error("Provide the requested chart range selector.");
  if (affordances?.histogram && !histograms.length) throw new Error("Provide the requested histogram with inspectable intervals.");
  if (affordances?.histogramSummary && !histograms.some(chart => chart.histogram.summary)) {
    throw new Error("Show the requested summary statistics beside the histogram.");
  }
  if (spec.interactions?.ruler) await verifyRuler(root, surface, spec, renderer, signal);
  await verifySceneTools(root, surface, spec, signal);
  for (const chart of brushes) await verifyChartBrush(root, spec, chart, initial, signal);
  const histogramInputs = new Set();
  for (const histogram of histograms) {
    const parameter = await verifyHistogram(root, spec, histogram, signal);
    if (parameter) histogramInputs.add(parameter);
  }
  if (affordances?.histogramWidth && !histogramInputs.size) throw new Error("Provide the requested control that changes the histogram's bins.");
  const verifyLink = ["demonstrate", "manipulate", "exercise"].includes(experience);
  const readPlots = () => Promise.all(companions.map(plot => picture(plot, true))).then(parts => parts.join("\n"));
  const initialPlots = verifyLink && affordances?.companionPlot ? await readPlots() : undefined;
  const initialReadings = verifyLink && affordances?.measurements ? await measurements.allTextContents() : undefined;
  let plotChanged = false, readingChanged = false;
  let observedBounds, modelClipped = false;
  async function observeLinkedViews() {
    if (initialPlots !== undefined && !plotChanged) plotChanged = (await readPlots()) !== initialPlots;
    if (initialReadings && !readingChanged) {
      const current = await measurements.allTextContents();
      readingChanged = current.some((value, index) => value !== initialReadings[index]);
    }
    if (reviewLayout && !svgRenderer && companions.length) {
      const framing = await surface.evaluate(async element => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return element.getSceneFraming?.();
      });
      if (!framing?.bounds) return;
      const { min, max } = framing.bounds;
      observedBounds = observedBounds ? {
        min: min.map((value, index) => Math.min(value, observedBounds.min[index])),
        max: max.map((value, index) => Math.max(value, observedBounds.max[index])),
      } : framing.bounds;
      modelClipped ||= !Number.isFinite(framing.left) || framing.left < -.035 || framing.right > 1.035 ||
        framing.top < -.035 || framing.bottom > 1.035;
    }
  }

  if (experience === "demonstrate") {
    const stepCount = reviewLayout ? spec.timeline.length : 1;
    const record = reviewLayout || svgRenderer;
    let beforePlots = record && companions.length ? await readPlots() : undefined;
    let before = record ? await picture(surface, svgRenderer) : undefined;
    let current = initial, previous = initial;
    for (let index = 0; index < stepCount; index++) {
      signal.throwIfAborted();
      previous = current;
      await root.locator("#scene-next").click({ timeout });
      current = await sceneState(root);
      const { step: previousStep, ...previousState } = previous;
      const { step, ...state } = current;
      if (step !== previousStep + 1 || JSON.stringify(state) === JSON.stringify(previousState)) {
        throw new Error(`Step ${index + 1} must change the scene state.`);
      }
      if (record) {
        const after = await picture(surface, svgRenderer);
        const afterPlots = beforePlots === undefined ? undefined : await readPlots();
        if ((svgRenderer ? after === before : after.equals(before)) && afterPlots === beforePlots) {
          throw new Error(`Step ${index + 1} must change the geometry, plotted evidence or another visible part of the exhibit.`);
        }
        before = after;
        beforePlots = afterPlots;
      }
      await observeLinkedViews();
    }
    const reset = root.locator("#scene-reset");
    if (spec.timeline.length > 1) {
      await root.locator("#scene-back").click({ timeout });
      if (JSON.stringify(await sceneState(root)) !== JSON.stringify(previous)) throw new Error("Back must restore the previous scene.");
    }
    if (spec.timeline.length === 1 || stepCount > 1) await reset.click({ timeout });
    if (JSON.stringify(await sceneState(root)) !== JSON.stringify(initial)) throw new Error("Reset must restore the starting scene.");
  } else if (experience === "manipulate" || experience === "exercise") {
    const verifyGoal = async (initialCheck = false) => {
      if (experience !== "exercise") return;
      const state = createSceneState(spec, await sceneState(root));
      const met = state.goalMet();
      if (initialCheck && met) throw new Error("Start the exercise with an unmet goal.");
      await root.locator("#scene-check").press("Space", { timeout });
      const result = root.locator("#scene-goal-result");
      await result.waitFor({ timeout });
      if ((await result.innerText()).trim() !== (met ? spec.goal.success : spec.goal.hint)) {
        throw new Error("The exercise should give feedback that matches its current state.");
      }
    };
    const verifyInput = async (control, id, required = false) => {
      const before = required || reviewLayout || svgRenderer ? await picture(surface, svgRenderer) : undefined;
      const beforePlots = histogramInputs.has(id) && companions.length ? await readPlots() : undefined;
      const previous = (await sceneState(root)).values[id];
      const current = Number(await control.inputValue({ timeout }));
      const min = Number(await control.getAttribute("min"));
      const max = Number(await control.getAttribute("max"));
      const next = current === max ? min : max;
      if (await control.getAttribute("type") === "range") {
        await control.press(next === min ? "Home" : "End", { timeout });
      } else {
        await control.fill(String(next), { timeout });
        await control.press("Tab", { timeout });
      }
      if (!Number.isFinite(next) || (await sceneState(root)).values[id] === previous) {
        throw new Error(`The scene parameter ${id} did not respond to input.`);
      }
      if (before !== undefined) {
        const after = await picture(surface, svgRenderer);
        const sameSurface = svgRenderer ? after === before : after.equals(before);
        if (sameSurface && (beforePlots === undefined || await readPlots() === beforePlots)) {
          throw new Error(`The control must change the plotted data, geometry or other visible parts of the scene when ${id} changes.`);
        }
      }
      await observeLinkedViews();
    };
    const dragNode = spec.nodes.find(node => node.drag);
    const verifyDrag = async ({ id, drag }) => {
      await surface.scrollIntoViewIfNeeded({ timeout });
      const before = await picture(surface, svgRenderer);
      let gestures;
      if (svgRenderer) {
        const candidates = await root.locator(`[data-node="${id}"][data-drag]`).all();
        const handles = (await Promise.all(candidates.map(handle => handle.boundingBox({ timeout })))).filter(Boolean)
          .sort((a, b) => b.width * b.height - a.width * a.height).slice(0, 4);
        gestures = drag.axis === "z" ? [] : handles.map(box => ({ x: box.x + box.width / 2, y: box.y + box.height / 2,
          dx: Number(drag.axis === "x"), dy: -Number(drag.axis === "y") }));
      } else {
        const move = await surface.evaluate((canvas, id) => canvas.getSceneDragGesture?.(id), id);
        const box = await surface.boundingBox({ timeout });
        gestures = move && box ? [{ ...move, x: box.x + move.x * box.width, y: box.y + move.y * box.height }] : [];
      }
      if (!gestures.length) throw new Error(`Keep the draggable object ${id} reachable and its ${drag.axis}-axis visible from the starting view.`);
      const viewport = await surface.boundingBox({ timeout });
      const travel = viewport ? Math.max(40, Math.min(viewport.width, viewport.height) * .3) : 40;
      const previous = (await sceneState(root)).values[drag.parameter];
      const mouse = root.page().mouse;
      let changed = false;
      for (const { x, y, dx, dy } of gestures) {
        for (const distance of [travel, -travel]) {
          await mouse.move(x, y);
          await mouse.down();
          try { await mouse.move(x + dx * distance, y + dy * distance, { steps: 4 }); }
          finally { await mouse.up(); }
          if ((await sceneState(root)).values[drag.parameter] === previous) continue;
          changed = true;
          const after = await picture(surface, svgRenderer);
          if (svgRenderer ? after === before : after.equals(before)) continue;
          await observeLinkedViews();
          return;
        }
      }
      throw new Error(changed ? `Dragging ${id} changed ${drag.parameter} but had no visible effect. Bind the rendered model to that parameter.` :
        `Dragging ${id} along ${drag.axis} did not change ${drag.parameter}. Give it a reachable handle and a usable range from its starting value.`);
    };
    await verifyGoal(true);
    if (affordances?.drag && dragNode) {
      await verifyDrag(dragNode);
      await root.locator("#scene-reset").click({ timeout });
    }
    const control = root.locator('input[id^="scene-parameter-"]:not(#scene-drag-adjustments input)').first();
    if (affordances?.inputs?.length) {
      for (const [index, id] of affordances.inputs.entries()) {
        signal.throwIfAborted();
        if (index) await root.locator("#scene-reset").click({ timeout });
        const input = root.locator(`#scene-parameter-${id}`);
        const adjust = root.locator('#scene-alternate-adjust[aria-expanded="false"]');
        if (await input.count() && !await input.isVisible() && await adjust.count()) await adjust.click({ timeout });
        await verifyInput(input, id, true);
      }
    } else if (await control.count()) {
      await verifyInput(control, (await control.getAttribute("id")).replace("scene-parameter-", ""));
    } else if (spec.allowedConnections?.length) {
      const initialKeys = new Set(initial.connections.map(sceneConnectionKey));
      const edge = spec.allowedConnections.find(connection => !initialKeys.has(sceneConnectionKey(connection)));
      if (!edge) throw new Error("Provide an available connection for the viewer.");
      const terminals = root.locator("#scene-terminals:not([open]) > summary");
      if (await terminals.count()) await terminals.click({ timeout });
      const select = ({ node, anchor }) => root.locator("#scene-anchor-" + node + "-" + anchor).click({ timeout });
      await select(edge.from);
      await select(edge.to);
      if ((await sceneState(root)).connections.length <= initial.connections.length) {
        throw new Error("Connecting the two parts did not change the scene.");
      }
    } else if (spec.controls.some(control => control.kind === "formula")) {
      const graph = spec.controls.find(control => control.kind === "formula").graph;
      const entry = root.locator("#scene-formula-" + graph);
      const expression = await entry.inputValue({ timeout });
      await entry.fill("(" + expression + ")+1", { timeout });
      await entry.press("Tab", { timeout });
      if (JSON.stringify((await sceneState(root)).formulas) === JSON.stringify(initial.formulas)) {
        throw new Error("The formula did not respond to input.");
      }
    } else if (spec.nodes.some(node => node.kind === "graph" && node.cursor?.draggable)) {
      const { cursor } = spec.nodes.find(node => node.kind === "graph" && node.cursor?.draggable);
      const alternate = root.locator('#scene-alternate-adjust[aria-expanded="false"]');
      if (await alternate.count()) await alternate.click({ timeout });
      await verifyInput(root.locator(`#scene-parameter-${cursor.parameter}`), cursor.parameter, true);
    } else if (svgRenderer && dragNode) {
      if (!affordances?.drag) await verifyDrag(dragNode);
    } else if (dragNode) {
      const { drag } = dragNode;
      await root.locator("#scene-alternate-adjust").click({ timeout });
      await verifyInput(root.locator(`#scene-parameter-${drag.parameter}`), drag.parameter, true);
    } else if (experience === "exercise" && spec.goal.selected) {
      await verifyPartPicker(root, spec.goal.selected);
    } else if (!spec.interactions?.ruler && !brushes.length && !histograms.length && !spec.interactions?.prediction &&
        !spec.interactions?.compare && !spec.interactions?.layers?.length && !spec.interactions?.magnifier && !spec.interactions?.trials) {
      throw new Error("Provide a usable control for a manipulation.");
    }
    await observeLinkedViews();
    await verifyGoal();
    if (affordances?.inspect && !histograms.length) {
      const inspect = async () => await verifyChartInspection(root) || (medium !== "chart" && await verifyPartPicker(root));
      if (!await inspect()) {
        await root.locator("#scene-reset").click({ timeout });
        if (!await inspect()) throw new Error("Make the requested scene or chart inspection available to the learner.");
      }
    }
  } else {
    const inspectedChart = await verifyChartInspection(root);
    const inspectedPart = await verifyPartPicker(root);
    if (!inspectedChart && !inspectedPart && !histograms.length) {
      if (affordances?.inspect) throw new Error("Make the requested scene or chart inspection available to the learner.");
      if (sceneCanOrbit(spec)) await root.locator("#scene-viewport").press("ArrowRight", { timeout });
    }
  }
  if (initialPlots !== undefined && !plotChanged) throw new Error("Link the companion plot to the changing model through shared inputs, plotted data or a graph cursor.");
  if (initialReadings && !readingChanged) throw new Error("Make the measurements report a real numeric change in the model.");
  if (modelClipped) throw Object.assign(new Error("Keep the 3D subject inside the same camera frame as its measured dimensions change."),
    { sceneFraming: true, frameBounds: observedBounds });
  return renderer;
}
