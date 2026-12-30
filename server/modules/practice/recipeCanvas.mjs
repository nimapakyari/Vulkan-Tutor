import { canvasCapabilities } from "../../../shared/contracts/canvas.ts";
import { actionButton, html, playbackButton } from "./recipeVisuals.mjs";
import { canvasCopy } from "./recipeCanvasCopy.mjs";

const shapes = {
  client: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 8h.01M7 17h.01m4-9h6m-6 9h6"/>',
  database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',
  cloud: '<path d="M6 19a4 4 0 0 1-.5-8A6 6 0 0 1 17 9a5 5 0 1 1 2 10Z"/>',
  api: '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="m9 10-2 2 2 2m6-4 2 2-2 2"/>',
  cache: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3M9 9h6v6H9z"/>',
  router: '<rect x="3" y="10" width="18" height="9" rx="3"/><path d="M7 10V5m10 5V5M7 15h.1m3.9 0h.1m3.9 0h3"/>',
  terminal: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m7 9 3 3-3 3m6 0h4"/>',
  storage: '<path d="M3 9h18v10H3zM2 5h20v4H2zm8 8h4"/>',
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

export function canvasGoalReady(rules, nodes, links, quantity) {
  const nameKey = (name) => name.normalize("NFKC").trim().toLowerCase();
  const namedShapes = [...new Map(rules.filter(rule => rule.op === "name" && typeof rule.piece === "string")
    .map(rule => [rule.piece, nameKey(rule.name)]))];
  const boundNodes = new Map();
  function candidates(ref) {
    if (boundNodes.has(ref)) return [boundNodes.get(ref)];
    return nodes.flatMap((node, index) => (typeof ref === "number" ? node[5] === ref : node[1] === ref) ? [index] : []);
  }
  function meets(rule) {
    if (rule.op === "quantity") return quantity >= rule.min && quantity <= rule.max;
    if (rule.op === "count") return nodes.filter(node => node[1] === rule.shape).length === rule.count;
    if (rule.op === "name") {
      return candidates(rule.piece).some(i => nameKey(nodes[i][0]) === nameKey(rule.name));
    }
    if (rule.op === "shape") return candidates(rule.piece).some(i => nodes[i][1] === rule.shape);
    if (rule.op === "place") return candidates(rule.piece).some(i =>
      Math.hypot(nodes[i][2] - rule.at[0], nodes[i][3] - rule.at[1]) <= rule.tolerance);
    if (rule.op === "align") {
      const axis = rule.axis === "x" ? 2 : 3;
      return candidates(rule.a).some(a => candidates(rule.b).some(b =>
        a !== b && Math.abs(nodes[a][axis] - nodes[b][axis]) <= rule.tolerance));
    }
    const from = candidates(rule.from), to = candidates(rule.to);
    return links.some(([a, b]) => from.includes(a) && to.includes(b)) === rule.present;
  }
  function bindNext(position) {
    const binding = namedShapes[position];
    if (!binding) return rules.every(meets);
    const [shape, name] = binding;
    const matched = candidates(shape).some(index => {
      if (nameKey(nodes[index][0]) !== name) return false;
      boundNodes.set(shape, index);
      return bindNext(position + 1);
    });
    boundNodes.delete(shape);
    return matched;
  }
  return bindNext(0);
}


function validateCanvasGoal(mode, goal, nodes, links, capabilities) {
  const [[, , ax, ay], [, , bx, by], [, , cx, cy] = []] = nodes;
  const quantity = mode === "triangle" ? Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 200 :
    mode === "field" ? Math.hypot(ax - bx, ay - by) / 10 : undefined;
  const initial = nodes.map((node, i) => [...node.slice(0, 4), node[4], i]);
  const check = rule => canvasGoalReady([rule], initial, links, quantity);
  if (canvasGoalReady(goal.rules, initial, links, quantity)) throw new Error("Start the canvas with a meaningful task the learner has not already solved.");

  const palette = capabilities.add ?? [];
  const shapes = capabilities.shape ?? [];
  const count = shape => nodes.filter(([, type]) => type === shape).length;
  const counts = new Map();
  for (const rule of goal.rules) {
    if (rule.op === "count") {
      const current = count(rule.shape);
      if ((counts.has(rule.shape) && counts.get(rule.shape) !== rule.count) ||
          (rule.count > current && !((shapes.includes(rule.shape) && rule.count <= nodes.length) ||
            (palette.includes(rule.shape) && (capabilities.remove || nodes.length + rule.count - current <= 10)))) ||
          (rule.count < current && !capabilities.remove && !shapes.some(shape => shape !== rule.shape))) throw new Error("Make the requested piece count reachable with the enabled tools.");
      counts.set(rule.shape, rule.count);
    }
    if (rule.op === "quantity") {
      const maximum = mode === "field" ? Math.hypot(68, 74) / 10 : 68 * 74 / 200;
      if (rule.min > maximum) throw new Error("The measurement goal is larger than the board allows.");
    }
    if (check(rule)) continue;
    if (rule.op === "name" && !capabilities.label) throw new Error("Enable label editing to check the required name.");
    if (rule.op === "shape" && !shapes.includes(rule.shape)) throw new Error("Enable the required shape in the reshape palette.");
    const positions = rule.op === "place" ? [rule.piece] : rule.op === "align" ? [rule.a, rule.b] : [];
    if (positions.length && !capabilities.move && !positions.some(piece => palette.includes(piece))) {
      throw new Error("Enable movement for a position or alignment goal.");
    }
    if (rule.op === "link" && !(capabilities.connect || (!rule.present && capabilities.remove))) {
      throw new Error("Enable the tools needed to change the required links.");
    }
    const a = rule.op === "align" ? rule.a : rule.op === "link" ? rule.from : undefined;
    const b = rule.op === "align" ? rule.b : rule.op === "link" ? rule.to : undefined;
    if ((rule.op === "align" || (rule.op === "link" && rule.present)) && a === b &&
        typeof a === "string" && count(a) < 2 && !palette.includes(a)) {
      throw new Error("The goal needs two distinct pieces of the specified shape.");
    }
  }
  const minimum = [...counts.values()].reduce((sum, value) => sum + value, 0) +
    (capabilities.remove ? 0 : nodes.filter(([, type]) => !counts.has(type)).length);
  if (minimum > 10) throw new Error("The requested pieces exceed the board capacity.");
}

function solutionSteps(goal, nodes, links, capabilities) {
  if (!goal?.solution) return;
  const pieces = nodes.map((node, id) => [...node.slice(0, 4), node[4], id]);
  const connections = links.map(edge => edge.slice(0, 2));
  const steps = [];
  const check = (target, attribute, expected) => ({ target, attribute, expected: String(expected) });
  const click = (control, ...verify) => steps.push({ action: "click", control, verify });
  const select = (control, value, ...verify) => steps.push({ action: "select", control, value: String(value), verify });
  const board = (attribute, expected) => check("canvas-board", attribute, expected);
  const bad = () => { throw new Error("The canvas solution must use enabled tools and reach the declared goal."); };
  for (const action of goal.solution) {
    if (action.op === "add") {
      if (!capabilities.add?.includes(action.shape) || pieces.length === 10) bad();
      pieces.push(["", action.shape, 0, 0, undefined, pieces.length]);
      click("canvas-add", check("canvas-add", "aria-expanded", true));
      click("canvas-add-shape-" + action.shape, board("data-node-count", pieces.length));
    } else if (action.op === "link") {
      const { from, to, present } = action;
      if (!capabilities.connect || !pieces[from] || !pieces[to] || from === to) bad();
      const existing = connections.findIndex(([a, b]) => a === from && b === to);
      if ((existing >= 0) === present || present && connections.length === 12) bad();
      if (present) {
        connections.push([from, to]);
        click(`canvas-port-${from}-right`, check(`canvas-port-${from}-right`, "aria-pressed", true));
        click(`canvas-port-${to}-left`, board("data-link-count", connections.length));
      } else {
        connections.splice(existing, 1);
        select("canvas-link-choice", existing, check("canvas-link-choice", "value", existing));
        click("canvas-delete-link", board("data-link-count", connections.length));
      }
    } else {
      const index = action.node;
      const target = `canvas-node-${index}`;
      if (!pieces[index]) bad();
      click(target, board("data-selection", index));
      if (action.op === "name") {
        if (!capabilities.label) bad();
        pieces[index][0] = action.name;
        click("canvas-rename", check("canvas-rename", "aria-expanded", true));
        steps.push({ action: "input", control: "canvas-label", value: action.name, verify: [check("canvas-label", "value", action.name)] });
        steps.push({ action: "key", control: "canvas-label", key: "Enter", verify: [check(target, undefined, action.name)] });
      } else {
        if (!capabilities.shape?.includes(action.shape)) bad();
        pieces[index][1] = action.shape;
        click("canvas-shape", check("canvas-shape", "aria-expanded", true));
        click("canvas-shape-option-" + action.shape, check(target, "data-shape", action.shape));
      }
    }
  }
  if (!canvasGoalReady(goal.rules, pieces, connections)) bad();
  click("canvas-check", check("canvas-feedback", undefined, goal.success));
  return steps;
}

function mountCanvas({ mode, nodes, links, palette, labels, names, fieldPlot, edit, goal, task, steps, legacyFlow, explicitLinks }, checkGoal) {
  const get = (id) => document.getElementById(id);
  const board = get("canvas-board");
  const numbers = new Intl.NumberFormat(board.closest("[lang]").lang.split("-")[0], { maximumFractionDigits: mode === "field" ? 4 : 2 });
  const layer = get("canvas-nodes");
  const world = get("canvas-world");
  const edgeLayer = get("canvas-edges");
  const routes = get("canvas-routes");
  const preview = get("canvas-preview");
  const result = get("canvas-reading");
  const hint = get("canvas-hint");
  const play = get("canvas-packets");
  const add = get("canvas-add");
  const addPalette = get("canvas-add-palette");
  const shapePalette = get("canvas-shape-palette");
  const editLabel = get("canvas-label");
  const rename = get("canvas-rename");
  const remove = get("canvas-remove");
  const reshape = get("canvas-shape");
  const selectedTools = get("canvas-selection");
  const labelStatus = get("canvas-label-status");
  const reset = get("canvas-reset");
  const playSteps = get("canvas-step-play");
  const previousStep = get("canvas-step-previous");
  const nextStep = get("canvas-step-next");
  const progress = get("canvas-step-position");
  const routeList = get("canvas-route-list");
  const feedback = get("canvas-feedback");
  feedback?.closest("output").setAttribute("data-motion-managed", "");
  const linkEditor = get("canvas-link-editor");
  const linkChoice = get("canvas-link-choice");
  const deleteLink = get("canvas-delete-link");
  const undoLink = get("canvas-undo-link");
  const edgeHistory = [];
  const routesVisible = Boolean(routes);
  const canSelect = Boolean(remove || rename || reshape);
  const canEdit = Boolean(edit.move || edit.connect || canSelect || palette.length);
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const tones = ["sky", "iris", "mint", "peach", "stone"];
  const storage = window.any?.initialState;
  const limit = (n, min, max) => Math.max(min, Math.min(max, Math.round(n)));
  const maxNodes = 10;
  const maxLinks = 12;
  const initial = () => nodes.map(([label, shape, x, y, tone], i) => [label, shape, x, y, tone, i]);
  let current = initial();
  let connections = links.map(link => [...link]);
  let nextId = nodes.length;
  const stored = storage?.nodes;
  if (canEdit && Array.isArray(stored) && stored.length >= (edit.remove ? 1 : nodes.length) && stored.length <= maxNodes &&
      stored.every((item, index) => {
        if (!Array.isArray(item)) return false;
        const [label, shape, x, y, , identity = index] = item;
        return typeof label === "string" && Number.isFinite(x) && Number.isFinite(y) &&
          Number.isSafeInteger(identity) && identity >= 0 && identity < 100_000 &&
          (nodes[identity]?.[1] === shape || (identity >= nodes.length ? palette.includes(shape) : false) ||
            edit.shape?.includes(shape)) &&
          (edit.remove || index >= nodes.length || identity === index);
      }) && new Set(stored.map((node, index) => node[5] ?? index)).size === stored.length) {
    current = stored.map(([label, shape, x, y, , identity], index) => {
      const id = identity ?? index;
      const base = nodes[id];
      const originalLabel = base?.[0] ?? (names[shape] + " " + (id - nodes.length + 1));
      return [edit.label && label.trim() ? label.trim().slice(0, 22) : originalLabel, shape,
        edit.move || !base ? limit(x, 16, 84) : base[2],
        edit.move || !base ? limit(y, 13, 87) : base[3], base?.[4], id];
    });
    nextId = Math.max(nodes.length, ...current.map(node => node[5] + 1));
    if ((edit.connect || edit.remove) && Array.isArray(storage.links) && storage.links.length <= maxLinks &&
        storage.links.every(edge => Array.isArray(edge) && edge.length >= 3 && edge.length <= 5 && edge[0] !== edge[1] &&
          edge.slice(0, 2).every(i => Number.isInteger(i) && i >= 0 && i < current.length) &&
          (edge[2] === "flow" || edge[2] === "line") && edge.slice(3).every(side => side === "left" || side === "right")) &&
        new Set(storage.links.map(([from, to]) => from + ":" + to)).size === storage.links.length) connections = storage.links;
    else if (edit.remove) {
      const positions = new Map(current.map((node, index) => [node[5], index]));
      connections = links.flatMap(([from, to, kind]) => positions.has(from) && positions.has(to)
        ? [[positions.get(from), positions.get(to), kind]] : []);
    }
  }
  let source;
  let destination;
  let gesture;
  let freeEnd;
  let recentPointer = -Infinity;
  let movedIndex = 1;
  let dragging;
  let selected = -1;
  let editing = -1;
  let activePalette;
  let pan = [0, 0];
  let panGesture;
  let skipBackgroundClick = false;
  let quantity;
  let playing = legacyFlow;
  let paths = [];
  let frame = Number.isInteger(storage?.frame) && steps && storage.frame >= 0 && storage.frame < steps.length ? storage.frame : 0;
  let timeline;
  let visible = true;
  const motionOff = () => media.matches || document.documentElement.dataset.practiceMotion === "reduced";
  const save = () => window.any?.saveState({ nodes: current, links: connections });

  function placeObjectTools() {
    if (!selectedTools || selected < 0) return;
    const piece = layer.children[selected];
    const box = piece.firstElementChild.getBoundingClientRect();
    const stage = board.getBoundingClientRect();
    const center = box.left - stage.left + box.width / 2;
    const toolsWidth = selectedTools.offsetWidth;
    const position = Math.max(toolsWidth / 2 + 5, Math.min(stage.width - toolsWidth / 2 - 5, center));
    selectedTools.style.left = position + "px";
    if (shapePalette) {
      const half = shapePalette.offsetWidth / 2;
      shapePalette.style.left = Math.max(half + 6 - position, Math.min(stage.width - half - 6 - position, 0)) + toolsWidth / 2 + "px";
    }
    const above = box.top - stage.top >= 37;
    selectedTools.style.top = Math.max(3, Math.min(stage.height - 36, above ? box.top - stage.top - 5 : box.bottom - stage.top + 5)) + "px";
    selectedTools.toggleAttribute("data-above", above);
    selectedTools.toggleAttribute("data-palette-below", box.top - stage.top < stage.height / 2);
  }

  function closePalette(focus = false) {
    if (!activePalette) return;
    const { control, panel } = activePalette;
    activePalette = undefined;
    if (focus) control.focus({ preventScroll: true });
    control.setAttribute("aria-expanded", "false");
    panel.inert = true;
    panel.setAttribute("aria-hidden", "true");
  }

  function togglePalette(control, panel) {
    if (activePalette?.control === control) return closePalette(true);
    closePalette();
    activePalette = { control, panel };
    control.setAttribute("aria-expanded", "true");
    panel.inert = false;
    panel.removeAttribute("aria-hidden");
    panel.querySelector("button")?.focus({ preventScroll: true });
  }

  function endEdit({ commit = true, focus = false } = {}) {
    if (editing < 0) return;
    const index = editing;
    editing = -1;
    const piece = layer.children[index];
    const node = piece.firstElementChild;
    const label = editLabel.value.trim();
    const valid = label && !current.some(([other], i) => i !== index && other.toLocaleLowerCase() === label.toLocaleLowerCase());
    piece.removeAttribute("data-editing");
    editLabel.hidden = true;
    board.append(editLabel);
    rename.setAttribute("aria-expanded", "false");
    labelStatus.textContent = commit && !valid ? labels.invalidName : "";
    if (commit && valid && label !== current[index][0]) {
      current[index][0] = label;
      node.lastElementChild.textContent = label;
      node.title = label;
      for (const port of piece.querySelectorAll(".canvas-port")) {
        port.setAttribute("aria-label", labels.connect + " " + label + " · " + labels[port.dataset.side]);
      }
      updateLinkEditor();
      clearFeedback();
      render();
      save();
    }
    if (focus) node.focus({ preventScroll: true });
  }

  function startEdit(index) {
    if (!editLabel || editing === index || index < 0) return;
    select(index);
    const piece = layer.children[index];
    const label = piece.firstElementChild.lastElementChild;
    editLabel.style.top = label.offsetTop + "px";
    editLabel.style.height = label.offsetHeight + "px";
    editing = index;
    labelStatus.textContent = "";
    editLabel.value = current[index][0];
    piece.append(editLabel);
    piece.setAttribute("data-editing", "");
    editLabel.hidden = false;
    rename.setAttribute("aria-expanded", "true");
    editLabel.focus({ preventScroll: true });
    editLabel.select();
  }

  function select(index, focus = false) {
    if (index !== selected) {
      endEdit();
      closePalette();
    }
    selected = index;
    [...layer.children].forEach((piece, i) => {
      piece.toggleAttribute("data-selected", i === selected);
      if (canSelect) piece.firstElementChild.setAttribute("aria-pressed", String(i === selected));
    });
    if (selectedTools) {
      selectedTools.inert = selected < 0;
      if (selected < 0) selectedTools.setAttribute("aria-hidden", "true");
      else selectedTools.removeAttribute("aria-hidden");
    }
    if (remove) remove.hidden = selected < 0 || current.length <= 1;
    if (shapePalette) for (const option of shapePalette.querySelectorAll("button")) {
      option.setAttribute("aria-pressed", String(option.dataset.shape === current[selected]?.[1]));
    }
    board.dataset.selection = selected < 0 ? "" : String(selected);
    placeObjectTools();
    if (focus && selected >= 0) layer.children[selected].firstElementChild.focus({ preventScroll: true });
  }

  function clearFeedback() {
    if (!feedback) return;
    const panel = feedback.closest("[data-practice-disclosure]");
    panel.removeAttribute("data-open");
    panel.inert = true;
  }

  const createPath = (name) => {
    const element = document.createElementNS("http://www.w3.org/2000/svg", "path");
    element.setAttribute("class", name);
    return element;
  };
  function rebuildEdges() {
    if (!routesVisible) return;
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

  function route(from, to, bend = 0) {
    const direction = ({ side }) => side === "left" ? -1 : 1;
    const width = Math.max(16, Math.min(74, Math.hypot(to.x - from.x, to.y - from.y) * .48));
    const control = (point) => `${(point.x + direction(point) * width).toFixed(1)} ${(point.y + bend).toFixed(1)}`;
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
    if (!routesVisible) return;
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
      const directed = new Set(connections.map(([from, to]) => from + ":" + to));
      connections.forEach(([from, to, , fromSide, toSide], i) => {
        const [defaultFrom, defaultTo] = routeSides(from, to);
        const start = port(from, fromSide ?? defaultFrom);
        const finish = port(to, toSide ?? defaultTo);
        const arrow = finish.side === "left" ? -1 : 1;
        const [edge, tip, packet] = paths[i];
        const opposing = directed.has(to + ":" + from);
        const d = route(start, finish, opposing ? from < to ? -14 : 14 : 0);
        edge.setAttribute("d", d);
        tip.setAttribute("d", `M${finish.x + arrow * 15} ${finish.y - 3.8}L${finish.x + arrow * 8} ${finish.y}l${arrow * 7} 3.8`);
        if (!packet) return;
        packet.setAttribute("d", d);
        const length = packet.getTotalLength();
        packet.style.setProperty("--route-length", `${Math.max(10, length)}px`);
      });
    }
    if (!source) {
      preview.setAttribute("d", "");
      return;
    }
    const start = port(source.i, source.side);
    const aim = destination ? port(destination.i, destination.side) : !freeEnd ? {
      x: start.x + (start.side === "left" ? -1 : 1) * 36,
      y: start.y, side: start.side === "left" ? "right" : "left",
    } : {
      x: Math.max(0, Math.min(stage.width, freeEnd.x - stage.left)),
      y: Math.max(0, Math.min(stage.height, freeEnd.y - stage.top)),
      side: freeEnd.x - stage.left >= start.x ? "left" : "right",
    };
    preview.setAttribute("d", route(start, aim));
  }

  function revealRoute(index) {
    if (motionOff() || !paths[index]) return;
    const [wire, tip] = paths[index];
    const length = wire.getTotalLength();
    if (!length) return;
    wire.animate([{ strokeDasharray: String(length), strokeDashoffset: String(length) },
      { strokeDasharray: String(length), strokeDashoffset: "0" }], { duration: 280, easing: "ease-out" });
    tip.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 180, duration: 110, fill: "backwards" });
  }

  function revealPiece(index) {
    if (motionOff()) return;
    layer.children[index].animate([{ opacity: 0, scale: ".83" }, { opacity: 1, scale: "1.04", offset: .68 },
      { opacity: 1, scale: "1" }], { duration: 250, easing: "ease-out" });
  }

  function renderField() {
    const [[, , sx, sy], [, , px, py]] = current;
    const dx = sx - px;
    const dy = sy - py;
    const distance = Math.hypot(dx, dy);
    const units = distance / 10;
    quantity = units;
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
    board.dataset.nodeCount = current.length;
    board.dataset.linkCount = connections.length;
    if (routeList) routeList.textContent = connections.map(([a, b]) =>
      current[a][0] + " → " + current[b][0]).join(" · ");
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
      quantity = cross / 200;
      result.dataset.area = String(quantity);
      result.textContent = `${labels.area} ${numbers.format(cross / 200)} u² · ${labels.base} ${numbers.format(base / 10)} · ${labels.height} ${base ? numbers.format(cross / base / 10) : "—"}`;
    } else if (mode === "field") {
      renderField();
    } else if (mode === "layout") {
      const [, , x, y] = current[0];
      const [, , secondX, secondY] = current[movedIndex] ?? current[1] ?? current[0];
      get("canvas-grid").setAttribute("d", `M${x} 0V100M0 ${y}H100M${secondX} ${secondY}H${x}V${y}`);
      result.textContent = `${labels.offset} \u2066${secondX - x}, ${y - secondY}\u2069`;
    } else if (steps) {
      result.textContent = steps[frame].label;
    } else if (mode === "flow" || routesVisible || palette.length) {
      result.textContent = routesVisible ? `${connections.length} ${connections.length === 1 ? labels.link : labels.links}`
        : `${numbers.format(current.length)} ${labels.pieces}`;
    } else result.textContent = "";
    if (add) add.disabled = current.length >= maxNodes;
    placeObjectTools();
    if (play) setPlaying(playing);
  }

  function shiftNode(i, x, y) {
    current[i][2] = limit(x, 16, 84);
    current[i][3] = limit(y, 13, 87);
    if (i !== 0) movedIndex = i;
    clearFeedback();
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

  function rememberLinks() {
    if (!explicitLinks) return;
    edgeHistory.push(connections.map(edge => [...edge]));
    if (edgeHistory.length > 12) edgeHistory.shift();
  }

  function updateLinkEditor() {
    if (!linkEditor) return;
    linkEditor.hidden = !connections.length && !edgeHistory.length;
    linkChoice.hidden = !connections.length;
    deleteLink.hidden = !connections.length;
    undoLink.hidden = !edgeHistory.length;
    const selected = linkChoice.value;
    const placeholder = new Option(labels.chooseLink, "");
    linkChoice.replaceChildren(placeholder, ...connections.map(([from, to], i) =>
      new Option(current[from][0] + " → " + current[to][0], String(i))));
    linkChoice.value = selected && connections[Number(selected)] ? selected : "";
    deleteLink.disabled = linkChoice.value === "";
  }

  function applyLinkEdit(message) {
    rebuildEdges();
    clearFeedback();
    clearLink(message);
    render();
    updateLinkEditor();
    save();
  }

  linkChoice?.addEventListener("change", () => { deleteLink.disabled = linkChoice.value === ""; });
  deleteLink?.addEventListener("click", () => {
    if (linkChoice.value === "") return;
    rememberLinks();
    connections.splice(Number(linkChoice.value), 1);
    linkChoice.value = "";
    applyLinkEdit(labels.removed);
    undoLink.focus();
  });
  undoLink?.addEventListener("click", () => {
    if (!edgeHistory.length) return;
    connections = edgeHistory.pop();
    applyLinkEdit(labels.restored);
    if (undoLink.hidden) (linkChoice.hidden ? reset : linkChoice).focus();
  });

  function finishLink(target, removeExisting) {
    if (!source || !target || source.i === target.i) { clearLink(); return; }
    const fromLabel = current[source.i][0];
    const toLabel = current[target.i][0];
    const index = connections.findIndex(([from, to]) => from === source.i && target.i === to);
    if (index < 0 && connections.length >= maxLinks) { clearLink(labels.limit); return; }
    const kind = connections[index]?.[2] ?? (mode === "flow" ? "flow" : "line");
    const remove = index >= 0 && removeExisting && !explicitLinks;
    const side = target.side ?? routeSides(source.i, target.i)[1];
    const old = connections[index];
    if (explicitLinks && old?.[3] === source.side && old?.[4] === side) { clearLink(); return; }
    rememberLinks();
    if (remove) connections.splice(index, 1);
    else {
      connections.splice(index < 0 ? connections.length : index, index < 0 ? 0 : 1, [source.i, target.i, kind, source.side, side]);
    }
    applyLinkEdit(`${fromLabel} → ${toLabel} · ${remove ? labels.removed : labels.added}`);
    if (!remove) revealRoute(index < 0 ? connections.length - 1 : index);
  }

  function choosePort(port) {
    if (source && source.i !== port.i) { finishLink(port, true); return; }
    if (source?.side === port.side && source.i === port.i) { clearLink(); return; }
    destination = freeEnd = undefined;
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
    button.id = "canvas-port-" + i + "-" + side;
    button.setAttribute("aria-label", `${labels.connect} ${label} · ${labels[side]}`);
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-describedby", "canvas-hint");
    button.addEventListener("focus", () => {
      if (!source || gesture || source.i === i) return;
      destination = { i, side };
      showLinkState();
    });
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
      // Linking redraws and sometimes moves the port. A synthetic click
      // following a touch can land on the layer below that same port.
      skipBackgroundClick = true;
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
      node.title = label;
      if (!edit.move && !canSelect && !edit.connect) return piece;
      if (edit.connect) {
        addPort(piece, i, "left", label);
        addPort(piece, i, "right", label);
      }
      node.addEventListener("dblclick", (event) => {
        if (source) return;
        if (reshape && event.target.closest("svg")) {
          select(i);
          togglePalette(reshape, shapePalette);
        } else if (editLabel && event.target.closest("bdi")) {
          startEdit(i);
        }
      });
      node.addEventListener("keydown", (event) => {
        if (event.key === "F2" && editLabel) {
          event.preventDefault();
          startEdit(i);
        }
      });
      node.addEventListener("click", () => {
        if (source) finishLink(destination?.i === i ? destination : { i }, true);
        else if (canSelect) select(i);
      });
      if (!edit.move) {
        if (!editLabel) node.removeAttribute("aria-keyshortcuts");
        else node.setAttribute("aria-keyshortcuts", "F2");
        return piece;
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
        if (event.pointerType !== "mouse") node.setPointerCapture(event.pointerId);
      });
      node.addEventListener("pointermove", (event) => {
        if (dragging?.id !== event.pointerId || dragging.i !== i) return;
        const { x, y, left, top, width, height } = dragging;
        if (!node.hasPointerCapture(event.pointerId)) {
          if (Math.hypot(event.clientX - left, event.clientY - top) < 3) return;
          node.setPointerCapture(event.pointerId);
        }
        shiftNode(i, x + (event.clientX - left) / width * 100, y + (event.clientY - top) / height * 100);
      });
      node.addEventListener("pointerup", (event) => {
        if (dragging?.id === event.pointerId && !node.hasPointerCapture(event.pointerId)) dragging = undefined;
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
    const animated = playing && !motionOff() && visible && !document.hidden;
    board.toggleAttribute("data-paused", !animated);
    if (!play) return;
    play.setAttribute("aria-label", animated ? labels.pause : labels.play);
    play.title = animated ? labels.pause : labels.play;
    play.setAttribute("aria-pressed", String(animated));
    play.hidden = motionOff() || (!legacyFlow && !connections.some(([, , kind]) => kind === "flow"));
  }
  play?.addEventListener("click", () => setPlaying(!playing));
  media.addEventListener("change", () => {
    if (motionOff()) stopTimeline();
    setPlaying(playing);
    syncTimeline();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopTimeline();
    setPlaying(playing);
    syncTimeline();
  });
  if ((play && !legacyFlow) || playSteps) new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) stopTimeline();
    setPlaying(playing);
    syncTimeline();
  }).observe(board);
  new ResizeObserver(() => {
    requestAnimationFrame(() => { drawRoutes(); placeObjectTools(); });
  }).observe(layer);
  if (edit.connect) {
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && source) clearLink(); });
    board.addEventListener("pointermove", (event) => {
      if (!source || gesture || event.pointerType !== "mouse") return;
      freeEnd = { x: event.clientX, y: event.clientY };
      destination = targetAt(event.clientX, event.clientY);
      showLinkState();
    });
  }
  function addPiece(type) {
    if (!palette.includes(type) || current.length >= maxNodes) return;
    const positions = [[50, 49], [28, 28], [72, 72], [28, 72], [72, 28], [50, 23], [50, 77], [16, 49], [84, 49]];
    const clearance = ([x, y]) => Math.min(...current.map(([, , nx, ny]) => Math.hypot(x - nx, y - ny)));
    positions.sort((a, b) => clearance(b) - clearance(a));
    current.push([names[type] + " " + (nextId - nodes.length + 1), type, ...positions[0], undefined, nextId++]);
    renderNodes();
    if (edit.connect) clearLink();
    clearFeedback();
    render();
    revealPiece(current.length - 1);
    if (canSelect) select(current.length - 1, true);
    else if (edit.move || edit.connect) layer.lastElementChild.firstElementChild.focus();
    save();
  }
  add?.addEventListener("click", () => togglePalette(add, addPalette));
  addPalette?.addEventListener("click", (event) => {
    const option = event.target.closest("button[data-shape]");
    if (!option) return;
    closePalette(true);
    addPiece(option.dataset.shape);
  });
  rename?.addEventListener("click", () => startEdit(selected));
  editLabel?.addEventListener("blur", () => endEdit());
  editLabel?.addEventListener("keydown", (event) => {
    if (event.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
    event.preventDefault();
    endEdit({ commit: event.key === "Enter", focus: true });
  });
  reshape?.addEventListener("click", () => togglePalette(reshape, shapePalette));
  shapePalette?.addEventListener("click", (event) => {
    const option = event.target.closest("button[data-shape]");
    if (!option || selected < 0 || !edit.shape.includes(option.dataset.shape)) return;
    closePalette(true);
    if (current[selected][1] === option.dataset.shape) return;
    current[selected][1] = option.dataset.shape;
    if (edit.connect) clearLink();
    renderNodes();
    select(selected);
    clearFeedback();
    render();
    save();
  });
  document.addEventListener("pointerdown", (event) => {
    if (event.button === 0 && editing >= 0 && event.target !== editLabel) endEdit();
    if (activePalette && !activePalette.panel.contains(event.target) && !activePalette.control.contains(event.target)) closePalette();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && activePalette) closePalette(true);
  });
  function background(target) { return target === layer || target === board || target === world; }
  function panBoard(x, y) {
    pan = [limit(x, -board.clientWidth * .19, board.clientWidth * .19), limit(y, -board.clientHeight * .19, board.clientHeight * .19)];
    world.style.transform = "translate(" + pan[0] + "px," + pan[1] + "px)";
    placeObjectTools();
  }
  board.addEventListener("pointerdown", () => { skipBackgroundClick = false; }, true);
  board.addEventListener("click", (event) => {
    if (background(event.target) && !skipBackgroundClick) {
      if (source) clearLink();
      select(-1);
    }
    skipBackgroundClick = false;
  });
  if (board.hasAttribute("data-pannable")) {
    board.addEventListener("pointerdown", (event) => {
      if (!background(event.target) || source || !event.isPrimary || event.button !== 0) return;
      panGesture = { id: event.pointerId, x: event.clientX - pan[0], y: event.clientY - pan[1] };
    });
    board.addEventListener("pointermove", (event) => {
      if (panGesture?.id !== event.pointerId) return;
      const x = event.clientX - panGesture.x;
      const y = event.clientY - panGesture.y;
      if (!skipBackgroundClick && Math.hypot(x - pan[0], y - pan[1]) < 4) return;
      skipBackgroundClick = true;
      if (!board.hasPointerCapture(event.pointerId)) board.setPointerCapture(event.pointerId);
      panBoard(x, y);
    });
    for (const event of ["pointerup", "pointercancel", "lostpointercapture", "pointerleave"]) {
      board.addEventListener(event, (pointer) => {
        if (panGesture?.id === pointer.pointerId && (event !== "pointerleave" || !board.hasPointerCapture(pointer.pointerId))) panGesture = undefined;
      });
    }
    board.addEventListener("keydown", (event) => {
      if (event.target !== board) return;
      const delta = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[event.key];
      if (!delta && event.key !== "Home") return;
      event.preventDefault();
      if (delta) panBoard(pan[0] + delta[0], pan[1] + delta[1]);
      else panBoard(0, 0);
    });
  }
  remove?.addEventListener("click", () => {
    if (selected < 0 || current.length <= 1) return;
    const index = selected;
    if (edit.connect) clearLink();
    current.splice(index, 1);
    edgeHistory.length = 0;
    connections = connections.filter(([a, b]) => a !== index && b !== index).map(([a, b, ...rest]) =>
      [a > index ? a - 1 : a, b > index ? b - 1 : b, ...rest]);
    movedIndex = 1;
    rebuildEdges();
    updateLinkEditor();
    renderNodes();
    select(Math.min(index, current.length - 1), true);
    clearFeedback();
    render();
    save();
  });
  get("canvas-check")?.addEventListener("click", () => {
    const success = checkGoal(goal.rules, current, connections, quantity);
    feedback.textContent = success ? goal.success : goal.hint;
    feedback.dataset.tone = success ? "success" : "hint";
    const panel = feedback.closest("[data-practice-disclosure]");
    panel.setAttribute("data-open", "");
    panel.inert = false;
    const pieces = current.map(([label, shape, x, y]) => label + " [" + names[shape] + "] (" + x + ", " + y + ")").join(" · ");
    const paths = connections.map(([a, b]) => current[a][0] + " → " + current[b][0]).join(" · ");
    window.any?.answer({ question: task, answer: [result.textContent, pieces, paths].filter(Boolean).join(" · ").slice(0, 500),
      expected: goal.success, correct: success });
  });
  reset?.addEventListener("click", () => {
    endEdit({ commit: false });
    closePalette();
    panBoard(0, 0);
    current = initial();
    connections = links.map(edge => [...edge]);
    edgeHistory.length = 0;
    movedIndex = 1;
    nextId = nodes.length;
    rebuildEdges();
    updateLinkEditor();
    renderNodes();
    select(-1);
    if (edit.connect) clearLink();
    clearFeedback();
    render();
    save();
  });
  function syncTimeline() {
    if (!steps) return;
    const active = timeline !== undefined;
    const focused = document.activeElement;
    playSteps.hidden = motionOff();
    playSteps.dataset.action = active ? "pause" : "play";
    playSteps.title = active ? labels.pauseSteps : labels.playSteps;
    playSteps.setAttribute("aria-label", playSteps.title);
    previousStep.hidden = frame === 0;
    nextStep.hidden = frame === steps.length - 1;
    progress.textContent = numbers.format(frame + 1);
    if (focused === previousStep && previousStep.hidden) nextStep.focus({ preventScroll: true });
    else if (focused === nextStep && nextStep.hidden) previousStep.focus({ preventScroll: true });
  }

  function stopTimeline() {
    clearInterval(timeline);
    timeline = undefined;
  }

  function showFrame(index, persist = false) {
    const prior = steps[frame];
    frame = Math.max(0, Math.min(steps.length - 1, index));
    const { nodes: visibleNodes, links: visibleLinks } = steps[frame];
    const authored = initial();
    const positions = new Map(visibleNodes.map((i, order) => [i, order]));
    current = visibleNodes.map(i => authored[i]);
    connections = visibleLinks.map(i => {
      const [from, to, kind] = links[i];
      return [positions.get(from), positions.get(to), kind];
    });
    syncTimeline();
    rebuildEdges();
    renderNodes();
    render();
    visibleNodes.forEach((id, i) => { if (!prior.nodes.includes(id)) revealPiece(i); });
    visibleLinks.forEach((id, i) => { if (!prior.links.includes(id)) revealRoute(i); });
    board.dataset.frame = String(frame + 1);
    if (persist) window.any?.saveState({ frame });
  }

  previousStep?.addEventListener("click", () => { stopTimeline(); showFrame(frame - 1, true); });
  nextStep?.addEventListener("click", () => { stopTimeline(); showFrame(frame + 1, true); });
  playSteps?.addEventListener("click", () => {
    if (motionOff()) return;
    if (timeline !== undefined) stopTimeline();
    else {
      if (frame === steps.length - 1) showFrame(0);
      timeline = setInterval(() => {
        if (frame >= steps.length - 1) {
          stopTimeline();
          syncTimeline();
        } else showFrame(frame + 1, true);
      }, 1100);
    }
    syncTimeline();
  });

  setPlaying(playing);
  if (steps) showFrame(frame);
  else {
    rebuildEdges();
    renderNodes();
    select(-1);
    render();
    updateLinkEditor();
  }
}

function gravityChart({ left, top, width, height, near, far }, labels) {
  const x = (distance) => left + width * (distance - near) / (far - near);
  const y = (strength) => top + height * (1 - strength);
  const points = Array.from({ length: 61 }, (_, index) => {
    const distance = near + (far - near) * index / 60;
    return x(distance).toFixed(2) + " " + y(1 / distance ** 2).toFixed(2);
  });
  const curve = "M" + points.join("L");
  return `<div class="gravity-plot"><strong>${html(labels.strengthPlot)}</strong>
    <svg viewBox="0 0 284 157" role="img" dir="ltr" aria-label="${html(labels.plotDescription)}">
      <path class="gravity-ticks" d="M${left} ${y(1)}H${x(far)}M${left} ${y(.5)}H${x(far)}M${left} ${y(0)}H${x(far)}"/>
      ${[1, .5, 0].map((value) => `<text x="${left - 7}" y="${y(value) + 4}" text-anchor="end">${value}</text>`).join("")}
      ${[1, 4, 8, 12].map((value) => `<text x="${x(value)}" y="144" text-anchor="middle">${value}</text>`).join("")}
      <path class="gravity-area" d="${curve}V${y(0)}H${left}Z"/>
      <path class="gravity-curve" d="${curve}"/>
      <g id="gravity-marker"><path/><circle r="5"/></g>
    </svg>
    <small>${html(labels.starDistance)}</small></div>`;
}

export function canvasScene(recipe) {
  const { lang, mode, task, nodes, links = [], intent, steps, goal } = recipe;
  const capabilities = canvasCapabilities(recipe);
  const { labels, names } = canvasCopy(lang);
  const palette = capabilities.add ?? [];
  const reshape = capabilities.shape ?? [];
  const canSelect = Boolean(capabilities.label || capabilities.remove || reshape.length);
  const canMove = Boolean(capabilities.move);
  const editable = canMove || capabilities.connect || canSelect || palette.length > 0;
  const modern = Boolean(intent);
  const explicitLinks = intent === "exercise" && Boolean(capabilities.connect);
  const legacyFlow = !modern && !steps && editable;
  const hasRoutes = Boolean(capabilities.connect || links.length);
  const hasFlow = !modern && !steps && (links.some(([, , kind]) => kind === "flow" || (!kind && mode === "flow")) ||
    (mode === "flow" && capabilities.connect));
  const tag = canMove || capabilities.connect || canSelect ? "button" : "div";
  const attributes = tag === "button" ? `type="button" aria-keyshortcuts="${canMove ? "ArrowUp ArrowDown ArrowLeft ArrowRight" : ""}${capabilities.label ? " F2" : ""}"` : "";
  const icons = [...new Set([...palette, ...reshape, ...nodes.map(([, type]) => type)])].map(type =>
    `<template id="canvas-tool-${type}"><${tag} ${attributes} class="canvas-node" data-shape="${type}">
      ${type === "text" ? "" : `<svg aria-hidden="true" viewBox="0 0 24 24">${shapes[type]}</svg>`}<bdi dir="auto"></bdi></${tag}></template>`).join("");
  const svgIcon = body => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  const iconButton = (id, label, icon, attributes = "") => `<button id="canvas-${id}" class="canvas-icon-button" type="button" aria-label="${html(label)}" title="${html(label)}" ${attributes}>${icon}</button>`;
  const [x, y] = nodes[0].slice(2, 4);
  const arrow = x > 82 ? "ArrowLeft" : "ArrowRight";
  const position = `${x + (arrow === "ArrowLeft" ? -2 : 2)},${y}`;
  const fieldPlot = mode === "field" ? { left: 32, top: 21, width: 231, height: 101, near: 1, far: 12 } : undefined;
  const hint = capabilities.connect ? explicitLinks ? labels.linkPorts : labels.ports : canMove ? labels.keys : "";
  const boardAttribute = (attribute, expected) => ({ target: "canvas-board", attribute, expected: String(expected) });
  const click = (control, verify) => ({ action: "click", control, verify });
  let testSteps;
  if (steps) {
    testSteps = [
      click("canvas-step-next", [boardAttribute("data-frame", 2), boardAttribute("data-node-count", steps[1].nodes.length),
        boardAttribute("data-link-count", steps[1].links.length), { target: "canvas-reading", expected: steps[1].label }]),
      click("canvas-step-previous", [boardAttribute("data-frame", 1), { target: "canvas-reading", expected: steps[0].label }]),
    ];
  } else if (!editable) {
    testSteps = [{ action: "inspect", control: "canvas-board", verify: [
      boardAttribute("data-node-count", nodes.length), boardAttribute("data-link-count", links.length), boardAttribute("data-readonly", "true"),
    ] }];
  } else if (canMove) {
    testSteps = [{ action: "key", control: "canvas-node-0", key: arrow,
      verify: [boardAttribute("data-first-position", position)] }];
  } else if (palette.length) {
    const verify = [boardAttribute("data-node-count", nodes.length + 1)];
    testSteps = [click("canvas-add", [{ target: "canvas-add", attribute: "aria-expanded", expected: "true" }]),
      click("canvas-add-shape-" + palette[0], verify)];
  } else if (capabilities.connect) {
    const connection = links.findIndex(([from, to]) => from === 0 && to === 1);
    const connected = connection >= 0;
    testSteps = connected && explicitLinks ? [
      { action: "select", control: "canvas-link-choice", value: String(connection),
        verify: [{ target: "canvas-link-choice", attribute: "value", expected: String(connection) }] },
      click("canvas-delete-link", [boardAttribute("data-link-count", links.length - 1)]),
    ] : [
      click("canvas-port-0-right", [{ target: "canvas-port-0-right", attribute: "aria-pressed", expected: "true" }]),
      click("canvas-port-1-left", [boardAttribute("data-link-count", links.length + (connected ? -1 : 1))]),
    ];
  } else {
    testSteps = [click("canvas-node-0", [boardAttribute("data-selection", 0)])];
    const variant = reshape.find(type => type !== nodes[0][1]);
    if (variant) testSteps.push(click("canvas-shape", [{ target: "canvas-shape", attribute: "aria-expanded", expected: "true" }]),
      click("canvas-shape-option-" + variant, [{ target: "canvas-node-0", attribute: "data-shape", expected: variant }]));
  }
  if (goal) {
    validateCanvasGoal(mode, goal, nodes, links, capabilities);
    testSteps = solutionSteps(goal, nodes, links, capabilities) ?? testSteps;
    testSteps.unshift(click("canvas-check", [{ target: "canvas-feedback", expected: goal.hint }]));
  }
  if (editable) testSteps.push(click("canvas-reset", [boardAttribute("data-first-position", `${x},${y}`)]));
  const palettePanel = (key, prefix, items, label) => `<div id="canvas-${key}-palette" class="canvas-palette" role="group" aria-label="${html(label)}" aria-hidden="true" inert>
      ${items.map(type => `<button id="canvas-${prefix}-${type}" type="button" data-shape="${type}" title="${html(names[type])}">
        ${svgIcon(shapes[type])}<span>${html(names[type])}</span></button>`).join("")}</div>`;
  const trash = svgIcon('<path d="M3 6h18m-15 0 1 14h10l1-14M9 6V3h6v3m-5 4v6m4-6v6"/>');
  const addControl = palette.length ? `<div class="canvas-add">
      ${iconButton("add", labels.addPiece, svgIcon('<path d="M12 5v14M5 12h14"/>'), 'aria-expanded="false" aria-controls="canvas-add-palette"')}
      ${palettePanel("add", "add-shape", palette, labels.addPiece)}</div>` : "";
  const selectedControl = canSelect ? `<div id="canvas-selection" class="canvas-object-tools" aria-hidden="true" inert>
      ${capabilities.label ? iconButton("rename", labels.rename, svgIcon('<path d="m4 20 4-.8L20 7l-4-4L4 15zM13 6l4 4"/>'), 'aria-expanded="false" aria-controls="canvas-label"') : ""}
      ${reshape.length ? iconButton("shape", labels.shape, svgIcon('<circle cx="7" cy="7" r="4"/><path d="M13 13h8v8h-8z"/>'), 'aria-expanded="false" aria-controls="canvas-shape-palette"') : ""}
      ${capabilities.remove ? iconButton("remove", labels.remove, trash) : ""}
      ${reshape.length ? palettePanel("shape", "shape-option", reshape, labels.shape) : ""}</div>
      ${capabilities.label ? `<input id="canvas-label" type="text" maxlength="22" aria-label="${html(labels.name)}" autocomplete="off" dir="auto" hidden>
      <span id="canvas-label-status" class="canvas-route-text" role="status"></span>` : ""}` : "";
  const playback = steps ? `<div class="scene-actions canvas-timeline">
      ${playbackButton("canvas-step-play", labels.playSteps)}
      ${actionButton("canvas-step-previous", labels.previous, "previous", { iconOnly: true })}
      ${actionButton("canvas-step-next", labels.next, "next", { iconOnly: true })}
      <span class="canvas-step-count">${html(labels.step)} <bdi dir="ltr" id="canvas-step-position"></bdi> ${html(labels.of)}
        <bdi dir="ltr">${new Intl.NumberFormat(lang).format(steps.length)}</bdi></span></div>` : "";
  const exercise = editable || hasFlow ? `<div class="canvas-toolbar">${goal ?
      `<button id="canvas-check" class="scene-action" type="button" data-any-primary data-practice-check data-scene-local-check>${html(labels.check)}</button>` : ""}
      <div class="canvas-actions">
      ${hasFlow ? iconButton("packets", legacyFlow ? labels.pause : labels.play, svgIcon('<path class="canvas-play" d="m9 5 10 7-10 7z"/><path class="canvas-pause" d="M9 6v12m6-12v12"/>'), 'aria-pressed="false"') : ""}
      ${editable ? actionButton("canvas-reset", labels.reset, "reset", { iconOnly: true }) : ""}</div>
      ${explicitLinks ? `<div id="canvas-link-editor" class="scene-actions" hidden><select id="canvas-link-choice" aria-label="${html(labels.chooseLink)}"></select>
        ${iconButton("delete-link", labels.deleteLink, svgIcon('<path d="M3 6h18m-15 0 1 14h10l1-14M9 6V3h6v3m-5 4v6m4-6v6"/>'))}
        ${actionButton("canvas-undo-link", labels.undoLink, "undo", { iconOnly: true })}</div>` : ""}</div>` : "";
  return {
    figure: `<figcaption id="canvas-task">${html(task)}${hint && !fieldPlot ?
      `<span id="canvas-hint" aria-live="polite">${html(hint)}</span>` : ""}</figcaption>
      ${fieldPlot ? '<div class="gravity-model">' : ""}
      <div id="canvas-board" data-mode="${mode}" data-canvas-layout="object-tools" data-background="${recipe.background ?? (editable ? "dots" : "plain")}" data-readonly="${!editable}" data-movable="${canMove}" data-any-object role="group" aria-labelledby="canvas-task" dir="ltr"
        ${mode !== "field" && mode !== "triangle" ? `tabindex="0" data-pannable aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home" aria-description="${html(labels.pan)}"` : ""}>
        <div id="canvas-world"><svg class="canvas-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          ${mode === "field" ? '<defs><radialGradient id="gravity-halo"><stop stop-color="#f8ad61" stop-opacity=".38"/><stop offset="1" stop-color="#fdab77" stop-opacity="0"/></radialGradient></defs><g id="canvas-field-rings"><circle class="gravity-halo" r="52" fill="url(#gravity-halo)"/><circle r="10"/><circle r="20"/><circle r="40"/><circle r="60"/></g><path id="canvas-vector"/>' : ""}
          <path id="canvas-polygon"/><path id="canvas-grid"/></svg>
        ${hasRoutes ? '<svg id="canvas-routes" class="canvas-lines" aria-hidden="true"><g id="canvas-edges"/><path id="canvas-preview"/></svg>' : ""}
        <div id="canvas-nodes"></div></div><div class="canvas-board-ui" dir="${lang === "fa" ? "rtl" : "ltr"}">${addControl}${selectedControl}</div></div>${fieldPlot ? gravityChart(fieldPlot, labels) + "</div>" : ""}
        ${hasRoutes ? `<div class="canvas-route-text" role="group" aria-label="${html(labels.routeNames)}"><span id="canvas-route-list"></span></div>` : ""}${icons}`,
    controls: playback + exercise,
    result: '<strong id="canvas-reading"></strong>' + (goal ? '<div data-practice-disclosure inert><div><p id="canvas-feedback"></p></div></div>' : ""),
    steps: testSteps,
    mount: mountCanvas, helper: canvasGoalReady, data: { mode, nodes, links: links.map(([from, to, kind]) =>
      [from, to, kind ?? (mode === "flow" ? "flow" : "line")]), palette, labels, names, fieldPlot, edit: capabilities, goal, task, steps, legacyFlow, explicitLinks },
    style: canvasStyle,
  };
}

const canvasStyle = `
  html .recipe[data-scene-kind="canvas"] { inline-size:100%; min-inline-size:0; justify-self:start; }
  html .recipe[data-scene-kind="canvas"]:has(#canvas-board[data-mode="triangle"]) #canvas-board { max-inline-size:25rem; }
  html .recipe[data-scene-kind="canvas"] > [data-any-figure] { padding:0; background:transparent; display:grid; gap:var(--interaction-row-gap); }
  .recipe #canvas-task { display:grid; gap:.08rem; color:var(--interaction-ink); font-size:var(--interaction-body-size); font-weight:750; }
  .recipe #canvas-task span { color:var(--interaction-muted); font-size:var(--interaction-label-size); font-weight:580; margin-block-start:var(--space-1); }
  .recipe #canvas-board { position:relative; inline-size:100%; aspect-ratio:16/9; isolation:isolate; overflow:clip; border-radius:var(--radius-control);
    border:1px solid var(--interaction-outline); background:var(--interaction-surface); }
  .recipe #canvas-board[data-background="dots"] {
    background:radial-gradient(circle,var(--interaction-outline) .6px,transparent .9px) 6px 6px / 16px 16px,var(--interaction-surface);
  }
  .recipe #canvas-board:is([data-background="grid"],[data-background="blueprint"]) {
    background:linear-gradient(to right,var(--interaction-outline) 1px,transparent 1px),
      linear-gradient(to bottom,var(--interaction-outline) 1px,transparent 1px),var(--interaction-surface);
    background-size:24px 24px;
  }
  .recipe #canvas-board[data-background="blueprint"] {
    --interaction-outline:color-mix(in srgb,var(--interaction-accent) 20%,transparent);
    --interaction-surface:color-mix(in srgb,var(--interaction-accent) 9%,var(--interaction-field));
  }
  .recipe #canvas-board:is([data-mode="triangle"],[data-mode="field"]) { aspect-ratio:1; background-size:10% 10%; }
  .recipe #canvas-board[data-pannable] { touch-action:none; }
  .recipe #canvas-board:focus-visible { outline:2px solid var(--focus); outline-offset:-2px; }
  .recipe #canvas-board[data-pannable] #canvas-nodes { cursor:grab; }
  .recipe #canvas-board[data-pannable] #canvas-nodes:active { cursor:grabbing; }
  .recipe :is(.canvas-lines,#canvas-nodes,#canvas-world) { position:absolute; inset:0; width:100%; height:100%; }
  .recipe .canvas-lines { pointer-events:none; }
  .recipe .canvas-lines path { vector-effect:non-scaling-stroke; stroke-linecap:round; stroke-linejoin:round; }
  .recipe :is(.canvas-wire,.canvas-tip) { stroke:var(--canvas-violet); stroke-width:1.8; fill:none; }
  .recipe #canvas-preview { stroke:var(--interaction-accent); stroke-width:2.6; stroke-dasharray:6 5; fill:none; }
  @keyframes canvas-draft { to { stroke-dashoffset:-22; } }
  @media(prefers-reduced-motion:no-preference) {
    html:not([data-practice-motion=reduced]) .recipe [data-linking] #canvas-preview { animation:canvas-draft .8s linear infinite; }
  }
  .recipe .canvas-packet { fill:none; stroke:var(--canvas-blue); stroke-width:3.5; stroke-dasharray:7px var(--route-length);
    filter:drop-shadow(0 0 3px #6877f4aa); animation:canvas-route 2.4s linear infinite; }
  .recipe .canvas-packet:nth-child(even) { animation-delay:-1.05s; }
  .recipe [data-paused] .canvas-packet { animation-play-state:paused; }
  .recipe #canvas-grid { fill:none; stroke:#6c63a1; stroke-width:1.3; stroke-dasharray:3 4; }
  .recipe #canvas-field-rings circle:not(.gravity-halo) { fill:none; stroke:#a7cef5; stroke-opacity:.35; vector-effect:non-scaling-stroke; }
  .recipe #canvas-vector { fill:none; stroke:#3d62b0; stroke-width:2.5; }
  .recipe #canvas-polygon { fill:#80b8eba0; stroke:#3f75a8; stroke-width:2; }
  @keyframes canvas-route { from { stroke-dashoffset:calc(var(--route-length) + 7px) } to { stroke-dashoffset:0 } }
  .recipe .canvas-piece { position:absolute; translate:-50% -50%; inline-size:clamp(44px,14%,98px); }
  .recipe .canvas-node { --piece:var(--interaction-field); --piece-line:var(--interaction-outline); --piece-ink:var(--interaction-ink);
    position:relative; display:grid; justify-items:center; align-content:center; gap:.22rem;
    inline-size:100%; min-block-size:46px; padding:.42rem .15rem; border:1px solid var(--piece-line);
    border-radius:var(--radius-control); background:var(--piece); color:var(--piece-ink);
    touch-action:auto; user-select:none; text-align:center; box-shadow:0 2px 6px color-mix(in srgb, var(--body-ink) 10%, transparent);
    transition:box-shadow .16s, border-color .16s; }
  .recipe .canvas-piece:is(:focus-within,:active,[data-destination],[data-selected]) { z-index:2; }
  .recipe .canvas-piece[data-selected] .canvas-node { outline:2px solid var(--focus); outline-offset:2px; }
  .recipe [data-movable="true"] button.canvas-node { touch-action:none; cursor:grab; }
  .recipe .canvas-node[data-shape="text"] { --piece:var(--surface-bright); }
  .recipe button.canvas-node:active { cursor:grabbing; scale:1; }
  .recipe [data-linking] button.canvas-node { cursor:crosshair; }
  .recipe .canvas-piece[data-destination] .canvas-node { border-color:var(--focus); box-shadow:0 0 0 4px color-mix(in srgb,var(--focus) 22%,transparent); }
  .recipe button.canvas-port { position:absolute; top:50%; translate:0 -50%; width:24px; height:var(--interaction-control-size);
    background:transparent; border:0; border-radius:8px; color:var(--focus); padding:0; box-shadow:none; cursor:crosshair; touch-action:none; }
  .recipe .canvas-port[data-side="left"] { right:calc(100% - 1px); }
  .recipe .canvas-port[data-side="right"] { left:calc(100% - 1px); }
  .recipe button.canvas-port::before { content:""; position:absolute; top:50%; width:10px; height:10px; box-sizing:border-box;
    pointer-events:none; border:1.6px solid currentColor; border-radius:50%; background:var(--surface-bright); box-shadow:0 0 0 2px var(--cool-paper);
    transition:scale .14s,background .14s; }
  .recipe .canvas-port[data-side="left"]::before { left:calc(100% - 4px); translate:-50% -50%; }
  .recipe .canvas-port[data-side="right"]::before { left:4px; translate:-50% -50%; }
  .recipe .canvas-port:is(:hover,:focus-visible,[aria-pressed="true"])::before { background:var(--focus); color:var(--focus); scale:1.18; }
  .recipe .canvas-node[data-tone="mint"] { --piece:var(--success-fill); --piece-line:var(--success-line); --piece-ink:var(--success-ink); }
  .recipe .canvas-node[data-tone="iris"] { --piece:var(--violet-fill); --piece-line:var(--canvas-violet); --piece-ink:var(--violet-ink); }
  .recipe .canvas-node[data-tone="peach"] { --piece:var(--notice-fill); --piece-line:var(--notice-line); --piece-ink:var(--notice-ink); }
  .recipe .canvas-node[data-tone="stone"] { --piece:var(--activity-control); --piece-line:var(--line); --piece-ink:var(--ink); }
  .recipe .canvas-node svg { inline-size:clamp(13px,3.5vw,22px); fill:none; stroke:currentColor; stroke-width:1.55; stroke-linecap:round; stroke-linejoin:round; }
  .recipe .canvas-node bdi,.recipe #canvas-label { font-family:inherit; font-size:clamp(.66rem,1.8vw,.8rem); font-weight:800; line-height:1.25; }
  .recipe .canvas-node bdi { display:block; max-inline-size:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .recipe .canvas-piece[data-editing] bdi { visibility:hidden; }
  .recipe .canvas-piece #canvas-label {
    position:absolute; inset-inline:3px; inline-size:calc(100% - 6px); min-block-size:0; max-block-size:none; box-sizing:border-box;
    background:transparent; color:var(--interaction-ink); border:0; outline:0; box-shadow:none; padding:0; text-align:center;
  }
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
  .recipe .canvas-node[data-shape="point"],.recipe .canvas-node[data-shape="circle"] { border-radius:50%; }
  .recipe .canvas-piece:has([data-shape="point"]) { inline-size:44px; }
  .recipe .canvas-node[data-shape="point"] { min-block-size:44px; padding:0; }
  .recipe .canvas-node[data-shape="point"] svg { inline-size:12px; }
  .recipe :is(.canvas-actions,.canvas-add,.canvas-toolbar) { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2); min-inline-size:0; }
  .recipe .canvas-toolbar { inline-size:100%; }
  .recipe #canvas-link-editor:not([hidden]) {
    flex-basis:100%; padding-block-start:var(--space-2); border-block-start:1px solid var(--interaction-outline);
  }
  .recipe #canvas-link-choice { max-inline-size:100%; min-inline-size:0; text-overflow:ellipsis; }
  .recipe .canvas-step-count { font-size:var(--interaction-label-size); color:var(--interaction-muted); }
  .recipe[dir=rtl] :is(#canvas-step-previous,#canvas-step-next) .scene-action-icon { transform:scaleX(-1); }
  .recipe .canvas-route-text { position:absolute; inline-size:1px; block-size:1px; overflow:hidden; clip-path:inset(50%); }
  .recipe[data-scene-kind="canvas"] > [data-any-controls]:empty { display:none; }
  .recipe #canvas-check { color:var(--on-primary); background:var(--interaction-accent); border-color:var(--interaction-accent); }
  .recipe .canvas-board-ui { position:absolute; inset:0; pointer-events:none; z-index:3; }
  .recipe .canvas-board-ui button { pointer-events:auto; }
  .recipe .canvas-add { position:absolute; inset-inline-end:var(--space-2); inset-block-end:var(--space-2); }
  .recipe #canvas-add { border-radius:50%; color:var(--on-primary); background:var(--interaction-accent); border-color:transparent; }
  .recipe #canvas-add:hover:enabled { color:var(--on-primary); background:var(--primary-hover); }
  .recipe #canvas-add svg { transition:transform var(--disclosure-duration,200ms) var(--ease-spring,ease-out); }
  .recipe #canvas-add[aria-expanded="true"] svg { transform:rotate(45deg); }
  .recipe .canvas-object-tools {
    position:absolute; display:flex; gap:2px; translate:-50% 0; padding:2px; border-radius:var(--radius-control);
    border:1px solid var(--interaction-outline); background:var(--paper); box-shadow:0 4px 14px #241e2922;
  }
  .recipe .canvas-object-tools[data-above] { translate:-50% -100%; }
  .recipe .canvas-object-tools .canvas-icon-button {
    inline-size:32px; min-inline-size:32px; block-size:30px; min-block-size:30px; border:0; background:transparent; padding:0;
  }
  .recipe .canvas-palette {
    position:absolute; inset-block-end:calc(100% + 6px); inset-inline-end:0; display:grid; gap:2px;
    grid-template-columns:repeat(2,minmax(0,1fr)); inline-size:min(10rem,58vw); max-block-size:9.25rem; overflow:auto;
    padding:4px; background:var(--paper); border:1px solid var(--interaction-outline); border-radius:var(--radius-control);
    box-shadow:0 6px 16px #241e2926; transform-origin:bottom right; z-index:1;
  }
  .recipe .canvas-object-tools .canvas-palette { inset-inline:auto; left:50%; translate:-50% 0; }
  .recipe .canvas-object-tools[data-palette-below] .canvas-palette { inset-block:calc(100% + 5px) auto; transform-origin:top center; }
  .recipe .canvas-palette button {
    display:flex; gap:3px; flex-direction:column; align-items:center; justify-content:center;
    padding:3px; min-block-size:42px; white-space:normal; font-size:.72rem; line-height:1.1;
    background:transparent; color:var(--interaction-ink); border-color:transparent;
  }
  .recipe .canvas-palette button:is(:hover,[aria-pressed="true"]) { background:var(--disabled-fill); border-color:var(--interaction-outline); }
  .recipe .canvas-palette svg,.recipe .canvas-icon-button svg { display:block; inline-size:17px; fill:none; stroke:currentColor; stroke-width:1.7; stroke-linejoin:round; stroke-linecap:round; }
  .recipe :is(.canvas-palette,.canvas-object-tools) {
    opacity:1; transform:none; visibility:visible;
    transition:opacity var(--disclosure-duration,200ms) var(--ease-out,ease-out),transform var(--disclosure-duration,200ms) var(--ease-spring,ease-out),visibility 0s;
  }
  .recipe :is(.canvas-palette,.canvas-object-tools)[inert] {
    opacity:0; transform:scale(.94); visibility:hidden; pointer-events:none;
    transition-duration:var(--press-duration,140ms),var(--press-duration,140ms),0s;
    transition-delay:0s,0s,var(--press-duration,140ms);
  }
  .recipe :is(.canvas-palette,.canvas-object-tools)[inert] button { pointer-events:none; }
  html[data-practice-motion=reduced] .recipe :is(.canvas-palette,.canvas-object-tools,#canvas-add svg) { transition:none; }
  @media(prefers-reduced-motion:reduce) {
    .recipe :is(.canvas-palette,.canvas-object-tools,#canvas-add svg) { transition:none; }
  }
  @media(pointer:coarse) {
    .recipe .canvas-object-tools .canvas-icon-button { min-inline-size:38px; min-block-size:36px; }
  }
  .recipe #canvas-feedback { margin:var(--space-2) 0 0; font-size:.85rem; padding:var(--space-2) var(--space-3);
    border-radius:var(--interaction-radius); }
  .recipe #canvas-feedback[data-tone=success] { background:var(--success-fill); color:var(--success-ink); }
  .recipe #canvas-feedback[data-tone=hint] { background:var(--notice-fill); color:var(--notice-ink); }
  .recipe #canvas-hint:empty,.recipe #canvas-reading:empty { display:none; }
  .recipe .canvas-actions { margin-inline-start:auto; }
  .recipe .canvas-icon-button { display:grid; place-items:center; width:44px; border:1px solid var(--soft-line); background:var(--paper); color:var(--primary-hover); padding:0; }
  .recipe .canvas-icon-button:hover:enabled { background:var(--disabled-fill); border-color:var(--brand-mist); }
  .recipe #canvas-packets[aria-pressed="true"] .canvas-play,.recipe #canvas-packets[aria-pressed="false"] .canvas-pause { display:none; }
  .recipe #canvas-packets[hidden] { display:none; }
  html .recipe[data-scene-kind="canvas"] > output {
    display:block; min-block-size:0; margin-block-start:calc(-1 * var(--scene-gap)); background:transparent; border:0; padding:0;
  }
  .recipe #canvas-reading:not(:empty) { display:block; margin-block-start:var(--space-2); }
  @media (max-width:500px) {
    .recipe #canvas-board:is([data-mode="flow"],[data-mode="layout"]) { aspect-ratio:4/3; }
    .recipe #canvas-board[data-mode="arrange"] { aspect-ratio:4/3; }
  }
  @media (pointer:coarse) { .recipe button.canvas-port { width:26px; height:var(--interaction-control-size); } }
  @media (prefers-reduced-motion:reduce) { .recipe .canvas-packet { display:none; } }
`;
