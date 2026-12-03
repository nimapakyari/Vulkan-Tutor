import { html } from "../../recipeVisuals.mjs";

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
    const current = traces[selected][position - 1];
    const target = targets[selected];
    choices.forEach((button, index) => button.setAttribute("aria-pressed", String(index === selected)));
    elements.forEach((cell, index) => {
      if (!current) cell.dataset.state = "candidate";
      else cell.dataset.state = index === current.middle ? (current.test === "match" ? "match" : "middle") :
        index < current.low || index > current.high ? "discarded" : "candidate";
    });
    back.disabled = position === 0;
    next.disabled = position >= traces[selected].length;
    get("search-target-current").textContent = target;
    status.dataset.stage = current?.test ?? "ready";
    const order = current?.test === "right" ? "<" : current?.test === "left" ? ">" : "=";
    status.textContent = !current ? labels.ready : current.test === "missing" ? labels.missing :
      current.value + " " + order + " " + target + " · " + labels[current.test] + (current.test === "match" ? " " + current.middle : "");
    get("search-count").textContent = Math.min(position, traces[selected].filter(({ middle }) => middle !== undefined).length);
  }
  choices.forEach((button, index) => button.addEventListener("click", () => { selected = index; position = 0; show(); }));
  back.addEventListener("click", () => { position--; show(); });
  next.addEventListener("click", () => { position++; show(); });
  show();
}

export function binarySearch({ lang, prompt, values, targets }) {
  const labels = { target: "Target", count: "Comparisons", back: "Previous step", next: "Next comparison",
      ready: "Predict which index is checked first.", left: "Keep the left half", right: "Keep the right half", match: "Found at index", missing: "The search window is empty. The target is absent." };
  const traces = targets.map((target) => traceBinarySearch(values, target));
  return {
    figure: `<p class="computing-prompt">${html(prompt)}</p><ol id="search-array" class="search-array" data-any-object dir="ltr"
      aria-label="Sorted array">${values.map((value, index) =>
      `<li><small>${index}</small><b>${value}</b></li>`).join("")}</ol>`,
    controls: `<div class="computing-group" role="group" aria-label="${labels.target}">${targets.map((target, index) =>
      `<button type="button" id="search-target-${index}" aria-pressed="false">${target}</button>`).join("")}</div>
      <div class="computing-group"><button type="button" id="search-back">${labels.back}</button>
      <button type="button" id="search-forward" data-any-primary>${labels.next}</button></div>`,
    result: `<span class="computing-status"><bdi>${labels.target} <b id="search-target-current"></b> · ${labels.count} <b id="search-count"></b></bdi>
      <span id="search-decision" dir="auto"></span></span>`,
    mount: mountBinary, data: { targets, traces, labels }, style: computingStyle,
    steps: [click("search-forward", "search-decision", traces[0][0].test, "data-stage"),
      click("search-target-1", "search-target-current", String(targets[1])),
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
    get("classifier-precision").textContent = tp + fp ? Math.round(100 * tp / (tp + fp)) + "%" : undefinedMetric;
    get("classifier-recall").textContent = Math.round(100 * tp / (tp + fn)) + "%";
    for (const [key, count] of Object.entries({ tp, fp, fn, tn })) get("classifier-" + key).textContent = count;
  }
  slider.addEventListener("input", render);
  render();
}

export function classifier({ lang, prompt, positiveLabel, samples }) {
  const labels = { cutoff: "Threshold", likely: "Positive", negative: "Negative", precision: "Precision", recall: "Recall",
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
        <td><bdi>${score}%</bdi></td><td>${actual ? labels.likely : labels.negative}</td><td class="classifier-prediction"></td></tr>`).join("")}</tbody></table>`,
    controls: `<label class="classifier-slider">${labels.cutoff}<input id="classifier-threshold" type="range" min="0" max="100" step="1" value="50" dir="ltr">
      <strong id="classifier-value" dir="ltr">50%</strong></label>`,
    result: `<span class="classifier-results"><span>${labels.summary}<b id="classifier-positives"></b></span>
      <span>${labels.precision}<b id="classifier-precision"></b></span><span>${labels.recall}<b id="classifier-recall"></b></span></span>
      <span class="classifier-counts">${Object.entries(labels.counts).map(([id, label]) => `<span>${label} <b id="classifier-${id}"></b></span>`).join("")}</span>`,
    mount: mountClassifier, data: { samples, yes: labels.likely, no: labels.negative, undefinedMetric: labels.none }, style: computingStyle,
    steps: [test("End", ({ score }) => score >= 100), test("Home", () => true)],
  };
}

const computingStyle = `
  .recipe .computing-prompt { margin:0 0 .45rem; font-weight:740 }
  .recipe .search-array { display:flex; flex-wrap:wrap; justify-content:center; gap:.36rem; list-style:none; padding:0; margin:.6rem 0; }
  .recipe .search-array li { display:grid; gap:.15rem; min-inline-size:2.2rem; text-align:center; color:var(--muted); font-variant-numeric:tabular-nums; }
  .recipe .search-array small { font-size:.73rem; min-block-size:1.1rem; }
  .recipe .search-array b { border:1px solid #bac8db; border-radius:8px; color:var(--ink); background:#f9fafc; padding:.34rem .28rem; transition:background 160ms,color 160ms; }
  .recipe .search-array [data-state=middle] b { background:#e0eafd; border-color:#8faadb; color:#213e73; }
  .recipe .search-array [data-state=match] b { background:#d9f0e4; border-color:#81aaa0; color:#185a52; }
  .recipe .search-array [data-state=discarded] b { background:#eaeaf0; border-color:#e0e1e6; color:#617089; }
  .recipe .computing-group,.recipe .computing-status { display:flex; flex-wrap:wrap; align-items:center; gap:.36rem; }
  .recipe .computing-status { justify-content:space-between; }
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
