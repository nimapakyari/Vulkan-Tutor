import { resolveSceneGeometry, toWorld } from "./composedGeometry.mjs";

const origin = [0, 0, 0];
const clamp = n => Math.min(1, Math.max(0, n));

export function handleDetail(handle, value) {
  return handle.stops?.findLast(stop => value + 1e-8 >= stop.at)?.note ?? handle.detail;
}

// Sample once per gesture in the current camera, including the point under the grip.
// Only the part and its ancestors can affect its transformation.
export function handleTrack(scene, control, values, camera) {
  const { handle, min, max, step } = control;
  const byId = new Map(scene.marks.map(mark => [mark.id, mark]));
  const marks = [];
  for (let mark = byId.get(handle.mark); mark; mark = byId.get(mark.parent)) marks.unshift(mark);
  const local = { marks, derived:scene.derived, rig:scene.rig };
  const n = Math.round((max - min) / step);
  const samples = Math.min(24, n);
  const positions = new Set([values[control.id], ...(handle.stops ?? []).map(stop => stop.at)]);
  for (let i = 0; i <= samples; i++) {
    positions.add(i === samples ? max : Number((min + Math.round(i * n / samples) * step).toPrecision(14)));
  }
  const track = [];
  for (const value of [...positions].sort((a,b) => a - b)) {
    const { figures } = resolveSceneGeometry(local, { ...values, [control.id]:value });
    const part = figures.at(-1);
    if (!part?.show) return [];
    const [x,y] = camera.project(toWorld(part, handle.anchor ?? origin));
    if (!Number.isFinite(x + y)) return [];
    track.push({ value, x, y });
  }
  // An edge-on track cannot give an unambiguous drag direction. Keep tap, orbit and the slider.
  return track.some(point => Math.hypot(point.x - track[0].x, point.y - track[0].y) > 4) ? track : [];
}

// Choose the nearest projected segment, preserving continuity at a crossing.
// Quantize with the exact same step as the keyboard range and playback.
export function handleValue(track, { min, max, step }, x, y, previous) {
  let nearest = Infinity, result = previous;
  for (let index = 1; index < track.length; index++) {
    const a = track[index - 1], b = track[index];
    const dx = b.x - a.x, dy = b.y - a.y;
    const length2 = dx * dx + dy * dy;
    if (length2 < 1e-8) continue;
    const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / length2);
    const value = a.value + t * (b.value - a.value);
    const distance = Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
    if (distance + 1e-5 < nearest || Math.abs(distance - nearest) < 1e-5 && Math.abs(value - previous) < Math.abs(result - previous)) {
      nearest = distance;
      result = value;
    }
  }
  const snapped = min + Math.round((result - min) / step) * step;
  return Math.min(max, Math.max(min, Number(snapped.toPrecision(14))));
}

export function mountHandles(scene, surface, pickTargets, reducedMotion, setRange) {
  const controls = scene.controls.filter(control => control.handle);
  if (!controls.length) return;
  const layer = document.createElementNS(surface.namespaceURI, "g");
  layer.setAttribute("class", "composition-handles");
  layer.setAttribute("aria-hidden", "true");
  surface.append(layer);
  const add = (name, parent, attrs = {}) => {
    const element = document.createElementNS(surface.namespaceURI, name);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    parent.append(element);
    return element;
  };
  const guide = add("polyline", layer);
  const stops = add("g", layer, { class:"composition-stops" });
  const grips = controls.map(control => {
    const node = add("g", layer, { "data-handle":control.id });
    add("circle", node, { r:"11" });
    add("circle", node, { r:"4" });
    return { control, node, index:scene.marks.findIndex(mark => mark.id === control.handle.mark) };
  });
  const draggable = new Map();
  for (const mark of scene.marks) {
    // A named child with its own behavior wins over its parent.
    const grip = grips.find(item => item.control.handle.mark === mark.id) ??
      (!pickTargets.has(mark.id) && draggable.get(mark.parent));
    if (grip) draggable.set(mark.id, grip);
  }
  let motion, active;
  function paint(figures, camera) {
    for (const grip of grips) {
      const part = figures[grip.index];
      grip.node.style.display = part.show ? "" : "none";
      grip.location = part.show ? camera.project(toWorld(part, grip.control.handle.anchor ?? origin)) : null;
      if (grip.location) grip.node.setAttribute("transform", "translate(" + grip.location.slice(0, 2).join(" ") + ")");
    }
  }
  function stop() {
    if (motion) cancelAnimationFrame(motion);
    motion = 0;
    active?.node.removeAttribute("data-engaged");
    active = undefined;
    guide.removeAttribute("points");
    stops.replaceChildren();
    surface.parentElement.removeAttribute("data-handling");
  }
  function begin(event, point, values, camera, live) {
    if (!point) return;
    let selected;
    const radius = 15 / Math.max(.25, surface.getScreenCTM()?.a ?? 1);
    let distance = radius;
    for (const grip of grips) {
      if (!grip.location) continue;
      const [x, y] = grip.location;
      const d = Math.hypot(x - point.x, y - point.y);
      if (d < distance) { selected = grip; distance = d; }
    }
    if (!selected) {
      const id = live ? live.pick(event.clientX, event.clientY, draggable, true) :
        event.target.closest("[data-mark]")?.dataset.mark;
      selected = draggable.get(id);
    }
    if (!selected?.location) return;
    stop();
    active = selected;
    active.node.setAttribute("data-engaged", "");
    surface.parentElement.setAttribute("data-handling", "");
    const { control, location } = active;
    const track = handleTrack(scene, control, values, camera);
    guide.setAttribute("points", track.map(({x,y}) => x + "," + y).join(" "));
    for (const stop of control.handle.stops ?? []) {
      const sample = track.find(point => point.value === stop.at);
      if (sample) add("circle", stops, { cx:sample.x, cy:sample.y, r:4 });
    }
    return { control, track, dx:location[0] - point.x, dy:location[1] - point.y };
  }
  function drag({ control, track, dx, dy }, point, values) {
    if (!point || !track.length) return;
    const from = values[control.id];
    const value = handleValue(track, control, point.x + dx, point.y + dy, from);
    if (value !== from) setRange(control, value);
  }
  function toggle({control}, values) {
    const from = values[control.id];
    const end = from === control.max ? control.min : control.max;
    const start = performance.now();
    const duration = 180 + 200 * Math.abs(end - from) / (control.max - control.min);
    function frame(now) {
      const t = reducedMotion.matches ? 1 : clamp((now - start) / duration);
      const value = from + (end - from) * t * t * (3 - 2 * t);
      setRange(control, value);
      if (t < 1) motion = requestAnimationFrame(frame);
      else stop();
    }
    frame(start);
  }
  return { paint, begin, drag, toggle, stop, draggable };
}
