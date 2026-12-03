import { html } from "./recipeVisuals.mjs";

export function pathMarkup(segments) {
  return segments.map(({ op, points }) => op + points.map(point => point.join(" ")).join(" ")).join(" ");
}

function mountPath({ layer, box, segments, handles }, path) {
  const stage = document.getElementById("illustration-stage");
  const picker = document.getElementById("path-point");
  const reading = document.getElementById("path-reading");
  const axes = ["x", "y"];
  const sliders = axes.map(axis => document.getElementById("path-" + axis));
  const dots = [...stage.querySelectorAll("[data-handle]")];
  const outlines = stage.querySelectorAll('[data-outline="' + layer + '"]');
  const [left, top, width, height] = box;
  let selected = 0;

  const coordinate = ({ segment, point }) => segments[segment].points[point];
  const editable = (handle, axis) => handle.axis === "both" || handle.axis === axis;
  function setPoint(handle, values) {
    values.forEach((value, index) => {
      if (editable(handle, axes[index]) && Number.isFinite(value)) {
        coordinate(handle)[index] = Math.min(100, Math.max(0, Math.round(value)));
      }
    });
  }
  function draw() {
    const outline = path(segments);
    outlines.forEach(node => node.setAttribute("d", outline));
    dots.forEach((dot, index) => {
      const [x, y] = coordinate(handles[index]);
      dot.setAttribute("transform", `translate(${left + x * width / 100} ${top + y * height / 100})`);
      dot.dataset.selected = String(index === selected);
    });
    const handle = handles[selected];
    const point = coordinate(handle);
    picker.value = String(selected);
    sliders.forEach((slider, axis) => {
      slider.value = point[axis];
      slider.disabled = !editable(handle, axes[axis]);
    });
    reading.textContent = point.join(", ");
  }
  function save() {
    window.any?.saveState({ points: handles.map(handle => [...coordinate(handle)]), selected });
  }
  function localPosition(event) {
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(stage.getScreenCTM().inverse());
  }
  dots.forEach((dot, index) => {
    const handle = handles[index];
    let grip;
    dot.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      selected = index;
      grip = { start: localPosition(event), point: [...coordinate(handle)] };
      dot.setPointerCapture(event.pointerId);
      draw();
    });
    dot.addEventListener("pointermove", event => {
      if (!grip || !dot.hasPointerCapture(event.pointerId)) return;
      const position = localPosition(event);
      setPoint(handle, [
        grip.point[0] + (position.x - grip.start.x) * 100 / width,
        grip.point[1] + (position.y - grip.start.y) * 100 / height,
      ]);
      draw();
    });
    dot.addEventListener("lostpointercapture", () => { grip = undefined; save(); });
  });
  sliders.forEach(slider => slider.addEventListener("input", () => {
    setPoint(handles[selected], sliders.map(input => Number(input.value)));
    draw();
    save();
  }));
  picker.addEventListener("change", () => {
    selected = Number(picker.value);
    draw();
    save();
  });
  const state = window.any?.initialState;
  handles.forEach((handle, index) => {
    const point = state?.points?.[index];
    if (Array.isArray(point) && point.length === 2) setPoint(handle, point);
  });
  if (Number.isInteger(state?.selected) && handles[state.selected]) selected = state.selected;
  draw();
}

export function editablePath({ layer, segments, handles, landmarks = [] }, box) {
  const first = handles[0];
  const axis = first.axis === "y" ? 1 : 0;
  const point = segments[first.segment].points[first.point];
  const [left, top, width, height] = box;
  const translate = ([x, y]) => `translate(${left + x * width / 100} ${top + y * height / 100})`;
  const limits = point[axis] === 100 ? [0, 100] : [100, 0];
  const steps = limits.map(value => {
    const changed = [...point];
    changed[axis] = value;
    return { action: "key", control: axis ? "path-y" : "path-x", key: value ? "End" : "Home", verify: [
      { target: "path-reading", expected: changed.join(", ") },
      { target: "path-handle-0", attribute: "transform", expected: translate(changed) },
    ] };
  });
  const pins = landmarks.map(({ segment, point, label }, index) =>
    `<g transform="${translate(segments[segment].points[point])}"><title>${html(label)}</title><circle r="3" fill="var(--on-accent)"/><text y="1.25" text-anchor="middle" fill="var(--on-primary)" font-size="3.6">${index + 1}</text></g>`).join("");
  const dots = handles.map((_, index) =>
    `<g id="path-handle-${index}" data-handle style="touch-action:none;cursor:grab"><circle r="7" fill="transparent"/><circle r="2.4" fill="var(--surface-bright)" stroke="var(--canvas-teal)"/></g>`).join("");
  const key = landmarks.map(({ label }, index) => `${index + 1} · ${html(label)}`).join("　");
  const options = handles.map(({ label }, index) => `<option value="${index}">${html(label)}</option>`).join("");
  const sliders = ["X", "Y"].map(axis => `<label>${axis} (%)<input type="range" min="0" max="100" id="path-${axis.toLowerCase()}"/></label>`).join("");
  return {
    mount: mountPath, helper: pathMarkup, data: { layer, segments, handles, box }, steps,
    handles: pins + dots,
    controls: (key ? `<small class="path-key">${key}</small>` : "") +
      `<label>Control point <select id="path-point">${options}</select></label><div class="mix-doses">${sliders}</div>`,
    result: 'Position (%) · <strong id="path-reading"></strong>',
  };
}
