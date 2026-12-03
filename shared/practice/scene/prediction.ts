import type { PredictionPoint, SceneAction, SceneSpec } from "../../contracts/sceneSpec.ts";
import type { SceneSnapshot } from "./state.ts";

const namespace = "http://www.w3.org/2000/svg";
const limit = 160;
const bound = (value: number) => Math.min(1, Math.max(0, value));

export function mountPrediction(stage: HTMLElement, footer: HTMLElement,
  config: NonNullable<NonNullable<SceneSpec["interactions"]>["prediction"]>,
  getState: () => SceneSnapshot, perform: (action: SceneAction) => boolean, signal: AbortSignal, onStart: () => void) {
  const drawing = stage.querySelector("svg")!;
  const overlay = document.createElementNS(namespace, "svg");
  overlay.setAttribute("data-scene-prediction-overlay", "");
  overlay.setAttribute("viewBox", drawing.getAttribute("viewBox")!);
  overlay.setAttribute("preserveAspectRatio", drawing.getAttribute("preserveAspectRatio")!);
  overlay.setAttribute("role", "group");
  overlay.setAttribute("aria-label", "Prediction drawing. Use arrow keys to move and Enter to mark two points.");
  const controls = document.createElement("div");
  controls.className = "vk-scene-prediction";
  const prompt = document.createElement("p");
  prompt.textContent = config.prompt;
  const actions = document.createElement("div");
  const draw = document.createElement("button");
  draw.type = "button";
  draw.className = "vk-scene-prediction-draw";
  draw.textContent = "Draw prediction";
  const reveal = document.createElement("button");
  reveal.type = "button";
  reveal.className = "vk-scene-prediction-reveal";
  reveal.textContent = "Compare with result";
  const result = document.createElement("p");
  result.setAttribute("role", "status");
  result.hidden = true;
  actions.append(draw, reveal);
  controls.append(prompt, actions, result);
  footer.append(controls);
  stage.append(overlay);

  let active = false;
  let pointer: number | undefined;
  let draft: PredictionPoint[] = [];
  let cursor: PredictionPoint = [.5, .5];
  let keyboardStart: PredictionPoint | undefined;
  let keyboardMode = false;

  function project([x, y]: readonly number[]) {
    const box = overlay.viewBox.baseVal;
    return [box.x + x * box.width, box.y + y * box.height];
  }

  function line(points: readonly PredictionPoint[], role: "sketch" | "result" | "draft") {
    const item = document.createElementNS(namespace, "polyline");
    item.setAttribute("points", points.map(point => project(point).join(",")).join(" "));
    item.setAttribute("data-prediction-line", role);
    return item;
  }

  function paint() {
    const state = getState().prediction!;
    const marks: SVGElement[] = state.strokes.map(stroke => line(stroke, "sketch"));
    if (draft.length > 1) marks.push(line(draft, "draft"));
    if (active && keyboardMode) {
      if (keyboardStart) marks.push(line([keyboardStart, cursor], "draft"));
      const marker = document.createElementNS(namespace, "circle");
      const [x, y] = project(cursor);
      marker.setAttribute("cx", String(x));
      marker.setAttribute("cy", String(y));
      marker.setAttribute("r", String(overlay.viewBox.baseVal.width * .012));
      marker.setAttribute("data-prediction-cursor", "");
      marks.push(marker);
    }
    if (state.revealed) marks.push(line(config.reference, "result"));
    overlay.replaceChildren(...marks);
  }

  function setActive(next: boolean) {
    if (next) onStart();
    active = next;
    overlay.toggleAttribute("data-drawing", active);
    overlay.tabIndex = active ? 0 : -1;
    draw.setAttribute("aria-pressed", String(active));
    draw.textContent = active ? "Finish drawing" : "Draw prediction";
    pointer = undefined;
    draft = [];
    keyboardStart = undefined;
    keyboardMode = active;
    if (active) overlay.focus({ preventScroll: true });
    paint();
  }

  function point(event: PointerEvent): PredictionPoint | null {
    const matrix = overlay.getScreenCTM();
    if (!matrix) return null;
    const local = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const box = overlay.viewBox.baseVal;
    return [bound((local.x - box.x) / box.width), bound((local.y - box.y) / box.height)];
  }

  function sample(event: PointerEvent) {
    const next = point(event);
    if (!next) return;
    const last = draft.at(-1);
    if (last && Math.hypot(next[0] - last[0], next[1] - last[1]) < .0025) return;
    if (draft.length >= limit) draft[limit - 1] = next;
    else draft.push(next);
    paint();
  }

  function endStroke(commit: boolean) {
    const points = draft;
    draft = [];
    pointer = undefined;
    if (commit && points.length > 1) perform({ type: "prediction-draw", points });
    paint();
  }

  overlay.addEventListener("pointerdown", event => {
    if (!active || event.button !== 0 || pointer !== undefined) return;
    event.preventDefault();
    event.stopPropagation();
    keyboardMode = false;
    pointer = event.pointerId;
    overlay.setPointerCapture(pointer);
    sample(event);
  }, { signal });
  overlay.addEventListener("pointermove", event => {
    if (event.pointerId === pointer) { event.stopPropagation(); sample(event); }
  }, { signal });
  overlay.addEventListener("pointerup", event => {
    if (event.pointerId === pointer) { event.stopPropagation(); sample(event); endStroke(true); }
  }, { signal });
  overlay.addEventListener("lostpointercapture", () => endStroke(false), { signal });
  overlay.addEventListener("pointercancel", () => endStroke(false), { signal });
  overlay.addEventListener("keydown", event => {
    if (!active) return;
    const offset: Record<string, PredictionPoint> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = offset[event.key];
    if (direction) {
      keyboardMode = true;
      const amount = event.shiftKey ? .08 : .025;
      cursor = [bound(cursor[0] + direction[0] * amount), bound(cursor[1] + direction[1] * amount)];
    } else if (event.key === "Enter" || event.key === " ") {
      keyboardMode = true;
      if (!keyboardStart) keyboardStart = cursor;
      else if (keyboardStart !== cursor) {
        perform({ type: "prediction-draw", points: [keyboardStart, cursor] });
        keyboardStart = undefined;
      }
    } else if (event.key === "Escape") {
      setActive(false);
      draw.focus({ preventScroll: true });
    } else return;
    event.preventDefault();
    event.stopPropagation();
    paint();
  }, { signal });
  draw.addEventListener("click", () => setActive(!active), { signal });
  reveal.addEventListener("click", () => {
    if (!perform({ type: "prediction-reveal" })) return;
    result.tabIndex = -1;
    result.focus({ preventScroll: true });
  }, { signal });

  return {
    sync(snapshot: SceneSnapshot) {
      const state = snapshot.prediction!;
      if (state.revealed && active) setActive(false);
      draw.hidden = reveal.hidden = state.revealed;
      reveal.disabled = state.strokes.length === 0;
      result.hidden = !state.revealed;
      result.textContent = state.revealed ? config.result : "";
      paint();
    },
    reset() { cursor = [.5, .5]; setActive(false); },
  };
}
