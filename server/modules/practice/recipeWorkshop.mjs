import { actionButton, diagramLayers, html, playbackButton } from "./recipeVisuals.mjs";

const buttons = (items) => items.map((item, index) =>
  `<button type="button" id="workshop-pick-${index}" aria-pressed="${index === 0}">${html(item)}</button>`).join("");
const target = (id, expected, attribute) => ({ target: id, expected: String(expected), ...(attribute && { attribute }) });
const click = (control, ...verify) => ({ action: "click", control, verify });
const plotColors = { blue: "var(--canvas-blue)", teal: "var(--canvas-teal)", violet: "var(--canvas-violet)", amber: "var(--canvas-copper)" };
const instruction = (prompt) => `<figcaption class="workshop-instruction">${html(prompt)}</figcaption>`;
const figure = (label, content, viewBox = "0 0 480 280") =>
  `<svg class="workshop-svg" viewBox="${viewBox}" role="img" aria-label="${html(label)}" data-any-object>${content}</svg>`;
const outcomes = '<div class="workshop-readout"><strong id="workshop-name"></strong><p id="workshop-reading"></p><p id="workshop-note"></p></div>';

function mountSelection({ entries, kind, image, checkpoint, prompt }) {
  const get = (id) => document.getElementById(id);
  let current = 0;
  if (image && globalThis.AnyArt?.bedroom) {
    get("workshop-image").src = globalThis.AnyArt.bedroom.src;
  }
  function show(index) {
    current = index;
    const { label, reading, note } = entries[index];
    get("workshop-name").textContent = label;
    get("workshop-reading").textContent = reading;
    get("workshop-note").textContent = note;
    if (checkpoint) {
      get("workshop-checkpoint-result").textContent = "";
      get("scene-result").removeAttribute("data-tone");
    }
    entries.forEach((_, i) => {
      const option = get("workshop-pick-" + i);
      option.setAttribute("aria-pressed", String(i === index));
      if (kind === "timeline") option.tabIndex = i === index ? 0 : -1;
      get("workshop-mark-" + i)?.toggleAttribute("data-active", i === index);
      if (kind === "timeline") get("workshop-event-image-" + i)?.toggleAttribute("hidden", i !== index);
    });
    if (kind === "inspect") {
      const pin = get("workshop-mark-" + index);
      get("workshop-image-panel").setAttribute("aria-label", label);
      pin?.setAttribute("data-current", "");
      entries.forEach((_, i) => {
        if (i !== index) get("workshop-mark-" + i)?.removeAttribute("data-current");
      });
    }
  }
  entries.forEach((_, index) => {
    const option = get("workshop-pick-" + index);
    option.onclick = () => show(index);
    if (kind === "timeline") option.addEventListener("keydown", event => {
      const last = entries.length - 1;
      const delta = ({ ArrowLeft: -1, ArrowRight: 1 })[event.key];
      const next = event.key === "Home" ? 0 : event.key === "End" ? last :
        delta === undefined ? undefined : Math.max(0, Math.min(last, index + delta));
      if (next === undefined) return;
      event.preventDefault();
      show(next);
      get("workshop-pick-" + next).focus();
    });
    else get("workshop-mark-" + index)?.addEventListener("click", () => show(index));
  });
  if (checkpoint) get("workshop-checkpoint").onclick = () => {
    const correct = checkpoint.index === current;
    get("scene-result").dataset.tone = correct ? "success" : "hint";
    get("workshop-checkpoint-result").textContent = correct ? checkpoint.reason : checkpoint.retry;
    window.any.answer({ question: prompt, answer: entries[current].label, expected: entries[checkpoint.index].label, correct });
  };
  show(0);
}

function selection(entries, { visual, prompt, kind, image, checkpoint, result = outcomes,
  controls = buttons(entries.map(entry => entry.label)) }) {
  const step = (index) => click("workshop-pick-" + index,
    target("workshop-name", entries[index].label), target("workshop-reading", entries[index].reading));
  let steps = [step(1), step(0)];
  if (checkpoint) {
    const wrong = entries.findIndex((_, index) => index > 0 && index !== checkpoint.index);
    const cases = wrong < 0 ? [checkpoint.index, 0] : [wrong, checkpoint.index];
    steps = cases.flatMap(index => [step(index), click("workshop-checkpoint",
      target("workshop-checkpoint-result", index === checkpoint.index ? checkpoint.reason : checkpoint.retry))]);
  }
  return {
    figure: instruction(prompt) + visual, controls: controls + (checkpoint ? '<div class="scene-actions scene-actions--end">' +
      actionButton("workshop-checkpoint", "Check selection", "check", { primary: true }) + '</div>' : ""),
    result: result + (checkpoint ? '<p id="workshop-checkpoint-result"></p>' : ""),
    style: workshopStyle, mount: mountSelection, data: { entries, kind, image, checkpoint, prompt },
    steps,
    ...(image && { libraries: ["art"] }),
  };
}

export function plotLab({ prompt, view, axes, marks, checkpoint }) {
  const number = new Intl.NumberFormat("en", { maximumFractionDigits: 3 });
  const scaleLabel = new Intl.NumberFormat("en", { notation: "compact", maximumSignificantDigits: 3 });
  const extents = (values) => {
    const low = Math.min(...values);
    const high = Math.max(...values);
    return low === high ? [low - 1, high + 1] : [low, high];
  };
  const extentX = extents(view === "scatter" ? marks.map(mark => mark.x) : view === "rank" ? [0, ...marks.map(mark => mark.y)] :
    marks.flatMap(({ x, y }) => [x, y]));
  const extentY = extents(view === "slope" ? marks.flatMap(({ x, y }) => [x, y]) : marks.map(mark => mark.y));
  const map = (input, [low, high], start, end) => start + (input - low) / (high - low) * (end - start);
  const x = (n) => map(n, extentX, 62, 450);
  const y = (n) => map(n, extentY, 218, 29);
  const tick = (range, index) => range[0] + (range[1] - range[0]) * index / 4;
  const axisText = (px, py, value, anchor = "middle") => `<text x="${px}" y="${py}" text-anchor="${anchor}">${html(value)}</text>`;
  const horizontal = view !== "slope" ? Array.from({ length: 5 }, (_, i) => {
    const value = tick(extentX, i);
    return `<path class="workshop-grid" d="M${x(value)} 26V222"/>${axisText(x(value), 243, scaleLabel.format(value))}`;
  }).join("") : "";
  const vertical = view === "scatter" || view === "slope" ? Array.from({ length: 5 }, (_, i) => {
    const value = tick(extentY, i);
    return `<path class="workshop-grid" d="M62 ${y(value)}H450"/>${axisText(52, y(value) + 4, scaleLabel.format(value), "end")}`;
  }).join("") : "";
  const rowMarks = view === "rank" ? marks.toSorted((a, b) => b.y - a.y) : marks;
  const row = (mark) => 38 + (rowMarks.indexOf(mark) + .5) * 172 / marks.length;
  const plotted = marks.map((mark, index) => {
    const { x: before, y: after } = mark;
    const graphics = view === "scatter" ? `<circle cx="${x(before)}" cy="${y(after)}" r="7"/>` :
      view === "slope" ? `<path d="M104 ${y(before)}L417 ${y(after)}"/><circle cx="104" cy="${y(before)}" r="5"/><circle cx="417" cy="${y(after)}" r="5"/>` :
      view === "range" ? `<path d="M${x(before)} ${row(mark)}H${x(after)}"/><circle cx="${x(before)}" cy="${row(mark)}" r="5"/><circle cx="${x(after)}" cy="${row(mark)}" r="5"/>` :
        `<rect x="${x(0)}" y="${row(mark) - 7}" width="${Math.max(x(after) - x(0), 2)}" height="14" rx="4"/>`;
    const label = view === "rank" || view === "range" ? axisText(52, row(mark) + 5, rowMarks.indexOf(mark) + 1, "end") : "";
    return `<g id="workshop-mark-${index}" class="workshop-mark">${graphics}${label}<title>${html(mark.label)}</title></g>`;
  }).join("");
  const heading = view === "rank" ? axes[1] : view === "range" ? axes[0] + " to " + axes[1] : axes[0] + " and " + axes[1];
  const entries = marks.map(mark => ({ label: view === "range" || view === "rank" ? (rowMarks.indexOf(mark) + 1) + ". " + mark.label : mark.label,
    reading: view === "rank" ? axes[1] + " " + number.format(mark.y) :
      axes[0] + " " + number.format(mark.x) + " · " + axes[1] + " " + number.format(mark.y), note: mark.detail }));
  const legend = view === "slope" ? `<div class="workshop-axis" data-paired><span>${html(axes[0])}</span><span>${html(axes[1])}</span></div>` :
    `<p class="workshop-axis">${html(view === "scatter" ? "Horizontal · " + axes[0] + " / Vertical · " + axes[1] : heading)}</p>`;
  return selection(entries, { kind: "plot", prompt, checkpoint, visual: '<div class="workshop-visual">' +
    figure(heading, horizontal + vertical + plotted, "0 0 480 259") + legend + "</div>" });
}

const timelineSymbols = {
  milestone: "M5 19V5m0 1h11l-2.5 3.5L16 13H5",
  idea: "M9 19h6m-7-7a4 4 0 1 1 8 0c-.5 1.4-2 2-2 4h-4c0-2-1.5-2.6-2-4Z",
  document: "M6 4h8l4 4v12H6zM14 4v5h4M9 13h6m-6 3h6",
  place: "M12 20s5-5.8 5-10a5 5 0 1 0-10 0c0 4.2 5 10 5 10zm0-8a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  change: "M5 9h12l-3-3m3 9H5l3 3m9-9-3 3M5 15l3-3",
};

export function timelineLab({ prompt, events, checkpoint }, images) {
  const pictures = events.map(({ imageSubject }, index) => {
    const image = images?.get(imageSubject);
    if (!image) return "";
    return `<div id="workshop-event-image-${index}" class="timeline-image"${index ? " hidden" : ""}>
      <img src="data:${html(image.mediaType)};base64,${html(image.bytes)}" width="${image.width}" height="${image.height}" alt="${html(image.alt)}">
      <p class="workshop-credit">${html(image.credit)}</p>
    </div>`;
  }).join("");
  const visual = '<ol class="workshop-timeline" data-any-object aria-label="Events in order" style="--timeline-count:' + events.length + '">' +
    events.map(({ when, label, symbol }, index) => `<li id="workshop-mark-${index}">
      <button type="button" id="workshop-pick-${index}" aria-pressed="${index === 0}">
        <span>${html(when)}</span><i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${timelineSymbols[symbol ?? "milestone"]}"/></svg></i><strong>${html(label)}</strong>
      </button></li>`).join("") + `</ol><div class="timeline-evidence"><strong id="workshop-name"></strong>${pictures}
      <div><b>Evidence</b><p id="workshop-reading"></p></div>
      <div><b>What changed</b><p id="workshop-note"></p></div></div>`;
  return selection(events.map(({ when, label, evidence, consequence }) => ({
    label: when + " · " + label, reading: evidence, note: consequence,
  })), {
    visual, prompt, kind: "timeline", checkpoint: checkpoint && { ...checkpoint, index: checkpoint.event },
    controls: "", result: "",
  });
}

export function inspectLab({ prompt, image, diagram, pins, checkpoint }) {
  const drawing = image
    ? '<img id="workshop-image" width="330" height="261" alt="The Bedroom, painted by Vincent van Gogh in 1889">'
    : figure("Annotated diagram", diagramLayers([{ objects: diagram }]), "0 0 480 232");
  const overlay = pins.map(({ at: [x, y], label }, index) => {
    const left = image ? x : (38 + x * 4.04) / 4.8;
    const top = image ? y : (20 + y * 1.92) / 2.32;
    return `<button id="workshop-mark-${index}" type="button" aria-label="Inspect ${html(label)}" tabindex="-1"
      style="--pin-x:${left}%;--pin-y:${top}%">${index + 1}</button>`;
  }).join("");
  return selection(pins.map(({ label, observation, interpretation }, index) => ({
    label: (index + 1) + ". " + label, reading: "Observe · " + observation, note: "Interpret · " + interpretation,
  })), {
    visual: `<div class="workshop-inspect"><div id="workshop-image-panel" class="workshop-pin-board" role="group" data-any-object>${drawing}<div class="workshop-pins">${overlay}</div></div>${image ? '<p class="workshop-credit">Vincent van Gogh, 1889 · Art Institute of Chicago · Public domain</p>' : ""}</div>`,
    prompt, image, checkpoint, kind: "inspect",
  });
}

function calculation(operation, values) {
  const [a, b, c] = values;
  if (operation === "difference") return a - b;
  if (operation === "product") return values.reduce((acc, value) => acc * value, 1);
  if (operation === "ratio") return a / b;
  if (operation === "scale") return a * b / c;
  const total = values.reduce((acc, value) => acc + value, 0);
  return operation === "share" ? 100 * a / total : total;
}

function expectedCalculation(operation, values) {
  const [a, b, c] = values;
  const operands = operation === "scale" ? [a * b, c] : operation === "share" ?
    [a * 100, a + b + (c ?? 0)] : values;
  return {
    target: "workshop-value",
    expected: { operation: operation === "share" || operation === "scale" ? "ratio" : operation,
      numbers: operands, tolerance: .000501 },
  };
}

function mountParameters({ operation, visual, inputs, labels }, calculate) {
  const get = (id) => document.getElementById(id);
  const sliders = inputs.map((_, index) => get("workshop-level-" + index));
  const format = (value) => String(Number(value.toFixed(3)));
  function show() {
    const values = sliders.map(slider => slider.valueAsNumber);
    const total = values.reduce((sum, value) => sum + value, 0);
    values.forEach((value, index) => {
      const { min, max } = inputs[index];
      const mark = get("workshop-amount-" + index);
      const maximum = Math.max(Math.abs(min), Math.abs(max));
      const size = visual === "vessel" ? (total ? 100 * value / total : 0) : 100 * Math.abs(value) / maximum;
      mark?.style.setProperty("--amount", size + "%");
      mark?.style.setProperty("--fraction", size / 100);
      get("workshop-level-value-" + index).textContent = format(value);
    });
    if (visual === "dimension") {
      const scale = 258 / inputs.reduce((sum, input) => sum + input.max, 0);
      get("workshop-cut").setAttribute("width", total * scale);
      get("workshop-stitch").setAttribute("x", 26 + values[1] * scale);
      get("workshop-stitch").setAttribute("width", values[0] * scale);
      get("workshop-cut-guide").setAttribute("d", "M26 112V124M26 118H" + (26 + total * scale) + "m0 -6v12");
    }
    const answer = format(calculate(operation, values));
    get("workshop-value").textContent = answer;
    get("workshop-values").textContent = values.map((value, index) => labels[index] + " " + format(value)).join(" · ");
  }
  sliders.forEach(slider => slider.addEventListener("input", show));
  get("workshop-reset").onclick = () => {
    sliders.forEach((slider, index) => { slider.value = inputs[index].initial; });
    show();
  };
  show();
}

export function parameterLab({ prompt, visual, operation, inputs, result }) {
  const labels = inputs.map(({ label }) => label);
  const filled = inputs.map(({ color }, index) =>
    `<span id="workshop-amount-${index}" style="--fill:${plotColors[color] ?? Object.values(plotColors)[index]}"></span>`);
  const graphic = visual === "vessel" ? `<div class="workshop-vessel">${filled.join("")}</div>` :
    visual === "dimension" ? figure("Cut outline and finished area", '<rect id="workshop-cut" x="26" y="20" height="83" rx="8"/>' +
      '<rect id="workshop-stitch" y="32" height="59" rx="4"/><path id="workshop-cut-guide"/>', "0 0 310 136") +
      '<div class="workshop-dimension-legend"><span>Cut outline</span><span>Finished area</span></div>' :
      filled.map((mark) => `<div class="workshop-parameter-track">${mark}</div>`).join("");
  const initial = inputs.map(input => input.initial);
  const updated = [...initial];
  const end = initial[0] === inputs[0].max ? "Home" : "End";
  updated[0] = end === "End" ? inputs[0].max : inputs[0].min;
  const first = [target("workshop-level-value-0", updated[0]), expectedCalculation(operation, updated)];
  return {
    figure: instruction(prompt) + `<div data-any-object class="workshop-parameter" data-visual="${visual}" aria-label="${html(result[0])} model">
      ${graphic}<p id="workshop-values"></p></div>`,
    controls: '<div class="workshop-levels">' + inputs.map(({ label, min, max, initial }, index) =>
      `<label><span>${html(label)} <b id="workshop-level-value-${index}"></b></span>
        <input id="workshop-level-${index}" aria-label="${html(label)}" type="range" dir="ltr" min="${min}" max="${max}" step="any" value="${initial}"></label>`).join("") +
      '</div><div class="scene-actions scene-actions--end">' + actionButton("workshop-reset", "Reset", "reset") + '</div>',
    result: `<div class="workshop-metric"><span>${html(result[0])}</span> <b id="workshop-value"></b> <span>${html(result[1])}</span></div>`,
    steps: [{ action: "key", control: "workshop-level-0", key: end, verify: first },
      click("workshop-reset", target("workshop-level-value-0", initial[0]), expectedCalculation(operation, initial))],
    style: workshopStyle, mount: mountParameters, data: { operation, visual, inputs, labels }, helper: calculation,
  };
}

function mountMotion({ tracks, links, frames, angle }) {
  const get = (id) => document.getElementById(id);
  const reduced = window.any?.motion ?? matchMedia("(prefers-reduced-motion: reduce)");
  const play = get("workshop-motion-play");
  let active = 0;
  let animation = null;
  let elapsed = 0;
  let started;
  const segment = 800;
  const duration = (frames.length - 1) * segment;
  const paint = (positions) => {
    positions.forEach(([x, y], i) => {
      const joint = get("workshop-joint-" + i);
      joint.setAttribute("cx", x);
      joint.setAttribute("cy", y);
    });
    links.forEach(([a, b], i) => {
      const [x, y] = positions[a];
      const [endX, endY] = positions[b];
      get("workshop-link-" + i).setAttribute("d", "M" + x + " " + y + "L" + endX + " " + endY);
    });
  };
  function show(index, positions = frames[index].positions) {
    active = index;
    paint(positions);
    get("workshop-name").textContent = frames[index].label;
    get("workshop-note").textContent = frames[index].cue;
    frames.forEach((_, i) => get("workshop-pick-" + i).setAttribute("aria-pressed", String(i === index)));
    if (!angle) return;
    const [a, b, c] = angle;
    const points = frames[index].positions;
    const u = points[a].map((n, i) => n - points[b][i]);
    const v = points[c].map((n, i) => n - points[b][i]);
    const scale = Math.hypot(...u) * Math.hypot(...v);
    const cosine = scale ? Math.min(1, Math.max(-1, (u[0] * v[0] + u[1] * v[1]) / scale)) : 0;
    get("workshop-reading").textContent = scale ? tracks[b].name + " angle ≈ " + Math.round(Math.acos(cosine) * 180 / Math.PI) + "°" : "";
  }
  function updateTransport() {
    const playing = animation !== null;
    const action = reduced.matches ? "Next pose" : playing ? "Pause sequence" : elapsed >= duration ? "Replay sequence" : "Play sequence";
    play.dataset.action = reduced.matches ? "step" : playing ? "pause" : elapsed >= duration ? "replay" : "play";
    play.setAttribute("aria-label", action);
    play.title = action;
  }
  function stop() {
    if (animation !== null) cancelAnimationFrame(animation);
    animation = null;
    started = undefined;
    updateTransport();
  }
  function jump(index) {
    elapsed = index * segment;
    stop();
    show(index);
  }
  function advance(time) {
    started ??= time - elapsed;
    elapsed = Math.min(duration, time - started);
    const position = elapsed / segment;
    const from = Math.floor(position);
    if (elapsed === duration) { stop(); show(frames.length - 1); return; }
    const fraction = position - from;
    const next = frames[from + 1].positions;
    const positions = frames[from].positions.map((point, index) => point.map((n, axis) => n + (next[index][axis] - n) * fraction));
    if (active !== from) show(from, positions);
    else paint(positions);
    animation = requestAnimationFrame(advance);
  }
  frames.forEach((_, index) => { get("workshop-pick-" + index).onclick = () => jump(index); });
  play.onclick = () => {
    if (animation !== null) { stop(); return; }
    if (reduced.matches) { jump((active + 1) % frames.length); return; }
    if (elapsed >= duration) jump(0);
    animation = requestAnimationFrame(advance);
    updateTransport();
  };
  reduced.addEventListener("change", () => jump(active));
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  window.addEventListener("pagehide", stop);
  jump(0);
}

export function motionLab({ prompt, tracks, links, frames, angle }) {
  const graphic = '<path class="workshop-grid" d="M6 88H94"/>' +
    links.map((_, index) => `<path class="workshop-bone" id="workshop-link-${index}"/>`).join("") +
    tracks.map(({ name, tone, head }, index) => `<circle id="workshop-joint-${index}" class="workshop-joint" data-tone="${tone}" r="${head ? 5 : 2.5}"><title>${html(name)}</title></circle>`).join("");
  return {
    figure: instruction(prompt) + '<div class="workshop-motion">' + figure("Movement sequence", graphic, "0 0 100 100") + "</div>",
    controls: '<div class="workshop-motion-controls">' + playbackButton("workshop-motion-play", "Play sequence") +
      `<div class="workshop-frames" role="group" aria-label="Key poses">${buttons(frames.map(frame => frame.label))}</div></div>`,
    result: outcomes, style: workshopStyle, mount: mountMotion, data: { tracks, links, frames, angle },
    steps: [click("workshop-pick-1", target("workshop-name", frames[1].label), target("workshop-joint-0", frames[1].positions[0][0], "cx")),
      click("workshop-pick-0", target("workshop-name", frames[0].label))],
  };
}

function mountOrder({ pieces, order, why, retry }) {
  const get = (id) => document.getElementById(id);
  const selected = [];
  const bank = get("workshop-bank");
  const result = get("workshop-note");
  function show() {
    pieces.forEach((_, index) => get("workshop-piece-" + index).setAttribute("aria-pressed", String(selected.includes(index))));
    bank.replaceChildren(...selected.map(index => {
      const item = document.createElement("li");
      item.textContent = pieces[index];
      return item;
    }));
    get("workshop-check").disabled = selected.length !== order.length;
    get("workshop-clear").disabled = !selected.length;
    result.textContent = "";
    get("scene-result").removeAttribute("data-tone");
  }
  pieces.forEach((_, index) => {
    get("workshop-piece-" + index).onclick = () => {
      const current = selected.indexOf(index);
      if (current >= 0) selected.splice(current, 1);
      else if (selected.length < order.length) selected.push(index);
      else { result.textContent = "Remove one piece before adding another."; return; }
      show();
    };
  });
  get("workshop-check").onclick = () => {
    const correct = order.every((index, position) => selected[position] === index);
    get("scene-result").dataset.tone = correct ? "success" : "hint";
    result.textContent = correct ? why : retry;
  };
  get("workshop-clear").onclick = () => { selected.length = 0; show(); get("workshop-piece-0").focus(); };
  show();
}

export function sequenceLab({ prompt, pieces, order, why, retry }) {
  const steps = order.map(index => click("workshop-piece-" + index, target("workshop-piece-" + index, "true", "aria-pressed")));
  steps[0].verify.push(target("workshop-bank", pieces[order[0]]));
  if (steps.length < 8) steps.push(click("workshop-check", target("workshop-note", why)));
  const positions = pieces.map((_, index) => index);
  if (order.every((index, i) => i === 0 || index > order[i - 1])) {
    positions.splice(order[0], 1);
    positions.push(order[0]);
  }
  return {
    figure: instruction(prompt) + '<ol id="workshop-bank" class="workshop-bank" data-any-object aria-label="Your order"></ol>',
    controls: '<div class="workshop-pieces">' + positions.map(index =>
      `<button id="workshop-piece-${index}" type="button" aria-pressed="false">${html(pieces[index])}</button>`).join("") +
      '</div><div class="scene-actions scene-actions--end">' + actionButton("workshop-clear", "Clear", "reset") +
      actionButton("workshop-check", "Check order", "check", { primary: true }) + '</div>',
    result: '<p id="workshop-note"></p>', style: workshopStyle, mount: mountOrder, data: { pieces, order, why, retry },
    steps,
  };
}

function mountDecision({ nodes, prompt }) {
  const get = (id) => document.getElementById(id);
  let current = 0;
  const choices = [...document.querySelectorAll("[data-branch-choice]")];
  const history = [];
  function show() {
    const { title, evidence, outcomes = [] } = nodes[current];
    get("workshop-branch-title").textContent = title;
    get("workshop-branch-evidence").textContent = evidence;
    const visual = get("workshop-branch-visual");
    if (visual) {
      visual.hidden = !nodes[current].visual;
      visual.firstElementChild.setAttribute("aria-label", title);
      nodes.forEach((_, index) => {
        get("diagram-frame-" + index).toggleAttribute("hidden", index !== current);
      });
    }
    choices.forEach((button, index) => {
      const choice = outcomes[index];
      button.hidden = !choice;
      button.textContent = choice?.label ?? "";
    });
    get("workshop-branch-reset").disabled = !history.length;
  }
  choices.forEach((button, index) => {
    button.onclick = () => {
      const choice = nodes[current].outcomes[index];
      history.push(current);
      current = choice.next;
      get("workshop-note").textContent = choice.why;
      const result = nodes[current];
      if (result.success !== undefined) {
        get("scene-result").dataset.tone = result.success ? "success" : "hint";
        window.any?.answer({ question: prompt, answer: history.map((node, i) => {
          const next = history[i + 1] ?? current;
          return nodes[node].outcomes.find(outcome => outcome.next === next)?.label;
        }).join(" → ").slice(0, 500), expected: nodes.filter(node => node.success).map(node => node.title).join(" / "), correct: result.success });
      }
      show();
      (choices.find(item => !item.hidden) ?? get("workshop-branch-reset")).focus();
    };
  });
  get("workshop-branch-reset").onclick = () => {
    history.length = 0;
    current = 0;
    get("workshop-note").textContent = "";
    get("scene-result").removeAttribute("data-tone");
    show();
    choices[0].focus();
  };
  show();
}

export function decisionLab({ prompt, nodes }) {
  const next = nodes[0].outcomes[0];
  const visuals = nodes.some(({ visual }) => visual) ?
    `<div id="workshop-branch-visual"${nodes[0].visual ? "" : " hidden"}>${figure(nodes[0].title,
      diagramLayers(nodes.map(({ visual }) => ({ objects: visual ?? [] }))), "0 0 480 232")}</div>` : "";
  return {
    figure: instruction(prompt) + '<div class="workshop-branch" data-any-object><strong id="workshop-branch-title"></strong>' + visuals + '<p id="workshop-branch-evidence"></p></div>',
    controls: '<div class="workshop-branch-actions"><div class="scene-actions">' +
      Array.from({ length: Math.max(...nodes.map(node => node.outcomes?.length ?? 0)) }, (_, index) =>
        `<button id="workshop-branch-${index}" type="button" data-branch-choice hidden></button>`).join("") + '</div>' +
      actionButton("workshop-branch-reset", "Start over", "reset") + '</div>',
    result: '<p id="workshop-note"></p>', style: workshopStyle, mount: mountDecision, data: { nodes, prompt },
    steps: [click("workshop-branch-0", target("workshop-branch-title", nodes[next.next].title), target("workshop-note", next.why)),
      click("workshop-branch-reset", target("workshop-branch-title", nodes[0].title))],
  };
}

const workshopStyle = `
  .recipe:has(.workshop-instruction) > [data-any-figure] { display:grid; gap:var(--space-2); padding:0; background:transparent; min-inline-size:0; overflow:visible; border-radius:0 }
  .recipe:has(.workshop-instruction) > [data-any-result] { background:var(--stage); border:0; min-block-size:0; padding:var(--space-2) var(--space-3) }
  .recipe:has(.workshop-instruction) > [data-any-controls]:empty { display:none }
  .recipe:has(.workshop-instruction) > [data-any-result]:is(:empty,:has(> p:only-child:empty)) { display:none }
  .recipe:has(.workshop-instruction) [data-tone="success"] { background:var(--success-fill); color:var(--success-ink) }
  .recipe:has(.workshop-instruction) [data-tone="hint"] { background:var(--notice-fill); color:var(--notice-ink) }
  .recipe .workshop-instruction { margin:0; color:var(--body-ink); font-size:.875rem; line-height:1.45 }
  .recipe :is(.workshop-visual,.workshop-parameter,.workshop-motion,.workshop-branch,.workshop-bank) {
    background:var(--stage); border-radius:var(--radius-control); min-inline-size:0; padding:var(--space-2) var(--space-3); margin:0;
  }
  .recipe .workshop-svg { display:block; inline-size:100%; block-size:auto; color:var(--ink); max-block-size:23rem; margin-inline:auto }
  .recipe .workshop-svg text { fill:var(--muted); font:600 19px Any Latin,system-ui,sans-serif }
  .recipe .workshop-grid { stroke:var(--soft-line); fill:none }
  .recipe .workshop-mark { fill:var(--muted); color:var(--muted); cursor:pointer; opacity:.72 }
  .recipe .workshop-mark path { stroke:currentColor; stroke-width:2.5; fill:none; stroke-linecap:round }
  .recipe .workshop-mark[data-active] { fill:var(--canvas-blue); color:var(--canvas-blue); opacity:1 }
  .recipe .workshop-readout { display:grid; gap:.3rem; line-height:1.4 }
  .recipe .workshop-readout p,.recipe :is(.workshop-parameter,.workshop-branch) p,.recipe #workshop-note { margin:0; font-size:.875rem }
  .recipe .workshop-readout p:last-child { color:var(--muted) }
  .recipe .workshop-timeline { display:grid; grid-template-columns:repeat(var(--timeline-count),minmax(0,1fr)); gap:0; margin:.1rem 0 0; padding:0; list-style:none }
  .recipe .workshop-timeline button { display:grid; grid-template-rows:minmax(1.6rem,auto) 1.8rem auto; align-items:center; gap:.22rem;
    inline-size:100%; min-block-size:5.5rem; block-size:100%; text-align:center; background:none; border-color:transparent; padding:.35rem 0; white-space:normal }
  .recipe .workshop-timeline button:hover { background:var(--stage); border-color:transparent }
  .recipe .workshop-timeline :is(span,strong) { padding-inline:.18rem; overflow-wrap:anywhere; font-size:.8rem }
  .recipe .workshop-timeline span { color:var(--muted); font-variant-numeric:tabular-nums; align-self:end }
  .recipe .workshop-timeline i { position:relative; display:grid; place-items:center; height:100% }
  .recipe .workshop-timeline i::before { content:""; position:absolute; inset-inline:0; block-size:2px; background:var(--soft-line) }
  .recipe .workshop-timeline li:first-child i::before { inset-inline-start:50% }
  .recipe .workshop-timeline li:last-child i::before { inset-inline-end:50% }
  .recipe .workshop-timeline svg { z-index:1; width:1.75rem; height:1.75rem; padding:.17rem; border-radius:50%; color:var(--muted); background:var(--paper); border:1px solid var(--line) }
  .recipe .workshop-timeline [aria-pressed=true] { color:var(--on-accent) }
  .recipe .workshop-timeline [aria-pressed=true] svg { border-color:var(--primary); color:var(--on-primary); background:var(--primary); box-shadow:0 0 0 3px var(--accent) }
  @media (max-width:540px) {
    .recipe .workshop-timeline { grid-template-columns:none; grid-auto-flow:column; grid-auto-columns:minmax(7rem,1fr); overflow-x:auto; scroll-snap-type:x proximity; scrollbar-width:thin; }
    .recipe .workshop-timeline li { scroll-snap-align:start; }
  }
  .recipe .timeline-evidence { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--space-2) var(--space-3);
    padding:var(--space-3); background:var(--stage); border-radius:var(--radius-control) }
  .recipe .timeline-evidence > :is(strong,.timeline-image) { grid-column:1/-1 }
  .recipe .timeline-image[hidden] { display:none }
  .recipe .timeline-image img { display:block; inline-size:auto; max-inline-size:100%; block-size:auto; max-block-size:16rem;
    object-fit:contain; object-position:left; border-radius:var(--radius-control) }
  .recipe .timeline-evidence b { color:var(--muted); font-size:.78rem }
  .recipe .timeline-evidence p:not(.workshop-credit) { margin:.2rem 0 0; font-size:.85rem }
  .recipe #workshop-checkpoint-result:empty { display:none }
  .recipe .workshop-pin-board { position:relative; container-type:inline-size; width:min(100%,30rem); border-radius:var(--radius-control); overflow:hidden; background:var(--stage) }
  .recipe .workshop-pin-board :is(img,svg) { display:block; inline-size:100%; block-size:auto; max-block-size:none; margin:0 }
  .recipe .workshop-axis { margin:0; text-align:center; font-size:.8rem; color:var(--muted) }
  .recipe .workshop-axis[data-paired] { display:flex; justify-content:space-between; gap:var(--space-2); padding-inline:12% 9% }
  .recipe .workshop-pins { position:absolute; inset:0; pointer-events:none }
  .recipe .workshop-pins button { position:absolute; left:var(--pin-x); top:var(--pin-y); translate:-50% -50%; border:2px solid var(--paper);
    width:28px; height:28px; min-height:0; padding:0; pointer-events:auto; display:grid; place-items:center; background:var(--ink);
    color:var(--on-primary); border-radius:50%!important; font-size:.78rem; opacity:.82 }
  .recipe .workshop-pins [data-active] { background:var(--primary); outline:2px solid var(--primary); opacity:1 }
  .recipe .workshop-credit { margin:.25rem 0 0; color:var(--muted); font-size:.74rem }
  .recipe .workshop-parameter { display:grid; gap:var(--space-2) }
  .recipe .workshop-parameter-track { height:1rem; border-radius:var(--radius-pill); background:var(--paper); overflow:hidden }
  .recipe .workshop-parameter-track span { display:block; height:100%; background:var(--fill); transform:scaleX(var(--fraction,0)); transform-origin:left;
    transition:transform var(--disclosure-duration) var(--ease-spring); }
  .recipe[dir=rtl] .workshop-parameter-track span { transform-origin:right; }
  @starting-style { .recipe .workshop-parameter-track span { transform:scaleX(0); } }
  html[data-practice-motion=reduced] .recipe :is(.workshop-parameter-track,.workshop-vessel) span { transition:none; }
  @media(prefers-reduced-motion:reduce) { .recipe :is(.workshop-parameter-track,.workshop-vessel) span { transition:none; } }
  .recipe [data-visual="dimension"] svg { max-block-size:13rem; margin-inline:0 }
  .recipe #workshop-cut { fill:var(--notice-fill); stroke:var(--notice-line); stroke-width:1.5 }
  .recipe #workshop-stitch { fill:var(--accent); stroke:var(--canvas-blue); stroke-width:1.5; stroke-dasharray:3 2 }
  .recipe #workshop-cut-guide { fill:none; stroke:var(--notice-ink); stroke-width:1.5 }
  .recipe .workshop-dimension-legend { display:flex; flex-wrap:wrap; gap:.3rem .85rem; font-size:.8rem; color:var(--muted) }
  .recipe .workshop-dimension-legend span:before { content:""; display:inline-block; inline-size:.55rem; block-size:.55rem;
    background:var(--notice-ink); border-radius:2px; margin-inline-end:.3rem }
  .recipe .workshop-dimension-legend span + span:before { background:var(--canvas-blue) }
  .recipe .workshop-vessel { display:flex; flex-direction:column-reverse; border:2px solid var(--soft-line); overflow:hidden; block-size:8.5rem;
    inline-size:clamp(4rem,24%,7rem); margin:.25rem; border-radius:12px 12px 28px 28px; background:var(--paper) }
  .recipe .workshop-vessel span { height:var(--amount); background:var(--fill); transition:height var(--disclosure-duration) var(--ease-out) }
  .recipe .workshop-levels { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,9.5rem),1fr)); gap:var(--space-2); inline-size:100% }
  .recipe .workshop-levels label { display:grid; min-inline-size:0; font-size:.83rem }
  .recipe .workshop-levels label span { display:flex; justify-content:space-between; gap:.35rem }
  .recipe .workshop-levels input { inline-size:100%; margin:0 }
  .recipe .workshop-metric b { color:var(--success-ink); font-size:1.12rem }
  .recipe .workshop-motion .workshop-svg { max-block-size:17rem; margin-inline:0 }
  .recipe .workshop-motion-controls { display:grid; grid-template-columns:var(--control-size) minmax(0,1fr); align-items:start;
    gap:var(--space-3); inline-size:100% }
  .recipe .workshop-frames { display:flex; flex-wrap:wrap; gap:var(--scene-control-gap); align-items:center }
  .recipe .workshop-bone { stroke:var(--canvas-blue); fill:none; stroke-width:2; stroke-linecap:round }
  .recipe .workshop-joint { fill:var(--canvas-blue); stroke:var(--paper); stroke-width:.5 }
  .recipe .workshop-joint[data-tone="compare"] { fill:var(--canvas-copper) }
  .recipe .workshop-joint[data-tone="quiet"] { fill:var(--muted) }
  .recipe .workshop-bank { min-block-size:3rem; padding-inline-start:2rem }
  .recipe .workshop-bank:empty::after { content:"Your order appears here"; font-size:.84rem; color:var(--muted) }
  .recipe .workshop-pieces { display:flex; flex-wrap:wrap; gap:.4rem; inline-size:100% }
  .recipe .workshop-branch { min-block-size:5.25rem }
  .recipe .workshop-branch-actions { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:start;
    gap:var(--scene-control-gap); inline-size:100% }
  .recipe .workshop-branch-actions > :first-child { flex:1 1 13rem }
  @media(max-width:540px) {
    .recipe .timeline-evidence { grid-template-columns:minmax(0,1fr) }
  }
  @media(max-width:360px) {
    .recipe .workshop-svg text { font-size:21px }
  }
`;
