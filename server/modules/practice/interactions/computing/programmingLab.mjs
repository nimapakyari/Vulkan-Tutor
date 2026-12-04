import { deriveProgrammingLab } from "../../../../../shared/contracts/programmingLab.ts";
import { actionIcon, html, svg } from "../../recipeVisuals.mjs";

const labels = {
  en: {
    check: "Check choice", predict: "Choose an option to make a prediction.",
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
    check: "بررسی انتخاب", predict: "برای ثبت پیش‌بینی یک گزینه را انتخاب کن.",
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

function readingsTable(headers, rows) {
  return `<table class="programming-lab-table"><thead><tr>${headers.map(label => `<th scope="col">${html(label)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(([head, ...data]) =>
      `<tr><th scope="row"><bdi dir="ltr">${head}</bdi></th>${data.map(value => `<td><bdi dir="ltr">${value}</bdi></td>`).join("")}</tr>`).join("")}</tbody></table>`;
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
  const trend = observedOnly ? "" : `<path class="programming-lab-fit" d="M52 ${yPosition(rows[0].predicted)} L432 ${yPosition(rows.at(-1).predicted)}"/>`;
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

function queueFigure(state, states, copy, arrivalsOnly = false) {
  const measure = arrivalsOnly ? "arriving" : "waiting";
  const scale = Math.max(...states.flatMap(({ ticks }) => ticks.map(row => row[measure])), 1);
  const bars = `<p class="programming-lab-caption">${arrivalsOnly ? copy.arrivalsChart : copy.waitingChart}</p>
    <div class="programming-lab-ticks" dir="ltr" aria-hidden="true">${state.ticks.map(row =>
    `<div><div class="programming-lab-track"><span style="--programming-level:${100 * row[measure] / scale}%"></span></div><b>${row.tick}</b></div>`).join("")}</div>`;
  const columns = arrivalsOnly ? [copy.tick, copy.arrivals] : [copy.tick, copy.arrivals, copy.served, copy.waiting];
  return bars + readingsTable(columns, state.ticks.map(({ tick, arriving, served, waiting }) =>
    arrivalsOnly ? [tick, arriving] : [tick, arriving, served, waiting]));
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

function mountProgrammingLab({ states, mode, answers, question, retry, labels: copy }) {
  const get = id => document.getElementById(id);
  const preview = get("programming-lab-stage");
  const feedback = get("programming-lab-feedback");
  const check = get("programming-lab-check");
  const buttons = states.map((_, index) => get("programming-lab-choice-" + index));
  const saved = window.any?.initialState;
  const valid = value => Number.isInteger(value) && value >= 0 && value < states.length;
  let selected = saved?.v === 1 && valid(saved.selected) ? saved.selected : -1;
  let checked = saved?.v === 1 && valid(saved.checked) ? saved.checked : -1;

  function show() {
    const visible = mode === "guided" ? selected : checked;
    if (preview.dataset.position !== String(visible)) {
      preview.replaceChildren(get("programming-lab-template-" + visible).content.cloneNode(true));
      preview.dataset.position = visible;
      get("programming-lab-reading").textContent = states[visible]?.reading ?? "–";
    }
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(selected === index)));
    check.setAttribute("aria-disabled", String(selected === -1 || selected === checked));
    const judged = selected >= 0 && selected === checked;
    feedback.dataset.verdict = judged ? states[checked].correct ? "correct" : "incorrect" : "untried";
    feedback.textContent = judged ? states[checked].correct ? copy.right : retry : selected === -1 ? copy.predict : "";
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
  .programming-lab-track span{inline-size:100%;block-size:var(--programming-level);background:var(--canvas-blue)}
  .programming-lab-preview{inline-size:clamp(min(100%,9rem),var(--programming-width),100%);margin-inline:auto;
    background:var(--interaction-field);border:1px solid var(--interaction-outline);border-radius:var(--interaction-radius);padding:var(--space-2)}
  .programming-lab-grid{display:grid;grid-template-columns:repeat(var(--programming-columns),minmax(0,1fr));gap:var(--space-2);
    padding:0;margin:var(--space-2) 0 0;list-style:none}
  .programming-lab-grid li{padding:var(--space-2);border-radius:var(--interaction-radius);background:var(--interaction-selection);
    color:var(--interaction-ink);font-size:var(--interaction-label-size);overflow-wrap:anywhere}
  pre.programming-lab-code{margin:var(--space-2) 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:var(--interaction-label-size)}
  .programming-lab-choice-group{display:flex;flex-wrap:wrap;gap:var(--space-2)}
  .programming-lab-choice-group button{min-block-size:var(--interaction-control-size);min-inline-size:var(--interaction-control-size)}
  .programming-lab-result{display:flex;align-items:baseline;gap:var(--space-2);flex-wrap:wrap}
  .programming-lab-result>[data-verdict=correct]{color:var(--success-ink)}
  .programming-lab-result>[data-verdict=incorrect]{color:var(--notice-ink)}
  .programming-lab-preview,.programming-lab-track span,.programming-lab-fit{animation:programming-lab-show var(--disclosure-duration) var(--ease-out)}
  @keyframes programming-lab-show{from{opacity:.52}to{opacity:1}}
  @media(prefers-reduced-motion:reduce){.programming-lab-preview,.programming-lab-track span,.programming-lab-fit{animation:none}}
  html[data-practice-motion=reduced] :is(.programming-lab-preview,.programming-lab-track span,.programming-lab-fit){animation:none}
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
  const render = result.type === "linear-fit" ? (state, initial) => fitFigure(state, result.states, copy, initial) :
    result.type === "service-queue" ? (state, initial) => queueFigure(state, result.states, copy, initial) :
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
      <div id="${baseId}stage" data-any-object></div>
      <template id="${baseId}template--1">${render(result.states[0], true)}</template>
      ${result.states.map((state, index) => `<template id="${baseId}template-${index}">${render(state, false)}</template>`).join("")}`,
    controls: `<div class="programming-lab-choice-group" role="group" aria-label="${html(choiceLabel + " · " + copy[mode])}">
      ${states.map(({ choice }, index) => `<button id="${baseId}choice-${index}" type="button" aria-pressed="false" dir="ltr">${choice}</button>`).join("")}</div>
      <button id="${baseId}check" class="scene-action" type="button" data-any-primary data-practice-check data-scene-local-check>
        ${actionIcon("check")}<span>${html(copy.check)}</span></button>`,
    result: `<div class="programming-lab-result"><span>${html(readingLabel)}</span><bdi id="${baseId}reading" dir="ltr"></bdi>
      <strong id="${baseId}feedback"></strong></div>`,
    mount: mountProgrammingLab, data: { states, mode, question, retry, labels: copy, answers: states.filter(state => state.correct).map(state => state.choice) },
    style, steps: [answer(wrong, -1), confirm(wrong, "incorrect"), answer(correct, wrong), confirm(correct, "correct")],
  };
}
