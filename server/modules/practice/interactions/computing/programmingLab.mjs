import { deriveProgrammingLab } from "../../../../../shared/contracts/programmingLab.ts";
import { actionIcon, html, svg } from "../../recipeVisuals.mjs";

const labels = {
  en: {
    check: "Check choice",
    right: "This meets the goal.", guided: "Try a value", transfer: "Make a prediction",
    x: "Input", actual: "Observed", predicted: "Predicted", residual: "Residual", fit: "Fit and residuals",
    arrivals: "Arrivals", served: "Served", waiting: "Waiting", tick: "Tick",
    arrivalsChart: "Arrivals per tick", waitingChart: "Requests waiting after each tick",
    preview: "Simulated viewport", before: "Before", after: "After", changed: "Bits changed",
    operation: { set: "Set", clear: "Clear", toggle: "Toggle" },
    "linear-fit": ["Slope", "Mean squared error", "Compare the mean squared errors with the fixed observations."],
    "service-queue": ["Service per tick", "Requests still waiting", "Check the last tick, then compare the smaller capacities that are available."],
    "responsive-grid": ["Viewport width", "Columns", "Find the smallest available width that reaches the breakpoint."],
    "bit-mask": ["Bit mask", "Register value", "Compare the before and after rows. Only the requested bit should change."],
  },
  fa: {
    check: "بررسی انتخاب",
    right: "این انتخاب به هدف می‌رسد.", guided: "یک مقدار را امتحان کن", transfer: "پیش‌بینی کن",
    x: "ورودی", actual: "مشاهده‌شده", predicted: "پیش‌بینی", residual: "باقی‌مانده", fit: "برازش و باقی‌مانده‌ها",
    arrivals: "ورودی", served: "انجام‌شده", waiting: "در صف", tick: "گام",
    arrivalsChart: "ورودی هر گام", waitingChart: "درخواست‌های مانده در صف پس از هر گام",
    preview: "نمای شبیه‌سازی‌شده", before: "قبل", after: "بعد", changed: "بیت‌های تغییرکرده",
    operation: { set: "یک کردن", clear: "صفر کردن", toggle: "معکوس کردن" },
    "linear-fit": ["شیب", "میانگین مربع خطا", "میانگین‌های مربع خطا را روی همین داده‌های مشاهده‌شده مقایسه کن."],
    "service-queue": ["ظرفیت خدمت در هر گام", "درخواست‌های مانده در صف", "گام آخر را بررسی کن و نتیجه را با ظرفیت‌های کمتر مقایسه کن."],
    "responsive-grid": ["عرض صفحه", "ستون‌ها", "کوچک‌ترین عرضِ موجود را که به نقطهٔ شکست می‌رسد پیدا کن."],
    "bit-mask": ["ماسک بیتی", "مقدار رجیستر", "سطرهای قبل و بعد را مقایسه کن. فقط بیت خواسته‌شده باید تغییر کند."],
  },
};

const hexadecimal = value => "0x" + value.toString(16).toUpperCase().padStart(2, "0");
const decimal = value => String(Math.round(value * 100) / 100);
const valueText = (type, value) => type === "bit-mask" ? hexadecimal(value) : type === "responsive-grid" ? value + " px" : String(value);

function readingsTable(headers, rows, visibleColumns = headers.length) {
  return `<table class="programming-lab-table"><thead><tr>${headers.map((label, index) => `<th scope="col"${index >= visibleColumns ? " hidden" : ""}>${html(label)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(([head, ...data]) =>
      `<tr><th scope="row"><bdi dir="ltr">${head}</bdi></th>${data.map((value, index) => `<td${index + 1 >= visibleColumns ? " hidden" : ""}><bdi dir="ltr">${value}</bdi></td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

function fitFigure(state, states, copy, observedOnly = false) {
  const rows = state.predictions;
  const values = states.flatMap(({ predictions }) => predictions.flatMap(({ actual, predicted }) => [actual, predicted]));
  const xMin = rows[0].x, xMax = rows.at(-1).x;
  const yMin = Math.min(...values), yMax = Math.max(...values);
  const xPosition = x => 52 + 380 * (x - xMin) / (xMax - xMin);
  const yPosition = y => 186 - 145 * (y - yMin) / (yMax - yMin || 1);
  const residuals = observedOnly ? "" : rows.map(({ x, actual, predicted }) =>
    `<line class="programming-lab-residual" x1="${xPosition(x)}" x2="${xPosition(x)}" y1="${yPosition(actual)}" y2="${yPosition(predicted)}"/>`).join("");
  const points = rows.map(({ x, actual }) =>
    `<circle class="programming-lab-observation" cx="${xPosition(x)}" cy="${yPosition(actual)}" r="5"/>`).join("");
  const trend = observedOnly ? "" : `<path class="programming-lab-fit" pathLength="1" d="M52 ${yPosition(rows[0].predicted)} L432 ${yPosition(rows.at(-1).predicted)}"/>`;
  const plot = svg(observedOnly ? copy.actual : copy.fit, `
    <path d="M52 25V186H445" class="programming-lab-axis"/>
    <text class="programming-lab-scale" x="41" y="46" text-anchor="end">${yMax}</text>
    <text class="programming-lab-scale" x="41" y="187" text-anchor="end">${yMin}</text>
    <text class="programming-lab-scale" x="52" y="213" text-anchor="middle">${xMin}</text>
    <text class="programming-lab-scale" x="432" y="213" text-anchor="middle">${xMax}</text>
    ${residuals}${trend}${points}`);
  const pairs = observedOnly ? "" : `<li data-series="fit">${copy.predicted}</li><li data-series="edge">${copy.residual}</li>`;
  const key = `<ul class="programming-lab-legend"><li data-series="point">${copy.actual}</li>${pairs}</ul>`;
  const columns = observedOnly ? [copy.x, copy.actual] : [copy.x, copy.actual, copy.predicted, copy.residual];
  return plot + key + readingsTable(columns, rows.map(({ x, actual, predicted, residual }) =>
    observedOnly ? [x, actual] : [x, actual, predicted, residual]));
}

function queueFigure(ticks, scale, copy) {
  const bars = `<p class="programming-lab-caption">${html(copy.arrivalsChart)}</p>
    <div class="programming-lab-ticks" dir="ltr" aria-hidden="true">${ticks.map(({ tick, arriving }) =>
    `<div><div class="programming-lab-track"><span style="--programming-level:${arriving / scale}"></span></div><b>${tick}</b></div>`).join("")}</div>`;
  return bars + readingsTable([copy.tick, copy.arrivals, copy.served, copy.waiting],
    ticks.map(({ tick, arriving }) => [tick, arriving, "", ""]), 2);
}

function responsiveFigure(model, state, copy, codeOnly = false) {
  const code = ".grid { grid-template-columns: 1fr; }\n@media (min-width: " + model.breakpoint
    + "px) {\n  .grid { grid-template-columns: 1fr 1fr; }\n}";
  const rule = `<pre class="programming-lab-code" dir="ltr"><code>${html(code)}</code></pre>`;
  if (codeOnly) return rule;
  const cards = model.cards.map(title => `<li dir="auto">${html(title)}</li>`).join("");
  return `<div class="programming-lab-preview" style="--programming-width:${state.value / model.widths.at(-1) * 100}%">
    <div><span>${copy.preview}</span><bdi dir="ltr">${state.value} px</bdi></div>
    <ul class="programming-lab-grid" style="--programming-columns:${state.reading}">${cards}</ul></div>
    ${rule}`;
}

function registerFigure(model, state, copy, registerOnly = false) {
  const row = (label, register, changed = 0) => {
    const bits = Array.from({ length: 8 }, (_, position) => {
      const bit = 7 - position, mask = 1 << bit;
      return `<td${changed & mask ? ' data-programming-changed' : ""}>${register & mask ? 1 : 0}${changed & mask ? '<span aria-hidden="true">•</span>' : ""}</td>`;
    }).join("");
    return `<tr><th scope="row" dir="auto">${label}</th>${bits}</tr>`;
  };
  const changed = Array.from({ length: 8 }, (_, bit) => bit).filter(bit => state.changed & (1 << bit));
  const operator = { set: "|", clear: "& ~", toggle: "^" }[model.operation];
  const equation = hexadecimal(model.register) + " " + operator + " " + (registerOnly ? "?" :
    hexadecimal(state.value) + " → " + hexadecimal(state.reading));
  return `<div class="programming-lab-register"><div><span>${copy.operation[model.operation]}</span>
    <bdi dir="ltr">${equation}</bdi></div>
    <table class="programming-lab-table programming-lab-bits" dir="ltr"><thead><tr><th scope="col"></th>
      ${Array.from({ length: 8 }, (_, index) => `<th scope="col">${7 - index}</th>`).join("")}</tr></thead>
      <tbody>${row(copy.before, model.register)}${registerOnly ? "" : row(copy.after, state.reading, state.changed)}</tbody></table>
    ${registerOnly ? "" : `<div><span>${copy.changed}</span><bdi dir="ltr">${changed.length ? changed.join(", ") : "–"}</bdi></div>`}</div>`;
}

function mountProgrammingLab({ states, queue, mode, answers, question, retry, labels: copy }) {
  const get = id => document.getElementById(id);
  const preview = get("programming-lab-stage");
  const feedback = get("programming-lab-feedback");
  const reading = get("programming-lab-reading");
  const result = get("scene-result");
  const check = get("programming-lab-check");
  const buttons = states.map((_, index) => get("programming-lab-choice-" + index));
  const saved = window.any?.initialState;
  const valid = value => Number.isInteger(value) && value >= 0 && value < states.length;
  let selected = saved?.v === 1 && valid(saved.selected) ? saved.selected : -1;
  let checked = saved?.v === 1 && valid(saved.checked) ? saved.checked : -1;
  const barMarks = queue && [...preview.querySelectorAll(".programming-lab-track span")];
  const queueRows = queue && [...preview.querySelectorAll("tr")];
  const caption = queue && preview.querySelector(".programming-lab-caption");
  result.setAttribute("data-motion-managed", "");

  function disclose(element, open) {
    element.toggleAttribute("data-open", open);
    element.toggleAttribute("inert", !open);
  }

  function renderQueue(visible) {
    const ticks = queue.ticks[visible];
    caption.textContent = ticks ? copy.waitingChart : copy.arrivalsChart;
    preview.toggleAttribute("data-queue-backlog", Boolean(ticks));
    for (const [index, original] of queue.ticks[0].entries()) {
      const current = ticks?.[index];
      barMarks[index].style.setProperty("--programming-level", (current?.waiting ?? original.arriving) / queue.scale);
      queueRows[index + 1].cells[2].firstElementChild.textContent = current?.served ?? "";
      queueRows[index + 1].cells[3].firstElementChild.textContent = current?.waiting ?? "";
    }
    for (const row of queueRows) for (const index of [2, 3]) row.cells[index].hidden = !ticks;
  }

  function show() {
    const visible = mode === "guided" ? selected : checked;
    if (preview.dataset.position !== String(visible)) {
      const update = () => {
        if (queue) renderQueue(visible);
        else preview.replaceChildren(get("programming-lab-template-" + visible).content.cloneNode(true));
      };
      if (preview.dataset.position !== undefined && window.any?.updateTable) window.any.updateTable(preview, update);
      else update();
      preview.dataset.position = visible;
      reading.textContent = states[visible]?.reading ?? "–";
      disclose(reading.closest("[data-practice-disclosure]"), visible >= 0);
    }
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(selected === index)));
    check.setAttribute("aria-disabled", String(selected === -1 || selected === checked));
    const judged = selected >= 0 && selected === checked;
    feedback.dataset.verdict = judged ? states[checked].correct ? "correct" : "incorrect" : "untried";
    if (judged) feedback.textContent = states[checked].correct ? copy.right : retry;
    disclose(feedback.closest("[data-practice-disclosure]"), judged);
  }

  const save = () => window.any?.saveState({ v: 1, selected, checked });
  buttons.forEach((button, index) => button.addEventListener("click", () => {
    selected = index;
    show();
    save();
  }));
  check.addEventListener("click", () => {
    if (selected === -1 || checked === selected) return;
    if (mode === "guided" || checked >= 0) window.any?.markHelp("hint");
    checked = selected;
    window.any?.check({ question, answer: states[checked].choice, expected: answers, hint: retry });
    show();
    save();
  });
  show();
}

const style = `
  .programming-lab-question{margin:0 0 var(--space-3);font-weight:var(--weight-control);color:var(--interaction-ink)}
  .programming-lab-caption{margin:0;color:var(--interaction-muted);font-size:var(--interaction-label-size)}
  .programming-lab-table{inline-size:100%;border-collapse:collapse;font-size:var(--interaction-label-size);color:var(--interaction-ink)}
  .programming-lab-table :is(th,td){text-align:center;padding:var(--space-2) var(--space-1);border-block-end:1px solid var(--interaction-outline)}
  .programming-lab-table thead th{color:var(--interaction-muted);font-weight:var(--weight-control)}
  .programming-lab-bits{table-layout:fixed}
  .programming-lab-bits tbody th{inline-size:3.3rem;font-weight:var(--weight-control)}
  .programming-lab-bits td[data-programming-changed]{background:var(--interaction-selection);font-weight:var(--weight-control)}
  .programming-lab-bits td span{margin-inline-start:.1em;color:var(--interaction-accent)}
  .programming-lab-register>div,.programming-lab-preview>div{display:flex;justify-content:space-between;gap:var(--space-2);font-size:var(--interaction-label-size)}
  .programming-lab-register>div:last-child{padding-block-start:var(--space-2)}
  .programming-lab-axis{fill:none;stroke:var(--interaction-outline);stroke-width:1.5}
  .programming-lab-scale{fill:var(--interaction-muted);font-size:13px}
  .programming-lab-fit{fill:none;stroke:var(--canvas-blue);stroke-width:3}
  .programming-lab-residual{stroke:var(--canvas-copper);stroke-width:3;stroke-dasharray:3 3}
  .programming-lab-observation{fill:var(--canvas-teal);stroke:var(--interaction-surface);stroke-width:2}
  .programming-lab-legend{display:flex;flex-wrap:wrap;justify-content:center;gap:var(--space-3);margin:0;padding:0;list-style:none;color:var(--interaction-muted);font-size:var(--interaction-label-size)}
  .programming-lab-legend li::before{content:"";display:inline-block;inline-size:.8rem;margin-inline-end:.28rem;vertical-align:middle;border-block-start:3px solid var(--canvas-blue)}
  .programming-lab-legend li[data-series="point"]::before{inline-size:.44rem;block-size:.44rem;border:0;border-radius:50%;background:var(--canvas-teal)}
  .programming-lab-legend li[data-series="edge"]::before{border-color:var(--canvas-copper);border-style:dashed}
  .programming-lab-ticks{display:grid;grid-auto-columns:minmax(0,1fr);grid-auto-flow:column;gap:var(--space-2);text-align:center;margin-block:var(--space-2)}
  .programming-lab-ticks b{font-size:var(--interaction-label-size);color:var(--interaction-muted)}
  .programming-lab-track{display:flex;align-items:end;block-size:5rem;background:var(--interaction-field);border-radius:var(--interaction-radius);overflow:hidden}
  .programming-lab-track span{inline-size:100%;block-size:100%;background:var(--canvas-blue);transform-origin:center bottom;
    transform:scaleY(var(--programming-level));transition:transform var(--disclosure-duration) var(--ease-out),background-color var(--press-duration) ease}
  [data-queue-backlog] .programming-lab-track span{background:var(--canvas-teal)}
  .programming-lab-preview{inline-size:clamp(min(100%,9rem),var(--programming-width),100%);margin-inline:auto;
    background:var(--interaction-field);border:1px solid var(--interaction-outline);border-radius:var(--interaction-radius);padding:var(--space-2)}
  .programming-lab-grid{display:grid;grid-template-columns:repeat(var(--programming-columns),minmax(0,1fr));gap:var(--space-2);
    padding:0;margin:var(--space-2) 0 0;list-style:none}
  .programming-lab-grid li{padding:var(--space-2);border-radius:var(--interaction-radius);background:var(--interaction-selection);
    color:var(--interaction-ink);font-size:var(--interaction-label-size);overflow-wrap:anywhere}
  pre.programming-lab-code{margin:var(--space-2) 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:var(--interaction-label-size)}
  .programming-lab-choice-group{display:flex;flex-wrap:wrap;gap:var(--space-2)}
  .programming-lab-choice-group button{min-block-size:var(--interaction-control-size);min-inline-size:var(--interaction-control-size)}
  .recipe[data-scene-kind="programming-lab"] > [data-any-result] {display:block;min-block-size:0;
    margin-block-start:calc(-1 * var(--scene-gap));padding:0;border:0;background:transparent}
  .programming-lab-reading{display:flex;align-items:baseline;gap:var(--space-2);flex-wrap:wrap;margin-block-start:var(--space-2);
    font-size:var(--interaction-label-size);color:var(--interaction-muted)}
  .programming-lab-reading bdi{font-weight:var(--weight-control);color:var(--interaction-ink)}
  .programming-lab-verdict{display:block;margin-block-start:var(--space-2);padding:var(--space-2) var(--space-3);
    border-radius:var(--interaction-radius);font-size:var(--interaction-label-size);background:var(--interaction-surface)}
  .programming-lab-verdict[data-verdict=correct]{background:var(--success-fill);color:var(--success-ink)}
  .programming-lab-verdict[data-verdict=incorrect]{background:var(--notice-fill);color:var(--notice-ink)}
  #programming-lab-stage{display:grid;gap:var(--space-2);min-inline-size:0}
  .programming-lab-choice-group {margin-block:var(--space-2);gap:var(--space-2)}
  .programming-lab-choice-group button {flex:1 0 auto;font-variant-numeric:tabular-nums}
  @media(prefers-reduced-motion:no-preference){
    html:not([data-practice-motion=reduced]) .programming-lab-fit{animation:programming-line-in .36s var(--ease-out)}
    html:not([data-practice-motion=reduced]) .programming-lab-grid li{animation:programming-lab-show .22s var(--ease-out) backwards}
    html:not([data-practice-motion=reduced]) .programming-lab-grid li:nth-child(2){animation-delay:45ms}
    html:not([data-practice-motion=reduced]) .programming-lab-grid li:nth-child(n+3){animation-delay:90ms}
    html:not([data-practice-motion=reduced]) .programming-lab-track span{transition-duration:.36s,.16s}
    .programming-lab-ticks>div:nth-child(2) span{transition-delay:28ms}
    .programming-lab-ticks>div:nth-child(3) span{transition-delay:56ms}
    .programming-lab-ticks>div:nth-child(n+4) span{transition-delay:84ms}
  }
  @keyframes programming-line-in{from{stroke-dasharray:1;stroke-dashoffset:1}to{stroke-dasharray:1;stroke-dashoffset:0}}
  @keyframes programming-lab-show{from{opacity:.52;translate:0 5px}to{opacity:1;translate:0}}
  @media(prefers-reduced-motion:reduce){.programming-lab-preview,.programming-lab-fit{animation:none}}
  html[data-practice-motion=reduced] :is(.programming-lab-preview,.programming-lab-fit){animation:none}
`;

export function programmingLab(recipe) {
  const { model, lang, prompt: question, mode } = recipe;
  const result = deriveProgrammingLab(model);
  const copy = labels[lang];
  const [choiceLabel, readingLabel, retry] = copy[model.type];
  const baseId = "programming-lab-";
  const states = result.states.map(({ value, reading, correct }) => ({
    choice: valueText(model.type, value), reading: model.type === "bit-mask" ? hexadecimal(reading) : decimal(reading), correct,
  }));
  const queue = result.type === "service-queue" ? { ticks: result.states.map(state => state.ticks),
    scale: Math.max(1, ...result.states.flatMap(state => state.ticks.flatMap(row => [row.arriving, row.waiting]))) } : undefined;
  const render = result.type === "linear-fit" ? (state, initial) => fitFigure(state, result.states, copy, initial) :
    result.type === "responsive-grid" ? (state, initial) => responsiveFigure(model, state, copy, initial) :
      (state, initial) => registerFigure(model, state, copy, initial);
  const correct = states.findIndex(state => state.correct);
  const wrong = states.findIndex(state => !state.correct && state.reading !== states[correct].reading);
  const answer = (index, previous) => ({ action: "click", control: baseId + "choice-" + index, verify: [
    { target: baseId + "choice-" + index, attribute: "aria-pressed", expected: "true" },
    { target: baseId + "stage", attribute: "data-position", expected: String(mode === "guided" ? index : previous) },
  ] });
  const confirm = (index, verdict) => ({ action: "click", control: baseId + "check", verify: [
    { target: baseId + "feedback", attribute: "data-verdict", expected: verdict },
    { target: baseId + "stage", attribute: "data-position", expected: String(index) },
    { target: baseId + "reading", expected: states[index].reading },
  ] });
  return {
    figure: `<figcaption class="programming-lab-question" dir="auto">${html(question)}</figcaption>
      <div id="${baseId}stage" data-any-object>${queue ? queueFigure(queue.ticks[0], queue.scale, copy) : ""}</div>
      ${queue ? "" : `<template id="${baseId}template--1">${render(result.states[0], true)}</template>
      ${result.states.map((state, index) => `<template id="${baseId}template-${index}">${render(state, false)}</template>`).join("")}`}`,
    controls: `<div class="programming-lab-choice-group" role="group" aria-label="${html(choiceLabel + " · " + copy[mode])}">
      ${states.map(({ choice }, index) => `<button id="${baseId}choice-${index}" type="button" aria-pressed="false" dir="ltr">${choice}</button>`).join("")}</div>
      <button id="${baseId}check" class="scene-action" type="button" data-any-primary data-practice-check data-scene-local-check>
        ${actionIcon("check")}<span>${html(copy.check)}</span></button>`,
    result: `<div data-practice-disclosure inert><div><div class="programming-lab-reading"><span>${html(readingLabel)}</span>
      <bdi id="${baseId}reading" dir="ltr"></bdi></div></div></div>
      <div data-practice-disclosure inert><div><strong class="programming-lab-verdict" id="${baseId}feedback"></strong></div></div>`,
    mount: mountProgrammingLab, data: { states, queue, mode, question, retry, labels: copy, answers: states.filter(state => state.correct).map(state => state.choice) },
    style, steps: [answer(wrong, -1), confirm(wrong, "incorrect"), answer(correct, wrong), confirm(correct, "correct")],
  };
}
