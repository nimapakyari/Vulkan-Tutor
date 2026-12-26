import { html } from "../../recipeVisuals.mjs";

const copy = {
  en: {
    check: "Check answer", correct: "This setting meets the goal.", retry: "Compare the readings with the goal and adjust your settings.",
    ranking: "Ranked sources", source: "Source", context: "In context", relevant: "Relevant", outside: "Outside context",
    examples: "Examples and scores", actual: "Actual", predicted: "Predicted", positive: "Positive", negative: "Negative", score: "Score",
    host: "Host", client: "Client", server: "Server", exchange: "Messages", tokens: "tokens",
    claims: "Claims and evidence", supported: "Supported", unsupported: "Unsupported", uncited: "No citation", credited: "Fact covered",
  },
  fa: {
    check: "بررسی پاسخ", correct: "این تنظیم به هدف می‌رسد.", retry: "خوانش‌ها را با هدف مقایسه کن و تنظیم‌ها را تغییر بده.",
    ranking: "رتبه‌بندی منابع", source: "منبع", context: "در بافت", relevant: "مرتبط", outside: "خارج از بافت",
    examples: "نمونه‌ها و امتیازها", actual: "واقعی", predicted: "پیش‌بینی", positive: "مثبت", negative: "منفی", score: "امتیاز",
    host: "میزبان", client: "کلاینت", server: "سرور", exchange: "پیام‌ها", tokens: "توکن",
    claims: "ادعاها و شواهد", supported: "مستند", unsupported: "بی‌پشتوانه", uncited: "بدون ارجاع", credited: "نکتهٔ پوشش‌داده‌شده",
  },
};

function mountExperiment({ model, labels, lang, exercise, prompt }) {
  const get = id => document.getElementById("experiment-" + id);
  const panel = get("view");
  const controls = [...panel.querySelectorAll("[data-trial]")];
  const outcomes = get("metrics");
  const note = get("note");
  const chart = get("chart");
  const marker = get("marker");
  const line = chart?.querySelector("[data-cursor]");
  const labelsOnChart = panel.querySelectorAll("[data-curve-label]");
  const markers = chart?.querySelectorAll("[data-curve-marker]");
  const saved = window.any?.initialState?.experiment;
  const valid = (index, options) => Number.isInteger(index) && index >= 0 && index < options.length;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let primary = valid(saved?.[0], model.selector.options) ? saved[0] : 0;
  let secondary = valid(saved?.[1], model.trials[primary].trials) ? saved[1] : 0;
  let activeChart;
  const numbers = new Intl.NumberFormat(lang, { maximumFractionDigits: 3 });
  const percentages = new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 1 });
  const node = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  const bdi = text => node("bdi", text);

  function choose(main, step) {
    step = valid(step, model.trials[main].trials) ? step : 0;
    if (main === primary && step === secondary) return;
    primary = main;
    secondary = step;
    get("status").textContent = "";
    get("status").removeAttribute("data-verdict");
    get("status").parentElement.removeAttribute("data-tone");
    render();
    window.any?.saveState({ v: 1, experiment: [primary, secondary] });
  }

  function renderChart(run) {
    if (!chart || !run.chart) return;
    const { points, xDomain = [points[0].at, points.at(-1).at], yDomain } = run.chart;
    const x = value => 42 + (value - xDomain[0]) * 288 / (xDomain[1] - xDomain[0] || 1);
    const y = value => 109 - (value - yDomain[0]) * 88 / (yDomain[1] - yDomain[0] || 1);
    const training = Boolean(model.stepper);
    const at = training ? secondary : primary;
    const point = points[at];
    const visible = training && exercise ? points.map((candidate, i) => i <= at ? candidate : point) : points;
    const paths = chart.querySelectorAll("[data-curve]");
    paths.forEach((path, i) => {
      const curve = visible.map(({ at, values }, j) => (j ? "L" : "M") + x(at) + "," + y(values[i])).join(" ");
      path.setAttribute("d", curve);
      if (CSS.supports("d", 'path("M0,0 L1,1")')) path.style.d = 'path("' + curve + '")';
    });
    const wasActive = activeChart !== undefined;
    marker.setAttribute("data-ready", String(wasActive));
    line.style.transform = "translateX(" + x(point.at) + "px)";
    markers.forEach((dot, i) => {
      dot.style.transform = "translate(" + x(point.at) + "px," + y(point.values[i]) + "px)";
    });
    const number = model.classifications ? percentages : numbers;
    get("chart-low").textContent = number.format(yDomain[0]);
    get("chart-high").textContent = number.format(yDomain[1]);
    get("axis-start").textContent = numbers.format(xDomain[0]);
    get("axis-end").textContent = numbers.format(xDomain[1]);
    labelsOnChart.forEach((label, i) => { label.textContent = run.chart.series[i]; });
    activeChart = run.chart;
  }

  function renderRanking(run) {
    const list = get("ranking");
    if (!list || !run.ranking) return;
    const depth = Number(model.stepper.options[secondary]);
    const existing = new Map([...list.children].map(item => [item.dataset.title, item]));
    const reordered = existing.size > 0 && run.ranking.some(({ title }, i) => list.children[i]?.dataset.title !== title);
    const motion = reordered && !reduceMotion.matches && document.documentElement.dataset.practiceMotion !== "reduced";
    const oldPositions = new Map();
    if (motion) for (const [title, item] of existing) {
      oldPositions.set(title, item.getBoundingClientRect().top);
      item.getAnimations().forEach(animation => animation.cancel());
    }
    run.ranking.forEach(({ title, excerpt, tokens, relevant, score }, index) => {
      let item = existing.get(title);
      if (!item) {
        item = node("li");
        item.dataset.title = title;
        const details = node("details");
        const summary = node("summary");
        const name = node("span");
        name.append(node("span", undefined, "experiment-rank"), bdi(title));
        summary.append(name, node("span", undefined, "experiment-chip"));
        const info = node("div", undefined, "experiment-source-detail");
        const message = node("p", excerpt);
        message.dir = "auto";
        info.append(message, node("small"));
        details.append(summary, info);
        item.append(details);
      }
      item.dataset.inContext = String(index < depth);
      item.querySelector(".experiment-rank").textContent = numbers.format(index + 1);
      item.querySelector(".experiment-chip").textContent = index < depth ? labels.context : labels.outside;
      item.querySelector("small").textContent = [labels.score + " " + numbers.format(score), numbers.format(tokens) + " " + labels.tokens,
        relevant ? labels.relevant : null].filter(Boolean).join(" · ");
      if (list.children[index] !== item) list.insertBefore(item, list.children[index] || null);
    });
    if (motion) {
      const style = getComputedStyle(list);
      const time = style.getPropertyValue("--disclosure-duration").trim();
      const duration = Number.parseFloat(time) * (/ms$/.test(time) ? 1 : 1000) || 200;
      const easing = style.getPropertyValue("--ease-out").trim() || "ease-out";
      for (const item of list.children) {
        const offset = oldPositions.get(item.dataset.title) - item.getBoundingClientRect().top;
        if (Math.abs(offset) > 1) item.animate([{ transform: "translateY(" + offset + "px)" }, { transform: "none" }], { duration, easing });
      }
    }
  }

  function renderClassifications() {
    const list = get("examples");
    if (!list) return;
    const threshold = Number(model.selector.options[primary]);
    list.querySelectorAll("[data-score]").forEach((row, i) => {
      const item = model.classifications[i];
      const positive = item.score >= threshold;
      row.dataset.match = String(positive === item.positive);
      row.querySelector("[data-predicted]").textContent = positive ? labels.positive : labels.negative;
    });
  }

  function renderPackets(packets) {
    const list = get("packets");
    if (!list) return;
    list.replaceChildren(...packets.map(({ name, from, to, payload, detail }, index) => {
      const item = node("li");
      const properties = node("details");
      properties.open = packets.length === 1;
      const title = node("summary");
      title.append(node("span", numbers.format(index + 1), "experiment-rank"), bdi(name), node("span", labels[from] + " → " + labels[to], "experiment-route"));
      const description = node("p", detail, "experiment-packet-note");
      properties.append(title, description);
      if (payload) {
        const code = node("pre", payload);
        code.dir = "ltr";
        code.tabIndex = 0;
        properties.append(code);
      }
      item.append(properties);
      return item;
    }));
  }

  function renderClaims(claims) {
    const list = get("claims");
    list.replaceChildren(...claims.map(({ text, source, supported, fact }) => {
      const item = node("li");
      item.dataset.inContext = String(supported);
      const details = node("details");
      const summary = node("summary");
      summary.append(bdi(text), node("span", supported ? labels.supported : labels.unsupported, "experiment-chip"));
      const evidence = node("div", undefined, "experiment-source-detail");
      const excerpt = node("p", source ? source.title + " · " + source.excerpt : labels.uncited);
      excerpt.dir = "auto";
      evidence.append(excerpt);
      if (fact) evidence.append(node("small", labels.credited + " · " + fact));
      details.append(summary, evidence);
      item.append(details);
      return item;
    }));
  }

  function render() {
    const run = model.trials[primary];
    const trial = run.trials[secondary];
    if (model.stepper?.when) get("selector-1").hidden = !model.stepper.when.includes(primary);
    controls.forEach(button => button.setAttribute("aria-pressed", String(Number(button.dataset.trial) === (button.dataset.axis === "1" ? secondary : primary))));
    panel.dataset.trial = primary + ":" + secondary;
    outcomes.replaceChildren(...trial.metrics.map(({ label, value, percent }) => {
      const stat = node("div");
      stat.append(node("dt", label), node("dd", (percent ? percentages : numbers).format(value)));
      return stat;
    }));
    note.textContent = trial.note;
    renderChart(run);
    renderRanking(run);
    renderClassifications();
    if (trial.packets) renderPackets(trial.packets);
    if (trial.claims) renderClaims(trial.claims);
  }

  controls.forEach(button => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.trial);
      const axis = Number(button.dataset.axis);
      choose(axis ? primary : index, axis ? index : secondary);
    });
    button.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const axis = Number(button.dataset.axis);
      const current = axis ? secondary : primary;
      const size = axis ? model.stepper.options.length : model.selector.options.length;
      const rtl = button.closest("[dir]")?.dir === "rtl";
      const move = event.key === "ArrowDown" || event.key === (rtl ? "ArrowLeft" : "ArrowRight") ? 1 : -1;
      const index = event.key === "Home" ? 0 : event.key === "End" ? size - 1 : (current + move + size) % size;
      controls.find(item => Number(item.dataset.trial) === index && Number(item.dataset.axis) === axis)?.focus({ preventScroll: true });
      choose(axis ? primary : index, axis ? index : secondary);
    });
  });

  chart?.addEventListener("click", event => {
    const points = activeChart?.points;
    const screen = chart.getScreenCTM();
    if (!points || !screen) return;
    const [min, max] = activeChart.xDomain ?? [points[0].at, points.at(-1).at];
    const chartX = new DOMPoint(event.clientX, event.clientY).matrixTransform(screen.inverse()).x;
    const value = min + Math.min(1, Math.max(0, (chartX - 42) / 288)) * (max - min);
    const closest = points.reduce((best, point, index) => Math.abs(point.at - value) < Math.abs(points[best].at - value) ? index : best, 0);
    choose(model.stepper ? primary : closest, model.stepper ? closest : secondary);
  });

  get("check")?.addEventListener("click", () => {
    const choice = [model.selector.options[primary], model.stepper?.options[secondary]].filter(Boolean).join(" · ");
    const pass = model.trials[primary].trials[secondary].goalMet;
    const result = get("status");
    result.dataset.verdict = pass ? "correct" : "incorrect";
    result.parentElement.dataset.tone = pass ? "success" : "hint";
    result.textContent = pass ? labels.correct : labels.retry;
    window.any?.answer({ question: prompt, answer: choice, expected: model.objective ?? labels.correct, correct: Boolean(pass) });
  });
  render();
}

function chartFigure(chart) {
  if (!chart) return "";
  return `<div class="experiment-chart" dir="ltr">
    <svg id="experiment-chart" viewBox="0 0 360 142" role="img" aria-label="${html(chart.label)}">
      <path class="experiment-chart-grid" d="M42 21H330 M42 43H330 M42 65H330 M42 87H330 M42 109H330"/>
      <text x="35" y="24" text-anchor="end" id="experiment-chart-high"></text>
      <text x="35" y="113" text-anchor="end" id="experiment-chart-low"></text>
      <text x="42" y="127" id="experiment-axis-start"></text>
      <text x="330" y="127" text-anchor="end" id="experiment-axis-end"></text>
      <text x="185" y="127" text-anchor="middle">${html(chart.axes[0])}</text>
      ${chart.series.map((_, i) => `<path data-curve="${i}"/>`).join("")}
      <g id="experiment-marker">
        <path data-cursor d="M0 21V109"/>
        ${chart.series.map((_, i) => `<circle data-curve-marker="${i}" cx="0" cy="0" r="3.5"/>`).join("")}
      </g>
    </svg>
    <div class="experiment-legend" dir="auto">${chart.series.map((_, i) => `<span><i data-series="${i}" aria-hidden="true"></i><bdi data-curve-label></bdi></span>`).join("")}</div>
  </div>`;
}

function optionsMarkup({ label, options, when }, axis) {
  return `<div id="experiment-selector-${axis}" class="experiment-selector" role="group" aria-labelledby="experiment-label-${axis}" ${when && !when.includes(0) ? "hidden" : ""}>
    <span id="experiment-label-${axis}">${html(label)}</span>
    <div class="experiment-options" ${options.every(option => /^\d/u.test(option)) ? 'dir="ltr"' : ""}>
      ${options.map((option, index) => `<button id="experiment-option-${axis}-${index}" type="button" class="scene-action" data-axis="${axis}" data-trial="${index}" aria-pressed="${index === 0}"><bdi>${html(option)}</bdi></button>`).join("")}
    </div>
  </div>`;
}

export function computingExperiment(recipe, model) {
  const labels = copy[recipe.lang];
  const exercise = recipe.mode === "exercise";
  const first = model.trials[0];
  const pairs = model.trials.flatMap((run, primary) => run.trials.map((trial, secondary) => ({ primary, secondary, pass: trial.goalMet })));
  const move = ({ primary, secondary }, before = { primary: 0, secondary: 0 }) => {
    const steps = [];
    const previousStep = before.secondary < model.trials[primary].trials.length ? before.secondary : 0;
    const step = (axis, value, selectedStep) => ({
      action: "click", control: `experiment-option-${axis}-${value}`,
      verify: [{ target: "experiment-view", attribute: "data-trial", expected: primary + ":" + selectedStep }],
    });
    if (primary !== before.primary) steps.push(step(0, primary, previousStep));
    if (secondary !== previousStep) steps.push(step(1, secondary, secondary));
    return steps;
  };
  const check = expected => ({ action: "click", control: "experiment-check", verify: [{ target: "experiment-status", attribute: "data-verdict", expected }] });
  const wrong = pairs.find(pair => pair.pass === false);
  const right = pairs.find(pair => pair.pass);
  const alternate = pairs.at(-1);
  const steps = exercise ? [...move(wrong), check("incorrect"), ...move(right, wrong), check("correct")] : [...move(alternate), ...move(pairs[0], alternate)];
  const examples = model.classifications ? `<details class="experiment-examples"><summary>${html(labels.examples)}</summary>
    <table id="experiment-examples"><thead><tr><th scope="col">${html(labels.source)}</th><th scope="col">${html(labels.score)}</th><th scope="col">${html(labels.actual)}</th><th scope="col">${html(labels.predicted)}</th></tr></thead>
    <tbody>${model.classifications.map(({ label, score, positive }) => `<tr data-score="${score}"><th scope="row"><bdi>${html(label)}</bdi></th><td><bdi>${score}</bdi></td><td>${html(positive ? labels.positive : labels.negative)}</td><td data-predicted></td></tr>`).join("")}</tbody></table>
  </details>` : "";
  return {
    figure: `<figcaption>${html(recipe.prompt)}</figcaption><div id="experiment-view" class="experiment-view" data-any-object>
      ${model.context ? `<p class="experiment-context" dir="auto">${html(model.context)}</p>` : ""}
      ${optionsMarkup(model.selector, 0)}
      ${model.stepper ? optionsMarkup(model.stepper, 1) : ""}
      ${exercise && model.objective ? `<p class="experiment-goal" dir="auto">${html(model.objective)}</p>` : ""}
      <dl id="experiment-metrics" class="experiment-metrics"></dl>
      ${chartFigure(first.chart)}
      ${first.ranking ? `<ol id="experiment-ranking" class="experiment-evidence" aria-label="${html(labels.ranking)}"></ol>` : ""}
      ${examples}
      ${first.trials[0].packets ? `<ol id="experiment-packets" class="experiment-evidence" aria-label="${html(labels.exchange)}"></ol>` : ""}
      ${first.trials[0].claims ? `<ol id="experiment-claims" class="experiment-evidence" aria-label="${html(labels.claims)}"></ol>` : ""}
      <p class="experiment-note" id="experiment-note"></p>
    </div>`,
    controls: exercise ? `<button type="button" id="experiment-check" data-any-primary data-practice-check data-scene-local-check>${html(labels.check)}</button>` : "",
    result: '<strong id="experiment-status"></strong>',
    steps,
    data: { model, labels, lang: recipe.lang, exercise, prompt: recipe.prompt },
    mount: mountExperiment,
    style: experimentStyle,
  };
}

const experimentStyle = `
.recipe .experiment-view {
  --experiment-quiet: var(--interaction-muted);
  --experiment-blue: var(--interaction-accent);
  --experiment-orange: var(--canvas-copper, #b45b34);
  display: grid;
  min-inline-size: 0;
  gap: var(--space-3);
  padding-block-start: var(--space-3);
}
.recipe .experiment-view > p { margin: 0; }
.recipe :is(.experiment-context, .experiment-goal) {
  padding: var(--space-2) var(--space-3);
  border-inline-start: 2px solid var(--interaction-accent);
  background: var(--interaction-field);
  font-size: var(--interaction-label-size);
  overflow-wrap: anywhere;
}
.recipe .experiment-selector { display: grid; gap: var(--space-1); min-inline-size: 0; }
.recipe .experiment-selector[hidden] { display: none; }
.recipe .experiment-selector > span {
  font-size: var(--interaction-label-size);
  font-weight: var(--weight-control);
}
.recipe .experiment-options {
  display: flex;
  gap: var(--space-1);
  flex-wrap: wrap;
  min-inline-size: 0;
}
.recipe .experiment-options button { flex: 0 1 auto; min-inline-size: 2.75rem; min-block-size: 2.75rem; }
.recipe .experiment-options button[aria-pressed="true"] { border-color: var(--interaction-accent); background: var(--interaction-selection); }
.recipe .experiment-metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 6rem), 1fr));
  gap: var(--space-1);
  margin: 0;
  padding: 0;
}
.recipe .experiment-metrics div {
  padding: var(--space-2);
  background: var(--interaction-field);
  border-radius: var(--interaction-radius);
  display: grid;
  gap: 2px;
  min-inline-size: 0;
  overflow-wrap: anywhere;
}
.recipe .experiment-metrics dt { font-size: .73rem; color: var(--experiment-quiet); }
.recipe .experiment-metrics dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
  font-weight: var(--weight-control);
  font-size: 1.15rem;
}
.recipe .experiment-chart {
  padding: var(--space-1) var(--space-2) var(--space-2);
  background: var(--interaction-field);
  border-radius: var(--interaction-radius);
}
.recipe .experiment-chart svg { display: block; inline-size: 100%; aspect-ratio: 360 / 142; cursor: crosshair; }
.recipe .experiment-chart svg text { fill: var(--experiment-quiet); font-size: 10px; font-family: inherit; }
.recipe .experiment-chart-grid { fill: none; stroke: var(--interaction-outline); stroke-width: 1; }
.recipe .experiment-chart path[data-curve] { fill: none; stroke: var(--experiment-blue); stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; transition: d var(--disclosure-duration) var(--ease-out); }
.recipe .experiment-chart path[data-curve="1"] { stroke: var(--experiment-orange); stroke-dasharray: 6 3; }
.recipe .experiment-chart [data-cursor] { stroke: var(--experiment-quiet); opacity: .8; stroke-dasharray: 2 3; }
.recipe .experiment-chart circle { fill: var(--experiment-blue); stroke: var(--interaction-field); stroke-width: 1.5; }
.recipe .experiment-chart circle[data-curve-marker="1"] { fill: var(--experiment-orange); }
.recipe #experiment-marker[data-ready="true"] > * { transition: transform var(--disclosure-duration) var(--ease-out); }
.recipe .experiment-legend { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-3); font-size: .73rem; }
.recipe .experiment-legend > span { display: flex; align-items: center; gap: var(--space-1); }
.recipe .experiment-legend i { width: .8rem; border-block-start: 2px solid var(--experiment-blue); }
.recipe .experiment-legend i[data-series="1"] { border-block-start: 2px dashed var(--experiment-orange); }
.recipe .experiment-evidence { display: grid; gap: var(--space-1); list-style: none; margin: 0; padding: 0; min-inline-size: 0; }
.recipe .experiment-evidence li { background: var(--interaction-field); border: 1px solid var(--interaction-outline); border-radius: var(--interaction-radius); min-inline-size: 0; }
.recipe .experiment-evidence li[data-in-context="true"] { border-inline-start-color: var(--interaction-accent); }
.recipe :is(.experiment-evidence, .experiment-examples) summary { cursor: pointer; min-block-size: 2.75rem; padding: var(--space-2); }
.recipe .experiment-evidence summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-1);
  font-size: var(--interaction-label-size);
  font-weight: var(--weight-control);
}
.recipe .experiment-evidence summary::after { content: "+"; color: var(--experiment-quiet); margin-inline-start: auto; }
.recipe .experiment-evidence details[open] summary::after { content: "−"; }
.recipe .experiment-evidence summary > span:first-child { display: inline-flex; gap: var(--space-1); }
.recipe :is(.experiment-chip, .experiment-route, .experiment-rank) {
  font-size: .72rem;
  font-weight: 600;
  color: var(--experiment-quiet);
}
.recipe .experiment-chip { border: 1px solid var(--interaction-outline); border-radius: 999px; padding-inline: var(--space-1); }
.recipe li[data-in-context="true"] .experiment-chip { background: var(--interaction-selection); color: var(--interaction-accent); }
.recipe .experiment-rank { display: inline-grid; min-inline-size: 1.15em; text-align: center; }
.recipe :is(.experiment-source-detail, .experiment-packet-note) { padding: 0 var(--space-2) var(--space-2); margin: 0; }
.recipe .experiment-source-detail p { margin: 0 0 var(--space-1); }
.recipe .experiment-source-detail small { color: var(--experiment-quiet); }
.recipe .experiment-evidence pre {
  font-size: .74rem;
  margin: 0 var(--space-2) var(--space-2);
  padding: var(--space-2);
  background: var(--interaction-selection);
  border-radius: var(--interaction-radius);
  overflow: auto;
  max-block-size: 16rem;
}
.recipe .experiment-note { font-size: var(--interaction-label-size); color: var(--experiment-quiet); }
.recipe .experiment-examples { min-inline-size: 0; }
.recipe .experiment-examples summary { display: list-item; font-weight: var(--weight-control); }
.recipe .experiment-examples table { inline-size: 100%; border-collapse: collapse; font-size: .75rem; table-layout: fixed; }
.recipe .experiment-examples :is(th, td) { padding: var(--space-1); text-align: start; overflow-wrap: anywhere; border-block-end: 1px solid var(--interaction-outline); }
.recipe .experiment-examples tr[data-match="false"] td:last-child { color: var(--experiment-orange); font-weight: var(--weight-control); }
.recipe #experiment-check { min-block-size: var(--interaction-control-size); }
@media (width <= 300px) {
  .recipe .experiment-chart svg text { font-size: 15px; }
}
@media (prefers-reduced-motion: reduce) {
  .recipe .experiment-chart :is(path, circle) { transition: none; }
}
`;
