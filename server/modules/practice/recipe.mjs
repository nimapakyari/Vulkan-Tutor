import { reviewLabel } from "../../../shared/practice/reviewControl.ts";
import { sceneRecipeSchema } from "../../../shared/contracts/scene.ts";
import { run } from "../../../shared/practice/code.ts";
import { recipeStyle } from "./recipeStyle.mjs";
import { chartGapPath, chartVisual, circularOrbitRadius, diagramLayers, html, playbackButton, sceneSelect, svg, traceLight } from "./recipeVisuals.mjs";
import { rc } from "./recipeRc.mjs";
import { focus } from "./recipeFocus.mjs";
import { tenseTimeline } from "./recipeTenseTimeline.mjs";
import { voiceShift } from "./recipeVoiceShift.mjs";
import { word } from "./recipeWord.mjs";
import { compose } from "./recipeCompose.mjs";
import { writing } from "./recipeWriting.mjs";
import { fretboard } from "./recipeFretboard.mjs";
import { guitarScore } from "./recipeGuitarScore.mjs";
import { binarySearch, classifier } from "./recipeComputing.mjs";
import { illustration } from "./recipeIllustration.mjs";
import { studio } from "./recipeStudio.mjs";
import { colorContext } from "./recipeColorContext.mjs";
import { languageLab } from "./recipeLanguageLab.mjs";
import { readingEvidence } from "./recipeReadingEvidence.mjs";
import { readingHeadings } from "./recipeReadingHeadings.mjs";
import { clauseScope } from "./recipeClauseScope.mjs";
import { worked } from "./recipeWorked.mjs";
import { codeTrace } from "./recipeCodeTrace.mjs";
import { decisionLab, inspectLab, motionLab, parameterLab, plotLab, sequenceLab, timelineLab } from "./recipeWorkshop.mjs";
import { eventLab, phaseLab } from "./recipeModels.mjs";
import { gapLab, matchLab } from "./recipeDrills.mjs";
import { composedScene } from "./recipeComposed.mjs";
import { algorithmSort, bufferTrace, distribution, focusOrder, paletteAudit, searchStrategy, sourceCompare, stepMotion, uxScale } from "./recipeLab.mjs";
import { sceneBookmarks } from "./sceneBookmarks.mjs";
import { canvasScene } from "./recipeCanvas.mjs";
import { registerScene } from "./recipeRegister.mjs";

const rightToLeft = /^(?:ar|ckb|dv|he|ps|sd|ug|ur|yi)(?:-|$)/i;
const serialized = (data) => JSON.stringify(data).replaceAll("<", "\\u003c");
const button = (id, label, attribute = "") => `<button type="button" id="${id}" ${attribute}>${html(label)}</button>`;
const slider = (label, max, start, valueText) =>
  `<input id="scene-control" aria-label="${html(label)}" type="range" min="0" max="${max}" value="${start}" dir="ltr"${valueText ? ` aria-valuetext="${html(valueText)}"` : ""}>`;
const target = (id, expected, attribute) => ({ target: id, expected, attribute });
const click = (id, ...verify) => ({ action: "click", control: id, verify });
const key = (name, ...verify) => ({ action: "key", control: "scene-control", key: name, verify });
const choices = (options, selected) => options.map((label, index) =>
  button("scene-choice-" + index, label, `aria-pressed="${index === selected}"`)).join("");

function mountChoices({ states, kind }) {
  const get = (id) => document.getElementById(id);
  let current = 0;
  let replyAnimation;
  states.forEach((state, index) => get("scene-choice-" + index).addEventListener("click", () => {
    if (index === current) return;
    get("scene-choice-" + current).setAttribute("aria-pressed", "false");
    get("scene-choice-" + index).setAttribute("aria-pressed", "true");
    if (kind === "diagram") {
      const previous = get("diagram-frame-" + current);
      const next = get("diagram-frame-" + index);
      previous.setAttribute("hidden", "");
      previous.classList.remove("scene-enter");
      next.removeAttribute("hidden");
      next.classList.add("scene-enter");
      get("scene-visual").setAttribute("data-frame", String(index));
    } else {
      get("scene-line").textContent = state.line;
      const reply = get("scene-reply");
      reply.textContent = state.reply;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        replyAnimation?.cancel();
        replyAnimation = reply.animate([{ opacity: 0.55, transform: "translateY(3px)" }, { opacity: 1, transform: "none" }],
          { duration: 150, easing: "ease-out" });
      }
    }
    get("scene-result").textContent = state.note;
    current = index;
  }));
}

function diagram(recipe) {
  const { states, description } = recipe;
  const step = (index) => click("scene-choice-" + index,
    target("scene-visual", String(index), "data-frame"), target("scene-result", states[index].note));
  return {
    figure: svg(description, '<path class="scene-grid" d="M38 72H442M38 116H442M38 160H442"/>' + diagramLayers(states)),
    controls: choices(states.map(({ name }) => name), 0), result: html(states[0].note),
    steps: [step(1), step(0)], mount: mountChoices, data: { states, kind: recipe.kind },
  };
}

function dialogue(recipe) {
  const { setup, exampleLang, choices: states } = recipe;
  const exampleLanguage = exampleLang ? ` lang="${exampleLang}"` : "";
  const step = (index) => click("scene-choice-" + index, target("scene-line", states[index].line),
    target("scene-reply", states[index].reply), target("scene-result", states[index].note));
  return {
    figure: `<div data-any-object class="scene-dialogue"><p class="scene-context">${html(setup)}</p>
      <p class="scene-bubble" id="scene-line" dir="auto"${exampleLanguage}>${html(states[0].line)}</p>
      <p class="scene-bubble scene-reply" id="scene-reply" dir="auto"${exampleLanguage}>${html(states[0].reply)}</p></div>`,
    controls: choices(states.map(({ label }) => label), 0), result: html(states[0].note),
    steps: [step(1), step(0)], mount: mountChoices, data: { states, kind: recipe.kind },
  };
}

function mountChart({ xs, ys, labels, series, gaps, bars, short }, gapPath) {
  const get = (id) => document.getElementById(id);
  const plot = get("scene-visual");
  const input = get("scene-control");
  const buttons = short ? labels.map((_, i) => get("scene-choice-" + i)) : [];
  const groups = bars ? [...plot.querySelectorAll("[data-chart-index]")] : [];
  let current = -1;
  function render(index) {
    if (index === current) return;
    current = index;
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    if (input) input.value = index;
    if (bars) {
      groups.forEach((group, i) => group.toggleAttribute("data-chart-active", i === index));
      plot.dataset.chartSelected = String(index);
    } else {
      get("scene-cursor").setAttribute("d", "M" + xs[index] + " 28V192");
      if (gaps) get("chart-gap-marker").setAttribute("d", gapPath(xs[index] + 11, ys[0][index], ys[1][index]));
    }
    get("scene-category").textContent = labels[index];
    series.forEach(({ values }, position) => {
      if (!bars) {
        const dot = get("scene-dot-" + position);
        dot.setAttribute("cx", xs[index]);
        dot.setAttribute("cy", ys[position][index]);
      }
      get("scene-value-" + position).textContent = values[index];
    });
    if (gaps) get("scene-gap").textContent = gaps[index];
  }
  input?.addEventListener("change", () => render(Number(input.value)));
  buttons.forEach((button, index) => button.addEventListener("click", () => render(index)));
  function choosePoint(event) {
    const screen = plot.getScreenCTM();
    if (!screen) return;
    const x = new DOMPoint(event.clientX, event.clientY).matrixTransform(screen.inverse()).x;
    render(Math.min(xs.length - 1, Math.max(0, Math.round((x - xs[0]) / (xs[1] - xs[0])))));
  }
  plot.addEventListener("click", choosePoint);
  if (!bars) plot.addEventListener("pointermove", (event) => {
    if (event.pointerType === "mouse" && event.buttons === 1) choosePoint(event);
  });
  render(0);
}

function chart({ graph, control, lang }) {
  const { graphic, xs, ys } = chartVisual(graph, true);
  const { labels, series, unit } = graph;
  const bars = graph.type === "bar";
  const short = labels.length <= 5;
  const gaps = series.length < 2 ? undefined : series[1].values.map((value, index) => {
    const delta = Number((value - series[0].values[index]).toPrecision(15));
    return delta > 0 ? "+" + delta : String(delta).replace(/^-/, "−");
  });
  const step = (index) => {
    const verify = [target("scene-category", labels[index]), target("scene-value-0", String(series[0].values[index])),
      ...(gaps ? [target("scene-gap", gaps[index])] : [])];
    verify.push(bars ? target("scene-visual", String(index), "data-chart-selected") :
      target("scene-dot-0", String(xs[index]), "cx"));
    return short ? click("scene-choice-" + index, ...verify) :
      { action: "select", control: "scene-control", value: String(index), verify };
  };
  const result = `<div class="chart-reading">
    <strong id="scene-category">${html(labels[0])}</strong>
    <span class="chart-values">${series.map(({ name, values }, index) => `<span class="chart-value" data-series="${index}">
      <bdi>${html(name)}</bdi> <strong id="scene-value-${index}" dir="ltr">${values[0]}</strong></span>`).join("")}</span>
    <bdi class="chart-unit">${html(unit)}</bdi>
    ${gaps ? `<span class="chart-gap"><bdi>${html(series[1].name)}</bdi> <span aria-hidden="true">−</span>
      <span class="chart-spoken">minus</span> <bdi>${html(series[0].name)}</bdi>
      <strong id="scene-gap" dir="ltr">${gaps[0]}</strong></span>` : ""}
  </div>`;
  const controls = short ? `<div data-scene-step-picker class="chart-choices" role="group" aria-label="${html(control)}">${choices(labels, 0)}</div>` :
    sceneSelect("scene-control", control, labels);
  return { figure: graphic, controls, result, steps: [step(labels.length - 1), step(0)], mount: mountChart,
    data: { xs, ys, labels, series, gaps, bars, short }, helper: chartGapPath };
}

function mountRefraction({ from, to, reflected }, trace) {
  const get = (id) => document.getElementById(id);
  const range = get("scene-control");
  const plot = get("scene-visual");
  const handle = get("scene-torch");
  function render(degrees) {
    const next = trace(degrees, from.index, to.index);
    range.value = degrees;
    get("scene-incoming").setAttribute("d", next.incoming);
    get("scene-outgoing").setAttribute("d", next.outgoing);
    get("scene-incident-arc").setAttribute("d", next.incidentArc);
    get("scene-exit-arc").setAttribute("d", next.exitArc);
    handle.setAttribute("transform", "translate(" + next.entry.join(" ") + ") rotate(" + (-degrees) + ")");
    get("scene-angle").textContent = degrees + "°";
    get("scene-transmitted").textContent = next.result === null ? reflected : next.result + "°";
    get("scene-transmitted-label").hidden = next.result === null;
  }
  range.addEventListener("input", () => render(Number(range.value)));
  handle.addEventListener("pointerdown", (event) => handle.setPointerCapture(event.pointerId));
  handle.addEventListener("pointermove", (event) => {
    if (!handle.hasPointerCapture(event.pointerId)) return;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(plot.getScreenCTM().inverse());
    render(Math.round(Math.min(85, Math.max(0, Math.atan2(240 - x, Math.max(0.01, 116 - y)) * 180 / Math.PI))));
  });
  render(Number(range.value));
}

function refraction(recipe) {
  const { angle, transmitted, reflected, from, to } = recipe;
  const calculate = (degrees) => traceLight(degrees, from.index, to.index);
  const rtl = rightToLeft.test(recipe.lang);
  const labelX = rtl ? 463 : 17;
  const mediumLabel = (material, y) => `<text x="${labelX}" y="${y}" direction="${rtl ? "rtl" : "ltr"}" text-anchor="start">${html(material.name)}</text>
    <text x="${labelX}" y="${y + 20}" direction="ltr" text-anchor="${rtl ? "end" : "start"}" class="scene-axis">n = ${material.index}</text>`;
  const reading = (value) => value === null ? reflected : value + "°";
  const initial = calculate(30);
  const step = (direction, degrees) => {
    const next = calculate(degrees);
    return key(direction, target("scene-angle", degrees + "°"),
      target("scene-transmitted", reading(next.result)),
      ...(degrees ? [target("scene-outgoing", next.outgoing, "d")] : []));
  };
  return {
    figure: svg(recipe.title, `
      <rect width="480" height="116" rx="9" fill="#fffaf0"/>
      <rect y="116" width="480" height="116" rx="9" fill="#dfede9"/>
      <path d="M0 116H480M240 15V217" stroke="#788ba1" fill="none" stroke-dasharray="5 4"/>
      ${mediumLabel(from, 28)}${mediumLabel(to, 184)}
      <path id="scene-incoming" class="scene-path scene-active" d="${initial.incoming}"/>
      <path id="scene-outgoing" class="scene-path scene-compare" d="${initial.outgoing}"/>
      <path id="scene-incident-arc" class="scene-path scene-active" d="${initial.incidentArc}" opacity=".6"/>
      <path id="scene-exit-arc" class="scene-path scene-compare" d="${initial.exitArc}" opacity=".6"/>
      <circle cx="240" cy="116" r="4" fill="#263653"/>
      <g id="scene-torch" class="scene-handle scene-active" aria-hidden="true">
        <circle r="32" fill="transparent"/>
        <rect x="-9" y="-16" width="18" height="23" rx="6" class="scene-shape"/>
        <path d="M-8 3H8" class="scene-path"/>
      </g>`),
    controls: slider(angle, 85, 30),
    result: `<bdi>${html(angle)} <strong id="scene-angle" dir="ltr">30°</strong></bdi> · <bdi><span id="scene-transmitted-label">${html(transmitted)} </span><strong id="scene-transmitted" dir="auto">${html(reading(initial.result))}</strong></bdi>`,
    steps: [step("End", 85), step("Home", 0)], mount: mountRefraction, data: { from, to, reflected },
    helper: traceLight,
  };
}

function mountOrbit({ play, pause, step }, solve) {
  const get = (id) => document.getElementById(id);
  const range = get("scene-control");
  const toggle = get("scene-orbit-play");
  const path = get("scene-orbit-ring");
  const planet = get("scene-orbit-planet");
  const elapsed = get("scene-orbit-elapsed");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let orbit = solve(Number(range.value));
  let frame = 0;
  let fraction = 0;
  let shown = "";
  function draw() {
    const angle = -Math.PI / 4 + 2 * Math.PI * fraction;
    const x = (240 + orbit.pixels * Math.cos(angle)).toFixed(2);
    const y = (116 + orbit.pixels * Math.sin(angle)).toFixed(2);
    planet.setAttribute("transform", "translate(" + x + " " + y + ")");
    const display = (orbit.period * fraction).toFixed(2);
    if (shown !== display) {
      shown = display;
      elapsed.textContent = display;
    }
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    toggle.dataset.action = motion.matches ? "step" : fraction === 1 ? "replay" : "play";
    toggle.title = motion.matches ? step : fraction === 1 ? "Replay orbit" : play;
    toggle.setAttribute("aria-label", toggle.title);
    toggle.setAttribute("aria-pressed", "false");
  }
  toggle.addEventListener("click", () => {
    if (motion.matches) {
      fraction = fraction >= 1 ? 0.25 : fraction + 0.25;
      draw();
      return;
    }
    if (frame) { stop(); return; }
    if (fraction >= 1) fraction = 0;
    const duration = orbit.period * 3100;
    const start = performance.now() - fraction * duration;
    toggle.dataset.action = "pause";
    toggle.title = pause;
    toggle.setAttribute("aria-label", toggle.title);
    toggle.setAttribute("aria-pressed", "true");
    function tick(now) {
      fraction = Math.min(1, Math.max(0, (now - start) / duration));
      draw();
      if (fraction < 1) frame = requestAnimationFrame(tick);
      else stop();
    }
    frame = requestAnimationFrame(tick);
  });
  range.addEventListener("input", () => {
    orbit = solve(Number(range.value));
    fraction = 0;
    stop();
    range.setAttribute("aria-valuetext", orbit.radius.toFixed(2) + " AU");
    path.setAttribute("r", orbit.pixels);
    get("scene-orbit-radius").textContent = orbit.radius.toFixed(2);
    get("scene-orbit-period").textContent = orbit.period.toFixed(2);
    draw();
  });
  motion.addEventListener("change", stop);
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  stop();
  draw();
}

function orbit(recipe) {
  const { radius, period, years, play, pause, step } = recipe;

  const elapsed = "Elapsed";
  const reference = "Reference orbit";
  const testStep = (direction, index) => {
    const state = circularOrbitRadius(index);
    return key(direction, target("scene-orbit-radius", state.radius.toFixed(2)),
      target("scene-orbit-period", state.period.toFixed(2)), target("scene-orbit-ring", String(state.pixels), "r"));
  };
  return {
    figure: svg(recipe.title, `
      <defs>
        <radialGradient id="orbit-sky"><stop stop-color="#253c62"/><stop offset="1" stop-color="#111a35"/></radialGradient>
        <radialGradient id="orbit-star" cx="35%" cy="30%"><stop stop-color="#fff2ba"/><stop offset=".68" stop-color="#ffc874"/><stop offset="1" stop-color="#e99357"/></radialGradient>
        <linearGradient id="orbit-world" x2=".8" y2="1"><stop stop-color="#c1f6e7"/><stop offset="1" stop-color="#539ec3"/></linearGradient>
      </defs>
      <rect width="480" height="232" rx="14" fill="url(#orbit-sky)"/>
      <g fill="#b0cbe2" opacity=".6" aria-hidden="true">
        <circle cx="52" cy="61" r="1.5"/><circle cx="111" cy="147" r="2"/><circle cx="142" cy="37" r="1"/>
        <circle cx="424" cy="101" r="1.5"/><circle cx="358" cy="46" r="2"/><circle cx="388" cy="182" r="1"/>
      </g>
      <circle cx="240" cy="116" r="48" stroke="#8499bc" stroke-dasharray="3 6" fill="none" opacity=".7"/>
      <circle id="scene-orbit-ring" cx="240" cy="116" r="48" fill="none" stroke="#a5e8d4" stroke-width="2"/>
      <circle cx="240" cy="116" r="25" fill="#f7ab63" opacity=".14"/>
      <circle cx="240" cy="116" r="15" fill="url(#orbit-star)"/>
      <g id="scene-orbit-planet" transform="translate(273.94 82.06)">
        <circle r="9" fill="url(#orbit-world)" stroke="#dcfbf0" stroke-width="1.3"/>
        <path d="M-8 -1Q-3 -5 8 1M-6 3Q0 1 6 5" fill="none" stroke="#2e6b7d" stroke-width="1.2" opacity=".65"/>
      </g>`, "scene-orbit") +
      `<figcaption class="scene-orbit-time">
        <span>${elapsed} <bdi><strong id="scene-orbit-elapsed" dir="ltr">0.00</strong> ${html(years)}</bdi></span>
        <span class="scene-orbit-reference">${reference} <bdi>1 AU</bdi></span>
      </figcaption>`,
    controls: `<input data-scene-quantity id="scene-control" aria-label="${html(radius)}" type="range" min="0" max="6" step=".04" value="2" dir="ltr" aria-valuetext="1.00 AU">` + playbackButton("scene-orbit-play", play),
    result: `<bdi>${html(radius)} <strong dir="ltr"><span id="scene-orbit-radius">1.00</span> AU</strong></bdi> · <bdi>${html(period)} <strong id="scene-orbit-period" dir="ltr">1.00</strong> ${html(years)}</bdi>`,
    steps: [testStep("End", 6), testStep("Home", 0)], mount: mountOrbit, data: { play, pause, step }, helper: circularOrbitRadius,
  };
}

function mountCode({ errorLabel, prompt, labels }) {
  const editor = document.getElementById("scene-source");
  const output = document.getElementById("scene-console");
  const feedback = document.getElementById("scene-code-feedback");
  const review = document.getElementById("scene-code-review");
  let pending = false;
  const runProgram = () => {
    const result = window.AnyCode.run(editor.value);
    output.textContent = result.error ? errorLabel + "\n" + result.error : result.output.join("\n") || "…";
  };
  document.getElementById("scene-run").addEventListener("click", runProgram);
  editor.addEventListener("input", () => { review.disabled = pending || !editor.value.trim(); feedback.textContent = ""; });
  review.addEventListener("click", async () => {
    const answer = editor.value.trim();
    if (!answer || pending) return;
    pending = review.disabled = true;
    feedback.textContent = labels.pending;
    const result = window.AnyCode.run(answer);
    try {
      const checked = await window.any.coach({ prompt, answer,
        rubric: "Review the code against its task, name one useful improvement and explain the effect. Its sandbox run returned: " +
          (result.error ?? result.output.join("\n")).slice(0, 700) });
      feedback.textContent = editor.value.trim() === answer ? checked.feedback : "";
    } catch { feedback.textContent = editor.value.trim() === answer ? labels.retry : ""; }
    finally { pending = false; review.disabled = !editor.value.trim(); }
  });
}

function code(recipe) {
  const initial = run(recipe.source);
  const sample = run(recipe.sample);
  const first = initial.output.join("\n");
  const after = sample.output.join("\n");
  if (initial.error || sample.error || !first.trim() || !after.trim() || first === after ||
      first.length > 110 || after.length > 110) {
    throw new Error("Use bounded JavaScript with valid, short, different console outputs for source and sample.");
  }
  const labels = { review: reviewLabel, pending: "Reviewing…", retry: "Feedback didn’t finish. Try again." };
  return {
    figure: `<div data-any-object class="scene-editor scene-code"><label for="scene-source">${html(recipe.prompt)}</label>
      <div class="scene-code-file"><span aria-hidden="true">&lt;/&gt;</span><bdi>JavaScript</bdi>
      <textarea id="scene-source" rows="4" maxlength="4000" spellcheck="false" dir="ltr">${html(recipe.source)}</textarea></div></div>`,
    controls: button("scene-run", recipe.run, "data-any-primary") + button("scene-code-review", labels.review),
    result: `<strong>${html(recipe.output)}</strong><span id="scene-console" class="scene-console" dir="auto">${html(first)}</span>
      <span id="scene-code-feedback" class="scene-code-feedback" dir="auto" role="status"></span>`,
    steps: [
      { action: "input", control: "scene-source", value: recipe.sample, verify: [target("scene-source", recipe.sample, "value")] },
      click("scene-run", target("scene-console", after)),
    ],
    mount: mountCode, data: { errorLabel: recipe.error, prompt: recipe.prompt, labels }, libraries: ["code"],
    style: `.recipe .scene-code-file { display:grid; grid-template-columns:1fr auto; align-items:center; gap:0 .55rem; padding:.4rem .55rem 0;
        border:1px solid #cad6ea; border-radius:11px; color:#3a5077; background:#edf2fb; font:700 .78rem Any Latin,system-ui,sans-serif; }
      .recipe .scene-code-file textarea { grid-column:1/-1; margin:.4rem 0 0; background:var(--surface-bright); border-color:var(--accent-hover); border-radius:8px; }
      .recipe .scene-code-feedback:not(:empty) { display:block; margin-block-start:.45rem; color:var(--on-accent); }`,
  };
}

function mountQuiz({ question, choices, correct }) {
  const output = document.getElementById("scene-result");
  output.textContent = "";
  const controls = choices.map((_, index) => document.getElementById("scene-choice-" + index));
  controls.forEach((control, index) => control.addEventListener("click", () => {
    controls.forEach((option) => option.setAttribute("aria-pressed", String(control === option)));
    const choice = choices[index];
    const grade = window.any.check({ question, answer: choice.label, expected: choices[correct].label });
    output.textContent = (grade.correct ? "✓ " : "↺ ") + choice.feedback;
  }));
}

function quiz(recipe) {
  const { question, choices: options, correct } = recipe;
  const wrong = correct === 0 ? 1 : 0;
  const step = (index) => click("scene-choice-" + index,
    target("scene-result", (index === correct ? "✓ " : "↺ ") + options[index].feedback));
  return {
    figure: `<p data-any-object class="scene-question">${html(question)}</p>`,
    controls: choices(options.map(({ label }) => label), -1),
    result: "", steps: [step(wrong), step(correct)], mount: mountQuiz,
    data: { question, choices: options, correct },
  };
}

const renderers = { illustration, refraction, orbit, rc, diagram, chart, "color-context": colorContext, fretboard, "guitar-score": guitarScore,
  "plot-lab": plotLab, "timeline-lab": timelineLab, "inspect-lab": inspectLab, "parameter-lab": parameterLab,
  "motion-lab": motionLab, "sequence-lab": sequenceLab, "decision-lab": decisionLab,
  "phase-lab": phaseLab, "event-lab": eventLab, "gap-lab": gapLab, "match-lab": matchLab,
  "composed-scene": composedScene,
  canvas: canvasScene, "register-shift": registerScene,
  "algorithm-sort": algorithmSort, "buffer-trace": bufferTrace, "focus-order": focusOrder, "palette-audit": paletteAudit,
  "search-strategy": searchStrategy, "source-compare": sourceCompare, "step-motion": stepMotion, "ux-scale": uxScale,
  distribution,
  "binary-search": binarySearch, classifier, studio, dialogue, focus, word, compose,
  "tense-timeline": tenseTimeline, "voice-shift": voiceShift, "language-lab": languageLab,
  "reading-evidence": readingEvidence, "reading-headings": readingHeadings, "clause-scope": clauseScope, writing, worked, code, "code-trace": codeTrace, quiz };

const figurePanelKinds = new Set(["composed-scene", "plot-lab", "inspect-lab", "parameter-lab", "motion-lab"]);
export const hasFigurePanel = kind => figurePanelKinds.has(kind);
export const figurePanelAttribute = 'data-figure-panel="integrated-v2"';

export function compileSceneRecipe(input) {
  const recipe = sceneRecipeSchema.parse(input);
  const stage = renderers[recipe.kind](recipe);
  const bookmarks = sceneBookmarks(recipe);
  const script = `(${stage.mount.toString()})(${serialized(stage.data ?? null)}${stage.helper ? "," + stage.helper.toString() : ""});`;
  return {
    title: recipe.title, skill: recipe.title, recipe: {
      kind: recipe.kind, version: recipe.v, ...(recipe.kind === "word" ? { term: recipe.term } : {}),
      ...(bookmarks && { bookmarks }),
    },
    html: `<main class="recipe" data-any-scene data-scene-kind="${recipe.kind}"${hasFigurePanel(recipe.kind) ? " " + figurePanelAttribute : ""} lang="${recipe.lang}" dir="${rightToLeft.test(recipe.lang) ? "rtl" : "ltr"}">
    <style>${stage.sharedStyle === false ? "" : recipeStyle}${stage.style ?? ""}</style>
    <figure data-any-figure>${stage.figure}</figure>
    <div data-any-controls>${stage.controls}</div>
    <output id="scene-result" data-any-result aria-live="polite">${stage.result}</output>
    <script>${script}</script>
    </main>`,
    interaction: { steps: stage.steps }, libraries: stage.libraries,
  };
}
