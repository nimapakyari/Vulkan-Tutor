import { defaultSceneStepMs, isScenePlot, sceneDragParameter, sceneSpecSchema, type SceneAction, type SceneConnection, type SceneNode, type SceneSpec, type SceneSpecInput } from "../../contracts/sceneSpec.ts";
import { createSceneState, type Point3, type SceneSnapshot } from "./state.ts";
import { sceneStyles } from "./styles.ts";
import { mountHistogramInspector } from "./histogramInspector.ts";
import { chartSeriesColor, sceneAspect, sceneCanOrbit } from "./layout.ts";
import { mountPrediction } from "./prediction.ts";
import { mountViewControls } from "./viewControls.ts";
import { mountObservations } from "./observations.ts";
import { activityIconPaths, filledActivityIcon, type ActivityIconName } from "../activityIcons.ts";
// @ts-expect-error SVG rendering is implemented with browser-native JavaScript.
import { createSurface2d } from "./render2d.mjs";
// @ts-expect-error Three.js rendering is implemented with browser-native JavaScript.
import { createSurface3d } from "./render3d.mjs";

type Asset = SceneSpec["assets"][number];
type AssetData = ArrayBuffer | Uint8Array | Blob | null;
type Endpoint = SceneConnection["from"];
type Hit = { node: string; anchor?: string; cursor?: boolean; chartPoint?: string; brush?: boolean };
const dragAxes = { x: 0, y: 1, z: 2 } as const;
type Surface = {
  render(): void;
  pick(event: PointerEvent): Hit | null;
  measurePoint?(event: Pick<PointerEvent, "clientX" | "clientY">): Point3 | null;
  compareValue?(event: Pick<PointerEvent, "clientX" | "clientY">): number | null;
  previewCompare?(value: number | null): void;
  setMagnifier?(event: Pick<PointerEvent, "clientX" | "clientY"> | null): void;
  stepMagnifier?(dx: number, dy: number): void;
  brushValue?(event: PointerEvent, id: string): number | null;
  position(event: PointerEvent, node: SceneNode): [number, number, number] | null;
  cursorValue?(event: PointerEvent, id: string): number | null;
  reveal?(id: string): void;
  orbit(dx: number, dy: number): void;
  home(): void;
  zoom(factor: number): void;
  fit?(): void;
  loadAsset?(asset: Asset, data: ArrayBuffer, url?: string): Promise<void>;
  dispose(): void;
};
type SceneOptions = {
  savedState?: unknown;
  onState?: (state: SceneSnapshot) => void;
  resolveAsset?: (id: string, asset: Asset, signal: AbortSignal) => AssetData | Promise<AssetData>;
};

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, value?: string) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function button(id: string, label: string, action: () => void, className?: string) {
  const node = element("button", className, label);
  node.type = "button";
  node.id = id;
  node.addEventListener("click", action);
  return node;
}

function showIcon(button: HTMLButtonElement, type: ActivityIconName, name: string) {
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.dataset.activityGlyph = type;
  const path = document.createElementNS(namespace, "path");
  path.setAttribute("d", activityIconPaths[type]);
  path.setAttribute("fill", filledActivityIcon(type) ? "currentColor" : "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.8");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  button.replaceChildren(svg);
  button.setAttribute("aria-label", name);
  button.title = name;
  button.dataset.activityIcon = "";
}

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 });
const imageTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/avif", "image/gif"]);

function timelineHolds(spec: SceneSpec) {
  if (spec.interactions?.moments) return spec.timeline.map(step => step.durationMs ?? defaultSceneStepMs);
  const minimum = 100;
  const holds = spec.timeline.slice(0, -1).map(step => Math.min(step.durationMs ?? 700, 1200));
  // Keep the relative pacing across a long demonstration while leaving time to see each change.
  const flexibleTime = holds.reduce((total, hold) => total + hold - minimum, 0);
  const speed = flexibleTime > 0 ? Math.min(1, (10_000 - minimum * holds.length) / flexibleTime) : 1;
  return [...holds.map(hold => minimum + (hold - minimum) * speed), 0];
}

function selectName(node: SceneNode) {
  return node.label ?? (node.kind === "text" ? node.text : node.id);
}

async function imageBlob(data: Exclude<AssetData, null>) {
  const bytes = new Uint8Array(data instanceof Blob ? await data.arrayBuffer() : new Uint8Array(data));
  const signature = (a: number[], start = 0) => a.every((value, index) => bytes[start + index] === value);
  let type = data instanceof Blob ? data.type : "";
  if (signature([0xff, 0xd8, 0xff])) type = "image/jpeg";
  else if (signature([0x89, 0x50, 0x4e, 0x47])) type = "image/png";
  else if (signature([82, 73, 70, 70]) && signature([87, 69, 66, 80], 8)) type = "image/webp";
  if (!imageTypes.has(type)) throw new Error("Unrecognized scene image.");
  return new Blob([bytes], { type });
}

export function mountScene(container: HTMLElement, input: SceneSpecInput, options: SceneOptions = {}) {
  const spec = sceneSpecSchema.parse(input);
  const persian = container.lang === "fa";
  const label = (en: string, fa: string) => persian ? fa : en;
  const stepNumber = new Intl.NumberFormat(persian ? "fa" : "en");
  const engine = createSceneState(spec, options.savedState);
  const nodes = new Map(spec.nodes.map(node => [node.id, node]));
  const controller = new AbortController();
  const { signal } = controller;
  const urls = new Map<string, string>();
  const style = element("style", undefined, sceneStyles);
  const stage = element("div", "vk-scene-stage");
  stage.id = "scene-viewport";
  if (spec.presentation.mode === "2d" && spec.nodes.some(node => ["graph", "data-chart", "image"].includes(node.kind))) stage.dataset.plot = "";
  const status = element("p", "vk-scene-status");
  status.setAttribute("role", "status");
  status.hidden = true;
  const footer = element("footer", "vk-scene-ui");
  footer.dataset.activityRegion = "actions";
  const is3d = spec.presentation.mode === "3d";
  const plotNodes = is3d ? spec.nodes.filter(isScenePlot) : [];
  // Keep the transform of old graph nodes which were used as spatial parents.
  const primarySpec = plotNodes.length ? { ...spec, nodes: spec.nodes.map(node =>
    isScenePlot(node) ? { ...node, kind: "group", selectable: undefined, anchors: undefined, drag: undefined } : node) } : spec;
  const visual = element("div", "vk-scene-viewports");
  const modelPane = element("div", "vk-scene-model-pane");
  const analysis = element("div", "vk-scene-analysis");
  const chartSelections = new Map<string, string>();
  const plotBounds: NonNullable<SceneSpec["presentation"]["viewBox"]> = [-6, -4, 12, 8];
  modelPane.append(stage);
  visual.append(modelPane);
  if (plotNodes.length) {
    visual.dataset.linked = "";
    visual.append(analysis);
  }
  const companionPlots = plotNodes.map(node => {
    const pane = element("div", "vk-scene-plot-pane");
    const viewport = element("div", "vk-scene-stage");
    viewport.dataset.companionPlot = node.id;
    viewport.dataset.plot = "";
    viewport.setAttribute("role", "group");
    viewport.setAttribute("aria-label", node.label ?? `${node.yLabel ?? "Value"} by ${node.xLabel ?? "input"}`);
    const presentation = { mode: "2d" as const, viewBox: plotBounds };
    viewport.style.setProperty("--scene-aspect", String(sceneAspect(presentation)));
    pane.append(viewport);
    analysis.append(pane);
    const plotSpec = { ...spec, presentation, nodes: [{ ...node, position: undefined, size: undefined }] };
    const surface: Surface = createSurface2d(viewport, plotSpec, engine, urls, false, chartSelections);
    return { node, pane, viewport, surface };
  });
  const measurements = element("dl", "vk-scene-measurements");
  const readings = spec.measurements.map(({ id, label, value, unit, decimals }) => {
    const reading = element("div", "vk-scene-measurement");
    const amount = element("dd");
    amount.dataset.sceneMeasurement = id;
    reading.append(element("dt", undefined, label), amount);
    measurements.append(reading);
    const format = new Intl.NumberFormat(undefined, {
      minimumFractionDigits: decimals ?? 0, maximumFractionDigits: decimals ?? 3,
    });
    return { amount, value, unit, format };
  });
  if (readings.length) (companionPlots.length ? analysis : footer).append(measurements);
  const legends = spec.nodes.flatMap(node => {
    if (node.kind !== "data-chart") return [];
    const series = node.histogram?.groups ?? node.series;
    if (series.length < 2) return [];
    const list = element("ul", "vk-scene-chart-key");
    list.setAttribute("aria-label", node.label ? `${node.label} series` : "Chart series");
    const entries = series.map((entry, index) => {
      const item = element("li", undefined, entry.label);
      item.style.setProperty("--scene-series-color", chartSeriesColor(entry.color, index));
      list.append(item);
      return { item, visible: "visible" in entry ? entry.visible : undefined };
    });
    (companionPlots.find(plot => plot.node === node)?.pane ?? footer).append(list);
    return [{ list, entries, node }];
  });
  function chooseChartPoint(id: string, value: string) {
    chartSelections.set(id, value);
    for (const point of container.querySelectorAll<SVGElement>(`[data-scene-data-chart="${id}"] [data-chart-point]`)) {
      const active = point.dataset.chartPoint === value;
      point.toggleAttribute(point.hasAttribute("data-histogram-hit") ? "data-histogram-active" : "data-chart-current", active);
    }
  }
  const chartInspection = new Map(spec.nodes.flatMap(node => {
    if (node.kind !== "data-chart") return [];
    if (node.histogram) {
      const panel = mountHistogramInspector(node, node.histogram, engine.evaluate, value => chooseChartPoint(node.id, value), signal);
      (companionPlots.find(plot => plot.node === node)?.pane ?? footer).append(panel.element);
      return [[node.id, { ...panel, node }] as const];
    }
    if (!node.inspection) return [];
    const config = node.inspection;
    const numeric = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
    const labels = new Map(node.categories?.map(({ at, label }) => [at, label]));
    const notes = new Map(config.notes?.map(({ at, text }) => [at, text]));
    const values = [...new Set(node.series.flatMap(series => series.points.map(([x]) => x)))]
      .filter(x => x >= node.xDomain[0] && x <= node.xDomain[1]).sort((a, b) => a - b);
    if (!values.length) return [];
    const panel = element("div", "vk-scene-chart-inspect");
    panel.dataset.chartInspector = node.id;
    const select = element("select");
    select.setAttribute("aria-label", config.label ?? "Inspect chart at");
    for (const point of values) {
      const option = element("option", undefined, labels.get(point) ?? numeric.format(point));
      option.value = String(point);
      select.append(option);
    }
    const result = element("p", "vk-scene-chart-values");
    result.setAttribute("role", "status");
    const note = element("p", "vk-scene-chart-note");
    panel.append(select, result, note);
    (companionPlots.find(plot => plot.node === node)?.pane ?? footer).append(panel);
    const read = () => {
      const x = Number(select.value);
      const readings = node.series.flatMap(series => {
        const point = series.points.find(([at]) => at === x);
        if (!point || (series.visible !== undefined && !engine.evaluate(series.visible))) return [];
        const value = engine.evaluate(point[1]);
        return Number.isFinite(value) ? [`${series.label} ${numeric.format(value)}`] : [];
      });
      const summary = readings.join(" · ") + (readings.length && config.unit ? ` (${config.unit})` : "");
      if (result.textContent !== summary) result.textContent = summary;
      const explanation = notes.get(x) ?? "";
      if (note.textContent !== explanation) note.textContent = explanation;
      note.hidden = !explanation;
      panel.dataset.chartSelection = select.value;
      chooseChartPoint(node.id, select.value);
    };
    select.addEventListener("change", read, { signal });
    return [[node.id, { element: panel, node, read, select }] as const];
  }));
  const chartBrushes = new Map(spec.nodes.flatMap(node => {
    if (node.kind !== "data-chart" || !node.brush) return [];
    const config = node.brush;
    const values = [...new Set([...node.xDomain, ...(config.initial ?? []), ...node.series.flatMap(series => series.points.map(([x]) => x))])].sort((a, b) => a - b);
    const labels = new Map(node.categories?.map(({ at, label }) => [at, label]));
    const group = element("div", "vk-scene-chart-inspect");
    group.dataset.sceneChartRange = node.id;
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", config.label ?? "Select data range");
    const from = element("select"), to = element("select");
    from.setAttribute("aria-label", "Range start");
    to.setAttribute("aria-label", "Range end");
    for (const value of values) {
      const option = element("option", undefined, labels.get(value) ?? numberFormat.format(value));
      option.value = String(value);
      from.append(option);
      to.append(option.cloneNode(true));
    }
    const summary = element("output", "vk-scene-chart-values");
    summary.setAttribute("aria-live", "polite");
    summary.dataset.sceneRangeSummary = node.id;
    group.append(from, to, summary);
    (companionPlots.find(plot => plot.node === node)?.pane ?? footer).append(group);
    from.addEventListener("change", () => {
      const start = Number(from.value);
      perform({ type: "chart-range", chart: node.id, from: start, to: Math.max(start, Number(to.value)) });
    }, { signal });
    to.addEventListener("change", () => {
      const end = Number(to.value);
      perform({ type: "chart-range", chart: node.id, from: Math.min(end, Number(from.value)), to: end });
    }, { signal });
    function sync(snapshot: SceneSnapshot) {
      group.hidden = !nodeVisible(node);
      const range = snapshot.chartRanges?.[node.id];
      if (!range) return;
      from.value = String(range[0]);
      to.value = String(range[1]);
      const readings = engine.chartStats(node.id).map(result => {
        const { label, count, min, max, mean } = result;
        const name = node.series.length > 1 ? `${label} · ` : "";
        if (min === null || max === null || mean === null) return `${name}No data in range`;
        const unit = config.unit ? ` ${config.unit}` : "";
        return `${name}${count} ${count === 1 ? "value" : "values"} · average ${numberFormat.format(mean)}${unit} · ${numberFormat.format(min)}–${numberFormat.format(max)}${unit}`;
      });
      const text = readings.join(" · ");
      if (text !== summary.textContent) summary.textContent = text;
    }
    const closest = (value: number) => values.reduce((nearest, current) => Math.abs(current - value) < Math.abs(nearest - value) ? current : nearest);
    return [[node.id, { sync, closest }] as const];
  }));
  const toolbar = element("div", "vk-scene-toolbar");
  toolbar.setAttribute("role", "group");
  toolbar.setAttribute("aria-label", label("Scene controls", "کنترل‌های صحنه"));
  toolbar.dataset.anyActionRow = "";
  const tools = element("div", "vk-scene-tools");
  const allowConnections = spec.interactions?.connect !== false;
  const canOrbit = sceneCanOrbit(spec);
  container.classList.add("vk-scene");
  container.dataset.theme = spec.presentation.theme ?? "technical";
  container.style.setProperty("--scene-aspect", String(sceneAspect(spec.presentation)));
  container.dataset.sceneAssetsReady = "false";
  container.setAttribute("aria-label", spec.title);
  container.setAttribute("role", "group");
  container.replaceChildren(style);
  if (spec.description) container.append(element("p", "vk-scene-intro", spec.description));
  container.append(status, companionPlots.length ? visual : stage, footer);
  if (is3d || spec.presentation.theme === "glass") stage.dataset.immersive = "";
  if (spec.nodes.some(node => node.drag)) stage.dataset.draggable = "true";

  let surface: Surface | null = null;
  let activeEndpoint: Endpoint | null = null;
  let renderFrame = 0;
  let playing = false;
  let playTimer: number | undefined;
  let stepStarted = 0;
  let pausedAt = 0;
  let atMarkedMoment = false;
  const holds = timelineHolds(spec);
  let missingAssets = new Set<string>();
  const ruler = spec.interactions?.ruler;
  let rulerControl: HTMLButtonElement | null = null;
  let rulerReading: HTMLOutputElement | null = null;
  let calibrateRuler: HTMLButtonElement | null = null;
  let rulerActive = false;

  function showStatus(message: string) {
    status.textContent = message;
    status.hidden = !message;
  }

  function showRendererStatus() {
    const issues = [];
    if (container.dataset.renderer === "projection") issues.push("3D unavailable. Showing an interactive projection.");
    if (container.dataset.renderer === "unavailable") issues.push("3D rendering is unavailable on this device.");
    if (missingAssets.size) issues.push("Some scene media could not be loaded.");
    showStatus(issues.join(" "));
  }

  function fallback() {
    surface?.dispose();
    if (spec.presentation.fallback === "none") {
      surface = null;
      container.dataset.renderer = "unavailable";
    } else {
      surface = createSurface2d(stage, primarySpec, engine, urls, true, chartSelections);
      container.dataset.renderer = "projection";
    }
    showRendererStatus();
    if (rulerActive) setRulerActive(false);
    else updateRuler();
    surface?.render();
  }

  if (is3d) {
    stage.dataset.view3d = "";
    stage.setAttribute("role", "group");
    stage.setAttribute("aria-label", "3D view");
    surface = createSurface3d(stage, primarySpec, engine, fallback);
    if (surface) container.dataset.renderer = "webgl";
    else fallback();
    if (canOrbit) {
      stage.tabIndex = 0;
      stage.dataset.camera = "orbit";
      stage.setAttribute("aria-description", "Drag or use the arrow keys to rotate. Use plus and minus to zoom, or Home to reset the view.");
      stage.addEventListener("keydown", event => {
        if (event.target !== stage || !surface || rulerActive) return;
        const direction = {
          ArrowLeft: [-28, 0], ArrowRight: [28, 0],
          ArrowUp: [0, -28], ArrowDown: [0, 28],
        }[event.key];
        if (direction) surface.orbit(direction[0], direction[1]);
        else if (event.key === "Home") surface.home();
        else if (event.key === "+" || event.key === "=") surface.zoom(.84);
        else if (event.key === "-" || event.key === "−") surface.zoom(1.19);
        else return;
        event.preventDefault();
      }, { signal });
    }
  } else {
    surface = createSurface2d(stage, spec, engine, urls, false, chartSelections);
    container.dataset.renderer = "svg";
  }
  const prediction = spec.interactions?.prediction && mountPrediction(stage, footer, spec.interactions.prediction, engine.getState, perform, signal, () => {
    viewControls?.reset();
    if (rulerActive) setRulerActive(false);
    pause();
  });
  if (canOrbit && spec.presentation.cameraControls === "buttons") {
    const orbit = element("div", "vk-scene-orbit");
    orbit.setAttribute("role", "group");
    orbit.setAttribute("aria-label", "View controls");
    for (const [id, glyph, label, action] of [
      ["left", "←", "Rotate view left", () => surface?.orbit(-28, 0)],
      ["right", "→", "Rotate view right", () => surface?.orbit(28, 0)],
      ["up", "↑", "Rotate view up", () => surface?.orbit(0, -28)],
      ["down", "↓", "Rotate view down", () => surface?.orbit(0, 28)],
      ["reset", "Home", "Reset view", () => surface?.home()],
      ["zoom-in", "+", "Zoom in", () => surface?.zoom(.84)],
      ["zoom-out", "−", "Zoom out", () => surface?.zoom(1.19)],
    ] as const) {
      const control = button(id.startsWith("zoom") ? `scene-${id}` : `scene-orbit-${id}`, glyph, action);
      control.setAttribute("aria-label", label);
      if (id === "reset") control.dataset.wide = "";
      orbit.append(control);
    }
    tools.append(orbit);
  }

  rulerControl = ruler ? button("scene-ruler", "", () => setRulerActive(!rulerActive), "vk-scene-icon vk-scene-ruler") : null;
  if (ruler?.calibration !== undefined) {
    calibrateRuler = button("scene-calibrate-ruler", "Calibrate", () => {
      if (perform({ type: "calibrate-ruler" })) rulerControl?.focus({ preventScroll: true });
    }, "vk-scene-calibrate");
    calibrateRuler.title = `Use the measured segment as a reference of ${ruler.calibration} ${ruler.unit}.`;
    calibrateRuler.setAttribute("aria-describedby", "scene-ruler-reading");
    tools.append(calibrateRuler);
  }
  rulerReading = ruler ? element("output", "vk-scene-ruler-reading") : null;
  const rulerCursor = ruler ? element("span", "vk-scene-ruler-crosshair", "+") : null;
  const rulerFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: ruler?.decimals ?? 2 });
  const viewDescription = stage.getAttribute("aria-description");
  let rulerLocation = [.5, .5];
  let rulerMissed = false;
  if (rulerControl && rulerReading && rulerCursor) {
    showIcon(rulerControl, "ruler", "Measure distance");
    rulerReading.id = "scene-ruler-reading";
    rulerReading.setAttribute("aria-live", "polite");
    rulerCursor.hidden = true;
    rulerCursor.setAttribute("aria-hidden", "true");
    Object.assign(rulerCursor.style, { position: "absolute", zIndex: "1", transform: "translate(-50%, -50%)",
      pointerEvents: "none", color: "var(--scene-plot-selected)", textShadow: "0 0 4px var(--scene-plot-halo)",
      lineHeight: "1", fontSize: "1.35rem", fontWeight: "700" });
    stage.append(rulerCursor);
    tools.append(rulerControl);
    footer.append(rulerReading);
    stage.addEventListener("keydown", event => {
      if (!rulerActive || event.target !== stage) return;
      const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (direction) {
        const bounds = stage.getBoundingClientRect();
        const distance = event.shiftKey ? 16 : 4;
        rulerLocation = rulerLocation.map((value, index) => Math.min(.99, Math.max(.01,
          value + distance * direction[index] / Math.max(1, index ? bounds.height : bounds.width))));
        showRulerCursor();
      } else if (event.key === "Enter" || event.key === " ") {
        const bounds = stage.getBoundingClientRect();
        addRulerPoint({ clientX: bounds.left + rulerLocation[0] * bounds.width, clientY: bounds.top + rulerLocation[1] * bounds.height });
      } else if (event.key === "Escape") {
        setRulerActive(false);
        rulerControl?.focus();
      } else return;
      event.preventDefault();
      event.stopPropagation();
    }, { signal });
  }

  function showRulerCursor() {
    if (!rulerCursor) return;
    rulerCursor.style.left = `${rulerLocation[0] * 100}%`;
    rulerCursor.style.top = `${rulerLocation[1] * 100}%`;
    rulerCursor.hidden = false;
  }

  function setRulerActive(active: boolean) {
    if (active && !surface?.measurePoint) return;
    if (active) {
      viewControls?.reset();
      prediction?.reset();
      pause();
    }
    rulerActive = active;
    rulerMissed = false;
    stage.toggleAttribute("data-ruler-active", active);
    stage.style.cursor = active ? "crosshair" : "";
    stage.tabIndex = active || canOrbit ? 0 : -1;
    if (active) {
      stage.setAttribute("aria-description", "Use the arrow keys to move the measurement cursor and Enter to mark a point. Press Escape to stop measuring.");
      stage.focus({ preventScroll: true });
      showRulerCursor();
    } else {
      if (viewDescription) stage.setAttribute("aria-description", viewDescription);
      else stage.removeAttribute("aria-description");
      if (rulerCursor) rulerCursor.hidden = true;
    }
    updateRuler();
  }

  function addRulerPoint(event: Pick<PointerEvent, "clientX" | "clientY">) {
    const point = surface?.measurePoint?.(event);
    rulerMissed = false;
    rulerMissed = !point || !perform({ type: "ruler-point", point });
    updateRuler();
  }

  function updateRuler() {
    if (!rulerControl || !rulerReading || !ruler) return;
    rulerControl.disabled = !surface?.measurePoint;
    rulerControl.setAttribute("aria-pressed", String(rulerActive));
    const value = engine.rulerValue();
    const { ruler: points, rulerScale } = engine.getState();
    if (calibrateRuler) calibrateRuler.disabled = !value || rulerControl.disabled;
    const reference = ruler.calibration === undefined ? "" : ` Reference: ${ruler.calibration} ${ruler.unit}.`;
    const scale = rulerScale === undefined ? "" : ` Scale: ${numberFormat.format(rulerScale)} ${ruler.unit} per scene unit.`;
    rulerReading.hidden = !rulerActive && value === null && !rulerControl.disabled && ruler.calibration === undefined;
    if (rulerScale !== undefined) rulerReading.dataset.rulerScale = String(rulerScale);
    if (value !== null) rulerReading.dataset.sceneRulerValue = String(value);
    else delete rulerReading.dataset.sceneRulerValue;
    const text = rulerControl.disabled ? "Distance measurement needs the full scene."
      : rulerMissed ? (is3d ? "Choose a point on the model." : "Choose a point inside the drawing.")
      : value !== null ? `${rulerFormat.format(value)} ${ruler.unit ?? "scene units"}${reference ? `.${reference}` : ""}`
      : !rulerActive && ruler.calibration !== undefined ? `Measure the reference segment, then calibrate.${reference}`
      : points?.length ? "Choose the second point." : `Choose the first point.${scale}`;
    if (rulerReading.textContent !== text) rulerReading.textContent = text;
  }

  const viewControls = !is3d && spec.interactions ? mountViewControls(stage, {
    interactions: spec.interactions, getState: engine.getState, perform, getSurface: () => surface, signal,
    onMagnifier(active) {
      if (!active) return;
      if (rulerActive) setRulerActive(false);
      prediction?.reset();
      pause();
    },
  }) : null;
  if (viewControls) footer.append(viewControls.element);

  const reset = button("scene-reset", "", () => {
    viewControls?.reset();
    prediction?.reset();
    perform({ type: "reset" });
    surface?.home();
  }, "vk-scene-icon vk-scene-reset");
  showIcon(reset, "reset", label("Reset scene", "بازنشانی صحنه"));
  reset.dataset.activityAction = "reset";
  const canReset = Boolean(ruler || prediction || spec.interactions?.compare || spec.interactions?.layers || spec.interactions?.magnifier || spec.interactions?.trials || chartBrushes.size || canOrbit || spec.controls.length || spec.timeline.length || spec.nodes.some(node =>
    node.selectable || sceneDragParameter(node) || (allowConnections && node.anchors?.length) || ("parts" in node && node.parts?.length)
  ));

  const controls = element("div", "vk-scene-controls");
  const alternateControls = element("div", "vk-scene-controls");
  alternateControls.id = "scene-drag-adjustments";
  alternateControls.hidden = true;
  const syncFields: ((state: SceneSnapshot) => void)[] = [];
  const parameters = new Map(spec.parameters.map(parameter => [parameter.id, parameter]));
  const alreadyControlled = new Set(spec.controls.flatMap(control => "parameter" in control ? [control.parameter] : []));
  const alternateParameters = new Set(spec.nodes.map(sceneDragParameter).filter((id): id is string => Boolean(id && !alreadyControlled.has(id))));
  const allControls = [...spec.controls, ...Array.from(alternateParameters, parameter => ({ kind: "range" as const, parameter }))];
  for (const [index, control] of allControls.entries()) {
    const field = element("div", "vk-scene-control");
    const heading = element("div", "vk-scene-control-label");
    const label = element("label");
    const value = element("output");
    const input = element("input");
    const error = element("p", "vk-scene-error");
    error.hidden = true;
    const parameter = control.kind === "formula" ? undefined : parameters.get(control.parameter);
    if (control.kind === "formula") {
      const graph = control.graph;
      input.id = `scene-formula-${graph}`;
      input.type = "text";
      input.autocomplete = "off";
      input.spellcheck = false;
      label.textContent = control.label ?? "Formula";
      input.addEventListener("input", () => {
        pause();
        const expression = input.value.trim().replace(/^y\s*=\s*/i, "");
        const accepted = engine.getState().formulas[graph] === expression ||
          engine.dispatch({ type: "set-formula", graph, expression });
        if (accepted) {
          input.removeAttribute("aria-invalid");
          error.hidden = true;
        } else {
          input.setAttribute("aria-invalid", "true");
          error.textContent = "Enter a valid expression in x.";
          error.hidden = false;
        }
      }, { signal });
      syncFields.push(snapshot => {
        if (input === document.activeElement && !error.hidden) return;
        const expression = snapshot.formulas[graph];
        if (input.value.trim().replace(/^y\s*=\s*/i, "") !== expression && input.value !== expression) input.value = expression;
        error.hidden = true;
        input.removeAttribute("aria-invalid");
      });
    } else if (parameter) {
      input.id = `scene-parameter-${parameter.id}`;
      input.type = control.kind;
      input.min = String(parameter.min);
      input.max = String(parameter.max);
      input.step = parameter.step ? String(parameter.step) : control.kind === "range" ? String((parameter.max - parameter.min) / 240) : "any";
      label.textContent = parameter.label;
      value.dataset.sceneValue = parameter.id;
      value.setAttribute("for", input.id);
      heading.append(value);
      input.addEventListener("input", () => {
        if (Number.isFinite(input.valueAsNumber)) perform({ type: "set", parameter: parameter.id, value: input.valueAsNumber });
      }, { signal });
      input.addEventListener("change", () => syncFields.forEach(sync => sync(engine.getState())), { signal });
      syncFields.push(snapshot => {
        const next = snapshot.values[parameter.id];
        if (input.valueAsNumber !== next && !(input === document.activeElement && input.type === "number" && input.value === "")) input.valueAsNumber = next;
        value.value = `${numberFormat.format(next)}${parameter.unit ? ` ${parameter.unit}` : ""}`;
        value.dataset.value = String(next);
      });
    }
    label.htmlFor = input.id;
    error.id = `${input.id}-message`;
    input.setAttribute("aria-describedby", error.id);
    heading.prepend(label);
    field.append(heading, input, error);
    (index < spec.controls.length ? controls : alternateControls).append(field);
  }
  if (alternateControls.childElementCount) {
    const adjust = button("scene-alternate-adjust", "", () => {
      alternateControls.hidden = !alternateControls.hidden;
      adjust.setAttribute("aria-expanded", String(!alternateControls.hidden));
    }, "vk-scene-icon");
    showIcon(adjust, "adjust", "Adjust draggable values");
    adjust.setAttribute("aria-expanded", "false");
    adjust.setAttribute("aria-controls", alternateControls.id);
    tools.prepend(adjust);
  }

  const inspection = element("div", "vk-scene-inspection");
  const details = element("p", "vk-scene-details");
  details.setAttribute("aria-live", "polite");
  details.hidden = true;
  const partVisibility = new Map<string, SceneNode>();
  const partLabels = new Map<string, string>();
  const partDetails = new Map<string, string>();
  const anchorControls: { control: HTMLButtonElement; endpoint: Endpoint; node: SceneNode }[] = [];
  for (const node of spec.nodes) {
    if (node.selectable) {
      partVisibility.set(node.id, node);
      partLabels.set(node.id, selectName(node));
    }
    if ("parts" in node) {
      for (const part of node.parts ?? []) {
        partVisibility.set(part.id, node);
        partLabels.set(part.id, part.label ?? ("name" in part ? part.name : part.id));
        if ("description" in part) partDetails.set(part.id, part.description);
      }
    }
    for (const anchor of allowConnections ? node.anchors ?? [] : []) {
      const endpoint = { node: node.id, anchor: anchor.id };
      const control = button(`scene-anchor-${node.id}-${anchor.id}`, `${selectName(node)} · ${anchor.id}`, () => chooseAnchor(endpoint));
      anchorControls.push({ control, endpoint, node });
    }
  }
  const picker = partLabels.size ? element("select") : null;
  const partPicker = picker ? element("div", "vk-scene-part-select") : null;
  const partOptions = new Map<string, HTMLOptionElement>();
  if (picker && partPicker) {
    picker.id = "scene-part";
    picker.setAttribute("aria-label", label("Inspect a part", "بررسی یک بخش"));
    const placeholder = element("option", undefined, label("Parts", "بخش‌ها"));
    placeholder.value = "";
    picker.append(placeholder);
    for (const [id, label] of partLabels) {
      const option = element("option", undefined, label);
      option.value = id;
      partOptions.set(id, option);
      picker.append(option);
    }
    picker.addEventListener("change", () => {
      if (picker.value) choosePart(picker.value);
      else perform({ type: "select", node: null });
    }, { signal });
    partPicker.append(picker);
    tools.append(partPicker);
  }
  if (anchorControls.length) {
    const terminals = element("details", "vk-scene-terminals");
    terminals.id = "scene-terminals";
    const names = element("div", "vk-scene-selection");
    names.setAttribute("role", "group");
    names.setAttribute("aria-label", "Connection points");
    names.append(...anchorControls.map(({ control }) => control));
    terminals.append(element("summary", undefined, "Connect by name"), names);
    inspection.append(terminals);
  }
  if (picker || inspection.childElementCount) {
    inspection.append(details);
    footer.append(inspection);
  }

  const step = element("p", "vk-scene-step");
  step.setAttribute("aria-live", "polite");
  const actions = element("div", "vk-scene-actions");
  actions.setAttribute("role", "group");
  actions.setAttribute("aria-label", label("Playback", "پخش"));
  const progress = element("span", "vk-scene-progress");
  progress.setAttribute("role", "group");
  progress.dir = "ltr";
  const progressCurrent = element("span", "vk-scene-progress-current");
  const totalSteps = stepNumber.format(spec.timeline.length);
  const progressTotal = element("span", "vk-scene-progress-total", ` / ${totalSteps}`);
  for (const item of [progressCurrent, progressTotal]) item.setAttribute("aria-hidden", "true");
  progress.append(progressCurrent, progressTotal);
  if (spec.timeline.length >= 10) progress.style.setProperty("--scene-progress-width", "5.75ch");
  let displayedStep: number | undefined;
  let shownPartLabel: string | undefined;
  let shownPartGuidance: string | undefined;
  const back = button("scene-back", "", () => perform({ type: "back" }), "vk-scene-icon");
  const next = button("scene-next", "", () => perform({ type: "next" }), "vk-scene-icon");
  const play = button("scene-play", "", () => togglePlay(), "vk-scene-icon vk-scene-primary vk-scene-play");
  play.dataset.activityAction = "transport";
  const hasPlayback = spec.timeline.length > 1 || Boolean(spec.interactions?.moments);
  const editable = Boolean(ruler || prediction || spec.interactions?.compare || spec.interactions?.layers || spec.interactions?.trials || spec.interactions?.moments || chartBrushes.size || spec.controls.length || anchorControls.length > 1 || spec.nodes.some(sceneDragParameter));
  const undo = button("scene-undo", "", () => perform({ type: "undo" }), "vk-scene-icon vk-scene-undo");
  showIcon(undo, "undo", label("Undo last change", "واگردانی آخرین تغییر"));
  if (editable) tools.append(undo);
  if (spec.timeline.length) {
    showIcon(back, "previous", label("Previous step", "گام قبل"));
    showIcon(next, "next", label("Next step", "گام بعد"));
    if (hasPlayback) actions.append(back, play);
    else next.classList.add("vk-scene-primary");
    actions.append(next);
    if (hasPlayback) actions.append(progress);
    toolbar.append(actions);
  }
  if (tools.childElementCount) toolbar.append(tools);
  if (canReset) toolbar.append(reset);
  footer.prepend(
    ...(spec.timeline.length || tools.childElementCount || canReset ? [toolbar] : []),
    ...(spec.timeline.length ? [step] : []),
    ...(controls.childElementCount ? [controls] : []),
    ...(alternateControls.childElementCount ? [alternateControls] : []),
  );
  const syncObservations = mountObservations(footer, spec, perform, () => Math.min(30_000,
    Math.round(stepElapsed())), (step, offset) => perform({ type: "seek", step }, offset), signal, engine.branchReadings);
  const goalResult = element("p", "vk-scene-goal-result");
  goalResult.id = "scene-goal-result";
  goalResult.setAttribute("role", "status");
  const goalDisclosure = element("div", "vk-scene-goal-disclosure");
  const goalClip = element("div");
  goalClip.append(goalResult);
  goalDisclosure.append(goalClip);
  goalDisclosure.setAttribute("data-practice-disclosure", "");
  const showGoal = (open: boolean) => {
    goalDisclosure.toggleAttribute("data-open", open);
    goalDisclosure.inert = !open;
  };
  showGoal(false);
  if (spec.goal) {
    const goalSpec = spec.goal;
    const goal = element("div", "vk-scene-goal");
    const prompt = element("p", "vk-scene-goal-copy", goalSpec.prompt);
    const check = button("scene-check", label("Check", "بررسی پاسخ"), () => {
      pause();
      const met = engine.goalMet();
      goalResult.dataset.success = String(met);
      goalResult.textContent = met ? goalSpec.success : goalSpec.hint;
      showGoal(true);
    });
    check.dataset.sceneLocalCheck = "";
    check.dataset.activityAction = "check";
    check.dataset.anyPrimary = "";
    goal.append(prompt, check, goalDisclosure);
    footer.append(goal);
  }
  const credits = spec.assets.flatMap(asset => asset.credit || []);
  if (spec.nodes.some(node => node.kind === "globe")) credits.push("Land data: Natural Earth · 1:110m world scale");
  if (credits.length) footer.append(element("p", "vk-scene-credit", credits.join(" · ")));

  function nodeVisible(node: SceneNode): boolean {
    const parent = node.parent ? nodes.get(node.parent) : undefined;
    const activeLayers = engine.getState().layers;
    return (node.visible === undefined || Boolean(engine.evaluate(node.visible))) &&
      !spec.interactions?.layers?.some(layer => activeLayers?.[layer.id] === false && layer.nodes.includes(node.id)) &&
      (!parent || nodeVisible(parent));
  }

  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const motionOff = () => motion.matches || document.documentElement.dataset.practiceMotion === "reduced";

  function refresh(snapshot: SceneSnapshot) {
    for (const sync of syncFields) sync(snapshot);
    for (const panel of chartBrushes.values()) panel.sync(snapshot);
    updateRuler();
    prediction?.sync(snapshot);
    viewControls?.sync(snapshot);
    syncObservations(snapshot);
    for (const { amount, value, unit, format } of readings) {
      const current = engine.evaluate(value);
      amount.dataset.value = String(current);
      amount.textContent = Number.isFinite(current) ? `${format.format(current)}${unit ? ` ${unit}` : ""}` : "—";
    }
    for (const { node, pane } of companionPlots) pane.hidden = !nodeVisible(node);
    for (const panel of chartInspection.values()) panel.element.hidden = !nodeVisible(panel.node);
    for (const { list, entries, node } of legends) {
      for (const { item, visible } of entries) item.hidden = visible !== undefined && !engine.evaluate(visible);
      list.hidden = !nodeVisible(node) || entries.every(({ item }) => item.hidden);
    }
    for (const [id, option] of partOptions) {
      const node = partVisibility.get(id);
      option.hidden = Boolean(node && !nodeVisible(node));
      option.disabled = Boolean(node && "asset" in node && missingAssets.has(node.asset)) || option.hidden;
    }
    if (picker && partPicker) {
      const selectedOption = snapshot.selected && partOptions.get(snapshot.selected);
      const value = selectedOption && !selectedOption.disabled ? selectedOption.value : "";
      if (picker.value !== value) picker.value = value;
      partPicker.hidden = [...partOptions.values()].every(option => option.disabled);
    }
    for (const { control, endpoint, node } of anchorControls) {
      control.hidden = !nodeVisible(node);
      control.setAttribute("aria-pressed", String(activeEndpoint?.node === endpoint.node && activeEndpoint.anchor === endpoint.anchor));
    }
    const selected = snapshot.selected ? (nodes.get(snapshot.selected) ?? partVisibility.get(snapshot.selected)) : undefined;
    const guidance = activeEndpoint ? "Choose another connection point." : partDetails.get(snapshot.selected ?? "") ?? selected?.description;
    const pickedLabel = !activeEndpoint && guidance && snapshot.selected ? partLabels.get(snapshot.selected) : undefined;
    if (pickedLabel !== shownPartLabel || guidance !== shownPartGuidance) {
      shownPartLabel = pickedLabel;
      shownPartGuidance = guidance;
      const copy = [];
      if (pickedLabel) copy.push(element("strong", undefined, pickedLabel));
      if (guidance) copy.push(element("span", undefined, guidance));
      details.replaceChildren(...copy);
      details.hidden = !guidance;
    }
    const currentStep = spec.timeline[snapshot.step];
    undo.disabled = !engine.canUndo();
    back.disabled = snapshot.step < 0;
    next.disabled = snapshot.step >= spec.timeline.length - 1;
    if (spec.timeline.length) {
      if (back.disabled && document.activeElement === back) next.focus({ preventScroll: true });
      if (next.disabled && document.activeElement === next) (play.isConnected ? play : reset).focus({ preventScroll: true });
      const resume = atMarkedMoment || (pausedAt > 0 && pausedAt < currentHold());
      const playLabel = motionOff() ? (next.disabled ? label("Replay from first step", "پخش دوباره از گام اول") : label("Next demonstration step", "گام بعدی نمایش")) :
        playing ? label("Pause demonstration", "مکث نمایش") : resume ? label("Resume demonstration", "ادامهٔ نمایش") :
        next.disabled ? label("Replay demonstration", "پخش دوبارهٔ نمایش") : label("Play demonstration", "پخش نمایش");
      if (play.getAttribute("aria-label") !== playLabel) {
        showIcon(play, next.disabled ? "replay" : motionOff() ? "step" : playing ? "pause" : "play", playLabel);
      }
      play.dataset.playing = String(playing);
      if (displayedStep !== snapshot.step) {
        displayedStep = snapshot.step;
        const current = stepNumber.format(currentStep ? snapshot.step + 1 : 0);
        progressCurrent.textContent = current;
        progress.setAttribute("aria-label", currentStep ? label(`Step ${current} of ${totalSteps}`, `گام ${current} از ${totalSteps}`) :
          label(`${totalSteps} steps`, `${totalSteps} گام`));
        step.hidden = !currentStep;
        const content = currentStep ? [element("strong", undefined, currentStep.title)] : [];
        if (currentStep?.description) content.push(element("span", undefined, currentStep.description));
        step.replaceChildren(...content);
      }
    }
  }

  function requestRender() {
    if (renderFrame || signal.aborted) return;
    renderFrame = requestAnimationFrame(() => {
      renderFrame = 0;
      for (const panel of chartInspection.values()) panel.read();
      try { surface?.render(); }
      catch { if (container.dataset.renderer === "webgl") fallback(); }
      for (const { surface } of companionPlots) surface.render();
    });
  }

  function currentHold() {
    return holds[engine.getState().step] ?? 0;
  }

  function stepElapsed() {
    return Math.min(currentHold(), Math.max(0, playing ? performance.now() - stepStarted : pausedAt));
  }

  function pause(elapsed = stepElapsed()) {
    if (!playing) return;
    pausedAt = elapsed;
    playing = false;
    window.clearTimeout(playTimer);
    playTimer = undefined;
    refresh(engine.getState());
  }

  function scheduleAdvance() {
    const hold = currentHold();
    if (hold === 0) { pause(); return; }
    playTimer = window.setTimeout(advance, Math.max(0, hold - stepElapsed()));
  }

  function advance() {
    if (!playing || document.hidden) { pause(); return; }
    const index = engine.getState().step;
    if (index >= spec.timeline.length - 1) { pause(currentHold()); return; }
    stepStarted = performance.now();
    pausedAt = 0;
    if (!engine.dispatch({ type: "next" })) { pause(); return; }
    scheduleAdvance();
  }

  function togglePlay() {
    if (motionOff()) {
      if (playing) pause();
      const last = engine.getState().step >= spec.timeline.length - 1;
      perform(last ? { type: "seek", step: 0 } : { type: "next" });
      return;
    }
    if (playing) { pause(); return; }
    const atEnd = engine.getState().step >= spec.timeline.length - 1;
    if (atEnd && !atMarkedMoment && (pausedAt === 0 || pausedAt >= currentHold())) {
      pausedAt = 0;
      engine.dispatch({ type: "seek", step: -1 });
    }
    atMarkedMoment = false;
    playing = true;
    if (engine.getState().step < 0) { advance(); return; }
    stepStarted = performance.now() - pausedAt;
    refresh(engine.getState());
    scheduleAdvance();
  }

  function perform(action: SceneAction, momentOffset?: number) {
    if (action.type !== "mark-moment") pause();
    if (action.type === "seek" && momentOffset !== undefined) {
      pausedAt = Math.max(0, Math.min(holds[action.step] ?? 0, momentOffset));
      atMarkedMoment = true;
    } else if (["next", "back", "seek", "reset", "undo"].includes(action.type)) {
      pausedAt = 0;
      atMarkedMoment = false;
    }
    activeEndpoint = null;
    if (action.type === "reset") showGoal(false);
    showRendererStatus();
    const changed = engine.dispatch(action);
    if (!changed) refresh(engine.getState());
    return changed;
  }

  function choosePart(id: string) {
    const selected = engine.getState().selected === id ? null : id;
    if (perform({ type: "select", node: selected }) && selected && canOrbit && partVisibility.get(selected)?.kind === "globe") {
      surface?.reveal?.(selected);
    }
  }

  function chooseAnchor(endpoint: Endpoint) {
    if (!allowConnections) return;
    pause();
    if (!activeEndpoint) {
      activeEndpoint = endpoint;
      showRendererStatus();
      refresh(engine.getState());
      return;
    }
    const from = activeEndpoint;
    const to = endpoint;
    if (from.node === to.node && from.anchor === to.anchor) {
      activeEndpoint = null;
      refresh(engine.getState());
      return;
    }
    const edges = engine.getState().connections;
    const match = (a: Endpoint, b: Endpoint) => a.node === b.node && a.anchor === b.anchor;
    const connected = edges.some(edge => match(edge.from, from) && match(edge.to, to) || match(edge.from, to) && match(edge.to, from));
    if (!perform({ type: connected ? "disconnect" : "connect", from, to })) showStatus("Those points cannot be connected.");
  }

  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); }, { signal });
  motion.addEventListener("change", () => { pause(); refresh(engine.getState()); }, { signal });

  function bindPointers(viewport: HTMLElement, getSurface: () => Surface | null, orbit = false) {
    let pointer: { id: number; x: number; y: number; hit: Hit | null; moving: boolean; ruler?: boolean; brushStart?: number;
      grab?: { at: number; value: number } } | null = null;
    // Keep the live wire outside the scene graph. Picking and grading still use the real surface.
    let wire: SVGSVGElement | undefined;
    function traceWire(start: { x: number; y: number }, event: PointerEvent, hit: Hit | null) {
      const box = viewport.getBoundingClientRect();
      if (!wire) {
        const ns = "http://www.w3.org/2000/svg";
        wire = document.createElementNS(ns, "svg");
        wire.setAttribute("aria-hidden", "true");
        wire.classList.add("vk-wire-preview");
        wire.append(document.createElementNS(ns, "path"), document.createElementNS(ns, "circle"));
        viewport.append(wire);
      }
      const sx = start.x - box.left, sy = start.y - box.top;
      const x = event.clientX - box.left, y = event.clientY - box.top;
      const mid = (sx + x) / 2;
      wire.firstElementChild!.setAttribute("d", `M${sx} ${sy} C${mid} ${sy} ${mid} ${y} ${x} ${y}`);
      wire.lastElementChild!.setAttribute("cx", String(x));
      wire.lastElementChild!.setAttribute("cy", String(y));
      wire.toggleAttribute("data-target", Boolean(hit?.anchor));
    }
    const clearPointer = () => {
      wire?.remove();
      wire = undefined;
      pointer = null;
      delete viewport.dataset.dragging;
    };
    signal.addEventListener("abort", clearPointer, { once: true });
    viewport.addEventListener("pointerdown", event => {
      const current = getSurface();
      if (pointer || event.button !== 0 || !current || (event.target instanceof Element && event.target.closest("button"))) return;
      if (rulerActive && rulerCursor && viewport === stage) {
        rulerCursor.hidden = true;
        pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, hit: null, moving: false, ruler: true };
        viewport.setPointerCapture(event.pointerId);
        return;
      }
      const hit = current.pick(event);
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, hit, moving: false };
      if (hit?.brush) {
        const point = current.brushValue?.(event, hit.node);
        if (typeof point === "number") pointer.brushStart = chartBrushes.get(hit.node)?.closest(point);
      }
      const node = hit && !hit.anchor && !hit.cursor ? nodes.get(hit.node) : undefined;
      if (node?.drag) {
        const point = current.position(event, node);
        if (point) pointer.grab = { at: point[dragAxes[node.drag.axis]], value: engine.getState().values[node.drag.parameter] };
      }
      if (orbit || (hit && (hit.anchor || hit.cursor || hit.brush || nodes.get(hit.node)?.drag))) viewport.setPointerCapture(event.pointerId);
    }, { signal });
    viewport.addEventListener("pointermove", event => {
      const current = getSurface();
      if (!current) return;
      if (!pointer) {
        if (rulerActive && viewport === stage) return;
        if (viewport !== stage || !is3d || event.pointerType === "touch" || !partLabels.size) return;
        const hit = event.target instanceof Element && event.target.closest("button") ? null : current.pick(event);
        viewport.toggleAttribute("data-inspectable", Boolean(hit && !hit.anchor && partLabels.has(hit.node)));
        return;
      }
      if (pointer.id !== event.pointerId) return;
      const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
      const brush = pointer.brushStart;
      if (brush !== undefined && pointer.hit) {
        if (!pointer.moving && Math.abs(dx) < 4) return;
        const { node: chart } = pointer.hit;
        const value = current.brushValue?.(event, chart);
        const panel = chartBrushes.get(chart);
        if (typeof value !== "number" || !panel) return;
        const to = panel.closest(value);
        const range = engine.getState().chartRanges?.[chart];
        if (range && range[0] === Math.min(brush, to) && range[1] === Math.max(brush, to)) return;
        if (perform({ type: "chart-range", chart, from: brush, to, preview: pointer.moving })) pointer.moving = true;
        return;
      }
      if (!pointer.moving && Math.hypot(dx, dy) < 4) return;
      pointer.moving = true;
      if (pointer.ruler) return;
      if (pointer.hit?.anchor) {
        traceWire(pointer, event, current.pick(event));
        return;
      }
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      viewport.dataset.dragging = "true";
      const node = pointer.hit && nodes.get(pointer.hit.node);
      if (pointer.hit?.cursor && node?.kind === "graph" && node.cursor?.draggable) {
        const value = current.cursorValue?.(event, node.id);
        const parameter = parameters.get(node.cursor.parameter);
        if (typeof value === "number" && Number.isFinite(value) && parameter) {
          perform({ type: "set", parameter: parameter.id, value: Math.max(parameter.min, Math.min(parameter.max, value)) });
        }
      } else if (node?.drag) {
        const position = current.position(event, node);
        const grab = pointer.grab;
        if (position && grab) {
          const dimension = dragAxes[node.drag.axis];
          const scale = engine.evaluate(node.drag.scale ?? 1);
          const offset = engine.evaluate(node.drag.offset ?? 0);
          if (!Number.isFinite(scale) || !scale || !Number.isFinite(offset)) return;
          position[dimension] += (grab.value - offset) / scale - grab.at;
          perform({ type: "drag", node: node.id, position });
        }
      } else if (orbit) current.orbit(dx, dy);
    }, { signal });
    viewport.addEventListener("pointerup", event => {
      if (pointer?.id !== event.pointerId) return;
      const { hit, moving, ruler: measuring } = pointer;
      clearPointer();
      if (measuring) {
        if (rulerActive && !moving) addRulerPoint(event);
        return;
      }
      if (!hit || hit.cursor) return;
      if (hit.anchor && moving) {
        const target = getSurface()?.pick(event);
        if (target?.anchor) {
          activeEndpoint = { node: hit.node, anchor: hit.anchor };
          chooseAnchor({ node: target.node, anchor: target.anchor });
        }
      } else if (hit.anchor) chooseAnchor({ node: hit.node, anchor: hit.anchor });
      else if (!moving && hit.chartPoint !== undefined) {
        const panel = chartInspection.get(hit.node);
        if (panel) {
          panel.select.value = hit.chartPoint;
          panel.read();
        }
      } else if (!moving) choosePart(hit.node);
    }, { signal });
    const cancelPointer = (event: PointerEvent) => { if (event.pointerId === pointer?.id) clearPointer(); };
    viewport.addEventListener("pointercancel", cancelPointer, { signal });
    viewport.addEventListener("lostpointercapture", cancelPointer, { signal });
    viewport.addEventListener("pointerleave", () => {
      viewport.removeAttribute("data-inspectable");
      if (pointer && !viewport.hasPointerCapture(pointer.id)) clearPointer();
    }, { signal });
  }
  bindPointers(stage, () => surface, canOrbit);
  for (const plot of companionPlots) bindPointers(plot.viewport, () => plot.surface);

  const unsubscribe = engine.subscribe(snapshot => {
    showGoal(false);
    refresh(snapshot);
    requestRender();
    options.onState?.(snapshot);
  });
  refresh(engine.getState());
  for (const panel of chartInspection.values()) panel.read();
  surface?.render();
  for (const { surface } of companionPlots) surface.render();

  const ready = (async () => {
    if (spec.assets.length) showStatus("Loading scene media…");
    const outcomes = await Promise.all(spec.assets.map(async asset => {
      try {
        const source = await options.resolveAsset?.(asset.id, asset, signal);
        if (!source || signal.aborted) return asset.id;
        const size = source instanceof Blob ? source.size : source.byteLength;
        if (size === 0 || size > 12_000_000) return asset.id;
        if (asset.kind === "image") {
          const image = await imageBlob(source);
          if (signal.aborted) return asset.id;
          const url = URL.createObjectURL(image);
          urls.set(asset.id, url);
          const probe = new Image();
          probe.src = url;
          await probe.decode();
          await surface?.loadAsset?.(asset, new ArrayBuffer(0), url);
        } else {
          const bytes = source instanceof Blob ? await source.arrayBuffer()
            : source instanceof Uint8Array ? new Uint8Array(source).buffer : source;
          if (!surface?.loadAsset) return asset.id;
          await surface.loadAsset(asset, bytes);
        }
        return null;
      } catch {
        const url = urls.get(asset.id);
        if (url) URL.revokeObjectURL(url);
        urls.delete(asset.id);
        return asset.id;
      }
    }));
    if (signal.aborted) return;
    missingAssets = new Set(outcomes.filter((id): id is string => id !== null));
    container.dataset.sceneAssetsReady = String(missingAssets.size === 0);
    if (missingAssets.size) container.dataset.sceneMissingAssets = [...missingAssets].join(",");
    else delete container.dataset.sceneMissingAssets;
    showRendererStatus();
    refresh(engine.getState());
    if (spec.assets.length) surface?.fit?.();
    surface?.render();
    for (const { surface } of companionPlots) surface.render();
    container.dataset.sceneReady = "true";
  })();

  return {
    ready, getState: engine.getState, dispatch: perform,
    dispose() {
      if (signal.aborted) return;
      pause();
      controller.abort();
      unsubscribe();
      cancelAnimationFrame(renderFrame);
      surface?.dispose();
      for (const { surface } of companionPlots) surface.dispose();
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
      container.replaceChildren();
      for (const attribute of ["renderer", "sceneReady", "sceneAssetsReady", "sceneMissingAssets"]) delete container.dataset[attribute];
    },
  };
}
