import { Euler, Matrix4, Vector3 } from "three";
import { opacityOf, positionOf, sceneColor, sizeOf, vectorOf, viewBounds, visibleNode } from "./view.mjs";
import { sampleSceneSurface } from "./state.ts";
import { chartSeriesColor, sceneOverlayLabel } from "./layout.ts";
import { drawRuler } from "./ruler.ts";
import { histogramData, histogramInterval } from "./histogram.ts";

const svgNamespace = "http://www.w3.org/2000/svg";
let surfaceCount = 0;
const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
const displayColor = value => `color-mix(in srgb, ${sceneColor(value)} var(--scene-plot-color-strength), var(--scene-plot-darken))`;

function svgElement(name, attributes = {}, text) {
  const element = document.createElementNS(svgNamespace, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  if (text !== undefined) element.textContent = text;
  return element;
}

function line(x1, y1, x2, y2, stroke, width = 1) {
  return svgElement("line", { x1, y1, x2, y2, stroke, "stroke-width": width, "vector-effect": "non-scaling-stroke" });
}

function label(x, y, text, size, anchor = "middle", color = "var(--scene-plot-text)", halo = true) {
  return svgElement("text", { x, y: -y, "text-anchor": anchor, "dominant-baseline": "middle", fill: color, "font-size": size,
    ...(halo && { "paint-order": "stroke", stroke: "var(--scene-plot-halo)", "stroke-width": size * .11 }) }, text);
}

function tickValues(low, high, minimumStep = 0) {
  const span = (high - low) / 5;
  const magnitude = 10 ** Math.floor(Math.log10(span));
  const size = span / magnitude;
  const step = Math.max(minimumStep, (size > 5 ? 10 : size > 2 ? 5 : size > 1 ? 2 : 1) * magnitude);
  const values = [];
  for (let value = Math.ceil(low / step) * step; value <= high + step * 1e-8 && values.length < 20; value += step) values.push(value);
  return values;
}

function plotAxes(node, origin, size, bounds, unit, axisUnit) {
  const [vx, vy, vw, vh] = bounds;
  const [requestedWidth, requestedHeight] = node.size ? size : [vw * .78, vh * .7];
  const [cx, cy] = node.position ? origin : [vx + vw * .54, vy + vh * .53];
  const [xmin, xmax] = node.xDomain, [ymin, ymax] = node.yDomain;
  const horizontal = node.categories ?? tickValues(xmin, xmax).map(at => ({ at, label: numberFormat.format(at) }));
  const vertical = tickValues(ymin, ymax, node.histogram ? 1 : 0).map(at => ({ at, label: numberFormat.format(at) }));
  const widest = ticks => Math.max(0, ...ticks.map(tick => tick.label.length));
  const horizontalPadding = Math.min(vw * .15, axisUnit * (.34 + .24 * widest(horizontal)));
  const leftPadding = Math.max(horizontalPadding, Math.min(vw * .25, axisUnit * (.72 + .48 * widest(vertical))));
  const bottomPadding = Math.min(vh * .24, axisUnit * (node.xLabel ? 2.32 : 1.28));
  const topPadding = Math.min(vh * .22, axisUnit * (node.yLabel ? 1.6 : .65));
  const width = Math.min(requestedWidth, vw - leftPadding - horizontalPadding);
  const height = Math.min(requestedHeight, vh - bottomPadding - topPadding);
  const left = Math.max(vx + leftPadding, Math.min(cx - width / 2, vx + vw - width - horizontalPadding));
  const bottom = Math.max(vy + bottomPadding, Math.min(cy - height / 2, vy + vh - height - topPadding));
  const right = left + width, top = bottom + height;
  const x = value => left + (value - xmin) / (xmax - xmin) * width;
  const y = value => bottom + (value - ymin) / (ymax - ymin) * height;
  const guides = svgElement("g", { transform: "scale(1 -1)" });
  const labels = svgElement("g");
  const xAxis = Math.max(left, Math.min(right, x(0)));
  const yAxis = Math.max(bottom, Math.min(top, y(0)));
  guides.append(svgElement("rect", { x: left, y: bottom, width, height, rx: unit * .2, fill: "var(--scene-plot-bg)", "fill-opacity": .52,
    stroke: "var(--scene-plot-grid)", "vector-effect": "non-scaling-stroke" }));
  for (const tick of horizontal) {
    const at = x(tick.at);
    guides.append(line(at, bottom, at, top, "var(--scene-plot-grid)"));
    labels.append(label(at, bottom - axisUnit * .72, tick.label, axisUnit * .75));
  }
  for (const tick of vertical) {
    const at = y(tick.at);
    guides.append(line(left, at, right, at, "var(--scene-plot-grid)"));
    labels.append(label(left - axisUnit * .45, at, tick.label, axisUnit * .75, "end"));
  }
  guides.append(line(left, yAxis, right, yAxis, "var(--scene-plot-axis)"), line(xAxis, bottom, xAxis, top, "var(--scene-plot-axis)"));
  if (node.xLabel) labels.append(label(right, bottom - axisUnit * 1.64, node.xLabel, axisUnit * .85, "end"));
  if (node.yLabel) labels.append(label(left, top + axisUnit * .9, node.yLabel, axisUnit * .85, "start"));
  return { guides, labels, x, y, left, bottom, right, top, width, height, yAxis };
}

function drawGraph(node, origin, size, bounds, engine, unit, axisUnit, cursors) {
  const { guides, labels, x, y, top, bottom, height, left, width } = plotAxes(node, origin, size, bounds, unit, axisUnit);
  const [xmin, xmax] = node.xDomain;
  let path = "", lastX, lastY;
  for (let index = 0; index <= 180; index += 1) {
    const input = xmin + (xmax - xmin) * index / 180;
    const value = engine.evaluateGraph(node.id, input);
    if (!Number.isFinite(value)) {
      lastX = lastY = undefined;
      continue;
    }
    const plotY = y(value), plotX = x(input);
    if (!Number.isFinite(plotY) || Math.abs(plotY) > 1e6) {
      lastX = lastY = undefined;
      continue;
    }
    if (lastX !== undefined && Math.abs(lastY - plotY) < height * .8) {
      const lowest = Math.min(lastY, plotY), highest = Math.max(lastY, plotY);
      if (highest >= bottom && lowest <= top) {
        const clippedFrom = Math.max(bottom, Math.min(top, lastY));
        const clippedTo = Math.max(bottom, Math.min(top, plotY));
        const diff = plotY - lastY;
        const fromX = diff ? lastX + (plotX - lastX) * (clippedFrom - lastY) / diff : lastX;
        const toX = diff ? lastX + (plotX - lastX) * (clippedTo - lastY) / diff : plotX;
        path += `M${fromX} ${clippedFrom}L${toX} ${clippedTo}`;
      }
    }
    lastX = plotX;
    lastY = plotY;
  }
  guides.append(svgElement("path", { d: path, fill: "none", stroke: displayColor(node.color), "stroke-width": 2.7,
    "stroke-linecap": "round", "vector-effect": "non-scaling-stroke", "data-scene-graph": node.id }));
  if (node.cursor) {
    const read = engine.getState().values[node.cursor.parameter];
    const value = engine.evaluateGraph(node.id, read);
    const cursorX = x(read);
    const mark = svgElement("g", { "data-scene-plot-cursor": node.id, "data-scene-cursor-value": read,
      ...(node.cursor.draggable && { "data-node": node.id, "data-scene-cursor-drag": "" }) });
    mark.append(svgElement("line", { x1: cursorX, y1: bottom, x2: cursorX, y2: top, stroke: "var(--scene-plot-selected)",
      "stroke-width": 1.4, "stroke-dasharray": "4 4", "vector-effect": "non-scaling-stroke" }));
    if (Number.isFinite(value) && value >= node.yDomain[0] && value <= node.yDomain[1]) {
      mark.append(svgElement("circle", { cx: cursorX, cy: y(value), r: unit * .47, fill: "var(--scene-plot-selected)",
        stroke: "var(--scene-paper)", "stroke-width": 2, "vector-effect": "non-scaling-stroke" }));
    }
    if (node.cursor.draggable) {
      cursors.set(node.id, { left, width, xmin, xmax });
      mark.append(svgElement("line", { x1: cursorX, y1: bottom, x2: cursorX, y2: top, stroke: "transparent",
        "stroke-width": 26, "vector-effect": "non-scaling-stroke" }));
    }
    guides.append(mark);
  }
  return [guides, labels];
}

function chartMarks(id, { guides, left, bottom, width, height }) {
  const clipId = `clip-${id}`;
  const clip = svgElement("clipPath", { id: clipId });
  clip.append(svgElement("rect", { x: left, y: bottom, width, height }));
  const plot = svgElement("g", { "clip-path": `url(#${clipId})`, "data-scene-data-chart": id });
  guides.append(clip, plot);
  return plot;
}

function drawHistogram(node, origin, size, bounds, engine, unit, axisUnit, selectedPoint) {
  const data = histogramData(node.histogram, node.xDomain, engine.evaluate);
  const countMax = Math.max(node.yDomain[1], data?.maxCount ?? 0);
  const axes = plotAxes({ ...node, yLabel: node.yLabel ?? "Count", yDomain: [0, countMax] }, origin, size, bounds, unit, axisUnit);
  const { guides, labels, x, y, bottom, height } = axes;
  const background = guides.firstElementChild;
  background.dataset.histogramBounds = node.id;
  background.dataset.xMin = node.xDomain[0];
  background.dataset.xMax = node.xDomain[1];
  background.dataset.yMin = 0;
  background.dataset.yMax = countMax;
  const plot = chartMarks(node.id, axes);
  plot.dataset.sceneHistogram = node.id;
  if (!data) return [guides, labels];

  const firstPopulated = data.bins.findIndex((_, index) => data.groups.some(group => group.members[index].length));
  const selected = String(selectedPoint ?? Math.max(0, firstPopulated));
  data.bins.forEach((bin, index) => {
    plot.append(svgElement("rect", {
      x: x(bin.lower), y: bottom, width: x(bin.upper) - x(bin.lower), height,
      fill: "var(--scene-plot-selected)", "fill-opacity": .09,
      "data-histogram-hit": index, "data-chart-point": index,
      ...(selected === String(index) && { "data-histogram-active": "" }),
    }));
  });
  data.groups.forEach((group, groupIndex) => {
    const color = displayColor(chartSeriesColor(group.color, groupIndex));
    const series = svgElement("g", { "data-chart-series": group.id, "data-histogram-group": group.id });
    data.bins.forEach((bin, index) => {
      const count = group.members[index].length;
      const mark = svgElement("rect", {
        x: x(bin.lower), y: bottom, width: x(bin.upper) - x(bin.lower), height: y(count) - bottom,
        fill: color, "fill-opacity": data.groups.length === 1 ? .75 : .25,
        stroke: color, "stroke-width": count ? 1.4 : 0, "vector-effect": "non-scaling-stroke",
        ...(groupIndex > 0 && { "stroke-dasharray": groupIndex === 1 ? "6 3" : "2 3" }),
        "data-histogram-bin": index, "data-chart-point": index, "data-bin-lower": bin.lower, "data-bin-upper": bin.upper,
        "data-bin-count": count, ...(bin.final && { "data-bin-final": "" }),
        ...(selected === String(index) && { "data-chart-current": "" }),
      });
      mark.append(svgElement("title", {}, `${group.label} · ${histogramInterval(bin, node.histogram.unit)} · ${count}`));
      series.append(mark);
    });
    plot.append(series);
  });
  return [guides, labels];
}

function drawDataChart(node, origin, size, bounds, engine, unit, axisUnit, selectedPoint, brushes) {
  if (node.histogram) return drawHistogram(node, origin, size, bounds, engine, unit, axisUnit, selectedPoint);
  const axes = plotAxes(node, origin, size, bounds, unit, axisUnit);
  const { guides, labels, x, y, left, bottom, top, width, height, yAxis } = axes;
  const plot = chartMarks(node.id, axes);
  if (node.brush) {
    const [xmin, xmax] = node.xDomain;
    brushes.set(node.id, { left, width, xmin, xmax });
    plot.append(svgElement("rect", { x: left, y: bottom, width, height, fill: "transparent" }));
    const span = engine.getState().chartRanges?.[node.id];
    if (span) {
      const [from, to] = span.map(x);
      plot.append(svgElement("rect", { x: from, y: bottom, width: to - from, height, fill: "var(--scene-plot-selected)", "fill-opacity": .12,
        "pointer-events": "none", "data-scene-brush-range": node.id }));
      for (const edge of new Set([from, to])) {
        const handle = line(edge, bottom, edge, top, "var(--scene-plot-selected)", 1.4);
        handle.setAttribute("pointer-events", "none");
        plot.append(handle);
      }
    }
  }
  const slots = [...new Set(node.series.flatMap(series => series.points.map(([value]) => value)))].sort((a, b) => a - b);
  const spacing = slots.slice(1).reduce((min, value, i) => Math.min(min, x(value) - x(slots[i])), width * .4);
  const groupWidth = spacing * .73;
  const barWidth = groupWidth / node.series.length;
  const category = new Map((node.categories ?? []).map(item => [item.at, item.label]));
  node.series.forEach((series, index) => {
    if (series.visible !== undefined && !engine.evaluate(series.visible)) return;
    const markKind = series.mark ?? node.mark;
    const color = displayColor(chartSeriesColor(series.color, index));
    const points = series.points.map(([a, b]) => [a, engine.evaluate(b)]).filter(([, value]) => Number.isFinite(value));
    const group = svgElement("g", { "data-chart-series": series.id });
    plot.append(group);
    if (markKind === "line" && points.length > 1) {
      const sorted = [...points].sort(([a], [b]) => a - b);
      group.append(svgElement("polyline", { points: sorted.map(([a, b]) => `${x(a)},${y(b)}`).join(" "),
        fill: "none", stroke: color, "stroke-width": "2.5", "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke" }));
    }
    for (const [a, b] of points) {
      const px = x(a), py = y(b);
      const lineHandle = series.mark === "line";
      if (py < bottom || py > top || (lineHandle && !node.inspection)) continue;
      const mark = markKind === "bar" ? svgElement("rect", { x: px - groupWidth / 2 + barWidth * index, y: Math.min(py, yAxis),
        width: barWidth * .88, height: Math.abs(py - yAxis), rx: Math.min(unit * .11, barWidth * .14), fill: color }) :
        svgElement("circle", { cx: px, cy: py, r: unit * .15, fill: lineHandle ? "transparent" : color,
          stroke: lineHandle ? "none" : "var(--scene-plot-halo)", "stroke-width": unit * .055 });
      if (node.inspection) {
        mark.dataset.chartPoint = a;
        mark.toggleAttribute("data-chart-current", selectedPoint === String(a));
      }
      mark.append(svgElement("title", {}, `${series.label} · ${category.get(a) ?? numberFormat.format(a)} · ${numberFormat.format(b)}`));
      group.append(mark);
    }
  });
  return [guides, labels];
}

function regularShape(node, width, height) {
  if (node.kind === "sphere" || node.kind === "torus") {
    return svgElement("ellipse", { rx: width / 2, ry: height / 2, ...(node.kind === "torus" ? { "fill-opacity": 0, "stroke-width": 3 } : {}) });
  }
  if (node.kind === "cone") return svgElement("path", { d: `M${-width / 2},${-height / 2}L0,${height / 2}L${width / 2},${-height / 2}Z` });
  if (node.kind === "cylinder") {
    const x = width / 2, y = height / 2, cap = Math.min(width * .18, height * .15);
    return svgElement("path", { d: `M${-x},${-y + cap}a${x},${cap} 0 0 0 ${width},0V${y - cap}a${x},${cap} 0 0 1 ${-width},0Zm0,${y - cap}a${x},${cap} 0 0 0 ${width},0` });
  }
  return svgElement("rect", { x: -width / 2, y: -height / 2, width, height, rx: Math.min(width, height) * .09 });
}

export function createSurface2d(stage, spec, engine, urls, projection = false, chartSelections) {
  const bounds = viewBounds(spec);
  const overlayLabel = projection ? sceneOverlayLabel(spec) : undefined;
  const [x, y, width, height] = bounds;
  const svg = svgElement("svg", { viewBox: `${x} ${-y - height} ${width} ${height}`,
    preserveAspectRatio: projection ? "xMidYMid meet" : "xMinYMid meet", "aria-hidden": "true" });
  stage.prepend(svg);
  let yaw = Math.PI / 5, pitch = Math.PI / 8, zoom = 1;
  const project = ([wx, wy, wz]) => {
    if (!projection) return [wx, wy];
    const back = Math.sin(yaw) * wx + Math.cos(yaw) * wz;
    return [(Math.cos(yaw) * wx - Math.sin(yaw) * wz) / zoom, (Math.cos(pitch) * wy - Math.sin(pitch) * back) / zoom];
  };
  const world = new Map();
  const cursors = new Map();
  const brushes = new Map();
  const surfaces = new Map();
  const byId = new Map(spec.nodes.map(node => [node.id, node]));
  const viewId = `scene-svg-${++surfaceCount}`;
  const comparisonSpec = projection ? undefined : spec.interactions?.compare;
  const magnifierSpec = projection ? undefined : spec.interactions?.magnifier;
  const visibilityLayers = projection ? [] : spec.interactions?.layers ?? [];
  const layerMembership = new Map();
  for (const layer of visibilityLayers) {
    for (const node of layer.nodes) {
      if (!layerMembership.has(node)) layerMembership.set(node, []);
      layerMembership.get(node).push(layer);
    }
  }
  const comparisonMembership = new Map();
  for (const side of ["before", "after"]) {
    for (const node of comparisonSpec?.[side].nodes ?? []) comparisonMembership.set(node, side);
  }
  const clipName = side => `${viewId}-${side}`;
  let comparison = null;
  let magnifier = null;
  let lens = null;
  let magnifierPoint = null;
  let layerValues;

  function sideOf(node) {
    return comparisonMembership.get(node.id) ?? (byId.has(node.parent) ? sideOf(byId.get(node.parent)) : undefined);
  }

  function viewItem(layer, node, contents, mark = false) {
    const side = comparisonSpec && sideOf(node);
    if (!side && !(mark && (comparisonSpec || visibilityLayers.length))) {
      layer.append(...contents);
      return;
    }
    const group = svgElement("g", {
      ...(mark && { "data-scene-view-node": node.id }),
      ...(side && { "data-scene-view-side": side, "clip-path": `url(#${clipName(side)})` }),
    });
    group.append(...contents);
    layer.append(group);
  }

  function renderComparison(value, scale) {
    const defs = svgElement("defs");
    const clips = {};
    for (const side of ["before", "after"]) {
      const clip = svgElement("clipPath", { id: clipName(side) });
      const low = Math.min(y, -y - height);
      const high = Math.max(y + height, -y);
      clips[side] = svgElement("rect", { y: low, height: high - low, "data-scene-compare-clip": side });
      clip.append(clips[side]);
      defs.append(clip);
    }
    const midY = -y - height / 2;
    const radius = scale > 0 ? Math.min(height / 5, 15 / scale) : height / 14;
    const divider = svgElement("g", { "data-scene-view-divider": "" });
    const positionLine = line(0, -y - height, 0, -y, "var(--scene-action)", 2);
    const hit = line(0, -y - height, 0, -y, "transparent", 14);
    hit.setAttribute("pointer-events", "stroke");
    const gripTarget = svgElement("circle", { cy: midY, r: scale > 0 ? 22 / scale : radius,
      fill: "transparent", "pointer-events": "fill" });
    const grip = svgElement("circle", { cy: midY, r: radius, fill: "var(--scene-action)", stroke: "var(--scene-paper)",
      "stroke-width": 2, "vector-effect": "non-scaling-stroke" });
    const offset = radius * .46;
    const arrow = svgElement("path", { d: `M${-radius * .15},${midY - offset}L${-radius * .6},${midY}L${-radius * .15},${midY + offset}
      M${radius * .15},${midY - offset}L${radius * .6},${midY}L${radius * .15},${midY + offset}`,
      fill: "none", stroke: "var(--scene-on-action)", "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round",
      "vector-effect": "non-scaling-stroke", "pointer-events": "none" });
    divider.append(positionLine, hit, gripTarget, grip, arrow);
    comparison = { ...clips, divider };
    previewCompare(value);
    return { defs, divider };
  }

  function previewCompare(value) {
    if (!comparison) return;
    const split = Math.max(0, Math.min(100, value));
    const left = width * split / 100;
    comparison.before.setAttribute("x", x);
    comparison.before.setAttribute("width", left);
    comparison.after.setAttribute("x", x + left);
    comparison.after.setAttribute("width", width - left);
    comparison.divider.setAttribute("transform", `translate(${x + left} 0)`);
    svg.dataset.sceneCompareValue = String(split);
  }

  function svgPoint(event) {
    const matrix = svg.getScreenCTM();
    return matrix && new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  }

  function showMagnifier() {
    if (!magnifier || !magnifierPoint) {
      lens?.remove();
      lens = null;
      return;
    }
    const [cx, cy] = magnifierPoint;
    if (!lens) {
      const clipId = `${viewId}-lens`;
      const clip = svgElement("clipPath", { id: clipId });
      const hole = svgElement("circle");
      clip.append(hole);
      const glass = svgElement("g", { "clip-path": `url(#${clipId})` });
      const fill = svgElement("circle", { fill: "var(--scene-paper)" });
      const image = svgElement("use", { href: `#${viewId}-content` });
      const rim = svgElement("circle", { fill: "none", stroke: "var(--scene-action)", "stroke-width": 2.5,
        "vector-effect": "non-scaling-stroke" });
      glass.append(fill, image);
      lens = svgElement("g", { "data-scene-magnifier": "", "pointer-events": "none" });
      lens.append(clip, glass, rim);
      magnifier = { ...magnifier, hole, fill, image, rim };
      svg.append(lens);
    }
    for (const circle of [magnifier.hole, magnifier.fill, magnifier.rim]) {
      circle.setAttribute("cx", cx);
      circle.setAttribute("cy", cy);
      circle.setAttribute("r", magnifier.radius);
    }
    magnifier.image.setAttribute("transform", `translate(${cx} ${cy}) scale(${magnifier.zoom}) translate(${-cx} ${-cy})`);
    lens.dataset.sceneMagnifierPoint = `${cx} ${cy}`;
  }

  function placeMagnifier(px, py) {
    magnifierPoint = [Math.max(x, Math.min(x + width, px)), Math.max(-y - height, Math.min(-y, py))];
    showMagnifier();
  }
  function interactionNode(node) {
    if (node.selectable || node.drag || node.parts?.length) return node;
    const parent = byId.get(node.parent);
    return parent && interactionNode(parent);
  }
  function matrixOf(node) {
    if (world.has(node.id)) return world.get(node.id);
    const parent = byId.get(node.parent);
    const matrix = new Matrix4()
      .makeRotationFromEuler(new Euler(...vectorOf(node.rotation, engine).map(value => value * Math.PI / 180)))
      .setPosition(...positionOf(node, engine));
    if (parent) matrix.premultiply(matrixOf(parent));
    world.set(node.id, matrix);
    return matrix;
  }
  function localPoint(node, point = [0, 0, 0]) {
    return new Vector3(...point).applyMatrix4(matrixOf(node)).toArray();
  }
  const visible = node => visibleNode(node, engine) &&
    (layerMembership.get(node.id)?.every(layer => layerValues?.[layer.id] ?? layer.initial !== false) ?? true) &&
    (!byId.has(node.parent) || visible(byId.get(node.parent)));
  function endpoint(ref) {
    const node = byId.get(ref.node), anchor = node?.anchors?.find(item => item.id === ref.anchor);
    return node && anchor && visible(node) ? project(localPoint(node, vectorOf(anchor.position, engine))) : null;
  }

  function drawSurface(node, size, selected) {
    const values = engine.getState().values;
    let surface = surfaces.get(node.id);
    if (surface?.values !== values) {
      surface = { values, ...sampleSceneSurface(node, engine.evaluateSurface) };
      surfaces.set(node.id, surface);
    }
    const columns = node.segments[0] + 1;
    const stride = Math.max(1, Math.ceil(Math.max(...node.segments) / 17));
    const edges = new Set();
    const points = new Map();
    const path = [];
    function at(index) {
      if (!points.has(index)) {
        const xyz = Array.from(surface.positions.subarray(index * 3, index * 3 + 3), (value, axis) => value * size[axis]);
        const point = project(localPoint(node, xyz));
        points.set(index, point.join(" "));
      }
      return points.get(index);
    }
    function edge(first, second) {
      const start = Math.min(first, second), end = Math.max(first, second);
      const row = Math.floor(start / columns), column = start % columns;
      const horizontal = end - start === 1 && row === Math.floor(end / columns);
      const vertical = end - start === columns;
      if (horizontal ? row % stride !== 0 : !vertical || column % stride !== 0) return;
      const key = `${start}:${end}`;
      if (edges.has(key)) return;
      edges.add(key);
      path.push(`M${at(start)}L${at(end)}`);
    }
    for (let index = 0; index < surface.indices.length; index += 3) {
      const [a, b, c] = surface.indices.subarray(index, index + 3);
      edge(a, b); edge(b, c); edge(c, a);
    }
    return svgElement("path", { d: path.join(""), fill: "none", stroke: selected ? "var(--scene-plot-selected)" : displayColor(node.color),
      "stroke-width": selected ? 1.8 : 1, "vector-effect": "non-scaling-stroke", "data-scene-surface": node.id });
  }

  function render() {
    const { selected, connections, ruler, compare, layers } = engine.getState();
    layerValues = layers;
    world.clear();
    cursors.clear();
    brushes.clear();
    const scale = Math.min(stage.clientWidth / width, stage.clientHeight / height);
    const fit = Math.max(1, scale);
    const labelScale = stage.hasAttribute("data-companion-plot") ? 14 : 10.5;
    const unit = Math.min(width / 17, Math.max(Math.max(width, height) / 45, labelScale / fit));
    const axisUnit = scale > 0 ? Math.min(width / 17, Math.max(unit, 15 / scale)) : unit;
    const textFloor = scale > 0 ? Math.min(width / 17, 12 / scale) : 0;
    const worldLayer = svgElement("g", { transform: "scale(1 -1)" });
    const objectLayer = svgElement("g");
    const wireLayer = svgElement("g");
    const anchorLayer = svgElement("g");
    worldLayer.append(objectLayer, wireLayer, anchorLayer);
    const textLayer = svgElement("g");
    const graphLayer = svgElement("g");
    const show = spec.nodes.filter(visible);
    if (projection) show.sort((a, b) => localPoint(b)[2] - localPoint(a)[2]);
    for (const node of show) {
      const origin = project(localPoint(node)), size = sizeOf(node, engine);
      const fill = displayColor(node.color);
      const [cx, cy] = origin;
      if (node.kind === "graph") {
        viewItem(graphLayer, node, drawGraph(node, origin, size, bounds, engine, unit, axisUnit, cursors), true);
        continue;
      }
      if (node.kind === "data-chart") {
        viewItem(graphLayer, node, drawDataChart(node, origin, size, bounds, engine, unit, axisUnit, chartSelections?.get(node.id), brushes), true);
        continue;
      }
      if (node.kind === "text") {
        if (projection && node.id !== overlayLabel) continue;
        const text = label(cx, cy, node.text, Math.max(node.fontSize ?? unit, textFloor), "middle", node.color ? sceneColor(node.color) : undefined, !node.color);
        text.dataset.sceneText = node.id;
        if (node.opacity !== undefined) text.setAttribute("opacity", String(opacityOf(node, engine)));
        viewItem(textLayer, node, [text], true);
        continue;
      }
      if (node.kind === "group" || node.kind === "light") continue;
      const group = svgElement("g");
      const target = interactionNode(node);
      const isSelected = Boolean(selected && (selected === node.id || selected === target?.id || target?.parts?.some(part => part.id === selected)));
      if (target) group.dataset.node = target.id;
      else if (spec.interactions?.connect !== false && node.anchors?.length) group.dataset.node = node.id;
      if (isSelected) group.dataset.sceneSelected = "";
      if (target?.drag) group.dataset.drag = "true";
      if (node.opacity !== undefined) group.setAttribute("opacity", String(opacityOf(node, engine)));
      const xBasis = project(localPoint(node, [1, 0, 0]));
      const yBasis = project(localPoint(node, [0, 1, 0]));
      const matrix = `matrix(${xBasis[0] - cx} ${xBasis[1] - cy} ${yBasis[0] - cx} ${yBasis[1] - cy} ${cx} ${cy})`;
      if (node.kind === "surface") {
        group.append(drawSurface(node, size, isSelected));
      } else if (node.kind === "image" && urls.has(node.asset)) {
        const [w, h] = size;
        group.setAttribute("transform", matrix);
        group.append(svgElement("image", { href: urls.get(node.asset), x: -w / 2, y: -h / 2, width: w, height: h,
          transform: "scale(1 -1)", preserveAspectRatio: "xMidYMid meet" }));
      } else if (node.kind === "path" || node.kind === "polygon") {
        const points = node.points.map(point => {
          const [px, py] = project(localPoint(node, point.map(value => engine.evaluate(value))));
          return `${px},${py}`;
        }).filter(point => !/NaN|Infinity/.test(point));
        if (target?.drag && !node.closed && node.kind === "path") {
          group.append(svgElement("polyline", { points: points.join(" "), fill: "none", stroke: "transparent",
            "stroke-width": "22", "vector-effect": "non-scaling-stroke" }));
        }
        const shape = svgElement(node.closed || node.kind === "polygon" ? "polygon" : "polyline", { points: points.join(" "),
          fill: node.closed || node.kind === "polygon" ? fill : "none", "fill-opacity": .33, stroke: isSelected ? "var(--scene-plot-selected)" : fill,
          "stroke-width": node.lineWidth ?? (isSelected ? 3 : 2), "stroke-linejoin": "round", "stroke-linecap": "round",
          "vector-effect": "non-scaling-stroke" });
        group.append(shape);
      } else {
        group.setAttribute("transform", matrix);
        const shape = regularShape(node, ...size);
        shape.setAttribute("fill", fill);
        if (!shape.hasAttribute("fill-opacity")) shape.setAttribute("fill-opacity", node.material === "glass" ? ".27" : ".72");
        shape.setAttribute("stroke", isSelected ? "var(--scene-plot-selected)" : fill);
        if (!shape.hasAttribute("stroke-width")) shape.setAttribute("stroke-width", isSelected ? 1.7 : 1.1);
        shape.setAttribute("vector-effect", "non-scaling-stroke");
        group.append(shape);
      }
      if (!projection && node.label && (node.showLabel === true || (!node.selectable && node.showLabel !== false))) {
        viewItem(textLayer, node, [label(cx, cy + size[1] / 2 + unit * .55, node.label, Math.max(unit * .86, textFloor))]);
      }
      for (const anchor of node.anchors ?? []) {
        const [ax, ay] = endpoint({ node: node.id, anchor: anchor.id });
        const hit = spec.interactions?.connect === false ? {} : { "data-node": node.id, "data-anchor": anchor.id };
        const dot = svgElement("circle", { cx: ax, cy: ay, r: unit * .29, fill, stroke: "var(--scene-plot-halo)",
          "stroke-width": 2, "vector-effect": "non-scaling-stroke", ...hit });
        viewItem(anchorLayer, node, [dot]);
      }
      viewItem(objectLayer, node, [group], true);
    }
    for (const { from, to } of connections) {
      const a = endpoint(from), b = endpoint(to);
      if (!a || !b) continue;
      const fromNode = byId.get(from.node), toNode = byId.get(to.node);
      const firstSide = comparisonSpec && sideOf(fromNode), secondSide = comparisonSpec && sideOf(toNode);
      if (firstSide && secondSide && firstSide !== secondSide) continue;
      viewItem(wireLayer, firstSide ? fromNode : toNode, [line(...a, ...b, displayColor("#e6a650"), 2.6)]);
    }
    const comparisonOverlay = comparisonSpec && renderComparison(compare ?? comparisonSpec.initial ?? 50, scale);
    const children = comparisonOverlay ? [comparisonOverlay.defs] : [];
    if (magnifierSpec) {
      const content = svgElement("g", { id: `${viewId}-content` });
      content.append(graphLayer, worldLayer, textLayer);
      children.push(content);
      magnifier = { zoom: magnifierSpec.zoom ?? 2, radius: Math.min(Math.min(width, height) * .19, scale > 0 ? 75 / scale : height * .15) };
      lens = null;
    } else children.push(graphLayer, worldLayer, textLayer);
    svg.replaceChildren(...children);
    if (!projection && spec.interactions?.ruler && ruler?.length) {
      const measurement = svgElement("g", { "pointer-events": "none" });
      drawRuler(measurement, ruler, ([x, y]) => [x, -y], unit * .28);
      svg.append(measurement);
    }
    if (comparisonOverlay) svg.append(comparisonOverlay.divider);
    showMagnifier();
  }
  let resizeFrame = 0;
  const observer = new ResizeObserver(() => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; render(); });
  });
  observer.observe(stage);
  return {
    render,
    ...(comparisonSpec ? {
      compareValue(event) {
        const point = svgPoint(event);
        return point ? Math.round(Math.max(0, Math.min(100, (point.x - x) / width * 100))) : null;
      },
      previewCompare,
    } : {}),
    ...(magnifierSpec ? {
      setMagnifier(event) {
        const point = event && svgPoint(event);
        if (point) placeMagnifier(point.x, point.y);
        else {
          magnifierPoint = null;
          showMagnifier();
        }
      },
      stepMagnifier(dx, dy) {
        const [px, py] = magnifierPoint ?? [x + width / 2, -y - height / 2];
        placeMagnifier(px + dx * width / 30, py + dy * height / 30);
      },
    } : {}),
    ...(projection ? {} : { measurePoint(event) {
      const matrix = svg.getScreenCTM();
      if (!matrix) return null;
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      const sceneY = -point.y;
      return point.x >= x && point.x <= x + width && sceneY >= y && sceneY <= y + height ? [point.x, sceneY, 0] : null;
    } }),
    pick(event) {
      const element = document.elementFromPoint(event.clientX, event.clientY);
      const mark = element?.closest("[data-chart-point]");
      const chart = element?.closest("[data-scene-data-chart]");
      if (chart && svg.contains(chart)) {
        const node = chart.dataset.sceneDataChart;
        if (mark || brushes.has(node)) return { node, chartPoint: mark?.dataset.chartPoint, brush: brushes.has(node) };
      }
      const target = element?.closest("[data-node]");
      return target && svg.contains(target) ? { node: target.dataset.node, anchor: target.dataset.anchor,
        cursor: target.hasAttribute("data-scene-cursor-drag") } : null;
    },
    cursorValue(event, id) {
      const axis = cursors.get(id);
      const matrix = svg.getScreenCTM();
      if (!axis || !matrix) return null;
      const x = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()).x;
      return axis.xmin + (x - axis.left) / axis.width * (axis.xmax - axis.xmin);
    },
    brushValue(event, id) {
      const axis = brushes.get(id);
      const matrix = svg.getScreenCTM();
      if (!axis || !matrix) return null;
      const { x } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      const ratio = Math.min(1, Math.max(0, (x - axis.left) / axis.width));
      return axis.xmin + ratio * (axis.xmax - axis.xmin);
    },
    position(event, node) {
      const matrix = svg.getScreenCTM();
      if (!matrix) return null;
      const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      const parent = byId.get(node.parent);
      const at = positionOf(node, engine);
      const changed = at.map((value, index) => value + Number(["x", "y", "z"][index] === node.drag.axis));
      const [xa, ya] = project(parent ? localPoint(parent, at) : at);
      const [xb, yb] = project(parent ? localPoint(parent, changed) : changed);
      const deltaX = xb - xa, deltaY = yb - ya;
      const d = (deltaX * (p.x - xa) + deltaY * (-p.y - ya)) / Math.max(deltaX ** 2 + deltaY ** 2, .001);
      return at.map((value, i) => value + (changed[i] - value) * d);
    },
    orbit(dx, dy) {
      if (!projection) return;
      yaw += dx * .009;
      pitch = Math.min(1.3, Math.max(-1.3, pitch + dy * .009));
      render();
    },
    home() {
      if (!projection) return;
      yaw = Math.PI / 5;
      pitch = Math.PI / 8;
      zoom = 1;
      render();
    },
    zoom(factor) {
      if (!projection) return;
      zoom = Math.max(.4, Math.min(2.5, zoom * factor));
      render();
    },
    dispose() {
      observer.disconnect();
      cancelAnimationFrame(resizeFrame);
      svg.remove();
    },
  };
}
