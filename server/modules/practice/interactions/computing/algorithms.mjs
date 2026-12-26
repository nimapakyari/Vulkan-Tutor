import { actionButton, html } from "../../recipeVisuals.mjs";

const click = (control, target, expected, attribute) => ({ action: "click", control, verify: [{ target, expected, attribute }] });

export function traceBinarySearch(values, target) {
  const steps = [];
  let low = 0, high = values.length - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const value = values[middle];
    const test = value === target ? "match" : value < target ? "right" : "left";
    steps.push({ low, high, middle, value, test });
    if (test === "match") return steps;
    if (test === "right") low = middle + 1;
    else high = middle - 1;
  }
  return [...steps, { low, high, test: "missing" }];
}

function mountBinary({ targets, traces, labels }) {
  const get = (id) => document.getElementById(id);
  const elements = [...get("search-array").children];
  const choices = targets.map((_, index) => get("search-target-" + index));
  const next = get("search-forward"), back = get("search-back");
  const status = get("search-decision");
  let selected = 0, position = 0;
  function show() {
    const focused = document.activeElement;
    const current = traces[selected][position - 1];
    const target = targets[selected];
    const upcoming = traces[selected][position];
    choices.forEach((button, index) => button.setAttribute("aria-pressed", String(index === selected)));
    elements.forEach((cell, index) => {
      const available = upcoming?.middle !== undefined && index >= upcoming.low && index <= upcoming.high;
      cell.dataset.state = index === current?.middle ? (current.test === "match" ? "match" : "middle") :
        available ? "candidate" : "discarded";
      cell.querySelector("button").disabled = !available;
    });
    if (current?.middle !== undefined) {
      const row = get("search-array");
      const cell = elements[current.middle];
      if (cell.offsetLeft < row.scrollLeft || cell.offsetLeft + cell.offsetWidth > row.scrollLeft + row.clientWidth) {
        row.scrollLeft = cell.offsetLeft - (row.clientWidth - cell.offsetWidth) / 2;
      }
    } else if (!current) get("search-array").scrollLeft = 0;
    back.disabled = position === 0;
    next.disabled = position >= traces[selected].length;
    status.dataset.stage = current?.test ?? "ready";
    const order = current?.test === "right" ? "<" : current?.test === "left" ? ">" : "=";
    if (!current || current.test === "missing") status.textContent = current ? labels.missing : labels.ready;
    else {
      const relation = document.createElement("bdi");
      relation.dir = "ltr";
      relation.textContent = current.value + " " + order + " " + target;
      status.replaceChildren(relation, " · " + labels[current.test]);
      if (current.test === "match") {
        const index = document.createElement("bdi");
        index.dir = "ltr";
        index.textContent = current.middle;
        status.append(" ", index);
      }
    }
    get("search-count").textContent = Math.min(position, traces[selected].filter(({ middle }) => middle !== undefined).length);
    if (get("search-array").contains(focused) && focused.disabled) {
      const destination = upcoming?.middle !== undefined ? elements[upcoming.low].querySelector("button") : next.disabled ? back : next;
      destination.focus({ preventScroll: true });
    }
    if (focused === next && next.disabled) back.focus({ preventScroll: true });
    else if (focused === back && back.disabled) next.focus({ preventScroll: true });
  }
  elements.forEach((cell, index) => cell.querySelector("button").addEventListener("click", () => {
    const upcoming = traces[selected][position];
    if (index === upcoming.middle) { position++; show(); return; }
    status.textContent = index < upcoming.middle ? labels.higher : labels.lower;
  }));
  choices.forEach((button, index) => button.addEventListener("click", () => { selected = index; position = 0; show(); }));
  back.addEventListener("click", () => { position--; show(); });
  next.addEventListener("click", () => { position++; show(); });
  show();
}

export function binarySearch({ lang, prompt, values, targets }) {
  const persian = lang === "fa";
  const labels = persian
    ? { target: "هدف", count: "مقایسه‌ها", back: "گام قبل", next: "مقایسهٔ بعد", array: "آرایهٔ مرتب‌شده",
      higher: "کمی به راست برو.", lower: "کمی به چپ برو.", ready: "خانهٔ وسط را انتخاب کن. اگر دو تا بود، سمت چپ را بزن.", left: "نیمهٔ چپ را نگه دار", right: "نیمهٔ راست را نگه دار",
      match: "تطابق در اندیس", missing: "بازهٔ جست‌وجو خالی است. مقدار هدف پیدا نشد." }
    : { target: "Target", count: "Comparisons", back: "Previous step", next: "Next comparison", array: "Sorted array",
      higher: "Try closer to the right.", lower: "Try closer to the left.", ready: "Pick the middle cell. For an even count, take the left middle.", left: "Keep the left half", right: "Keep the right half",
      match: "Found at index", missing: "The search window is empty. The target is absent." };
  const navigation = actionButton("search-back", labels.back, "previous", { iconOnly: true }) +
    actionButton("search-forward", labels.next, "next", { primary: true });
  const traces = targets.map((target) => traceBinarySearch(values, target));
  return {
    figure: `<p class="computing-prompt">${html(prompt)}</p>
      <div class="computing-group" role="group" aria-label="${labels.target}">${labels.target} ${targets.map((target, index) =>
        `<button type="button" id="search-target-${index}" aria-pressed="false" dir="ltr">${target}</button>`).join("")}</div>
      <ol id="search-array" class="search-array" data-any-object dir="ltr" aria-label="${labels.array}">${values.map((value, index) =>
        `<li><small>${index}</small><button type="button" aria-label="${persian ? "اندیس" : "Index"} ${index} · ${value}">${value}</button></li>`).join("")}</ol>`,
    controls: `<div class="computing-group">${navigation}</div>
      <small>${labels.count} <bdi id="search-count" dir="ltr"></bdi></small>`,
    result: `<span id="search-decision"></span>`,
    mount: mountBinary, data: { targets, traces, labels }, style: computingStyle,
    steps: [click("search-forward", "search-decision", traces[0][0].test, "data-stage"),
      click("search-target-1", "search-target-1", "true", "aria-pressed"),
      click("search-forward", "search-decision", traces[1][0].test, "data-stage")],
  };
}

function mountClassifier({ samples, yes, no, undefinedMetric }) {
  const get = (id) => document.getElementById(id);
  const slider = get("classifier-threshold");
  const rows = [...get("classifier-samples").children];
  function render() {
    const threshold = Number(slider.value);
    let tp = 0, fp = 0, fn = 0, tn = 0;
    rows.forEach((row, index) => {
      const { score, actual } = samples[index];
      const positive = score >= threshold;
      const state = actual ? positive ? "tp" : "fn" : positive ? "fp" : "tn";
      row.dataset.state = state;
      row.querySelector(".classifier-prediction").textContent = positive ? yes : no;
      if (state === "tp") tp++;
      else if (state === "fp") fp++;
      else if (state === "fn") fn++;
      else tn++;
    });
    get("classifier-value").textContent = threshold + "%";
    get("classifier-positives").textContent = tp + fp;
    const precision = get("classifier-precision");
    precision.dir = tp + fp ? "ltr" : "auto";
    precision.textContent = tp + fp ? Math.round(100 * tp / (tp + fp)) + "%" : undefinedMetric;
    get("classifier-recall").textContent = Math.round(100 * tp / (tp + fn)) + "%";
    for (const [key, count] of Object.entries({ tp, fp, fn, tn })) get("classifier-" + key).textContent = count;
  }
  slider.addEventListener("input", render);
  render();
}

export function classifier({ lang, prompt, positiveLabel, samples }) {
  const labels = lang === "fa"
    ? { cutoff: "آستانه", likely: "مثبت", negative: "منفی", precision: "دقت مثبت", recall: "بازخوانی",
      actual: "واقعی", guess: "پیش‌بینی", name: "نمونه", score: "امتیاز", none: "تعریف‌نشده",
      counts: { tp: "مثبت درست", fp: "مثبت کاذب", fn: "منفی کاذب", tn: "منفی درست" }, summary: "پیش‌بینی‌های مثبت" }
    : { cutoff: "Threshold", likely: "Positive", negative: "Negative", precision: "Precision", recall: "Recall",
      actual: "Actual", guess: "Prediction", name: "Example", score: "Score", none: "Undefined",
      counts: { tp: "True positive", fp: "False positive", fn: "False negative", tn: "True negative" }, summary: "Predicted positives" };
  const fields = [labels.name, labels.score, labels.actual, labels.guess];
  const test = (key, condition) => ({ action: "key", control: "classifier-threshold", key, verify: [
    { target: "classifier-positives", expected: String(samples.filter(condition).length) },
  ] });
  return {
    figure: `<p class="computing-prompt">${html(prompt)}</p><p class="classifier-key"><b>${labels.likely}</b> = <bdi>${html(positiveLabel)}</bdi></p>
      <table class="classifier-table" data-any-object><thead><tr>${fields.map((label) => `<th scope="col">${label}</th>`).join("")}</tr></thead>
      <tbody id="classifier-samples">${samples.map(({ label, score, actual }) => `<tr><th scope="row" dir="auto">${html(label)}</th>
        <td><bdi dir="ltr">${score}%</bdi></td><td>${actual ? labels.likely : labels.negative}</td><td class="classifier-prediction"></td></tr>`).join("")}</tbody></table>`,
    controls: `<label class="classifier-slider">${labels.cutoff}<input id="classifier-threshold" type="range" min="0" max="100" step="1" value="50" dir="ltr">
      <strong id="classifier-value" dir="ltr">50%</strong></label>`,
    result: `<span class="classifier-results"><span>${labels.summary}<b id="classifier-positives" dir="ltr"></b></span>
      <span>${labels.precision}<b id="classifier-precision" dir="auto"></b></span><span>${labels.recall}<b id="classifier-recall" dir="ltr"></b></span></span>
      <span class="classifier-counts">${Object.entries(labels.counts).map(([id, label]) => `<span>${label} <b id="classifier-${id}" dir="ltr"></b></span>`).join("")}</span>`,
    mount: mountClassifier, data: { samples, yes: labels.likely, no: labels.negative, undefinedMetric: labels.none }, style: computingStyle,
    steps: [test("End", ({ score }) => score >= 100), test("Home", () => true)],
  };
}

const computingStyle = `
  .recipe .computing-prompt { margin:0 0 .45rem; font-weight:740 }
  .recipe #search-array { position:relative; display:flex; gap:.22rem; list-style:none; padding:.25rem; margin:.6rem 0; overflow-x:auto; scrollbar-width:thin; }
  .recipe #search-array li { display:grid; flex:1 0 2.15rem; gap:.15rem; text-align:center; font-variant-numeric:tabular-nums; }
  .recipe #search-array small { font-size:.78rem; color:var(--interaction-muted); }
  .recipe #search-array button { border:1px solid var(--interaction-outline); padding:.25rem .15rem; color:var(--ink);
    min-inline-size:0; background:var(--interaction-field); opacity:1; }
  .recipe #search-array [data-state=middle] button { background:var(--interaction-selection); color:var(--interaction-accent); box-shadow:inset 0 -3px currentColor; }
  .recipe #search-array [data-state=match] button { background:var(--success-fill); color:var(--success-ink); box-shadow:inset 0 -3px currentColor; }
  .recipe #search-array [data-state=discarded] button { color:var(--interaction-muted); background:transparent; border-color:transparent; text-decoration:line-through; }
  .recipe .computing-group { display:flex; align-items:center; flex-wrap:wrap; gap:.45rem; }
  @media(prefers-reduced-motion:no-preference) {
    html:not([data-practice-motion=reduced]) .recipe #search-array button {transition:background-color .18s ease,color .18s ease,box-shadow .18s ease}
  }
  .recipe[dir=rtl] :is(#search-back,#search-forward) .scene-action-icon { transform:scaleX(-1); }
  .recipe .classifier-key { margin:0 0 .38rem; color:var(--muted); font-size:.83rem; }
  .recipe .classifier-table { width:100%; border-collapse:separate; border-spacing:0; font-size:clamp(.72rem, 3vw, .87rem); }
  .recipe .classifier-table :is(td,th) { text-align:start; padding:.35rem .25rem; border-block-end:1px solid var(--soft-line); }
  .recipe .classifier-table .classifier-prediction { background:#e5edf8; color:#254975; }
  .recipe .classifier-table tr:is([data-state=fp],[data-state=fn]) .classifier-prediction { color:#7d4b32; background:#f8eadb; }
  .recipe .classifier-slider { flex:1; display:flex; align-items:center; gap:.6rem; font-weight:720; color:var(--ink); }
  .recipe .classifier-slider input { min-width:4rem; flex:1; }
  .recipe .classifier-slider strong { min-inline-size:3.1rem; text-align:end; }
  .recipe .classifier-results,.recipe .classifier-counts { display:flex; flex-wrap:wrap; gap:.25rem .8rem; }
  .recipe .classifier-results > span { display:grid; min-inline-size:min(6.5rem,100%); padding:.28rem .5rem; border-radius:8px; background:#e5ebf7; color:#294474; }
  .recipe .classifier-counts { margin-block-start:.45rem; font-size:.76rem; color:var(--muted); }
`;
