const fullTurn = Math.PI * 2;
const radians = Math.PI / 180;
const width = 640;
const height = 360;
const viewRadius = 150;

export const cameraViews = [[0, 0], [90, 0], [0, 89.9], [32, 23]];
export const sceneDimensions = { width, height };

export function cameraFrame([yaw, pitch], extent) {
  const cy = Math.cos(yaw * radians), sy = Math.sin(yaw * radians);
  const cp = Math.cos(pitch * radians), sp = Math.sin(pitch * radians);
  const back = [sy * cp, sp, cy * cp];
  const right = [cy, 0, -sy];
  const up = [-sy * sp, cp, -cy * sp];
  const scale = viewRadius / extent;
  return { back, scale, project: ([x, y, z]) => [
    width / 2 + scale * (x * right[0] + y * right[1] + z * right[2]),
    height / 2 - scale * (x * up[0] + y * up[1] + z * up[2]),
    x * back[0] + y * back[1] + z * back[2],
  ] };
}

export function toWorld(transform, coordinate) {
  if (!transform) return coordinate;
  const [rx, ry, rz] = transform.rotate.map(angle => angle * radians);
  const [x0, y0, z0] = coordinate.map((n, i) => n * transform.size[i]);
  const x1 = x0 * Math.cos(rz) - y0 * Math.sin(rz), y1 = x0 * Math.sin(rz) + y0 * Math.cos(rz);
  const x2 = x1 * Math.cos(ry) + z0 * Math.sin(ry), z1 = -x1 * Math.sin(ry) + z0 * Math.cos(ry);
  const y2 = y1 * Math.cos(rx) - z1 * Math.sin(rx), z2 = y1 * Math.sin(rx) + z1 * Math.cos(rx);
  return toWorld(transform.parent, [x2 + transform.at[0], y2 + transform.at[1], z2 + transform.at[2]]);
}

export function createSvgRenderer(svg, extent, { grid, backdrop, flat, gridStep }) {
  const backdropLayer = svg.querySelector("#composition-grid");
  const art = svg.querySelector("#composition-art");
  const node = (name, attrs = {}) => {
    const element = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
    return element;
  };
  if (backdrop && globalThis.AnyArt?.bedroom?.src) {
    backdropLayer.append(node("image", { x: 0, y: 0, width, height, href: globalThis.AnyArt.bedroom.src, preserveAspectRatio: "xMidYMid meet" }));
  }
  if (grid && flat) {
    const step = gridStep && extent / gridStep <= 24 ? gridStep : Math.max(1, Math.ceil(extent / 12));
    for (let n = -Math.floor(extent / step) * step; n <= extent; n += step) {
      const px = width / 2 + n * viewRadius / extent, py = height / 2 - n * viewRadius / extent;
      backdropLayer.append(node("path", { d: "M" + px + " " + (height / 2 - viewRadius) + "V" + (height / 2 + viewRadius) +
        "M" + (width / 2 - viewRadius) + " " + py + "H" + (width / 2 + viewRadius), class: "composition-grid-line" }));
    }
    const axis = node("path", { d: "M" + width / 2 + " " + (height / 2 - viewRadius) + "V" + (height / 2 + viewRadius) +
      "M" + (width / 2 - viewRadius) + " " + height / 2 + "H" + (width / 2 + viewRadius), class: "composition-grid-line composition-axis" });
    backdropLayer.append(axis);
  }

  return function draw(marks, rig, traces, camera, overlayOnly) {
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
    function label(name, transform, group) {
      const [x, y] = project(toWorld(transform, [0, 0, 0]));
      if (x < 15 || x > width - 15 || y < 23 || y > height - 14) return;
      const text = node("text", { x, y: y - 10, "text-anchor": x > 535 ? "end" : x < 105 ? "start" : "middle",
        class: "composition-label" });
      text.textContent = name;
      group.append(text);
    }
    function primitive(mark, group) {
      const fill = { class: "composition-fill" };
      const line = { class: "composition-line" };
      switch (mark.shape) {
        case "sphere": {
          const axis = [[.5, 0, 0], [0, .5, 0], [0, 0, .5]];
          const origin = project(toWorld(mark, [0, 0, 0]));
          const radius = Math.max(2, ...axis.map(point => {
            const end = project(toWorld(mark, point));
            return Math.hypot(end[0] - origin[0], end[1] - origin[1]);
          }));
          group.append(circle(mark, radius, fill));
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
        case "path":
          group.append(paint(mark.points, mark, line));
          break;
        case "polygon":
          group.append(paint(mark.points, mark, fill, true));
          break;
      }
    }
    for (const mark of marks.filter(mark => mark.show).toSorted((a, b) =>
      project(toWorld(a, [0, 0, 0]))[2] - project(toWorld(b, [0, 0, 0]))[2])) {
      const group = node("g", { "data-mark": mark.id, "data-color": mark.color ?? "blue" });
      group.toggleAttribute("data-selected", mark.selected);
      group.toggleAttribute("data-pickable", mark.pickable);
      if (!overlayOnly) primitive(mark, group);
      if (mark.shape === "label") label(mark.label, mark, group);
      art.append(group);
    }
    if (rig && !overlayOnly) {
      const group = node("g", { "data-color": rig.color ?? "teal" });
      for (const [start, end] of rig.links) group.append(paint([rig.joints[start], rig.joints[end]], null, { class: "composition-bone" }));
      for (const [name, point] of Object.entries(rig.joints)) group.append(circle({ at: point, rotate: [0, 0, 0],
        size: [1, 1, 1] }, name === "head" ? 11 : 4, { class: "composition-joint", "data-joint": name }));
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
  };
}
