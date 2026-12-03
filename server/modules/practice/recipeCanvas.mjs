import { canvasTools } from "../../../shared/contracts/scene.ts";
import { html } from "./recipeVisuals.mjs";

const shapes = {
  client: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 8h.01M7 17h.01m4-9h6m-6 9h6"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
  cloud: '<path d="M6 19a4 4 0 0 1-.5-8A6 6 0 0 1 17 9a5 5 0 1 1 2 10Z"/>',
  queue: '<rect x="3" y="4" width="18" height="4" rx="1"/><rect x="3" y="10" width="18" height="4" rx="1"/><rect x="3" y="16" width="18" height="4" rx="1"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18"/>',
  person: '<circle cx="12" cy="7" r="4"/><path d="M4 22v-2a8 6 0 0 1 16 0v2"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1"/><path d="m3 17 6-6 4 4 3-3 5 5"/>',
  text: '<path d="M3 5h18M12 5v14m-5 0h10M3 5v3m18-3v3"/>',
  button: '<rect x="2" y="6" width="20" height="12" rx="6"/><path d="M8 12h8"/>',
  box: '<rect x="3" y="5" width="18" height="14" rx="2"/>',
  circle: '<circle cx="12" cy="12" r="9"/>', triangle: '<path d="M12 3 22 21H2Z"/>',
  star: '<path d="m12 2 3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 10-12h-7z"/>', point: '<circle cx="12" cy="12" r="4" fill="currentColor"/>',
};

function mountCanvas({ mode, nodes, links, palette, labels, names, fieldPlot }) {
  const get = (id) => document.getElementById(id);
  const board = get("canvas-board");
  const numbers = new Intl.NumberFormat(board.closest("[lang]").lang.split("-")[0], { maximumFractionDigits: mode === "field" ? 4 : 2 });
  const layer = get("canvas-nodes");
  const edgeLayer = get("canvas-edges");
  const routes = get("canvas-routes");
  const preview = get("canvas-preview");
  const result = get("canvas-reading");
  const hint = get("canvas-hint");
  const play = get("canvas-packets");
  const add = get("canvas-add");
  const tool = get("canvas-tool");
  const editable = palette.length > 0;
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const tones = ["sky", "iris", "mint", "peach", "stone"];
  const storage = window.any.initialState;
  const limit = (n, min, max) => Math.max(min, Math.min(max, Math.round(n)));
  const maxNodes = 10;
  const maxLinks = 12;
  let current = nodes.map((node) => [...node]);
  let connections = links.map((link) => [...link]);
  if (Array.isArray(storage?.nodes) && storage.nodes.length >= nodes.length && storage.nodes.length <= maxNodes &&
      storage.nodes.every((node, index) => Array.isArray(node) && Number.isFinite(node[2]) && Number.isFinite(node[3]) &&
        (index < nodes.length || (editable && palette.includes(node[1]))))) {
    current = storage.nodes.map(([, type, x, y], index) => {
      const base = nodes[index] ?? [names[type] + " " + (index - nodes.length + 1), type];
      return [base[0], base[1], limit(x, 16, 84), limit(y, 13, 87), base[4]];
    });
    if (editable && Array.isArray(storage.links) && storage.links.length <= maxLinks && storage.links.every((edge) =>
      Array.isArray(edge) && edge[0] !== edge[1] && edge.slice(0, 2).length === 2 && edge.slice(0, 2).every((i) =>
        Number.isInteger(i) && i >= 0 && i < current.length) && (edge[2] === "flow" || edge[2] === "line") &&
      edge.slice(3).every((side) => side === "left" || side === "right") && edge.length <= 5)) connections = storage.links;
  }
  let source;
  let destination;
  let gesture;
  let freeEnd;
  let recentPointer = -Infinity;
  let movedIndex = 1;
  let dragging;
  let playing = true;
  let paths = [];
  const save = () => window.any.saveState({ nodes: current, links: connections });

  const createPath = (name) => {
    const element = document.createElementNS("http://www.w3.org/2000/svg", "path");
    element.setAttribute("class", name);
    return element;
  };
  function rebuildEdges() {
    if (!editable) return;
    const pathsAndPackets = connections.map(([, , kind]) => {
      const edge = createPath("canvas-wire");
      const tip = createPath("canvas-tip");
      if (kind !== "flow") return [edge, tip];
      const packet = createPath("canvas-packet");
      return [edge, tip, packet];
    });
    edgeLayer.replaceChildren(...pathsAndPackets.flat());
    paths = pathsAndPackets;
  }

  function route(from, to) {
    const direction = ({ side }) => side === "left" ? -1 : 1;
    const width = Math.max(16, Math.min(74, Math.hypot(to.x - from.x, to.y - from.y) * .48));
    const control = (point) => `${(point.x + direction(point) * width).toFixed(1)} ${point.y.toFixed(1)}`;
    return `M${from.x.toFixed(1)} ${from.y.toFixed(1)}C${control(from)} ${control(to)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
  }

  function routeSides(from, to) {
    const x = current[from][2];
    const delta = current[to][2] - x;
    if (Math.abs(delta) < 8) {
      const side = x < 58 ? "right" : "left";
      return [side, side];
    }
    return delta > 0 ? ["right", "left"] : ["left", "right"];
  }

  function drawRoutes(previewOnly = false) {
    if (!editable) return;
    const stage = layer.getBoundingClientRect();
    if (!stage.width || !stage.height) return;
    const boxes = new Map();
    function port(index, side) {
      if (!boxes.has(index)) boxes.set(index, layer.children[index].firstElementChild.getBoundingClientRect());
      const box = boxes.get(index);
      return { x: box[side] - stage.left, y: box.top + box.height / 2 - stage.top, side };
    }
    if (!previewOnly) {
      routes.setAttribute("viewBox", `0 0 ${stage.width} ${stage.height}`);
      connections.forEach(([from, to, , fromSide, toSide], i) => {
        const [defaultFrom, defaultTo] = routeSides(from, to);
        const start = port(from, fromSide ?? defaultFrom);
        const finish = port(to, toSide ?? defaultTo);
        const arrow = finish.side === "left" ? -1 : 1;
        const [edge, tip, packet] = paths[i];
        const d = route(start, finish);
        edge.setAttribute("d", d);
        tip.setAttribute("d", `M${finish.x + arrow * 15} ${finish.y - 3.8}L${finish.x + arrow * 8} ${finish.y}l${arrow * 7} 3.8`);
        if (!packet) return;
        packet.setAttribute("d", d);
        const length = packet.getTotalLength();
        packet.style.setProperty("--route-length", `${Math.max(10, length)}px`);
      });
    }
    if (!source || !freeEnd) {
      preview.setAttribute("d", "");
      return;
    }
    const start = port(source.i, source.side);
    const aim = destination ? port(destination.i, destination.side) : {
      x: Math.max(0, Math.min(stage.width, freeEnd.x - stage.left)),
      y: Math.max(0, Math.min(stage.height, freeEnd.y - stage.top)),
      side: freeEnd.x - stage.left >= start.x ? "left" : "right",
    };
    preview.setAttribute("d", route(start, aim));
  }

  function renderField() {
    const [[, , sx, sy], [, , px, py]] = current;
    const dx = sx - px;
    const dy = sy - py;
    const distance = Math.hypot(dx, dy);
    const units = distance / 10;
    get("canvas-grid").setAttribute("d", `M${px} ${py}L${sx} ${sy}`);
    get("canvas-field-rings").setAttribute("transform", `translate(${sx} ${sy})`);
    let vector = "";
    if (distance > 12) {
      const ux = dx / distance;
      const uy = dy / distance;
      const length = Math.min(distance - 8, 13 + 25 / (units * units));
      const x = px + length * ux;
      const y = py + length * uy;
      vector = `M${px + 7 * ux} ${py + 7 * uy}L${x} ${y}M${x - 3 * ux - 2 * uy} ${y - 3 * uy + 2 * ux}` +
        `L${x} ${y}L${x - 3 * ux + 2 * uy} ${y - 3 * uy - 2 * ux}`;
    }
    get("canvas-vector").setAttribute("d", vector);
    const strength = distance ? 1 / (units * units) : null;
    const { left, top, width, height, near, far } = fieldPlot;
    const marker = get("gravity-marker");
    const withinPlot = units >= near && units <= far;
    marker.toggleAttribute("hidden", !withinPlot);
    if (withinPlot) {
      const x = left + width * (units - near) / (far - near);
      const y = top + height * (1 - strength);
      marker.setAttribute("transform", `translate(${x} ${y})`);
      marker.querySelector("path").setAttribute("d", `M0 0v${top + height - y}`);
    }
    result.dataset.strength = strength === null ? "undefined" : String(strength);
    result.textContent = `${labels.distance} ${numbers.format(units)} · ${labels.strength} ${strength === null ? "—" : numbers.format(strength)}`;
  }

  function render() {
    current.forEach(([, , x, y], i) => {
      const piece = layer.children[i];
      piece.style.left = `${x}%`;
      piece.style.top = `${y}%`;
      piece.firstElementChild.dataset.position = `${x},${y}`;
    });
    board.dataset.firstPosition = current[0].slice(2, 4).join(",");
    drawRoutes();
    result.dataset.nodes = current.length;
    result.dataset.links = connections.length;
    if (mode === "triangle") {
      const [[, , ax, ay], [, , bx, by], [, , cx, cy]] = current;
      get("canvas-polygon").setAttribute("d", `M${ax} ${ay}L${bx} ${by}L${cx} ${cy}Z`);
      const dx = bx - ax;
      const dy = by - ay;
      const base = Math.hypot(dx, dy);
      const cross = Math.abs(dx * (cy - ay) - dy * (cx - ax));
      const projection = base ? ((cx - ax) * dx + (cy - ay) * dy) / (base * base) : 0;
      const fx = ax + projection * dx;
      const fy = ay + projection * dy;
      const extension = projection < 0 ? `L${ax} ${ay}` : projection > 1 ? `L${bx} ${by}` : "";
      get("canvas-grid").setAttribute("d", base ? `M${cx} ${cy}L${fx} ${fy}${extension}` : "");
      result.dataset.area = String(cross / 200);
      result.textContent = `${labels.area} ${numbers.format(cross / 200)} u² · ${labels.base} ${numbers.format(base / 10)} · ${labels.height} ${base ? numbers.format(cross / base / 10) : "—"}`;
    } else if (mode === "field") {
      renderField();
    } else if (mode === "layout") {
      const [, , x, y] = current[0];
      const [, , secondX, secondY] = current[movedIndex];
      get("canvas-grid").setAttribute("d", `M${x} 0V100M0 ${y}H100M${secondX} ${secondY}H${x}V${y}`);
      result.textContent = `${labels.offset} \u2066${secondX - x}, ${y - secondY}\u2069`;
    } else result.textContent = `${connections.length} ${connections.length === 1 ? labels.link : labels.links}`;
    if (add) add.disabled = current.length >= maxNodes;
  }

  function shiftNode(i, x, y) {
    current[i][2] = limit(x, 16, 84);
    current[i][3] = limit(y, 13, 87);
    if (i !== 0) movedIndex = i;
    render();
  }

  function showLinkState(message) {
    board.toggleAttribute("data-linking", Boolean(source));
    layer.querySelectorAll(".canvas-port").forEach((port) => {
      const chosen = Boolean(source && Number(port.parentElement.dataset.canvasPiece) === source.i && source.side === port.dataset.side);
      port.setAttribute("aria-pressed", String(chosen));
    });
    [...layer.children].forEach((piece, i) => piece.toggleAttribute("data-destination", destination?.i === i));
    const text = message ?? (source ? `${current[source.i][0]} · ${labels.destination}` : labels.ports);
    if (hint.textContent !== text) hint.textContent = text;
    drawRoutes(true);
  }

  function clearLink(message) {
    source = destination = freeEnd = undefined;
    showLinkState(message);
  }

  function finishLink(target, removeExisting) {
    if (!source || !target || source.i === target.i) { clearLink(); return; }
    const fromLabel = current[source.i][0];
    const toLabel = current[target.i][0];
    const index = connections.findIndex(([from, to]) => from === source.i && target.i === to);
    if (index < 0 && connections.length >= maxLinks) { clearLink(labels.limit); return; }
    const kind = connections[index]?.[2] ?? (mode === "flow" ? "flow" : "line");
    const remove = index >= 0 && removeExisting;
    if (remove) connections.splice(index, 1);
    else {
      const side = target.side ?? routeSides(source.i, target.i)[1];
      connections.splice(index < 0 ? connections.length : index, index < 0 ? 0 : 1, [source.i, target.i, kind, source.side, side]);
    }
    rebuildEdges();
    clearLink(`${fromLabel} → ${toLabel} · ${remove ? labels.removed : labels.added}`);
    render();
    save();
  }

  function choosePort(port) {
    if (source && source.i !== port.i) { finishLink(port, true); return; }
    if (source?.side === port.side && source.i === port.i) { clearLink(); return; }
    source = port;
    showLinkState();
  }

  function targetAt(x, y) {
    const hit = document.elementFromPoint(x, y);
    const piece = hit?.closest("[data-canvas-piece]");
    if (!piece || Number(piece.dataset.canvasPiece) === source?.i) return undefined;
    const box = piece.firstElementChild.getBoundingClientRect();
    const side = hit.closest(".canvas-port")?.dataset.side ?? (x <= (box.left + box.right) / 2 ? "left" : "right");
    return { i: Number(piece.dataset.canvasPiece), side };
  }

  function addPort(piece, i, side, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "canvas-port";
    button.dataset.side = side;
    button.setAttribute("aria-label", `${labels.connect} ${label} · ${labels[side]}`);
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-describedby", "canvas-hint");
    button.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener("pointermove", (event) => {
      if (gesture?.id !== event.pointerId) return;
      const x = event.clientX;
      const y = event.clientY;
      if (!gesture.moved && Math.hypot(x - gesture.x, y - gesture.y) < 6) return;
      gesture.moved = true;
      source = { i, side };
      freeEnd = { x, y };
      destination = targetAt(x, y);
      showLinkState();
    });
    button.addEventListener("pointerup", (event) => {
      if (gesture?.id !== event.pointerId) return;
      recentPointer = performance.now();
      if (gesture.moved) finishLink(targetAt(event.clientX, event.clientY), false);
      else choosePort({ i, side });
      gesture = undefined;
    });
    button.addEventListener("lostpointercapture", () => {
      if (!gesture) return;
      gesture = undefined;
      clearLink();
    });
    button.addEventListener("click", (event) => {
      if (event.detail === 0 || performance.now() - recentPointer > 450) choosePort({ i, side });
    });
    piece.append(button);
  }

  function renderNodes() {
    const next = current.map(([label, type, , , tone], i) => {
      const node = get("canvas-tool-" + type).content.firstElementChild.cloneNode(true);
      const piece = document.createElement("div");
      piece.className = "canvas-piece";
      piece.dataset.canvasPiece = i;
      piece.append(node);
      node.id = "canvas-node-" + i;
      node.dataset.tone = tone ?? tones[i % tones.length];
      node.lastElementChild.textContent = label;
      if (editable) {
        addPort(piece, i, "left", label);
        addPort(piece, i, "right", label);
        node.addEventListener("click", () => { if (source) finishLink({ i }, true); });
      }
      node.addEventListener("keydown", (event) => {
        const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        const delta = directions[event.key];
        if (!delta) return;
        event.preventDefault();
        const [, , x, y] = current[i];
        const amount = event.shiftKey ? 10 : 2;
        shiftNode(i, x + delta[0] * amount, y + delta[1] * amount);
        save();
      });
      node.addEventListener("pointerdown", (event) => {
        if (source || !event.isPrimary || event.button !== 0) return;
        const { width, height } = board.getBoundingClientRect();
        dragging = { id: event.pointerId, i, width, height, left: event.clientX, top: event.clientY, x: current[i][2], y: current[i][3] };
        node.setPointerCapture(event.pointerId);
      });
      node.addEventListener("pointermove", (event) => {
        if (dragging?.id !== event.pointerId || dragging.i !== i) return;
        const { x, y, left, top, width, height } = dragging;
        shiftNode(i, x + (event.clientX - left) / width * 100, y + (event.clientY - top) / height * 100);
      });
      node.addEventListener("lostpointercapture", (event) => {
        if (dragging?.id !== event.pointerId) return;
        dragging = undefined;
        save();
      });
      return piece;
    });
    layer.replaceChildren(...next);
  }

  function setPlaying(value) {
    playing = value;
    const animated = playing && !media.matches;
    board.toggleAttribute("data-paused", !animated);
    if (!play) return;
    play.setAttribute("aria-label", animated ? labels.pause : labels.play);
    play.title = animated ? labels.pause : labels.play;
    play.setAttribute("aria-pressed", String(animated));
    play.disabled = media.matches;
  }
  play?.addEventListener("click", () => setPlaying(!playing));
  media.addEventListener("change", () => setPlaying(playing));
  if (editable) {
    new ResizeObserver(() => drawRoutes()).observe(layer);
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && source) clearLink(); });
    board.addEventListener("click", (event) => { if (source && event.target === layer) clearLink(); });
    board.addEventListener("pointermove", (event) => {
      if (!source || gesture || event.pointerType !== "mouse") return;
      freeEnd = { x: event.clientX, y: event.clientY };
      destination = targetAt(event.clientX, event.clientY);
      showLinkState();
    });
  }
  add?.addEventListener("click", () => {
    if (current.length >= maxNodes) return;
    const positions = [[50, 49], [28, 28], [72, 72], [28, 72], [72, 28], [50, 23], [50, 77], [16, 49], [84, 49]];
    const clearance = ([x, y]) => Math.min(...current.map(([, , nx, ny]) => Math.hypot(x - nx, y - ny)));
    positions.sort((a, b) => clearance(b) - clearance(a));
    current.push([names[tool.value] + " " + (current.length - nodes.length + 1), tool.value, ...positions[0]]);
    renderNodes();
    clearLink();
    render();
    layer.lastElementChild.firstElementChild.focus();
    save();
  });
  get("canvas-reset").addEventListener("click", () => {
    current = nodes.map((node) => [...node]);
    connections = links.map((edge) => [...edge]);
    movedIndex = 1;
    rebuildEdges();
    renderNodes();
    if (editable) clearLink();
    render();
    save();
  });
  setPlaying(playing);
  rebuildEdges();
  renderNodes();
  render();
}

function gravityChart({ left, top, width, height, near, far }) {
  const x = (distance) => left + width * (distance - near) / (far - near);
  const y = (strength) => top + height * (1 - strength);
  const points = Array.from({ length: 61 }, (_, index) => {
    const distance = near + (far - near) * index / 60;
    return x(distance).toFixed(2) + " " + y(1 / distance ** 2).toFixed(2);
  });
  const curve = "M" + points.join("L");
  return `<div class="gravity-plot"><strong>Field strength</strong>
    <svg viewBox="0 0 284 157" role="img" aria-label="Relative field strength, one over distance squared. The dot shows the probe reading.">
      <path class="gravity-ticks" d="M${left} ${y(1)}H${x(far)}M${left} ${y(.5)}H${x(far)}M${left} ${y(0)}H${x(far)}"/>
      ${[1, .5, 0].map((value) => `<text x="${left - 7}" y="${y(value) + 4}" text-anchor="end">${value}</text>`).join("")}
      ${[1, 4, 8, 12].map((value) => `<text x="${x(value)}" y="144" text-anchor="middle">${value}</text>`).join("")}
      <path class="gravity-area" d="${curve}V${y(0)}H${left}Z"/>
      <path class="gravity-curve" d="${curve}"/>
      <g id="gravity-marker"><path/><circle r="5"/></g>
    </svg>
    <small>Distance from the star</small></div>`;
}

export function canvasScene({ mode, task, nodes, links = [], tools, lang }) {

  const names = Object.fromEntries(canvasTools.map((key, i) => [key, (key[0].toUpperCase() + key.slice(1))]));
  const labels = { connect: "Connect", left: "left edge", right: "right edge",
    ports: "Drag from an edge dot, or select two dots in order.", destination: "Choose a destination edge or block",
    added: "Connected", removed: "Connection removed", limit: "Remove a path to make a new connection.",
    pause: "Pause flow", play: "Play flow", add: "Add", tool: "Piece type", reset: "Reset", area: "Area", base: "Base", height: "Height",
    offset: "Offset from reference", link: "link", links: "links", distance: "Distance", strength: "Relative strength",
    keys: "Drag a piece or move it with the arrow keys." };
  const palette = ["triangle", "field"].includes(mode) ? [] : tools ?? (mode === "layout" ? ["text", "image", "button", "box", "circle", "triangle"] :
    ["client", "server", "database", "cloud", "queue", "box", "circle", "triangle"]);
  const icons = [...new Set([...palette, ...nodes.map(([, type]) => type)])].map((type) =>
    `<template id="canvas-tool-${type}"><button type="button" class="canvas-node" data-shape="${type}" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight">
      <svg aria-hidden="true" viewBox="0 0 24 24">${shapes[type]}</svg><bdi dir="auto"></bdi></button></template>`).join("");
  const svgIcon = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  const iconButton = (id, label, icon, pressed = false) => `<button id="canvas-${id}" class="canvas-icon-button" type="button" aria-label="${html(label)}" title="${html(label)}"${pressed ? ' aria-pressed="false"' : ''}>${icon}</button>`;
  const [x, y] = nodes[0].slice(2, 4);
  const arrow = x > 82 ? "ArrowLeft" : "ArrowRight";
  const position = `${x + (arrow === "ArrowLeft" ? -2 : 2)},${y}`;
  const fieldPlot = mode === "field" ? { left: 32, top: 21, width: 231, height: 101, near: 1, far: 12 } : undefined;
  return {
    figure: `<figcaption id="canvas-task">${html(task)}${fieldPlot ? "" :
      `<span id="canvas-hint" aria-live="polite">${html(palette.length ? labels.ports : labels.keys)}</span>`}</figcaption>
      ${fieldPlot ? '<div class="gravity-model">' : ""}
      <div id="canvas-board" data-mode="${mode}" data-canvas-layout="aligned" data-any-object role="group" aria-labelledby="canvas-task" dir="ltr">
        <svg class="canvas-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          ${mode === "field" ? '<defs><radialGradient id="gravity-halo"><stop stop-color="#f8ad61" stop-opacity=".38"/><stop offset="1" stop-color="#fdab77" stop-opacity="0"/></radialGradient></defs><g id="canvas-field-rings"><circle class="gravity-halo" r="52" fill="url(#gravity-halo)"/><circle r="10"/><circle r="20"/><circle r="40"/><circle r="60"/></g><path id="canvas-vector"/>' : ""}
          <path id="canvas-polygon"/><path id="canvas-grid"/></svg>
        ${palette.length ? '<svg id="canvas-routes" class="canvas-lines" aria-hidden="true"><g id="canvas-edges"/><path id="canvas-preview"/></svg>' : ""}
        <div id="canvas-nodes"></div></div>${fieldPlot ? gravityChart(fieldPlot) + "</div>" : ""}${icons}`,
    controls:
      (palette.length ? `<div class="canvas-add"><select id="canvas-tool" aria-label="${html(labels.tool)}">${palette.map((type) =>
        `<option value="${type}">${html(names[type])}</option>`).join("")}</select><button id="canvas-add" type="button">${svgIcon('<path d="M12 5v14M5 12h14"/>')}${html(labels.add)}</button></div>` : "") +
      `<div class="canvas-actions">${mode === "flow" ? iconButton("packets", labels.pause, svgIcon('<path class="canvas-play" d="m9 5 10 7-10 7z"/><path class="canvas-pause" d="M9 6v12m6-12v12"/>'), true) : ""}` +
      iconButton("reset", labels.reset, svgIcon('<path d="M3 11a9 9 0 1 1 3 7m-3-7V5m0 6h6"/>')) + `</div>`,
    result: '<strong id="canvas-reading"></strong>',
    steps: [
      { action: "key", control: "canvas-node-0", key: arrow, verify: [{ target: "canvas-board", attribute: "data-first-position", expected: position }] },
      { action: "click", control: "canvas-reset", verify: [{ target: "canvas-board", attribute: "data-first-position", expected: `${x},${y}` }] },
    ],
    mount: mountCanvas, data: { mode, nodes, links: links.map(([from, to, kind]) => [from, to, kind ?? (mode === "flow" ? "flow" : "line")]), palette, labels, names, fieldPlot },
    style: canvasStyle,
  };
}

const canvasStyle = `
  html .recipe[data-scene-kind="canvas"] { inline-size:min(100%,42.5rem); margin-inline:auto; justify-self:center; }
  html .recipe[data-scene-kind="canvas"]:has(#canvas-board[data-mode="triangle"]) { inline-size:min(100%,24rem); }
  html .recipe[data-scene-kind="canvas"] > [data-any-figure] { padding:0; background:transparent; display:grid; gap:.55rem; }
  .recipe #canvas-task { display:grid; gap:.08rem; color:var(--ink); font-size:.97rem; font-weight:750; }
  .recipe #canvas-task span { color:var(--muted); font-size:.77rem; font-weight:580; min-block-size:2.05em; align-content:center; }
  .recipe #canvas-board { position:relative; inline-size:100%; aspect-ratio:16/9; isolation:isolate; overflow:clip; border-radius:16px;
    border:1px solid #cdd9e8; background:radial-gradient(circle,#8399b877 .65px,transparent .95px) 6px 6px / 16px 16px,
      linear-gradient(130deg,#f8fbffba,#f2f9f845 68%,#f5f0fa80); }
  .recipe #canvas-board:is([data-mode="triangle"],[data-mode="field"]) { aspect-ratio:1; background-size:10% 10%; }
  .recipe :is(.canvas-lines,#canvas-nodes) { position:absolute; inset:0; width:100%; height:100%; }
  .recipe .canvas-lines { pointer-events:none; }
  .recipe .canvas-lines path { vector-effect:non-scaling-stroke; stroke-linecap:round; stroke-linejoin:round; }
  .recipe :is(.canvas-wire,.canvas-tip) { stroke:#646faf; stroke-width:1.8; fill:none; }
  .recipe #canvas-preview { stroke:#4b61cf; stroke-width:2.2; stroke-dasharray:4 5; fill:none; }
  .recipe .canvas-packet { fill:none; stroke:#4762e6; stroke-width:3.5; stroke-dasharray:7px var(--route-length);
    filter:drop-shadow(0 0 3px #6877f4aa); animation:canvas-route 2.4s linear infinite; }
  .recipe .canvas-packet:nth-child(even) { animation-delay:-1.05s; }
  .recipe [data-paused] .canvas-packet { animation-play-state:paused; }
  .recipe #canvas-grid { fill:none; stroke:#6c63a1; stroke-width:1.3; stroke-dasharray:3 4; }
  .recipe #canvas-field-rings circle:not(.gravity-halo) { fill:none; stroke:#a7cef5; stroke-opacity:.35; vector-effect:non-scaling-stroke; }
  .recipe #canvas-vector { fill:none; stroke:#3d62b0; stroke-width:2.5; }
  .recipe #canvas-polygon { fill:#80b8eba0; stroke:#3f75a8; stroke-width:2; }
  @keyframes canvas-route { from { stroke-dashoffset:calc(var(--route-length) + 7px) } to { stroke-dashoffset:0 } }
  .recipe .canvas-piece { position:absolute; translate:-50% -50%; inline-size:clamp(44px,14%,98px); }
  .recipe button.canvas-node { --piece:var(--disabled-fill); --piece-line:var(--brand-mist); --piece-ink:var(--primary-pressed);
    display:grid; justify-items:center; align-content:center; gap:.22rem;
    inline-size:100%; min-block-size:46px; padding:.42rem .15rem; border:1px solid var(--piece-line);
    border-radius:var(--radius-control); background:linear-gradient(148deg,color-mix(in srgb, var(--surface-bright) 66%, transparent),transparent 62%),var(--piece); color:var(--piece-ink); cursor:grab;
    touch-action:none; user-select:none; text-align:center; box-shadow:0 5px 12px color-mix(in srgb, var(--body-ink) 12%, transparent),inset 0 1px color-mix(in srgb, var(--surface-bright) 53%, transparent);
    transition:box-shadow .16s, border-color .16s; }
  .recipe .canvas-piece:is(:focus-within,:active,[data-destination]) { z-index:2; }
  .recipe button.canvas-node:active { cursor:grabbing; scale:1; }
  .recipe [data-linking] button.canvas-node { cursor:crosshair; }
  .recipe .canvas-piece[data-destination] .canvas-node { border-color:#5869dd; box-shadow:0 0 0 3px #506bdd25,0 6px 14px #33425a28; }
  .recipe button.canvas-port { position:absolute; top:50%; translate:0 -50%; width:21px; height:34px;
    background:transparent; border:0; border-radius:8px; color:var(--focus); padding:0; box-shadow:none; cursor:crosshair; touch-action:none; }
  .recipe .canvas-port[data-side="left"] { right:calc(100% - 1px); }
  .recipe .canvas-port[data-side="right"] { left:calc(100% - 1px); }
  .recipe button.canvas-port::before { content:""; position:absolute; top:50%; width:10px; height:10px; box-sizing:border-box;
    pointer-events:none; border:1.6px solid currentColor; border-radius:50%; background:var(--surface-bright); box-shadow:0 0 0 2px var(--cool-paper);
    transition:scale .14s,background .14s; }
  .recipe .canvas-port[data-side="left"]::before { left:calc(100% - 4px); translate:-50% -50%; }
  .recipe .canvas-port[data-side="right"]::before { left:4px; translate:-50% -50%; }
  .recipe .canvas-port:is(:hover,:focus-visible,[aria-pressed="true"])::before { background:#596ed8; color:#596ed8; scale:1.18; }
  .recipe .canvas-node[data-tone="mint"] { --piece:#e1f3ea; --piece-line:#a0c5b3; --piece-ink:#1e5749; }
  .recipe .canvas-node[data-tone="iris"] { --piece:#eee9ff; --piece-line:#b8ace0; --piece-ink:#51367a; }
  .recipe .canvas-node[data-tone="peach"] { --piece:#ffeddf; --piece-line:#d9aa8d; --piece-ink:#794932; }
  .recipe .canvas-node[data-tone="stone"] { --piece:#f2f1ed; --piece-line:#c5c3c0; --piece-ink:#4d5666; }
  .recipe .canvas-node svg { inline-size:clamp(13px,3.5vw,22px); fill:none; stroke:currentColor; stroke-width:1.55; stroke-linecap:round; stroke-linejoin:round; }
  .recipe .canvas-node bdi { max-inline-size:100%; font-size:clamp(.58rem,1.7vw,.76rem); font-weight:800; line-height:1.15; overflow-wrap:anywhere; }
  .recipe:has(.gravity-model) { grid-template-columns:minmax(0,1fr) auto; }
  .recipe:has(.gravity-model) > [data-any-figure] { grid-column:1/-1; }
  .recipe:has(.gravity-model) > [data-any-controls] { grid-area:2/2; }
  .recipe:has(.gravity-model) > [data-any-result] { grid-area:2/1; align-self:center; min-inline-size:0; }
  .recipe:has(.gravity-model) #canvas-task { margin:0; color:var(--body-ink); font-size:.875rem; font-weight:680; }
  .recipe .gravity-model {
    display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); align-items:center; gap:clamp(.5rem,2vw,1.1rem);
    padding:clamp(.5rem,2vw,1rem); border:1px solid #2e4568; border-radius:var(--radius-control);
    background:linear-gradient(146deg,#182b4b,#0c172e);
  }
  .recipe #canvas-board[data-mode="field"] {
    border-color:#49648a; background:radial-gradient(circle,#c3dbf080 .6px,transparent 1px) 2px 6px / 21px 23px,
      radial-gradient(circle,#9cbfdf58 .75px,transparent 1.1px) 9px 5px / 31px 29px,#101e37;
  }
  .recipe [data-mode="field"] #canvas-grid { stroke:#9fb9db; stroke-opacity:.64; }
  .recipe [data-mode="field"] #canvas-vector { stroke:#90f0df; }
  .recipe [data-mode="field"] .canvas-piece { inline-size:clamp(44px,17%,58px); }
  .recipe [data-mode="field"] .canvas-node { min-block-size:44px; aspect-ratio:1; }
  .recipe [data-mode="field"] .canvas-node[data-shape="circle"] {
    --piece-line:#ffbd80; --piece-ink:#3b2013;
    background:radial-gradient(circle at 34% 30%,#fff5bf,#ffc975 53%,#ea7b4d 94%);
    box-shadow:0 0 23px #ffac6270;
  }
  .recipe [data-mode="field"] .canvas-node[data-shape="point"] {
    --piece:#b6f1e4; --piece-line:#c6fff0; --piece-ink:#10352e;
    box-shadow:0 0 16px #91e8d350;
  }
  .recipe .gravity-plot { min-inline-size:0; padding-inline:clamp(.1rem,1vw,.65rem); color:#f1f7ff; text-align:start; }
  .recipe .gravity-plot strong { font-size:.86rem; }
  .recipe .gravity-plot small { display:block; color:#b4c9e6; font-size:.75rem; text-align:center; }
  .recipe .gravity-plot svg { display:block; inline-size:100%; min-inline-size:0; block-size:auto; }
  .recipe .gravity-plot text { fill:#b4c9e6; font-size:13px; font-variant-numeric:tabular-nums; }
  .recipe .gravity-ticks { fill:none; stroke:#435b7e; }
  .recipe .gravity-area { fill:#5c9bdf; opacity:.2; }
  .recipe .gravity-curve { fill:none; stroke:#a0ccff; stroke-width:2.5; stroke-linecap:round; }
  .recipe #gravity-marker path { stroke:#98e9d8; stroke-dasharray:3 3; }
  .recipe #gravity-marker circle { fill:#98e9d8; stroke:#142644; stroke-width:2; }
  @media(max-width:480px) {
    .recipe .gravity-model { grid-template-columns:minmax(0,1fr); }
    .recipe .gravity-model #canvas-board { max-inline-size:18rem; }
    .recipe .gravity-plot svg { max-block-size:9.25rem; }
  }
  .recipe button.canvas-node[data-shape="point"],.recipe button.canvas-node[data-shape="circle"] { border-radius:50%; }
  .recipe .canvas-piece:has([data-shape="point"]) { inline-size:44px; }
  .recipe button.canvas-node[data-shape="point"] { min-block-size:44px; padding:0; }
  .recipe button.canvas-node[data-shape="point"] svg { inline-size:12px; }
  .recipe .canvas-actions,.recipe .canvas-add { display:flex; flex-wrap:nowrap; align-items:center; gap:.36rem; }
  .recipe .canvas-actions { margin-inline-start:auto; }
  .recipe .canvas-add svg,.recipe .canvas-icon-button svg { display:block; inline-size:17px; fill:none; stroke:currentColor; stroke-width:1.7;
    stroke-linejoin:round; stroke-linecap:round; }
  .recipe .canvas-icon-button { display:grid; place-items:center; width:44px; border:1px solid var(--soft-line); background:var(--paper); color:var(--primary-hover); padding:0; }
  .recipe .canvas-icon-button:hover:enabled { background:var(--disabled-fill); border-color:var(--brand-mist); }
  .recipe #canvas-packets[aria-pressed="true"] .canvas-play,.recipe #canvas-packets[aria-pressed="false"] .canvas-pause { display:none; }
  .recipe #canvas-packets:disabled { display:none; }
  .recipe .canvas-add select { min-inline-size:0; padding-inline:.5rem; }
  .recipe .canvas-add button { display:flex; align-items:center; gap:.28rem; border:1px solid var(--activity-line); background:var(--disabled-fill); color:var(--primary);
    padding:.38rem .66rem; font-size:.8rem; font-weight:760; }
  html .recipe[data-scene-kind="canvas"] > output { min-block-size:2.25rem; background:transparent; border:0; padding:.35rem .15rem; }
  @media (max-width:500px) {
    .recipe #canvas-board:is([data-mode="flow"],[data-mode="layout"]) { aspect-ratio:4/3; }
    .recipe #canvas-task span { min-block-size:2.8em; }
  }
  @media (pointer:coarse) { .recipe button.canvas-port { width:26px; height:42px; } }
  @media (prefers-reduced-motion:reduce) { .recipe .canvas-packet { display:none; } }
`;
