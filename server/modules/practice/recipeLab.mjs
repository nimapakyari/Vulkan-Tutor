import { html, sceneSelect, svg } from "./recipeVisuals.mjs";

const button = (id, label, extra = "") => '<button type="button" id="' + id + '" ' + extra + ">" + html(label) + "</button>";
const check = (control, target, expected, attribute, action = "click", key) =>
  ({ action, control, ...(key && { key }), verify: [{ target, expected, ...(attribute && { attribute }) }] });
const compare = (items) => items.map((name, index) => button("lab-choice-" + index, name, 'aria-pressed="' + (index === 0) + '"')).join("");
const meter = (text) => '<div class="applied-meter" id="lab-meter" dir="auto">' + html(text) + "</div>";

function mountLab({ rows }) {
  const get = (id) => document.getElementById(id);
  const picker = get("lab-step");
  const back = get("lab-back");
  const forward = get("lab-next");
  const stage = get("lab-stage");
  const result = get("lab-meter");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let current = -1;
  let animations = [];
  motion.addEventListener("change", () => animations.forEach((animation) => animation.cancel()));
  function render(index) {
    if (index === current) return;
    const first = current < 0;
    const state = rows[index];
    get("lab-choice-" + current)?.setAttribute("aria-pressed", "false");
    current = index;
    stage.dataset.step = String(index + 1);
    result.textContent = state.note;
    if (picker) picker.value = index;
    if (back) {
      back.setAttribute("aria-disabled", String(index === 0));
      forward.setAttribute("aria-disabled", String(index === rows.length - 1));
    }
    get("lab-choice-" + index)?.setAttribute("aria-pressed", "true");
    const highlight = get("lab-heading");
    if (highlight) highlight.textContent = state.label;
    const cells = stage.querySelectorAll("[data-cell]");
    cells.forEach((cell, column) => {
      const detail = state.cells?.[column];
      if (!detail) return;
      cell.textContent = detail.value;
      cell.dataset.active = String(Boolean(detail.active));
      cell.dataset.fixed = String(Boolean(detail.fixed));
    });
    const panels = stage.querySelectorAll("[data-panel]");
    panels.forEach((panel, position) => { panel.hidden = position !== index; });
    const ratio = get("lab-design");
    if (ratio && state.scale) {
      ratio.style.setProperty("--demo-title", state.scale[0] + "px");
      ratio.style.setProperty("--demo-gap", state.scale[1] + "px");
    }
    const marker = get("lab-marker");
    if (marker && state.transforms) {
      const objects = [...marker.children];
      const animate = !first && !motion.matches;
      const start = animate ? objects.map((object) => getComputedStyle(object).transform) : [];
      animations.forEach((animation) => animation.cancel());
      objects.forEach((object, position) => {
        object.style.transform = state.transforms[position].transform;
        object.querySelector("circle").setAttribute("r", state.transforms[position].radius);
      });
      if (animate) {
        animations = objects.map((object, position) => object.animate([
          { transform: start[position] }, { transform: state.transforms[position].transform },
        ], { duration: 260, easing: "cubic-bezier(.22,.72,.34,1)" }));
      }
    }
  }
  picker?.addEventListener("change", () => render(Number(picker.value)));
  back?.addEventListener("click", () => render(Math.max(0, current - 1)));
  forward?.addEventListener("click", () => render(Math.min(rows.length - 1, current + 1)));
  rows.forEach((_, index) => get("lab-choice-" + index)?.addEventListener("click", () => render(index)));
  render(0);
}

function mountFocusOrder({ orders, elements }) {
  const get = (id) => document.getElementById(id);
  const stage = get("lab-stage");
  const output = get("lab-meter");
  let selected = 0;
  let index = -1;
  function render() {
    const position = orders[selected].sequence[index];
    stage.dataset.step = String(index + 1);
    output.textContent = position === undefined ? orders[selected].label : elements[position];
    elements.forEach((_, item) => get("lab-focus-" + item).setAttribute("data-current", String(item === position)));
    orders.forEach((_, item) => get("lab-choice-" + item).setAttribute("aria-pressed", String(item === selected)));
  }
  orders.forEach((_, option) => get("lab-choice-" + option).addEventListener("click", () => {
    selected = option;
    index = -1;
    render();
  }));
  get("lab-next").addEventListener("click", () => {
    index = (index + 1) % elements.length;
    render();
  });
  render();
}

function stepControl(rows) {
  const options = rows.map(({ label }, index) => (index + 1) + " of " + rows.length + " · " + label);
  return button("lab-back", "Previous") + sceneSelect("lab-step", "Step", options) +
    button("lab-next", "Next", "data-any-primary");
}

const lastStep = (rows, target, expected, attribute) => ({
  action: "select", control: "lab-step", value: String(rows.length - 1),
  verify: [{ target, expected, ...(attribute && { attribute }) }],
});

const stage = (label, contents, className = "") =>
  '<div id="lab-stage" class="applied-stage ' + className + '" data-any-object data-step="1"><strong id="lab-heading" dir="auto">' +
  html(label) + "</strong>" + contents + "</div>";
const play = (figure, controls, rows, steps) => ({ figure, controls, result: meter(rows[0].note), steps,
  data: { rows }, mount: mountLab, style: labStyle });

export function sortFrames(algorithm, input) {
  const values = [...input];
  const frames = [{ values: [...values], active: [], fixed: 0, comparisons: 0, moves: 0, event: "start" }];
  let comparisons = 0;
  let moves = 0;
  const frame = (event, active, fixed) => frames.push({ values: [...values], active, fixed, comparisons, moves, event });
  for (let index = 0; index < values.length - 1; index++) {
    if (algorithm === "selection") {
      let best = index;
      for (let right = index + 1; right < values.length; right++) {
        comparisons++;
        frame("compare", [best, right], index);
        if (values[right] < values[best]) best = right;
      }
      if (best !== index) {
        [values[best], values[index]] = [values[index], values[best]];
        moves++;
        frame("swap", [index, best], index);
      }
    } else {
      let right = index + 1;
      while (right > 0) {
        comparisons++;
        frame("compare", [right - 1, right], 0);
        if (values[right - 1] <= values[right]) break;
        [values[right - 1], values[right]] = [values[right], values[right - 1]];
        moves++;
        frame("swap", [right - 1, right], 0);
        right--;
      }
    }
    const complete = index + 1 === values.length - 1;
    frame(complete ? "done" : "prefix", [], complete ? values.length : index + (algorithm === "insertion" ? 2 : 1));
  }
  return frames;
}

export function algorithmSort({ lang, algorithm, values }) {

  const events = ["Start", "Compare", "Swap", "Sorted prefix", "Finished"];
  const eventNames = Object.fromEntries(["start", "compare", "swap", "prefix", "done"].map((name, index) => [name, events[index]]));
  const rows = sortFrames(algorithm, values).map(({ values, active, fixed, comparisons, moves, event }) => ({
    label: eventNames[event],
    cells: values.map((value, index) => ({ value, active: active.includes(index), fixed: index < fixed })),
    note: ("Sorted prefix " + fixed + " · Comparisons " + comparisons + " · Swaps " + moves),
  }));
  const cells = '<div class="applied-cells" dir="ltr" role="list">' + values.map((value, index) =>
    '<span data-cell role="listitem" id="lab-cell-' + index + '">' + value + "</span>").join("") + "</div>";
  const steps = [check("lab-next", "lab-heading", events[1]),
    lastStep(rows, "lab-meter", rows.at(-1).note)];
  return play(stage(rows[0].label, cells), stepControl(rows), rows, steps);
}

export function bufferTrace({ lang, mode, operations }) {

  const values = [];
  const rows = [{ label: "Start", cells: [], note: "The buffer is empty" }];
  for (const operation of operations) {
    const adding = operation.op === "add";
    const moved = adding ? operation.value : mode === "stack" ? values.pop() : values.shift();
    if (adding) values.push(moved);
    const label = adding ? ("Add") : ("Remove");
    rows.push({ label, cells: values.map((value, position) => ({ value, active: position === (mode === "stack" ? values.length - 1 : 0) })),
      note: moved === undefined ? ("Nothing to remove") : label + " " + moved });
  }
  const capacity = Math.max(...rows.map(({ cells }) => cells.length));
  for (const row of rows) while (row.cells.length < capacity) row.cells.push({ value: "–" });
  const cells = '<div class="applied-cells" dir="ltr" role="list">' + rows[0].cells.map(() =>
    '<span data-cell role="listitem">–</span>').join("") + "</div>";
  return play(stage(rows[0].label, cells), stepControl(rows), rows, [
    check("lab-next", "lab-meter", rows[1].note),
    lastStep(rows, "lab-stage", String(rows.length), "data-step"),
  ]);
}

export function focusOrder({ lang, elements, orders }) {

  const figure = stage("Interface layout",
    '<div class="applied-focus">' + elements.map((label, index) =>
      '<span id="lab-focus-' + index + '" dir="auto">' + html(label) + "</span>").join("") + "</div>");
  return { figure, controls: compare(orders.map(({ label }) => label)) +
    button("lab-next", "Next focus (simulation)", "data-any-primary"),
  result: meter(orders[0].label), steps: [
    check("lab-next", "lab-focus-" + orders[0].sequence[0], "true", "data-current"),
    check("lab-choice-1", "lab-stage", "0", "data-step"),
    check("lab-next", "lab-meter", elements[orders[1].sequence[0]]),
  ], data: { elements, orders }, mount: mountFocusOrder, style: labStyle };
}

export function stepMotion({ lang, objects, frames, caption }) {
  const rows = frames.map(({ label, note, positions }) => ({ label, note,
    transforms: positions.map(({ at: [x, y], radius = 7 }) => ({
      transform: "translate(" + (34 + 412 * x / 100) + "px, " + (26 + 152 * y / 100) + "px)", radius,
    })),
  }));
  const markers = objects.map(({ label, tone }, index) => '<g class="scene-' + tone +
    '" style="transform:' + rows[0].transforms[index].transform + '"><circle class="scene-shape" r="' +
    rows[0].transforms[index].radius + '"/><text y="18" text-anchor="middle" dir="auto">' + html(label) + "</text></g>").join("");
  const graphic = svg(caption, '<path class="scene-grid" d="M32 44H448M32 100H448M32 156H448M72 24V190M240 24V190M408 24V190"/><g id="lab-marker">' + markers + "</g>");
  const states = '<div data-scene-step-picker class="chart-choices" role="group" aria-label="Choose a frame">' +
    compare(rows.map(({ label }) => label)) + '</div>';
  return play(stage(rows[0].label, graphic), states, rows, [
    check("lab-choice-1", "lab-stage", "2", "data-step"), check("lab-choice-0", "lab-meter", rows[0].note),
  ]);
}

export function uxScale({ lang, sample, mode }) {

  const values = mode === "type" ? [[18, 8], [26, 8], [36, 8]] : [[24, 4], [24, 12], [24, 24]];
  const names = ["Compact", "Balanced", "Open"];
  const rows = values.map(([size, gap], index) => ({ label: names[index], scale: [size, gap],
    note: (mode === "type" ? size + " px title · 15 px body" : gap + " px inside groups · " + gap * 2 + " px between groups"),
  }));
  const figure = '<div class="applied-design" id="lab-design"><div class="applied-design-group"><bdi>' +
    html(sample.heading) + '</bdi><p dir="auto">' + html(sample.detail) + '</p></div><div class="applied-design-group"><span>' +
    html(sample.action) + "</span></div></div>";
  return play(stage(names[0], figure), compare(names), rows, [check("lab-choice-1", "lab-meter", rows[1].note),
    check("lab-choice-2", "lab-meter", rows[2].note)]);
}

export function contrastRatio(foreground, background) {
  const luminance = (hex) => [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + .05) / (dark + .05);
}

export function paletteAudit({ lang, palettes, sample }) {

  const rows = palettes.map(({ name, text, surface, onAccent, accent }) => {
    const body = contrastRatio(text, surface);
    const action = contrastRatio(onAccent, accent);
    const metric = (n) => n.toFixed(2) + ":1 " + (n >= 4.5 ? ("pass") : ("below AA"));
    return { label: name, note: ("Body ") + metric(body) + (" · Action ") + metric(action) };
  });
  const panels = palettes.map(({ text, surface, onAccent, accent }, index) =>
    '<div data-panel class="applied-palette" ' + (index ? "hidden" : "") + ' style="--demo-text:' + text + ';--demo-surface:' + surface +
    ';--demo-accent:' + accent + ';--demo-on-accent:' + onAccent + '"><bdi>' + html(sample.heading) +
    '</bdi><p dir="auto">' + html(sample.detail) + '</p><span>' + html(sample.action) + "</span></div>").join("");
  return play(stage(rows[0].label, panels), compare(rows.map(({ label }) => label)), rows,
    [check("lab-choice-1", "lab-meter", rows[1].note), check("lab-choice-0", "lab-stage", "1", "data-step")]);
}

export function sourceCompare({ lang, claim, sources }) {

  const category = { direct: "Direct evidence", partial: "Limited evidence", none: "No evidence" };
  const rows = sources.map(({ label, evidence, verdict }) => ({ label, note: category[verdict] + " · " + evidence }));
  const panels = sources.map(({ publisher, year, excerpt }, index) =>
    '<div data-panel class="applied-source" ' + (index ? "hidden" : "") + '><p class="applied-source-meta" dir="auto">' +
    html(publisher) + " · " + html(year) + '</p><p dir="auto">' + html(excerpt) + "</p></div>").join("");
  return play(stage(rows[0].label, '<p class="applied-claim" dir="auto">' + html(claim) + "</p>" + panels),
    compare(rows.map(({ label }) => label)), rows,
    [check("lab-choice-1", "lab-meter", rows[1].note), check("lab-choice-0", "lab-stage", "1", "data-step")]);
}

export function searchStrategy({ lang, goal, queries }) {

  const rows = queries.map(({ label, lesson }) => ({ label, note: lesson }));
  const heading = "Simulated results";
  const panels = queries.map(({ query, results }, index) => '<div data-panel class="applied-source" ' + (index ? "hidden" : "") +
    '><code class="applied-query" dir="auto" id="lab-query-' + index + '">' + html(query) +
    '</code><ul class="applied-search-results">' + results.map(({ title, snippet }) =>
      '<li dir="auto"><bdi>' + html(title) + "</bdi><p>" + html(snippet) + "</p></li>").join("") + "</ul></div>").join("");
  return play(stage(rows[0].label, '<p class="applied-claim" dir="auto">' + html(goal) +
    '</p><p class="applied-source-meta">' + heading + "</p>" + panels),
    compare(rows.map(({ label }) => label)), rows,
    [check("lab-choice-1", "lab-heading", rows[1].label), check("lab-choice-0", "lab-meter", rows[0].note)]);
}

export function distributionStats(values, adjustable) {
  const points = [...values, adjustable].sort((a, b) => a - b);
  const middle = (points.length - 1) / 2;
  return {
    mean: points.reduce((sum, point) => sum + point, 0) / points.length,
    median: (points[Math.floor(middle)] + points[Math.ceil(middle)]) / 2,
  };
}

function mountDistribution({ values, renderedUnits }, summarize) {
  const get = (id) => document.getElementById(id);
  const input = get("distribution-input");
  const place = (value) => 48 + (value + 10) / 70 * 384;
  const position = (name, value) => {
    get("distribution-" + name).setAttribute("transform", "translate(" + place(value) + " 0)");
    get("display-" + name).textContent = value.toFixed(1);
  };
  const update = () => {
    const latest = Number(input.value);
    const { mean, median } = summarize(values, latest);
    get("distribution-moving").setAttribute("cx", place(latest));
    const occupied = values.filter((point) => point === latest).length;
    get("distribution-moving").setAttribute("cy", 108 - 12 * occupied);
    position("mean", mean);
    position("median", median);
    get("display-moving").textContent = latest;
    input.setAttribute("aria-valuetext", latest + " " + renderedUnits);
  };
  input.addEventListener("input", update);
  update();
}

export function distribution({ lang, caption, control, unit, values, initial }) {

  const words = ["Moving value", "Mean", "Median"];
  const place = (value) => 48 + (value + 10) / 70 * 384;
  const ticks = [-10, 0, 10, 20, 30, 40, 50, 60];
  const occurrences = new Map();
  const dots = values.map((value) => {
    const row = occurrences.get(value) ?? 0;
    occurrences.set(value, row + 1);
    return '<circle class="scene-shape scene-quiet" cx="' + place(value) + '" cy="' + (108 - 12 * row) + '" r="5"/>';
  }).join("");
  const graphic = svg(caption, '<path class="scene-grid" d="M48 126H432"/>' + ticks.map((tick) =>
    '<text class="scene-axis" text-anchor="middle" x="' + place(tick) + '" y="151">' + tick + '</text>').join("") +
    '<g id="distribution-mean" class="scene-active"><path class="scene-path" d="M0 21V117" stroke-dasharray="4 5"/><circle cx="0" cy="21" r="4" class="scene-fill"/></g>' +
    '<g id="distribution-median" class="scene-compare"><path class="scene-path" d="M0 126V183"/><rect x="-4" y="180" width="8" height="8" class="scene-fill"/></g>' +
    dots + '<circle id="distribution-moving" cx="48" cy="108" r="7" class="scene-fill scene-compare"/>');
  const input = '<label for="distribution-input" class="distribution-label">' + html(control) +
    '</label><input id="distribution-input" type="range" dir="ltr" min="-10" max="60" value="' + initial + '">';
  const metric = (id, label) => '<span>' + label + ' <strong id="display-' + id + '"></strong></span>';
  return { figure: '<div class="distribution-dots">' + graphic + '</div>', controls: input,
    result: '<div class="distribution-readouts">' + metric("moving", words[0]) + metric("mean", words[1]) + metric("median", words[2]) +
      '<span>' + html(unit) + '</span></div>',
    steps: [check("distribution-input", "display-mean", distributionStats(values, initial === 60 ? -10 : 60).mean.toFixed(1),
      undefined, "key", initial === 60 ? "Home" : "End"),
    check("distribution-input", "display-median", distributionStats(values, -10).median.toFixed(1), undefined, "key", "Home")],
    data: { values, renderedUnits: unit }, mount: mountDistribution, helper: distributionStats, style: labStyle };
}

const labStyle = `
  html[data-any-embedded] .recipe:has(.applied-stage) { inline-size:min(100%, 40rem); margin-inline:auto; }
  .recipe > [data-any-figure]:has(.applied-stage) { background:transparent; padding:0; }
  .recipe .applied-stage { border:1px solid var(--soft-line); border-radius:15px; padding:clamp(.6rem,2vw,1rem); background:var(--stage); color:var(--ink); min-inline-size:0; }
  .recipe #lab-heading { display:block; font-size:.82rem; color:var(--muted); margin-block-end:.52rem; }
  .recipe .applied-stage p { margin:0; overflow-wrap:anywhere; }
  .recipe .applied-stage [hidden] { display:none; }
  .recipe .applied-cells { display:grid; grid-auto-flow:column; grid-auto-columns:minmax(0,1fr); gap:clamp(.18rem,1vw,.48rem); max-inline-size:28rem; }
  .recipe [data-cell] { display:grid; place-items:center; min-block-size:46px; font:700 .98rem ui-monospace,monospace; border-radius:10px; background:#edf1f9; color:#294264; border:1px solid #d3ddeb; }
  .recipe [data-cell][data-fixed=true] { background:#d9efe5; color:#175242; border-color:#abd6c5; }
  .recipe [data-cell][data-active=true] { background:#fff0d6; color:#7b4717; border:2px solid #d7934e; }
  .recipe .applied-focus { display:grid; grid-template-columns:repeat(auto-fit,minmax(8rem,1fr)); gap:.5rem; }
  .recipe .applied-focus span { padding:.45rem .65rem; min-block-size:2.45rem; border:2px solid transparent; border-radius:8px; background:#edf1f9; color:#284167; overflow-wrap:anywhere; }
  .recipe .applied-focus span[data-current=true] { border-color:#415fad; background:#e2e9ff; outline:2px solid #415fad; outline-offset:1px; }
  .recipe .applied-stage .scene-svg { display:block; max-inline-size:30rem; border-radius:10px; background:#fbfaf5; margin-inline:auto; }
  .recipe .applied-stage .scene-svg text { font-size:13px; paint-order:stroke; stroke:#fbfaf5; stroke-width:3px; }
  .recipe .applied-design,.recipe .applied-palette,.recipe .applied-source { border-radius:12px; padding:clamp(.58rem,2vw,.9rem); overflow-wrap:anywhere; }
  .recipe .applied-design { background:#f1f3fd; color:#253759; display:grid; gap:calc(var(--demo-gap,8px) * 2); align-content:start; min-block-size:10.3rem; }
  .recipe .applied-design-group { display:grid; gap:var(--demo-gap,8px); justify-items:start; }
  .recipe .applied-design bdi { font-size:var(--demo-title,18px); line-height:1.11; font-weight:750; }
  .recipe .applied-design p,.recipe .applied-palette p { font-size:15px; }
  .recipe .applied-design span,.recipe .applied-palette span { display:inline-block; border-radius:8px; padding:.3rem .56rem; font-size:14px; font-weight:650; }
  .recipe .applied-design span { color:#233b6c; background:#dbe5fb; }
  .recipe .applied-palette { background:var(--demo-surface); color:var(--demo-text); min-block-size:7rem; }
  .recipe .applied-palette bdi { font-size:1.12rem; font-weight:750; }
  .recipe .applied-palette span { background:var(--demo-accent); color:var(--demo-on-accent); margin-block-start:.45rem; }
  .recipe .applied-claim { font-size:.93rem; font-weight:700; margin-block-end:.56rem!important; }
  .recipe .applied-source { color:#283b57; background:#edf3fa; min-block-size:6.1rem; font-size:.88rem; }
  .recipe .applied-stage .applied-source-meta { font-size:.78rem; color:#435c7d; margin-block-end:.27rem; }
  .recipe .applied-query { display:block; background:white; border-radius:8px; padding:.35rem .5rem; margin-block-end:.44rem; color:#30456c; }
  .recipe .applied-search-results { display:grid; gap:.44rem; list-style:none; margin:0; padding:0; }
  .recipe .applied-search-results bdi { color:#284877; font-weight:700; }
  .recipe .applied-meter { font-size:.86rem; color:var(--ink); }
  .recipe .distribution-dots { max-inline-size:34rem; margin-inline:auto; }
  .recipe .distribution-dots svg { display:block; }
  .recipe .distribution-label { font-weight:720; }
  .recipe #distribution-input { flex:1 1 12rem; }
  .recipe .distribution-readouts { display:flex; flex-wrap:wrap; gap:.5rem 1rem; font-size:.86rem; color:var(--ink); }
  .recipe #display-mean { color:#17665b; }
  .recipe #display-median { color:#934521; }
`;
