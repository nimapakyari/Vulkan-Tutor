import { html, playbackButton, svg } from "./recipeVisuals.mjs";

const presets = {
  "target-acquisition": {
    ranges: [[80, 340, 180, 1, "Distance"], [24, 76, 36, 1, "Target width"]],
    measures: [["Difficulty"]], palette: "lavender",
  },
  "visual-hierarchy": {
    ranges: [[0, 100, 24, 1, "Emphasis"], [0, 100, 24, 1, "Grouping"]],
    measures: [["Title/body"], ["Gap ratio"]], palette: "peach",
  },
  "feedback-flow": { palette: "lavender" },
  "contrast": {
    ranges: [[20, 205, 125, 1, "Text lightness"], [210, 255, 247, 1, "Surface lightness"]],
    measures: [["Ratio"], ["Normal text, AA"]], palette: "lavender",
  },
  "type-measure": {
    ranges: [[18, 70, 42, 1, "Column width"], [115, 190, 145, 5, "Line height"]],
    measures: [["Measure"], ["Line height"]], palette: "peach",
  },
  "color-mix": {
    ranges: [[0, 100, 50, 5, "Blend"], [0, 100, 0, 5, "White tint"]],
    measures: [["sRGB channels"]], palette: "peach",
  },
  ellipse: {
    ranges: [[0, 80, 30, 5, "Eccentricity × 100"], [0, 180, 70, 5, "Position on ellipse"]],
    measures: [["Near"], ["Far"], ["Now"]], palette: "lavender",
  },
  trajectory: {
    ranges: [[15, 75, 35, 5, "Launch angle"], [10, 30, 22, 1, "Speed (m/s)"]],
    measures: [["Range"], ["Apex"], ["Flight"]], palette: "mint",
  },
  triangle: {
    ranges: [[1, 7, 4, 1, "Height"], [-3, 11, 4, 1, "Apex position"]],
    measures: [["Area"], ["Base"]], palette: "mint",
  },
  curve: {
    ranges: [[-3, 3, 1, .25, "x position"], [.25, 2, 1, .25, "Step Δx"]],
    measures: [["Secant"], ["Tangent"]], palette: "lavender",
  },
};

export function studioModel(preset, [a, b], progress = 0) {
  const set = (attrs, readings, styles) => ({ attrs, readings, styles });
  const fixed = (value, digits = 1) => Number(value).toFixed(digits);
  const rounded = (value) => Number(value.toFixed(3));
  const radians = (degrees) => degrees * Math.PI / 180;
  if (preset === "target-acquisition") {
    return set({}, [fixed(Math.log2(1 + a / b), 2) + " bits"], {
      "studio-targets": { "--target-center": (65 + a) / 4.8 + "%", "--target-size": b / 4.8 + "%" },
    });
  }
  if (preset === "visual-hierarchy") {
    const emphasis = (1.02 + a * .015).toFixed(2);
    const grouping = (1 + b * .032).toFixed(2);
    return set({}, [emphasis + "×", grouping + "×"], {
      "studio-poster": { "--emphasis": emphasis, "--heading-weight": String(500 + a * 3), "--group-gap": grouping + "em" },
    });
  }
  if (preset === "contrast") {
    const light = (value) => value / 255 <= .04045 ? value / 3294.6 : ((value / 255 + .055) / 1.055) ** 2.4;
    const contrast = (light(b) + .05) / (light(a) + .05);
    return set({}, [fixed(contrast, 2) + ":1", contrast >= 4.5 ? "Pass" : "Below 4.5:1"],
      { "studio-contrast": { "--demo-text": "rgb(" + [a, a, a].join(",") + ")", "--demo-surface": "rgb(" + [b, b, b].join(",") + ")" } });
  }
  if (preset === "type-measure") {
    return set({}, [a + "ch", fixed(b / 100, 2) + "×"], {
      "studio-article": { "--measure": a + "ch", "--line-height": String(b / 100) },
    });
  }
  if (preset === "color-mix") {
    const left = [89, 102, 223];
    const right = [255, 171, 117];
    const mix = left.map((value, index) => {
      const blend = value * (1 - a / 100) + right[index] * a / 100;
      return Math.round(blend + (255 - blend) * b / 100);
    });
    const color = "#" + mix.map((value) => value.toString(16).padStart(2, "0")).join("");
    return set({}, [color.toUpperCase()], { "studio-mixing": { "--mixed-color": color } });
  }
  if (preset === "ellipse") {
    const eccentricity = a / 100;
    const major = 1;
    const semimajorPx = 91;
    const minor = semimajorPx * Math.sqrt(1 - eccentricity ** 2);
    const sun = 240 + semimajorPx * eccentricity;
    const theta = radians(b);
    const x = rounded(240 + semimajorPx * Math.cos(theta));
    const y = rounded(116 - minor * Math.sin(theta));
    return set({ "studio-orbit": { ry: rounded(minor) }, "studio-sun": { cx: rounded(sun) },
      "studio-other-focus": { cx: rounded(480 - sun) }, "studio-planet": { cx: x, cy: y },
      "studio-radius": { x1: rounded(sun), x2: x, y2: y } },
      [major * (1 - eccentricity), major * (1 + eccentricity), major * (1 - eccentricity * Math.cos(theta))]
        .map((value) => fixed(value, 2) + " AU"));
  }
  if (preset === "trajectory") {
    const vertical = b * Math.sin(radians(a));
    const horizontal = b * Math.cos(radians(a));
    const duration = 2 * vertical / 9.81;
    const range = horizontal * duration;
    const height = vertical ** 2 / (2 * 9.81);
    const point = (fraction) => {
      const time = duration * fraction;
      return [rounded(33 + horizontal * time * 4.45), rounded(197 - (vertical * time - 9.81 * time ** 2 / 2) * 4.02)];
    };
    const path = Array.from({ length: 25 }, (_, index) => (index ? "L" : "M") + point(index / 24).join(" ")).join("");
    const [cx, cy] = point(progress);
    const [apexX, apexY] = point(.5);
    return set({ "studio-trajectory": { d: path }, "studio-ball": { cx, cy }, "studio-apex": { cx: apexX, cy: apexY },
      "studio-landing": { cx: point(1)[0] } }, [fixed(range) + " m", fixed(height) + " m", fixed(duration, 2) + " s"]);
  }
  if (preset === "triangle") {
    const x = 139 + b * 25;
    const y = 190 - a * 19;
    const marker = (x < 338 ? 10 : -10);
    return set({ "studio-triangle": { d: "M139 190L339 190L" + x + " " + y + "Z" },
      "studio-altitude": { x1: x, x2: x, y1: y }, "studio-corner": { d: "M" + x + " 180h" + marker + "v10" },
      "studio-apex": { cx: x, cy: y } }, [String(4 * a) + " u²", "8 u"]);
  }
  const point = (x, y) => [rounded(212 + x * 39), rounded(201 - y * 5.8)];
  const y = a * a;
  const next = (a + b) ** 2;
  const secant = (next - y) / b;
  const tangent = 2 * a;
  const [cx, cy] = point(a, y);
  const [nextX, nextY] = point(a + b, next);
  const line = (start, end) => "M" + start.join(" ") + "L" + end.join(" ");
  const clipped = (delta, slope) => point(a + delta, y + delta * slope);
  return set({ "studio-origin": { cx, cy }, "studio-probe": { cx: nextX, cy: nextY },
    "studio-secant": { d: line(clipped(-.85, secant), clipped(b + .25, secant)) },
    "studio-tangent": { d: line(clipped(-1, tangent), clipped(1, tangent)) } },
    [fixed(secant, 2), fixed(tangent, 2)]);
}

function mountStudio({ preset, ranges, playLabel, stopLabel, stepLabel }, model) {
  const get = (id) => document.getElementById(id);
  const inputs = ranges.map((_, index) => get("studio-control-" + index));
  const reduced = window.any?.motion ?? matchMedia("(prefers-reduced-motion: reduce)");
  const motionButton = get("studio-play");
  let progress = 0;
  let frame = 0;
  const controls = () => inputs.map((input) => Number(input.value));

  function render() {
    const values = controls();
    values.forEach((value, index) => { get("studio-setting-" + index).textContent = value; });
    const state = model(preset, values, progress);
    state.readings.forEach((value, index) => {
      const output = get("studio-value-" + index);
      if (output.textContent !== value) output.textContent = value;
    });
    for (const [id, attributes] of Object.entries(state.attrs)) {
      const element = get(id);
      for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    }
    for (const [id, properties] of Object.entries(state.styles ?? {})) {
      const element = get(id);
      for (const [key, value] of Object.entries(properties)) element.style.setProperty(key, value);
    }
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (motionButton) {
      motionButton.dataset.action = reduced.matches ? "step" : progress >= 1 ? "replay" : "play";
      motionButton.title = reduced.matches ? stepLabel : progress >= 1 ? "Replay trajectory" : playLabel;
      motionButton.setAttribute("aria-label", motionButton.title);
      motionButton.setAttribute("aria-pressed", "false");
    }
  }
  inputs.forEach((input) => input.addEventListener("input", () => {
    progress = 0;
    stop();
    if (start) resetTrial();
    render();
  }));

  const start = get("studio-start");
  const goal = get("studio-goal");
  const clock = get("studio-clock");
  let startedAt = null;
  function resetTrial() {
    startedAt = null;
    goal.disabled = true;
    start.removeAttribute("data-started");
    clock.textContent = "—";
  }
  if (start) {
    resetTrial();
    start.addEventListener("click", (event) => {
      startedAt = event.detail > 0 ? performance.now() : null;
      goal.disabled = false;
      start.setAttribute("data-started", "");
      clock.textContent = "—";
    });
    goal.addEventListener("click", (event) => {
      clock.textContent = startedAt !== null && event.detail > 0 ? Math.round(performance.now() - startedAt) + " ms" : "Done";
      startedAt = null;
      start.removeAttribute("data-started");
    });
  }
  if (motionButton) {
    motionButton.addEventListener("click", () => {
      if (reduced.matches) { progress = progress >= 1 ? 0 : Math.min(1, progress + .25); render(); return; }
      if (frame) { stop(); return; }
      if (progress >= 1) progress = 0;
      const startAt = performance.now() - progress * 1500;
      motionButton.dataset.action = "pause";
      motionButton.title = stopLabel;
      motionButton.setAttribute("aria-label", motionButton.title);
      motionButton.setAttribute("aria-pressed", "true");
      const tick = (now) => {
        progress = Math.min(1, Math.max(0, (now - startAt) / 1500));
        render();
        if (progress < 1) frame = requestAnimationFrame(tick);
        else stop();
      };
      frame = requestAnimationFrame(tick);
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
    reduced.addEventListener("change", stop);
    stop();
  }
  render();
}

const svgGrid = '<path class="studio-grid" d="M33 46H446M33 84H446M33 122H446M33 160H446M33 198H446M59 35V198M113 35V198M167 35V198M221 35V198M275 35V198M329 35V198M383 35V198M437 35V198"/>';
const marker = (id, className, cy) => '<circle id="' + id + '" class="' + className + '" r="5.6"' + (cy ? ' cy="' + cy + '"' : '') + ' />';

function studioFigure(recipe) {
  const { preset } = recipe;
  const sample = (fallback) => html(recipe.sample ?? fallback);
  if (preset === "target-acquisition") {
    return '<div class="studio-targets" id="studio-targets" data-any-object dir="ltr"><span class="studio-distance" aria-hidden="true"></span>' +
      '<button type="button" id="studio-start" class="studio-start">' + ("Start") + '</button>' +
      '<button type="button" id="studio-goal" class="studio-goal" aria-label="' + ("Select target") + '" disabled><span aria-hidden="true"></span></button></div>';
  }
  if (preset === "visual-hierarchy") {
    return '<div class="studio-hierarchy" data-any-object><article id="studio-poster" class="studio-poster"><p>' +
      ('Winter exhibition') + '</p><strong>' + sample("Light & space") + '</strong><div>' +
      '<span>' + ('Friday · 6 PM') + '</span><span>' + ('Central gallery') + '</span></div></article></div>';
  }
  if (preset === "contrast") return '<div id="studio-contrast" class="studio-contrast" data-any-object><strong>' +
    sample("Find your way") + '</strong><span>' + ("Enter through the east doors.") + '</span></div>';
  if (preset === "type-measure") return '<div class="studio-type" data-any-object><p id="studio-article">' +
    sample("Change the column and follow the lines.") + ' ' +
    ("At each line break, your eye must find the next line. Spacing and width change that trip.") + '</p></div>';
  if (preset === "color-mix") return '<div id="studio-mixing" class="studio-mixing" data-any-object dir="ltr">' +
    '<span class="studio-swatch" title="#5966DF"></span><span class="studio-swatch studio-mixed"></span><span class="studio-swatch" title="#FFAB75"></span></div>';
  if (preset === "ellipse") return svg(recipe.title, '<path class="studio-orbit-grid" d="M30 116H450M240 21V210"/>' +
    '<ellipse id="studio-orbit" cx="240" cy="116" rx="91" ry="86" class="studio-orbit-ring"/>' +
    '<line id="studio-radius" y1="116" class="studio-orbit-radius"/>' + marker("studio-other-focus", "studio-focus", 116) +
    '<circle id="studio-sun" cy="116" r="11" class="studio-sun"/>' + marker("studio-planet", "studio-planet"));
  if (preset === "trajectory") return svg(recipe.title, svgGrid + '<path class="studio-axis" d="M33 33V198H447"/>' +
    '<path id="studio-trajectory" class="studio-curve"/>' + marker("studio-apex", "studio-mark") +
    marker("studio-landing", "studio-mark", 197) + marker("studio-ball", "studio-primary"));
  if (preset === "triangle") return svg(recipe.title, svgGrid + '<path class="studio-axis" d="M28 190H452"/>' +
    '<path id="studio-triangle" class="studio-triangle"/><line id="studio-altitude" y2="190" class="studio-dashed"/>' +
    '<path id="studio-corner" class="studio-corner"/>' + marker("studio-apex", "studio-primary") +
    '<text x="239" y="218" text-anchor="middle" class="scene-axis">8 u</text>');
  const curve = Array.from({ length: 61 }, (_, index) => {
    const x = -4 + index / 6;
    return (index ? "L" : "M") + (212 + x * 39).toFixed(2) + " " + (201 - x * x * 5.8).toFixed(2);
  }).join("");
  return svg(recipe.title, svgGrid + '<path class="studio-axis" d="M31 201H453M212 23V211"/>' +
    '<path class="studio-curve studio-curve-muted" d="' + curve + '"/><path id="studio-tangent" class="studio-dashed"/>' +
    '<path id="studio-secant" class="studio-curve"/>' + marker("studio-origin", "studio-primary") + marker("studio-probe", "studio-mark") +
    '<text x="37" y="55" class="scene-axis">y = x²</text>');
}

const studioStyle = `
.recipe:has(.studio-meter) { --studio-line:#cbd3e6; --studio-ink:#314169; }
.recipe > [data-any-figure]:has(.studio-meter) { background:transparent; padding:.12rem 0; }
.recipe .studio-meter { margin:0 0 .5rem; color:var(--lab-ink); font-size:.92rem; font-weight:720; line-height:1.45; overflow-wrap:anywhere }
.recipe .studio-stage { border:1px solid #dce1ed; border-radius:17px; overflow:clip; background:#eef2fa; background:linear-gradient(146deg,#f9faff,#ebf0fa); }
.recipe .studio-stage[data-palette="peach"] { border-color:#ebddd4; background:linear-gradient(148deg,#fffaf6,#f8eee8) }
.recipe .studio-stage[data-palette="mint"] { border-color:#d7e7e1; background:linear-gradient(146deg,#f4fbf8,#e5f2eb); --studio-line:#c2dcd1; --studio-ink:#247062; }
.recipe .studio-stage svg { display:block; max-block-size:17rem; margin:auto }
.recipe .studio-stage .studio-grid { stroke:var(--studio-line); opacity:.55; fill:none }
.recipe .studio-stage .studio-axis { stroke:#7989a6; stroke-width:1.2; fill:none }
.recipe .studio-stage .studio-curve { fill:none; stroke:var(--studio-ink); stroke-width:2.5; stroke-linecap:round }
.recipe .studio-stage .studio-curve-muted { stroke:#7284aa; opacity:.65; stroke-width:1.8 }
.recipe .studio-stage .studio-primary { fill:var(--studio-ink); stroke:#fff; stroke-width:1.5 }
.recipe .studio-stage .studio-mark { fill:#ac5d43; stroke:#fff; stroke-width:1.45 }
.recipe .studio-stage .studio-dashed { fill:none; stroke:#a25742; stroke-width:1.9; stroke-dasharray:5 4 }
.recipe .studio-stage .studio-orbit-grid { fill:none; stroke:#ccd5e9; stroke-width:1.2 }
.recipe .studio-stage .studio-orbit-ring { fill:#e7ecfb80; stroke:#6476b6; stroke-width:2.2 }
.recipe .studio-stage .studio-orbit-radius { stroke:#84619f; stroke-width:1.8; stroke-dasharray:4 4 }
.recipe .studio-stage .studio-focus { fill:#aabdde }
.recipe .studio-stage .studio-sun { fill:#fbb66b; stroke:#a1542a; stroke-width:1.4 }
.recipe .studio-stage .studio-planet { fill:#37698d; stroke:#fff; stroke-width:1.5 }
.recipe .studio-stage .studio-triangle { fill:#a3d2be5c; stroke:#327b6c; stroke-width:2.1 }
.recipe .studio-stage .studio-corner { fill:none; stroke:#a25742; stroke-width:1.4 }
.recipe .studio-caption { margin:.45rem 0 0; font-size:.77rem; color:var(--lab-muted); line-height:1.5; overflow-wrap:anywhere }
.recipe .studio-ranges { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); width:100%; gap:.35rem .9rem }
.recipe .studio-range-caption { display:flex; justify-content:space-between; gap:.4rem; min-inline-size:0; font-size:.78rem; line-height:1.24; font-weight:740 }
.recipe .studio-range-caption bdi { color:var(--lab-muted); margin-inline-end:.25rem; font-variant-numeric:tabular-nums; white-space:nowrap; }
.recipe .studio-range-caption bdi small { font-size:.7em; }
.recipe .studio-ranges input { width:100%; min-inline-size:0; margin:0 }
.recipe .studio-results { display:flex; align-items:center; flex-wrap:wrap; justify-content:center; gap:.28rem .95rem; font-size:.81rem }
.recipe .studio-results > span { display:inline-flex; align-items:center; flex-wrap:wrap; gap:.28rem }
.recipe .studio-results strong { font-variant-numeric:tabular-nums }
.recipe .studio-targets { position:relative; min-block-size:clamp(105px,22vw,145px); }
.recipe .studio-targets button:is(.studio-start,.studio-goal) { position:absolute; inset-block-start:50%; transform:translate(-50%,-50%); margin:0; color:var(--primary-hover); background:var(--surface-bright); border:1px solid var(--accent-line); border-radius:9px; }
.recipe .studio-targets .studio-start { left:13.54167%; min-inline-size:0; inline-size:auto; padding:0 .36rem; min-block-size:44px; font-size:.69rem; }
.recipe .studio-targets .studio-start[data-started] { background:#cfddf8; }
.recipe .studio-targets .studio-goal { min-inline-size:0; min-block-size:44px; inline-size:var(--target-size); left:var(--target-center); padding:0; background:#9eb1e9; }
.recipe .studio-targets .studio-goal:disabled { opacity:.6; }
.recipe .studio-goal span { inline-size:5px; block-size:5px; border-radius:50%; background:#38517f; }
.recipe .studio-distance { position:absolute; inset-block-start:50%; left:13.54167%; inline-size:calc(var(--target-center) - 13.54167%); border-top:1px dashed #7f92be; }
.recipe .studio-hierarchy, .recipe .studio-type, .recipe .studio-contrast { display:grid; align-items:center; min-block-size:12.6rem; padding:clamp(.75rem,5vw,1.6rem); }
.recipe .studio-poster { display:grid; gap:.28em; min-inline-size:0; justify-self:center; width:min(100%,22rem); padding:.8em 1em; color:#243650; background:#fff8f0; border-inline-start:5px solid #cf8c70; box-shadow:0 3px 14px #49291213; border-radius:8px; overflow-wrap:anywhere; font-size:clamp(.72rem,3vw,.86rem); line-height:1.17; }
.recipe .studio-poster p { margin:0; color:#67574f; }
.recipe .studio-poster strong { font-size:calc(1em * var(--emphasis,1.38)); font-weight:var(--heading-weight,570); }
.recipe .studio-poster div { display:grid; gap:.16em; margin-block-start:calc(var(--group-gap,1em) * .38); }
.recipe .studio-contrast { align-content:center; justify-content:start; gap:.25rem; min-block-size:9.5rem; background:var(--demo-surface,#f7f7f7); }
.recipe .studio-contrast :is(strong,span) { color:var(--demo-text,#7d7d7d); font-size:1rem; font-weight:500; overflow-wrap:anywhere }
.recipe .studio-contrast strong { font-weight:700 }
.recipe .studio-type { align-content:start; justify-content:center; min-block-size:13.4rem; }
.recipe .studio-type p { margin:0; min-inline-size:0; inline-size:min(100%,var(--measure,42ch)); color:#583f48; line-height:var(--line-height,1.45); font-size:.83rem; overflow-wrap:anywhere; }
.recipe .studio-mixing { display:grid; grid-template-columns:1fr 1.35fr 1fr; gap:.35rem; padding:.75rem; }
.recipe .studio-mixing .studio-swatch { min-block-size:clamp(85px,24vw,145px); border-radius:11px; background:#5966df; }
.recipe .studio-mixing .studio-swatch:last-child { background:#ffab75; }
.recipe .studio-mixing .studio-mixed { background:var(--mixed-color,#ac89aa); }
.recipe .studio-flow { display:grid; place-items:center; padding:.8rem; min-block-size:12.3rem }
.recipe .studio-flow-form { display:grid; gap:.45rem; width:min(100%,22rem); padding:.85rem; border:1px solid #d2d9ed; border-radius:13px; background:#fcfdff; min-inline-size:0 }
.recipe .studio-flow-form strong { font-size:.88rem; color:#283759; overflow-wrap:anywhere }
.recipe .studio-flow-form small { line-height:1.35; color:#58678b; font-size:.74rem; display:block; }
.recipe .studio-flow-form button { justify-self:start; background:var(--accent-hover); color:var(--primary-hover); border-radius:8px; min-block-size:43px; padding:.25rem .62rem; font-size:.78rem; font-weight:750; }
.recipe .studio-flow-form button[aria-disabled="true"] { opacity:.76; cursor:default; }
.recipe .studio-flow-form p { min-block-size:1.2em; margin:0; color:#365e54; font-size:.76rem; font-weight:720; }
.recipe .studio-flow-modes { display:flex; flex-wrap:wrap; gap:.42rem }
.recipe .studio-flow-modes button { min-block-size:40px; }
@media(max-width:340px) { .recipe .studio-ranges { gap:.2rem .55rem; } .recipe .studio-type { min-block-size:15.8rem; } }
`;

function mountFlow({ labels }) {
  const get = (id) => document.getElementById(id);
  const quiet = get("studio-quiet");
  const clear = get("studio-clear");
  const send = get("studio-send");
  const message = get("studio-message");
  const attempts = get("studio-attempts");
  const model = get("studio-mode");
  let count = 0;
  let timer = 0;
  let guided = false;
  function mode(next) {
    guided = next;
    window.clearTimeout(timer);
    timer = 0;
    count = 0;
    quiet.setAttribute("aria-pressed", String(!next));
    clear.setAttribute("aria-pressed", String(next));
    model.textContent = next ? labels.clear : labels.quiet;
    send.removeAttribute("aria-disabled");
    send.textContent = labels.send;
    message.textContent = "";
    attempts.textContent = "0";
  }
  quiet.addEventListener("click", () => mode(false));
  clear.addEventListener("click", () => mode(true));
  send.addEventListener("click", () => {
    if (send.getAttribute("aria-disabled") === "true") return;
    attempts.textContent = String(++count);
    if (guided) {
      send.textContent = labels.sending;
      send.setAttribute("aria-disabled", "true");
      message.textContent = labels.pending;
    }
    if (timer) return;
    timer = window.setTimeout(() => {
      timer = 0;
      if (guided) {
        message.textContent = labels.sent;
        send.textContent = labels.done;
      }
    }, 420);
  });
  mode(false);
}

function feedbackFlow(recipe, palette) {
  const baseLabels = { quiet: "Silent", clear: "Clear feedback", title: "Reserve your ticket", detail: "Send your reservation request.",
    send: "Send request", sending: "Sending…", pending: "We’re saving your reservation.", sent: "Reservation saved.", done: "Saved", attempts: "Button presses" };
  const labels = recipe.flow ? { ...baseLabels, send: recipe.flow.action, detail: recipe.flow.context,
    pending: recipe.flow.pending, sent: recipe.flow.success, done: recipe.flow.done } : baseLabels;
  const button = (id, name, attributes = "") => '<button type="button" id="' + id + '"' + attributes + '>' + html(name) + '</button>';
  return {
    figure: '<p class="studio-meter" dir="auto">' + html(recipe.prompt) + '</p><div class="studio-stage" data-palette="' + palette +
      '"><div class="studio-flow" data-any-object><div class="studio-flow-form"><strong>' + html(recipe.sample ?? labels.title) +
      '</strong><small>' + html(labels.detail) + '</small>' + button("studio-send", labels.send) +
      '<p id="studio-message" role="status"></p></div></div></div>' +
      (recipe.caption ? '<figcaption class="studio-caption" dir="auto">' + html(recipe.caption) + '</figcaption>' : ""),
    controls: '<div class="studio-flow-modes">' + button("studio-quiet", labels.quiet, ' aria-pressed="true"') +
      button("studio-clear", labels.clear, ' aria-pressed="false"') + '</div>',
    result: '<div class="studio-results"><span id="studio-mode">' + labels.quiet + '</span><span>' + labels.attempts +
      ' <strong id="studio-attempts">0</strong></span></div>',
    steps: [
      { action: "click", control: "studio-send", verify: [{ target: "studio-attempts", expected: "1" }] },
      { action: "click", control: "studio-clear", verify: [{ target: "studio-mode", expected: labels.clear }] },
      { action: "click", control: "studio-send", verify: [{ target: "studio-message", expected: labels.sent }] },
    ],
    data: { labels }, mount: mountFlow, style: studioStyle,
  };
}

export function studio(recipe) {
  const { preset, prompt, caption, lang } = recipe;

  const { ranges: defaults, measures, palette } = presets[preset];
  if (preset === "feedback-flow") return feedbackFlow(recipe, palette);
  const ranges = recipe.target ? defaults.map(([min, max, _initial, step, ...names], index) =>
    [min, max, index ? recipe.target.width : recipe.target.distance, step, ...names]) : defaults;
  const initial = ranges.map(([, , value]) => value);
  const state = studioModel(preset, initial, 0);
  const play = "Play flight";
  const labels = (pair) => html(pair[0]);
  const exerciseSteps = ranges.map(([min, max, value], index) => {
    const final = value === max ? min : max;
    const next = [...initial];
    for (let i = 0; i < index; i++) next[i] = ranges[i][2] === ranges[i][1] ? ranges[i][0] : ranges[i][1];
    next[index] = final;
    const verified = studioModel(preset, next, 0);
    return { action: "key", control: "studio-control-" + index, key: value === max ? "Home" : "End",
      verify: verified.readings.map((expected, i) => ({ target: "studio-value-" + i, expected })) };
  });
  return {
    figure: '<p class="studio-meter" dir="auto">' + html(prompt) + '</p><div class="studio-stage" data-palette="' + palette + '">' +
      studioFigure(recipe) + '</div>' + (caption ? '<figcaption class="studio-caption" dir="auto">' + html(caption) + '</figcaption>' : ""),
    controls: '<div class="studio-ranges">' + ranges.map(([min, max, value, step, ...names], index) =>
      '<div><div class="studio-range-caption"><label for="studio-control-' + index + '">' + labels(names) +
      '</label><bdi aria-hidden="true"><span id="studio-setting-' + index + '">' + value + '</span>' +
      (preset === "target-acquisition" ? '<small> px</small>' : "") + '</bdi></div>' +
      '<input id="studio-control-' + index + '" type="range" dir="ltr" min="' + min +
      '" max="' + max + '" value="' + value + '" step="' + step + '"></div>').join("") + '</div>' +
      (preset === "trajectory" ? playbackButton("studio-play", play) : ""),
    result: '<div class="studio-results">' + measures.map((name, index) => '<span>' + labels(name) + ' <strong id="studio-value-' +
      index + '" dir="auto">' + html(state.readings[index]) + '</strong></span>').join("") +
      (preset === "target-acquisition" ? '<span>' + ("One trial") + ' <strong id="studio-clock" dir="auto">—</strong></span>' : "") + '</div>',
    style: studioStyle, steps: exerciseSteps, mount: mountStudio, helper: studioModel,
    data: { preset, ranges, playLabel: play, stopLabel: "Pause", stepLabel: "Step flight" },
  };
}
