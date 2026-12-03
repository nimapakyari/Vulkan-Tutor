import { applyAction, applyDerived, evaluateExpression, initialState, movePad, padDirection, readCurve, readPose } from "./composedMath.mjs";
import { cameraFrame, cameraViews, createSvgRenderer, sceneDimensions, toWorld } from "./composedProjection.mjs";
import { createWebGLRenderer } from "./composedWebGL.mjs";

const numberLimit = 1e7;
const arrowActions = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };

export function mount(scene) {
  const { controls, derived, localState, marks, rig, readings, goal, extent, view, grid, backdrop } = scene;
  const get = id => document.getElementById(id);
  const surface = get("composition-plane");
  const tray = get("composition-canvas");
  const root = surface.closest(".composition-stage");
  const feedback = get("composition-feedback");
  const pad = controls.find(control => control.type === "pad");
  const targets = new Map(controls.filter(control => control.type === "choice").flatMap(control =>
    control.options.flatMap((option, index) => option.target ? [[option.target, { control, index }]] : [])));
  const cameraButtons = [...document.querySelectorAll("[data-composition-camera]")];
  const flat = view === "flat";
  const drawSvg = createSvgRenderer(surface, extent, { grid, backdrop, flat, gridStep: pad?.step });
  let state = initialState(controls, localState);
  let pose = [...cameraViews[flat ? 0 : 3]];
  let scheduled = 0;
  let live;
  let pointer;
  let currentMarks = [];
  let activeCamera = cameraFrame(pose, extent);
  const round = (value, precision) => (Math.abs(value) < .5 * 10 ** -precision ? 0 : value).toFixed(precision);
  const valid = value => Number.isFinite(value) && Math.abs(value) <= numberLimit;
  const hideFeedback = () => {
    feedback.hidden = true;
    feedback.textContent = "";
    get("scene-result").removeAttribute("data-tone");
  };
  function message(text, success = false) {
    feedback.textContent = text;
    feedback.hidden = false;
    get("scene-result").dataset.tone = success ? "success" : "hint";
  }

  function useFallback() {
    live?.dispose();
    live = undefined;
    tray.hidden = true;
    tray.removeAttribute("tabindex");
    surface.removeAttribute("data-native");
    if (!flat) surface.tabIndex = 0;
    root.dataset.renderer = "svg";
  }
  useFallback();
  if (view === "3d" && globalThis.THREE) {
    const native = createWebGLRenderer(tray, globalThis.THREE, extent, marks, rig, () => { useFallback(); draw(); });
    if (native) {
      live = native;
      tray.hidden = false;
      tray.tabIndex = 0;
      tray.setAttribute("role", "group");
      tray.setAttribute("aria-label", surface.getAttribute("aria-label"));
      surface.setAttribute("data-native", "");
      surface.removeAttribute("tabindex");
      root.dataset.renderer = "webgl";
    }
  }

  function drawingState() {
    const values = state.values;
    applyDerived(values, derived);
    const person = readPose(rig, values);
    const evaluate = expression => evaluateExpression(expression, values);
    const vector = (items, fallback) => items.map((item, index) => {
      const value = evaluate(item);
      return valid(value) ? value : fallback[index];
    });
    const origin = [0, 0, 0], unit = [1, 1, 1];
    const selected = new Set(controls.filter(control => control.type === "choice").map(control =>
      control.options.find(option => option.value === values[control.id])?.target));
    const byId = new Map();
    const figures = marks.map(mark => {
      const parent = byId.get(mark.parent);
      const show = evaluate(mark.show);
      const offset = (mark.joint && person?.joints[mark.joint]) || origin;
      const item = { ...mark, selected: selected.has(mark.id), pickable: targets.has(mark.id), at: vector(mark.at, origin).map((value, i) => value + offset[i]), size: vector(mark.size, unit), rotate: vector(mark.rotate, origin),
        points: mark.curve ? readCurve(mark.curve, values).map(point => point.map(n => valid(n) ? n : 0)) :
          mark.points?.map(point => vector(point, origin)), parent, show: valid(show) && Boolean(show) && parent?.show !== false && (!mark.joint || Boolean(person)) };
      byId.set(mark.id, item);
      return item;
    });
    const traces = pad?.trace ? [{ points: state.trails.get(pad.id).map(([x, y]) => [x, y, 0]),
      side: pad.side ? (values[pad.side] ? 1 : 0) : undefined, color: pad.side && values[pad.side] ? "amber" : "blue" }] : [];
    if (pad) {
      figures.push({ id: "drag-handle", shape: "sphere", at: [values[pad.id + "X"], values[pad.id + "Y"], 0],
        rotate: origin, size: [extent / 18, extent / 18, extent / 18], show: true, color: "teal" });
    }
    return { figures, person, traces, evaluate };
  }

  function draw() {
    scheduled = 0;
    const { figures, person, traces, evaluate } = drawingState();
    currentMarks = figures;
    activeCamera = cameraFrame(pose, extent);
    if (live) {
      try { live.draw(figures, person, activeCamera); }
      catch { useFallback(); }
    }
    drawSvg(figures, person, traces, activeCamera, Boolean(live));
    readings.forEach((reading, index) => {
      const value = evaluate(reading.value);
      get("composition-reading-" + index).textContent = valid(value) ? round(value, reading.precision) : "—";
    });
  }
  function queueDraw() {
    if (!scheduled) scheduled = requestAnimationFrame(draw);
  }
  function redrawFromInput() {
    hideFeedback();
    queueDraw();
  }
  function writeChoice(control, index) {
    state.values[control.id] = control.options[index].value;
    get("composition-" + control.id).value = String(index);
    redrawFromInput();
  }
  for (const control of controls) {
    if (control.type === "pad") continue;
    const input = get("composition-" + control.id);
    if (control.type === "choice") input.addEventListener("change", () => writeChoice(control, Number(input.value)));
    else if (control.type === "action") input.addEventListener("click", () => {
      applyDerived(state.values, derived);
      readPose(rig, state.values);
      if (applyAction(state.values, control.set)) redrawFromInput();
      else message("That action gives no result at these settings.");
    });
    else input.addEventListener("input", () => {
      state.values[control.id] = input.valueAsNumber;
      get(input.id + "-value").textContent = input.value;
      redrawFromInput();
    });
  }

  function setCamera(index) {
    for (const [i, button] of cameraButtons.entries()) button.setAttribute("aria-pressed", String(i === index));
    if (index >= 0) pose = [...cameraViews[index]];
    queueDraw();
  }
  cameraButtons.forEach((button, index) => button.addEventListener("click", () => setCamera(index)));
  function movePointer(point) {
    if (point) move((point.x - sceneDimensions.width / 2) / activeCamera.scale,
      (sceneDimensions.height / 2 - point.y) / activeCamera.scale);
  }
  function move(x, y) {
    movePad(state, pad, x, y, extent);
    redrawFromInput();
  }
  function svgPoint(event) {
    const matrix = surface.getScreenCTM();
    if (!matrix) return null;
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  }
  function hit(event) {
    if (!targets.size) return;
    let id = live?.pick(event.clientX, event.clientY, targets) ?? event.target.closest?.("[data-mark]")?.dataset.mark;
    if (!id && !live && !flat) {
      const point = svgPoint(event);
      if (point) {
        const nearby = currentMarks.filter(mark => mark.show && targets.has(mark.id)).map(mark => {
          const [x, y, depth] = activeCamera.project(toWorld(mark, [0, 0, 0]));
          return { id: mark.id, distance: Math.hypot(x - point.x, y - point.y), depth };
        }).filter(mark => mark.distance <= 26).sort((a, b) => a.distance - b.distance || b.depth - a.depth);
        id = nearby[0]?.id;
      }
    }
    const option = targets.get(id);
    if (option) writeChoice(option.control, option.index);
  }
  for (const element of [surface, tray]) {
    element.addEventListener("keydown", event => {
      const key = arrowActions[event.key];
      if (!key || (!pad && flat)) return;
      event.preventDefault();
      const [x, y] = padDirection[key];
      if (pad) move(state.values[pad.id + "X"] + pad.step * x, state.values[pad.id + "Y"] + pad.step * y);
      else {
        pose = [(pose[0] + x * 8) % 360, Math.max(-89.9, Math.min(89.9, pose[1] + y * 8))];
        setCamera(-1);
      }
    });
    element.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0 || (flat && !pad)) return;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, pose: [...pose], moved: false };
      element.setPointerCapture(event.pointerId);
    });
    element.addEventListener("pointermove", event => {
      if (pointer?.id !== event.pointerId) return;
      const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
      pointer.moved ||= Math.hypot(dx, dy) > 3;
      if (!pointer.moved) return;
      if (pad) {
        movePointer(svgPoint(event));
      } else {
        pose = [(pointer.pose[0] + dx * .55) % 360, Math.max(-89.9, Math.min(89.9, pointer.pose[1] + dy * .55))];
        setCamera(-1);
      }
    });
    element.addEventListener("pointerup", event => {
      if (pointer?.id !== event.pointerId) return;
      if (!pointer.moved) {
        if (pad) {
          movePointer(svgPoint(event));
        } else hit(event);
      }
      pointer = undefined;
    });
    element.addEventListener("pointercancel", () => { pointer = undefined; });
    element.addEventListener("lostpointercapture", () => { pointer = undefined; });
  }
  if (flat && !pad) surface.addEventListener("click", hit);

  get("composition-reset").addEventListener("click", () => {
    state = initialState(controls, localState);
    for (const control of controls) {
      if (control.type === "pad" || control.type === "action") continue;
      const input = get("composition-" + control.id);
      input.value = String(control.start);
      if (control.type === "range") get(input.id + "-value").textContent = input.value;
    }
    if (!flat) setCamera(3);
    redrawFromInput();
  });
  get("composition-check")?.addEventListener("click", () => {
    applyDerived(state.values, derived);
    readPose(rig, state.values);
    const value = evaluateExpression(goal.when, state.values);
    if (!valid(value)) { message("That setting gives no result. Adjust the controls and try again."); return; }
    message(value ? goal.success : goal.hint, Boolean(value));
  });
  window.addEventListener("pagehide", () => {
    if (scheduled) cancelAnimationFrame(scheduled);
    live?.dispose();
  }, { once: true });
  draw();
}
