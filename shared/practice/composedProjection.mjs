import { toWorld } from "./composedGeometry.mjs";
import { surfaceRings, surfaceSides } from "./composedSurfaces.mjs";

const fullTurn = Math.PI * 2;
const radians = Math.PI / 180;
const width = 640;
const height = 360;
const viewRadius = 150;

export const cameraViews = [[0, 0], [90, 0], [0, 89.9], [32, 23]];
export const sceneDimensions = { width, height };

export const supportsCompactScene = ({ view = "flat", grid, backdrop, controls }) =>
  view === "flat" && !grid && !backdrop && !controls?.some(control => control.type === "pad");

function raisedProfile(points) {
  if (points.length < 5) return false;
  const [first, last] = [points[0], points.at(-1)];
  const tolerance = 1e-6 * Math.abs(last[0] - first[0]);
  if (tolerance === 0 || Math.abs(last[1] - first[1]) > tolerance) return false;
  const direction = Math.sign(last[0] - first[0]);
  let descending = false;
  return points.every(([x, y, z], index) => {
    if (index === 0) return true;
    const [priorX, priorY] = points[index - 1];
    if ((x - priorX) * direction <= tolerance || Math.abs(z - first[2]) > tolerance || y < first[1] - tolerance) return false;
    if (y < priorY - tolerance) descending = true;
    return !descending || y <= priorY + tolerance;
  }) && descending;
}

export function compactSceneHeight(span, scale) {
  return Math.min(height, Math.max(208, Math.ceil(span * scale + 108)));
}

export function containFlatScene(framing, viewportHeight, marks, rig, guides) {
  let x = 0, y = 0;
  function visit(point) {
    x = Math.max(x, Math.abs(point[0] - framing.center[0]));
    y = Math.max(y, Math.abs(point[1] - framing.center[1]));
  }
  for (const mark of marks) visitMarkPoints(mark, visit);
  if (rig) Object.values(rig.joints).forEach(visit);
  for (const guide of guides) {
    guide.points.forEach(visit);
    guide.arc.forEach(visit);
  }
  const scale = Math.min(framing.scale, (width / 2 - 54) / x, (viewportHeight / 2 - 47) / y);
  return scale < framing.scale ? { ...framing, scale } : framing;
}

export function cameraFrame([yaw, pitch], extent, framing) {
  const cy = Math.cos(yaw * radians), sy = Math.sin(yaw * radians);
  const cp = Math.cos(pitch * radians), sp = Math.sin(pitch * radians);
  const back = [sy * cp, sp, cy * cp];
  const right = [cy, 0, -sy];
  const up = [-sy * sp, cp, -cy * sp];
  const center = framing?.center ?? [0, 0, 0];
  // Fit the whole travel envelope, not just the current pose. A dragged part
  // stays under the pointer and a long horizontal assembly can fill the view.
  const span = axis => framing.spans.reduce((sum, size, i) => sum + Math.abs(size * axis[i]), 0);
  const zoom = framing?.zoom ?? 0;
  const scale = framing?.spans ? Math.min((width - 72 + 40 * zoom) / Math.max(.01, span(right)),
    (height - 50 + 22 * zoom) / Math.max(.01, span(up)), (440 + 80 * zoom) / extent) : framing?.scale ?? viewRadius / extent;
  return { back, scale, center, project: (point) => {
    const [x, y, z] = point.map((value, i) => value - center[i]);
    return [width / 2 + scale * (x * right[0] + y * right[1] + z * right[2]),
      height / 2 - scale * (x * up[0] + y * up[1] + z * up[2]),
      x * back[0] + y * back[1] + z * back[2]];
  } };
}

export function visitMarkPoints(mark, visit) {
  if (!mark.show || mark.shape === "group") return;
  if (mark.scale) {
    for (const point of mark.scale.base) visit(toWorld(mark, point));
    for (const tick of mark.scale.ticks) visit(toWorld(mark, tick.tip));
    return;
  }
  let points = mark.points;
  if (["lathe", "extrude", "tube"].includes(mark.shape)) points = surfaceRings(mark, 8).rings.flat();
  else if (mark.shape === "label") points = [[0, 0, 0]];
  if (points) {
    points.forEach(point => visit(toWorld(mark, point)));
    return;
  }
  const depth = mark.shape === "plane" ? [0] : [-.5, .5];
  for (const x of [-.5, .5]) for (const y of [-.5, .5]) for (const z of depth) visit(toWorld(mark, [x, y, z]));
}

const fillableShapes = new Set(["box", "plane", "polygon", "sphere"]);

export function inferOpaqueLayers(marks, opaque) {
  const surfaces = [];
  for (const mark of marks) {
    if (!mark.show || !fillableShapes.has(mark.shape) || mark.material === "glass" || mark.opacity !== undefined) continue;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    visitMarkPoints(mark, point => point.forEach((value, i) => {
      min[i] = Math.min(min[i], value);
      max[i] = Math.max(max[i], value);
    }));
    const area = (max[0] - min[0]) * (max[1] - min[1]);
    if (!(area > 0) || !Number.isFinite(area)) continue;
    for (const other of surfaces) {
      if (max[2] >= other.min[2] - 1e-7 && other.max[2] >= min[2] - 1e-7) continue;
      const overlapX = Math.min(max[0], other.max[0]) - Math.max(min[0], other.min[0]);
      const overlapY = Math.min(max[1], other.max[1]) - Math.max(min[1], other.min[1]);
      if (overlapX > 0 && overlapY > 0 && overlapX * overlapY >= .2 * Math.min(area, other.area)) {
        opaque.add(mark.id);
        opaque.add(other.id);
      }
    }
    surfaces.push({ min, max, area, id: mark.id });
  }
}

export function fitFraming(marks, rig, extent, guides = []) {
  const lows = [Infinity, Infinity, Infinity], highs = [-Infinity, -Infinity, -Infinity];
  function visit(point) {
    point.forEach((value, i) => {
      lows[i] = Math.min(lows[i], value);
      highs[i] = Math.max(highs[i], value);
    });
  }
  for (const mark of marks) {
    if (mark.shape !== "label" || mark.textScale !== undefined) visitMarkPoints(mark, visit);
  }
  if (rig) Object.values(rig.joints).forEach(visit);
  for (const guide of guides) guide.points.forEach(visit);
  if (!lows.every(Number.isFinite) || !highs.every(Number.isFinite)) return;
  return {
    center: lows.map((value, i) => (value + highs[i]) / 2),
    scale: Math.min(290 / Math.max(Math.hypot(...highs.map((value, i) => value - lows[i])), .01), 380 / extent),
  };
}

export function createSvgRenderer(svg, extent, { grid, backdrop, flat, gridStep, framing }) {
  const backdropLayer = svg.querySelector("#composition-grid");
  const art = svg.querySelector("#composition-art");
  const viewportTop = svg.viewBox.baseVal.y;
  const viewportBottom = viewportTop + svg.viewBox.baseVal.height;
  const node = (name, attrs = {}) => {
    const element = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    return element;
  };
  if (backdrop && globalThis.AnyArt?.bedroom?.src) {
    backdropLayer.append(node("image", { x: 0, y: 0, width, height, href: globalThis.AnyArt.bedroom.src, preserveAspectRatio: "xMidYMid meet" }));
  }
  if (grid && flat) {
    const { center: [ox, oy], scale, project } = cameraFrame(cameraViews[0], extent, framing);
    const spanX = (framing ? width / 2 - 22 : viewRadius) / scale;
    const spanY = (framing ? height / 2 - 22 : viewRadius) / scale;
    const target = Math.max(spanX, spanY) / 11;
    const magnitude = 10 ** Math.floor(Math.log10(target));
    const interval = magnitude * [1, 2, 5, 10].find(multiplier => multiplier * magnitude >= target);
    const unit = gridStep && extent / gridStep <= 24 ? gridStep : interval;
    const [left, top] = project([ox - spanX, oy + spanY, 0]);
    const [right, bottom] = project([ox + spanX, oy - spanY, 0]);
    const [xZero, yZero] = project([0, 0, 0]);
    const graph = [];
    for (let x = Math.ceil((ox - spanX) / unit) * unit; x <= ox + spanX; x += unit) {
      const px = project([x, 0, 0])[0];
      graph.push("M" + px + " " + top + "V" + bottom);
    }
    for (let y = Math.ceil((oy - spanY) / unit) * unit; y <= oy + spanY; y += unit) {
      const py = project([0, y, 0])[1];
      graph.push("M" + left + " " + py + "H" + right);
    }
    const axis = (xZero >= left && xZero <= right ? "M" + xZero + " " + top + "V" + bottom : "") +
      (yZero >= top && yZero <= bottom ? "M" + left + " " + yZero + "H" + right : "");
    backdropLayer.append(node("path", { d: graph.join(""), class: "composition-grid-line" }));
    if (axis) backdropLayer.append(node("path", { d: axis, class: "composition-grid-line composition-axis" }));
  }

  return function draw(marks, rig, traces, camera, overlayOnly, guides) {
    const { project } = camera;
    art.replaceChildren();
    function paint(points, parent, attributes, closed = false) {
      const screen = points.map(point => project(toWorld(parent, point)));
      return node(closed ? "polygon" : "polyline", { points: screen.map(([x, y]) => x + "," + y).join(" "), ...attributes });
    }
    function circle(parent, radius, attrs) {
      const [x, y] = project(toWorld(parent, [0, 0, 0]));
      return node("circle", { cx: x, cy: y, r: radius, ...attrs });
    }
    const labelBounds = [];
    const screenScale = Math.abs(svg.getScreenCTM()?.a ?? 1);
    const baseLabelSize = Math.max(19, 11 / Math.max(.25, screenScale));
    function label(name, transform, group) {
      const [x, y] = project(toWorld(transform, [0, 0, 0]));
      if (x < 0 || x > width || y < viewportTop || y > viewportBottom) return;
      const styled = transform.textScale !== undefined;
      const labelSize = baseLabelSize * (transform.textScale ?? 1);
      const text = node("text", { class: styled ? "composition-label composition-type" : "composition-label" });
      text.style.fontSize = labelSize + "px";
      text.textContent = name;
      group.append(text);
      const measured = Math.max(12, text.getComputedTextLength());
      const center = Math.max(8 + measured / 2, Math.min(width - 8 - measured / 2, x));
      const positions = [[0, -.58], [0, 1.21], [measured / 2 + 13, .26], [-measured / 2 - 13, .26], [0, -1.74], [0, 2.32]];
      if (styled) positions.unshift([0, .34]);
      for (const [dx, dy] of positions) {
        const px = center + dx;
        const baseline = y + dy * labelSize;
        const box = [px - measured / 2 - 4, baseline - labelSize, px + measured / 2 + 4, baseline + labelSize * .22];
        if (box[0] < 4 || box[1] < viewportTop + 4 || box[2] > width - 4 || box[3] > viewportBottom - 4 ||
            labelBounds.some(other => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1])) continue;
        labelBounds.push(box);
        text.setAttribute("x", px);
        text.setAttribute("y", baseline);
        text.setAttribute("text-anchor", "middle");
        return;
      }
      text.remove();
    }
    function scale(mark, group) {
      if (mark.pickable) group.append(paint(mark.scale.base, mark, { class: "composition-scale-hit" }));
      group.append(paint(mark.scale.base, mark, { class: "composition-scale-base" }));
      const minimumText = 10 / Math.max(.25, screenScale);
      const major = [], minor = [];
      mark.scale.ticks.forEach((tick, index) => {
        const key = mark.id + ":" + index;
        const { selected, pickable } = mark.tickChoices[index];
        const [px, py] = project(toWorld(mark, tick.point));
        const [tx, ty] = project(toWorld(mark, tick.tip));
        if (pickable) {
          const line = node("g", { "data-tick": key, "aria-hidden": "true", "data-pickable": "" });
          line.toggleAttribute("data-selected", selected);
          const points = px + "," + py + " " + tx + "," + ty;
          line.append(node("polyline", { points, class: "composition-scale-hit" }),
            node("polyline", { points, class: "composition-scale-tick", "data-major": tick.prominent }));
          group.append(line);
        } else {
          (tick.prominent ? major : minor).push("M" + px + "," + py + "L" + tx + "," + ty);
        }
        if (!tick.label) return;
        const dx = tx - px, dy = ty - py, length = Math.hypot(dx, dy);
        if (length < 2) return;
        const font = Math.max(15, minimumText);
        const opposite = mark.scale.labelSide === "opposite";
        const offset = (opposite ? -.66 : .66) * font / length;
        const x = (opposite ? px : tx) + dx * offset, y = (opposite ? py : ty) + dy * offset;
        const text = node("text", { class: "composition-scale-label", x, y, "font-size": font,
          "text-anchor": "middle", "dominant-baseline": "central" });
        text.textContent = tick.label;
        group.append(text);
        const measured = text.getComputedTextLength() / 2 + 3;
        const box = [x - measured, y - font / 2 - 2, x + measured, y + font / 2 + 2];
        if (box[0] < 4 || box[1] < viewportTop + 4 || box[2] > width - 4 || box[3] > viewportBottom - 4 ||
            labelBounds.some(other => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1])) text.remove();
        else labelBounds.push(box);
      });
      if (minor.length) group.prepend(node("path", { d: minor.join(""), class: "composition-scale-tick" }));
      if (major.length) group.prepend(node("path", { d: major.join(""), class: "composition-scale-tick", "data-major": "true" }));
    }
    const surfaceCount = marks.filter(mark => mark.show && ["lathe", "extrude", "tube"].includes(mark.shape)).length;
    const ringResolution = Math.max(8, Math.min(20, Math.floor(52 / Math.sqrt(Math.max(1, surfaceCount)))));
    function primitive(mark, group) {
      const fill = { class: "composition-fill" };
      const line = { class: "composition-line" };
      switch (mark.shape) {
        case "sphere": {
          const center = project(toWorld(mark, [0, 0, 0]));
          const axis = [[.5, 0, 0], [0, .5, 0], [0, 0, .5]].map(point =>
            project(toWorld(mark, point)).map((value, i) => value - center[i]));
          const [a, b, c] = axis.reduce(([xx, xy, yy], [x, y]) => [xx + x * x, xy + x * y, yy + y * y], [0, 0, 0]);
          const angle = Math.atan2(2 * b, a - c) / 2;
          const span = Math.hypot(a - c, 2 * b);
          if (span < 1e-6) {
            group.append(circle(mark, Math.max(2, Math.sqrt(a)), fill));
            break;
          }
          group.append(node("ellipse", { cx: center[0], cy: center[1],
            rx: Math.max(2, Math.sqrt(Math.max(0, (a + c + span) / 2))),
            ry: Math.max(2, Math.sqrt(Math.max(0, (a + c - span) / 2))),
            transform: "rotate(" + angle / radians + " " + center.slice(0, 2).join(" ") + ")", ...fill }));
          break;
        }
        case "plane": {
          group.append(paint([[-.5, -.5, 0], [.5, -.5, 0], [.5, .5, 0], [-.5, .5, 0]], mark, fill, true));
          break;
        }
        case "box": {
          const positions = [[-.5, -.5, -.5], [.5, -.5, -.5], [.5, .5, -.5], [-.5, .5, -.5],
            [-.5, -.5, .5], [.5, -.5, .5], [.5, .5, .5], [-.5, .5, .5]];
          const faces = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 4, 7, 3], [1, 5, 6, 2], [3, 2, 6, 7], [0, 1, 5, 4]];
          const depth = face => face.reduce((sum, i) => sum + project(toWorld(mark, positions[i]))[2], 0);
          faces.sort((a, b) => depth(a) - depth(b)).forEach(face => group.append(paint(face.map(i => positions[i]), mark, fill, true)));
          break;
        }
        case "cylinder":
        case "cone": {
          const ring = Array.from({ length: 28 }, (_, i) => {
            const angle = fullTurn * i / 28;
            return [Math.cos(angle) * .5, -.5, Math.sin(angle) * .5];
          });
          const peak = mark.shape === "cone";
          const top = ring.map(([x, , z]) => peak ? [0, .5, 0] : [x, .5, z]);
          group.append(paint(ring, mark, fill, true));
          for (let i = 0; i < ring.length; i++) {
            const next = (i + 1) % ring.length;
            group.append(paint([ring[i], ring[next], top[next], top[i]], mark, { class: "composition-facet" }, true));
          }
          if (!peak) group.append(paint(top, mark, fill, true));
          break;
        }
        case "torus": {
          const ring = Array.from({ length: 49 }, (_, i) => {
            const angle = fullTurn * i / 48;
            return [Math.cos(angle) * .5, Math.sin(angle) * .5, 0];
          });
          group.append(paint(ring, mark, { class: "composition-ring" }));
          break;
        }
        case "lathe":
        case "extrude":
        case "tube": {
          const count = mark.shape === "tube" ? Math.min(mark.points.length, Math.max(14, Math.floor(60 / Math.sqrt(surfaceCount)))) : mark.points.length;
          const pointsOnPath = count === mark.points.length ? mark.points :
            Array.from({ length: count }, (_, i) => mark.points[Math.round(i * (mark.points.length - 1) / (count - 1))]);
          const { rings, cap } = surfaceRings({ ...mark, points: pointsOnPath }, ringResolution);
          const points = rings.flat().map(point => project(toWorld(mark, point)));
          const faces = surfaceSides(rings).map(face => face.map(index => points[index]));
          if (cap) {
            faces.push(points.slice(0, rings[0].length).reverse(), points.slice(-rings[0].length));
          }
          function depth(face) {
            return face.reduce((sum, point) => sum + point[2], 0) / face.length;
          }
          faces.sort((a, b) => depth(a) - depth(b)).forEach(face => {
            const [a, b, c] = face;
            const faceLight = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
            if (faceLight < .003) return;
            const lighting = Math.max(50, Math.min(93, 72 - depth(face) * 2 + (a[1] - b[1]) * .18));
            group.append(node("polygon", { class: "composition-solid", points: face.map(([x, y]) => x + "," + y).join(" "),
              style: "fill:color-mix(in srgb,currentColor " + lighting + "%,var(--paper));" }));
          });
          break;
        }
        case "path": {
          const stroke = paint(mark.points, mark, line);
          if (flat && !grid && !backdrop && mark.opacity !== undefined && !mark.curve && !mark.parent && raisedProfile(mark.points)) {
            group.append(node("polygon", { class: "composition-profile", points: stroke.getAttribute("points"), "aria-hidden": "true" }));
          }
          group.append(stroke);
          break;
        }
        case "polygon":
          group.append(paint(mark.points, mark, fill, true));
          break;
      }
    }
    const layers = marks.filter(mark => mark.show).map(mark => {
      const center = [0, 0, 0];
      if (mark.points?.length) for (const point of mark.points) {
        point.forEach((value, i) => { center[i] += value / mark.points.length; });
      }
      return { mark, depth: project(toWorld(mark, center))[2] };
    });
    for (const { mark } of layers.sort((a, b) => a.depth - b.depth)) {
      const group = node("g", { "data-mark": mark.id, "data-color": mark.color ?? "blue" });
      if (mark.material) group.dataset.material = mark.material;
      group.toggleAttribute("data-selected", mark.selected);
      if (mark.opacity !== undefined) group.setAttribute("opacity", mark.opacity);
      group.toggleAttribute("data-pickable", mark.pickable);
      if (mark.draggable) group.setAttribute("data-draggable", "");
      if (!overlayOnly && !mark.scale) primitive(mark, group);
      art.append(group);
      if (mark.scale) scale(mark, group);
      if (mark.shape === "label") label(mark.label, mark, group);
    }
    if (rig && !overlayOnly) {
      const group = node("g", { "data-color": rig.color ?? "teal" });
      const solid = rig.style === "solid";
      const links = rig.links.map(([start, end], index) => {
        const points = [rig.joints[start], rig.joints[end]];
        const depth = points.reduce((sum, point) => sum + project(point)[2], 0) / 2;
        return { points, depth, width: rig.widths?.[index] };
      }).sort((a, b) => a.depth - b.depth);
      for (const { points, width } of links) group.append(paint(points, null, solid ?
        { class: "composition-limb", "stroke-width": Math.max(4, width * rig.scale * camera.scale) } :
        { class: "composition-bone" }));
      for (const [name, point] of Object.entries(rig.joints)) {
        const radius = solid && name === "head" ? Math.max(8, rig.scale * camera.scale * .31) : name === "head" ? 11 : 4;
        group.append(circle({ at: point, rotate: [0, 0, 0], size: [1, 1, 1] }, radius,
          { class: solid && name === "head" ? "composition-solid" : "composition-joint", "data-joint": name }));
      }
      art.append(group);
    }
    for (const { points, side, color } of traces) {
      if (points.length < 2) continue;
      const group = node("g", { "data-color": color });
      if (side === undefined) group.append(paint(points, null, { class: "composition-trace" }));
      else for (let i = 1; i < points.length; i++) {
        if ((i - 1) % 2 === side) group.append(paint([points[i - 1], points[i]], null, { class: "composition-trace" }));
      }
      art.append(group);
    }
    for (const guide of guides) {
      const group = node("g", { "data-measure": guide.id, class: "composition-measure", "aria-hidden": "true" });
      group.append(paint(guide.points, null, { class: "composition-measure-line" }));
      if (guide.arc.length) group.append(paint(guide.arc, null, { class: "composition-measure-arc" }));
      for (const point of guide.points) {
        const [cx, cy] = project(point);
        group.append(node("circle", { cx, cy, r: 4, class: "composition-measure-point" }));
      }
      art.append(group);
    }
  };
}
