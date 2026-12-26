import { planJobs, smallestSuite } from "../../../../../shared/contracts/problemLabs.ts";
import { actionButton, html } from "../../recipeVisuals.mjs";
import { problemStyle } from "./problemStyle.mjs";

const click = (control, attribute = "aria-pressed", expected = "true") =>
  ({ action: "click", control, verify: [{ target: control, attribute, expected }] });
const fill = (control, value) => ({ action: "input", control, value: String(value),
  verify: [{ target: control, attribute: "value", expected: String(value) }] });
const check = correct => ({ action: "click", control: "lab-check",
  verify: [{ target: "lab-status", attribute: "data-verdict", expected: correct ? "correct" : "incorrect" }] });
const answer = (value) => [fill("lab-answer", String(value) === "0" ? 1 : 0), check(false), fill("lab-answer", value), check(true)];
const predict = label => `<label class="problem-answer">${html(label)}<input type="text" id="lab-answer" dir="auto" autocomplete="off" maxlength="60"></label>`;
const option = (i, label, marker = false) => `<button type="button" id="option-${i}" aria-pressed="false">${marker ? '<span aria-hidden="true"></span>' : ""}${html(String(label))}</button>`;

// Serialized into the existing sandbox. Only primitive input values can be restored.
function setup({ recipe, labels }) {
  const get = id => document.getElementById(id);
  const fields = [...get("lab-body").querySelectorAll("input,select")];
  const options = [...get("lab-body").querySelectorAll("[aria-pressed]")];
  const result = get("lab-status");
  const set = (button, selected) => button.setAttribute("aria-pressed", String(selected));
  const selected = () => options.flatMap((b, i) => b.getAttribute("aria-pressed") === "true" ? [i] : []);
  const read = () => ({ values: fields.map(f => f.value), chosen: selected() });
  const initial = read();
  const restore = state => {
    fields.forEach((f, i) => {
      const value = state?.values?.[i];
      if (typeof value !== "string" || value.length > 60) return;
      if (f.tagName === "SELECT" && ![...f.options].some(o => o.value === value)) return;
      f.value = value;
    });
    options.forEach((b, i) => set(b, Array.isArray(state?.chosen) && state.chosen.includes(i)));
  };
  restore(window.any?.initialState);
  const connect = (draw, evaluate, toggle) => {
    function refresh(save = true) {
      result.textContent = "";
      delete result.dataset.verdict;
      delete result.parentElement.dataset.tone;
      draw();
      if (save) window.any?.saveState(read());
    }
    fields.forEach(field => field.addEventListener("input", () => refresh()));
    options.forEach((button, i) => button.addEventListener("click", () => {
      if (toggle) toggle(i);
      else options.forEach((b, j) => set(b, i === j));
      refresh();
    }));
    get("lab-reset").onclick = () => { restore(initial); refresh(); };
    get("lab-check").onclick = () => {
      const { correct, actual, expected, hint } = evaluate();
      result.dataset.verdict = correct ? "correct" : "incorrect";
      result.parentElement.dataset.tone = correct ? "success" : "hint";
      result.textContent = correct ? labels.correct + " " + recipe.why : hint;
      window.any?.answer({ question: recipe.prompt, answer: String(actual || "—"), expected: String(expected), correct });
    };
    refresh(false);
    return refresh;
  };
  return { get, fields, options, selected, set, connect };
}
function build(recipe, body, mount, steps, data = {}) {
  const fa = recipe.lang === "fa";
  const labels = { correct: fa ? "درست است." : "Correct." };
  return {
    figure: `<figcaption>${html(recipe.prompt)}</figcaption><div data-any-object id="lab-body">${body}</div>`,
    controls: `<button type="button" class="scene-action" id="lab-check" data-any-primary data-practice-check data-scene-local-check>${fa ? "بررسی پاسخ" : "Check answer"}</button>` +
      actionButton("lab-reset", fa ? "شروع دوباره" : "Start over", "reset", { iconOnly: true }),
    result: '<span id="lab-status"></span>', style: problemStyle, data: { recipe, labels, fa, ...data },
    mount, helper: setup, steps,
  };
}

function mountStack(data, setup) {
  const { get, fields, connect } = setup(data);
  const { recipe: { frames, predict }, fa } = data;
  const [step, input] = fields;
  const last = frames.length - 1;
  const expected = frames[last].values[predict];
  let shown = -1;
  connect(() => {
    const index = Number(step.value);
    if (shown === index) return;
    shown = index;
    const frame = frames[index];
    get("lab-index").textContent = (index + 1) + " / " + frames.length;
    get("lab-note").textContent = frame.note;
    get("lab-lines").querySelectorAll("code").forEach((line, i) => line.setAttribute("aria-current", String(frame.line === i)));
    const stack = get("lab-stack");
    while (stack.children.length > frame.stack.length) stack.lastElementChild.remove();
    frame.stack.forEach((name, i) => {
      if (stack.children[i]?.textContent === name) return;
      const li = document.createElement("li");
      li.textContent = name;
      if (stack.children[i]) stack.children[i].replaceWith(li);
      else stack.append(li);
    });
    frame.values.forEach((value, i) => {
      get("field-" + i).textContent = index === last && i === predict ? "?" : value;
    });
  }, () => ({ actual: input.value.trim(), expected, correct: input.value.trim() === expected,
    hint: fa ? "آخرین تغییر این مقدار را از روی سطر فعال دنبال کن." : "Follow the last write to this field on the highlighted line." }));
}
export function stackLab(r) {
  const fa = r.lang === "fa";
  const last = r.frames.length - 1;
  const body = `<div id="lab-lines" dir="ltr">${r.lines.map(line => `<code>${html(line)}</code>`).join("")}</div>
    <label class="problem-row">${fa ? "گام" : "Step"}<input type="range" min="0" max="${last}" value="0" id="lab-step" dir="ltr"><bdi id="lab-index"></bdi></label>
    <p id="lab-note" dir="auto"></p><ol id="lab-stack" dir="ltr" aria-label="${fa ? "پشتهٔ فراخوانی" : "Call stack"}"></ol>
    <dl class="problem-fields">${r.fields.map((name, i) => `<div><dt>${html(name)}</dt><dd dir="auto" id="field-${i}"></dd></div>`).join("")}</dl>
    ${predict((fa ? "مقدار پایانی " : "Final value of ") + r.fields[r.predict])}`;
  return build(r, body, mountStack, [fill("lab-step", last), ...answer(r.frames[last].values[r.predict])]);
}

function mountSchedule(data, setup) {
  const { fields, get, connect } = setup(data);
  const { recipe: { jobs, deadline }, solution, fa } = data;
  const start = i => Number(fields[i].value);
  const end = i => start(i) + jobs[i].duration;
  function conflict(i) {
    return jobs.findIndex((other, j) => jobs[i].after.includes(j) && end(j) > start(i) ||
      i !== j && jobs[i].lane === other.lane && start(i) < end(j) && end(i) > start(j));
  }
  connect(() => {
    fields.forEach((field, i) => {
      get("bar-" + i).style.left = start(i) / deadline * 100 + "%";
      get("time-" + i).textContent = start(i) + " → " + end(i);
      get("bar-" + i).toggleAttribute("data-blocked", conflict(i) >= 0);
    });
  }, () => {
    const i = jobs.findIndex((_, i) => conflict(i) >= 0);
    const pair = i < 0 ? "" : jobs[i].name + " / " + jobs[conflict(i)].name;
    const actual = fields.map(f => f.value).join(", ");
    return { correct: i < 0, actual, expected: i < 0 ? actual : solution.join(", "),
      hint: pair + (fa ? " — ترتیب و هم‌پوشانی را بررسی کن." : " — check ordering and overlapping work.") };
  });
}
export function scheduleLab(r) {
  const fa = r.lang === "fa";
  const solution = planJobs(r.jobs, r.deadline);
  const body = `<small>${fa ? "هر مسیر در هر لحظه یک کار انجام می‌دهد. مهلت" : "One job per lane at a time. Deadline"} ${r.deadline}</small>` +
    r.jobs.map(({ name, duration, lane, after }, i) => `<label class="job">
      <span class="problem-row"><bdi>${html(lane)} · ${html(name)}</bdi><bdi id="time-${i}" dir="ltr"></bdi></span>
      ${after.length ? `<small>${fa ? "پس از" : "After"} ${after.map(j => html(r.jobs[j].name)).join(", ")}</small>` : ""}
      <span class="problem-track" dir="ltr"><i id="bar-${i}" style="width:${duration / r.deadline * 100}%"></i></span>
      <input type="range" dir="ltr" min="0" max="${r.deadline - duration}" id="job-${i}" value="0" aria-label="${fa ? "شروع" : "Start"} ${html(name)}" ${duration === r.deadline ? "disabled" : ""}>
    </label>`).join("");
  return build(r, body, mountSchedule, [check(false), ...solution.flatMap((v, i) => v ? [fill("job-" + i, v)] : []), check(true)], { solution });
}

function mountCompare(data, setup) {
  const { fields, get, selected, connect } = setup(data);
  const { recipe: { runs, target, inputs, budget, metrics }, best, fa } = data;
  const max = metrics.map((_, j) => Math.max(1, ...runs.flatMap(run => run.samples.map(pair => pair[j]))));
  connect(() => {
    const index = Number(fields[0].value);
    get("lab-index").textContent = inputs[index];
    runs.forEach((run, i) => run.samples[index].forEach((value, j) => {
      const id = i + "-" + j;
      get("metric-" + id).textContent = String(value);
      get("bar-" + id).style.transform = "scaleX(" + value / max[j] + ")";
      get("bar-" + id).toggleAttribute("data-blocked", j === 1 && value > budget);
    }));
  }, () => {
    const [i] = selected();
    const sample = runs[i]?.samples[target];
    const hint = !sample ? (fa ? "یک اجرا را انتخاب کن." : "Select one run.") :
      Number(fields[0].value) !== target ? (fa ? "ورودی را بررسی کن " : "Check the results for ") + inputs[target] :
      sample[1] > budget ? metrics[1] + ": " + sample[1] + " > " + budget :
      (fa ? "مقدار کمتری پیدا کن " : "Find a lower ") + metrics[0] + " (" + sample[0] + ")";
    return { correct: best.includes(i), actual: runs[i]?.name, expected: best.map(j => runs[j].name).join(" / "),
      hint };
  });
}
export function compareLab(r) {
  const fa = r.lang === "fa";
  const cost = r.runs.map(run => run.samples[r.target][1] <= r.budget ? run.samples[r.target][0] : Infinity);
  const best = cost.flatMap((v, i) => v === Math.min(...cost) ? [i] : []);
  const body = `<strong>${html(r.inputs[r.target])} · ${fa ? "کمینه" : "Minimize"} ${html(r.metrics[0])} · ${html(r.metrics[1])} ≤ ${r.budget}</strong>
    <label class="problem-row">${fa ? "ورودی" : "Input"}<input type="range" dir="ltr" id="lab-step" min="0" max="${r.inputs.length - 1}" value="${r.target}"><bdi id="lab-index"></bdi></label>
    <div class="compare-runs">${r.runs.map((run, i) => `<button type="button" id="option-${i}" aria-pressed="false">
    <strong>${html(run.name)}</strong>${r.metrics.map((metric, j) => `<span class="compare-measure"><small>${html(metric)}</small><bdi id="metric-${i}-${j}"></bdi>
    <span class="problem-track" dir="ltr"><i id="bar-${i}-${j}"></i></span></span>`).join("")}</button>`).join("")}</div>`;
  return build(r, body, mountCompare, [fill("lab-step", r.target ? 0 : 1), fill("lab-step", r.target), click("option-" + cost.findIndex(v => v !== Math.min(...cost))),
    check(false), click("option-" + best[0]), check(true)], { best });
}

function mountCoverage(data, setup) {
  const { selected, set, get, connect } = setup(data);
  const { recipe: { cases, variants }, best, fa } = data;
  const uncovered = () => variants.filter((_, j) => !selected().some(i => cases[i].actual[j] !== cases[i].expected));
  connect(() => {
    get("lab-index").textContent = (variants.length - uncovered().length) + " / " + variants.length;
    const missed = uncovered();
    variants.forEach((v, j) => {
      const head = get("variant-" + j);
      head.textContent = (missed.includes(v) ? "○ " : "✓ ") + v;
      head.toggleAttribute("data-detected", !missed.includes(v));
    });
    cases.forEach((_, i) => get("case-" + i).toggleAttribute("data-picked", selected().includes(i)));
  }, () => {
    const missed = uncovered();
    const correct = !missed.length && selected().length === best.length;
    const list = indices => indices.map(i => cases[i].input).join(", ");
    return { correct, actual: list(selected()), expected: list(correct ? selected() : best),
      hint: missed.length ? (fa ? "هنوز تشخیص ندادی " : "Still undetected — ") + missed[0] :
        fa ? "یک ورودی اضافی را حذف کن." : "Try removing a redundant input." };
  }, i => set(get("option-" + i), !selected().includes(i)));
}
export function coverageLab(r) {
  const fa = r.lang === "fa";
  const best = smallestSuite(r.cases);
  const body = `<span class="problem-row">${fa ? "نسخه‌های معیوب شناسایی‌شده" : "Faulty variants detected"}<bdi id="lab-index"></bdi></span>
    <div class="problem-table" tabindex="0"><table dir="ltr"><thead><tr><th>${fa ? "ورودی" : "Input"}</th><th>${fa ? "انتظار" : "Expected"}</th>
      ${r.variants.map((v, j) => `<th id="variant-${j}">${html(v)}</th>`).join("")}</tr></thead>
      <tbody>${r.cases.map((c, i) => `<tr id="case-${i}"><th scope="row">${option(i, c.input)}</th><td>${html(c.expected)}</td>
        ${c.actual.map(value => `<td${value !== c.expected ? " data-diff" : ""}>${html(value)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  return build(r, body, mountCoverage, [check(false), ...best.map(i => click("option-" + i)), check(true)], { best });
}

function mountWindow(data, setup) {
  const { get, set, connect, options, selected } = setup(data);
  const { recipe: { values, goal, threshold }, best, fa } = data;
  const sumGoal = goal === "shortest-sum" || goal === "within-budget";
  function measure() {
    const ids = selected();
    const picked = ids.map(i => values[i]);
    return { n: ids.length, value: sumGoal ? picked.reduce((a, b) => a + b, 0) : new Set(picked).size };
  }
  const refresh = connect(() => {
    const { n, value } = measure();
    get("lab-index").textContent = String(n);
    get("lab-reading").textContent = String(value);
  }, () => {
    const { n, value } = measure();
    const indices = selected();
    const contiguous = n && indices.at(-1) - indices[0] + 1 === n;
    const valid = contiguous && (goal === "longest-distinct" ? value === n :
      goal === "shortest-sum" ? value >= threshold : value <= threshold);
    const correct = Boolean(valid && n === best.length);
    return { correct, actual: selected().join(", "), expected: (correct ? selected() : best).join(", "),
      hint: !contiguous ? (fa ? "یک بازه انتخاب کن." : "Select one continuous range.") :
        valid ? (fa ? "طول بهتری پیدا کن." : "Can you improve the length?") :
        goal === "within-budget" ? (fa ? "مجموع از حد بیشتر است." : "This range exceeds the budget.") :
        goal === "distinct-limit" ? (fa ? "تعداد مقادیر یکتا زیاد است." : "Too many distinct values. Try moving an endpoint.") :
        sumGoal ? (fa ? "مجموع هنوز کم است." : "The sum is too small.") : (fa ? "مقادیر متفاوت انتخاب کن." : "Select a nonempty run without repeats.") };
  }, i => {
    const current = selected();
    const left = current.length === 1 ? Math.min(i, current[0]) : i;
    const right = current.length === 1 ? Math.max(i, current[0]) : i;
    options.forEach((b, j) => set(b, left <= j && j <= right));
  });
  const row = get("lab-body").querySelector(".problem-window");
  let drag;
  let suppressClick = false;
  row.addEventListener("pointerdown", event => {
    const from = options.indexOf(event.target.closest("button"));
    if (!event.isPrimary || event.button !== 0 || from < 0) return;
    suppressClick = false;
    drag = { pointer: event.pointerId, from, to: from, initial: selected() };
    options[from].setPointerCapture(event.pointerId);
  });
  row.addEventListener("pointermove", event => {
    if (drag?.pointer !== event.pointerId) return;
    const to = options.indexOf(document.elementFromPoint(event.clientX, event.clientY)?.closest("button"));
    if (to < 0 || to === drag.to) return;
    suppressClick = true;
    drag.to = to;
    options.forEach((b, j) => set(b, j >= Math.min(drag.from, to) && j <= Math.max(drag.from, to)));
    refresh(false);
  });
  row.addEventListener("pointerup", event => {
    if (drag?.pointer !== event.pointerId) return;
    drag = undefined;
    if (suppressClick) refresh();
  });
  row.addEventListener("lostpointercapture", event => {
    if (drag?.pointer !== event.pointerId) return;
    options.forEach((button, i) => set(button, drag.initial.includes(i)));
    drag = undefined;
    refresh(false);
  });
  row.addEventListener("click", event => {
    if (suppressClick && event.detail) event.stopPropagation();
    suppressClick = false;
  }, true);
}
export function windowLab(r) {
  const fa = r.lang === "fa";
  const sum = r.goal === "shortest-sum" || r.goal === "within-budget";
  let best = [];
  for (let i = 0; i < r.values.length; i++) {
    for (let j = i; j < r.values.length; j++) {
      const row = r.values.slice(i, j + 1);
      const value = sum ? row.reduce((a, b) => a + b, 0) : new Set(row).size;
      const valid = r.goal === "longest-distinct" ? value === row.length :
        r.goal === "shortest-sum" ? value >= r.threshold : value <= r.threshold;
      if (valid && (!best.length || (r.goal === "shortest-sum" ? row.length < best.length : row.length > best.length))) best = row.map((_, k) => k + i);
    }
  }
  const body = `<small>${fa ? "روی عددها بکش یا دو سر بازه را لمس کن." : "Drag across the values or tap both ends."}</small>
    <div class="problem-window" dir="ltr">${r.values.map((v, i) => `<div><small>${i}</small>${option(i, v)}</div>`).join("")}</div>
    <div class="problem-row"><span>${fa ? "طول" : "Length"} <b id="lab-index"></b></span><span>${sum ? (fa ? "مجموع" : "Sum") : (fa ? "یکتا" : "Distinct")} <b id="lab-reading"></b>${r.threshold ? " / " + r.threshold : ""}</span></div>`;
  return build(r, body, mountWindow, [check(false), click("option-" + best[0]),
    ...(best.length > 1 ? [click("option-" + best.at(-1))] : []), check(true)], { best });
}

function mountGrid(data, setup) {
  const { get, fields, connect, options, selected } = setup(data);
  const { recipe: { cell, grid, rule }, table, fa } = data;
  const [r, c] = cell;
  const expected = table[r][c];
  connect(() => {
    const current = selected()[0] ?? (r * grid[0].length + c);
    const row = Math.floor(current / grid[0].length);
    const col = current % grid[0].length;
    options.forEach((button, i) => button.toggleAttribute("data-parent",
      (row > 0 && current - grid[0].length === i) || (col > 0 && current - 1 === i)));
    get("lab-note").textContent = "[" + row + ", " + col + "]  " +
      (rule === "paths" ? (grid[row][col] ? (fa ? "باز" : "Open") : (fa ? "بسته" : "Blocked")) :
        (fa ? "هزینه " : "Cost ") + grid[row][col]);
  }, () => {
    const actual = fields[0].value.trim().replace(/[۰-۹٠-٩]/gu, c => String(c.charCodeAt(0) & 15));
    return { correct: /^\d+$/.test(actual) && Number(actual) === expected, actual, expected,
      hint: fa ? "مقدار بالا و چپ خانهٔ هدف را بررسی کن." : "Inspect the entries above and left of the missing cell." };
  });
}
export function gridLab(r) {
  const fa = r.lang === "fa";
  const [x, y] = r.cell;
  const paths = r.rule === "paths";
  const table = r.grid.map(row => [...row]);
  for (const [i, row] of r.grid.entries()) for (const [j, value] of row.entries()) {
    if (!i && !j) continue;
    table[i][j] = paths ? value * ((table[i - 1]?.[j] ?? 0) + (table[i][j - 1] ?? 0)) :
      value + Math.min(table[i - 1]?.[j] ?? Infinity, table[i][j - 1] ?? Infinity);
  }
  const rule = paths ? (fa ? "تعداد مسیرها از بالا و چپ. × یعنی بسته." : "Count paths from above and left. × is blocked.") :
    (fa ? "کمترین هزینه از بالا یا چپ، با احتساب خانهٔ فعلی." : "Minimum cost from above or left, including this cell.");
  const body = `<small>${rule}</small><div class="problem-table" tabindex="0"><table dir="ltr"><tbody>${table.map((row, i) =>
    `<tr>${row.map((v, j) => `<td>${option(i * row.length + j, paths && !r.grid[i][j] ? "×" : i === x && j === y ? "?" :
      i > x || (i === x && j > y) ? "·" : v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <small id="lab-note" dir="ltr"></small>${predict((fa ? "مقدار" : "Value") + " [" + x + ", " + y + "]")}`;
  return build(r, body, mountGrid, [click("option-" + (x * r.grid[0].length + y)), ...answer(table[x][y])], { table });
}

function mountPipeline(data, setup) {
  const { get, fields: [sequence], connect, options, set } = setup(data);
  const { recipe: { stages }, fa, shuffle } = data;
  const placed = get("pipeline-order");
  const bank = get("pipeline-bank");
  const current = () => [...sequence.value].map(Number);
  if (!/^[0-5]*$/.test(sequence.value) || new Set(current()).size !== sequence.value.length ||
      current().some(i => i >= stages.length)) sequence.value = "";
  const draw = () => {
    const order = current();
    const before = options.map(b => b.getBoundingClientRect());
    const focus = document.activeElement;
    const move = (i, parent) => {
      const button = options[i];
      const position = order.indexOf(i);
      set(button, position >= 0);
      button.firstElementChild.textContent = position < 0 ? "+" : String(position + 1);
      delete button.dataset.blocked;
      parent.append(button);
    };
    order.forEach(i => move(i, placed));
    shuffle.filter(i => !order.includes(i)).forEach(i => move(i, bank));
    get("pipeline-count").textContent = order.length + " / " + stages.length;
    if (options.includes(focus)) focus.focus({ preventScroll: true });
    if (window.any?.motion?.matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    options.forEach((button, i) => {
      const after = button.getBoundingClientRect();
      if (!before[i].width || before[i].top === after.top) return;
      button.animate([{ translate: "0 " + (before[i].top - after.top) + "px" }, { translate: "0 0" }],
        { duration: 245, easing: "cubic-bezier(.2,.8,.26,1.06)" });
    });
  };
  const labels = order => order.map(i => stages[i].label).join(" → ");
  connect(draw, () => {
    const order = current();
    const step = order.find(i => stages[i].after.some(j => !order.slice(0, order.indexOf(i)).includes(j)));
    let hint = fa ? "همهٔ مراحل را انتخاب کن." : "Place the remaining steps first.";
    if (step !== undefined) {
      const missing = stages[step].after.find(j => !order.slice(0, order.indexOf(step)).includes(j));
      options[step].dataset.blocked = "";
      hint = stages[step].reason || (fa ? "پیش‌نیاز این مرحله: " : "This step needs: ") + stages[missing].label;
    }
    const correct = step === undefined && order.length === stages.length;
    return { correct, actual: labels(order), expected: labels(correct ? order : stages.map((_, i) => i)), hint };
  }, i => {
    const order = current();
    sequence.value = (order.includes(i) ? order.filter(j => j !== i) : [...order, i]).join("");
  });
}

export function pipelineLab(r) {
  // Place a dependent step before its prerequisite so the displayed order is never a solution.
  const shuffle = r.stages.map((_, i) => i);
  const dependent = r.stages.findIndex(stage => stage.after.length);
  shuffle.unshift(...shuffle.splice(dependent, 1));
  const body = '<input type="hidden" value=""><div class="pipeline-count"><bdi id="pipeline-count" dir="ltr" aria-live="polite"></bdi></div>' +
    '<div id="pipeline-order"></div><div id="pipeline-bank">' +
    r.stages.map((stage, i) => option(i, stage.label, true)).join("") + '</div>';
  return build(r, body, mountPipeline, [check(false), ...r.stages.map((_, i) => click("option-" + i)), check(true)], { shuffle });
}

function mountCohort(data, setup) {
  const { get, options, selected, set, connect } = setup(data);
  const { recipe: { rows, group, outcome }, fa, target } = data;
  connect(() => {
    const ids = selected();
    options.forEach(button => button.removeAttribute("data-mismatch"));
    const hits = ids.filter(i => rows[i][1] === outcome).length;
    get("share").textContent = ids.length ? hits + " / " + ids.length : "—";
    get("portion").style.transform = "scaleX(" + (ids.length ? hits / ids.length : 0) + ")";
  }, () => {
    const ids = selected();
    const extra = ids.find(i => rows[i][0] !== group);
    const missing = target.find(i => !ids.includes(i));
    const mismatch = extra ?? missing;
    if (mismatch !== undefined) options[mismatch].setAttribute("data-mismatch", "");
    const hint = extra !== undefined
      ? (fa ? "گروه این ردیف را بررسی کن " : "Check the group in row ") + (extra + 1)
      : (fa ? "همهٔ ردیف‌های این گروه را انتخاب کن، حتی با نتیجهٔ متفاوت." : "Include every row in this group, even when the outcome differs.");
    return { correct: extra === undefined && missing === undefined, actual: ids.map(i => i + 1).join(", "),
      expected: target.map(i => i + 1).join(", "), hint };
  }, i => set(options[i], !selected().includes(i)));
}

export function cohortLab(r) {
  const target = r.rows.flatMap(([key], i) => key === r.group ? [i] : []);
  const body = '<div class="cohort-rows">' + r.rows.map(([a,b], i) =>
    `<button type="button" id="option-${i}" aria-pressed="false"><small>${i + 1}</small><bdi>${html(a)}</bdi><span aria-hidden="true">→</span><bdi>${html(b)}</bdi></button>`
  ).join("") + '</div><div class="problem-row"><bdi>' + html(r.outcome) +
    '</bdi><bdi id="share" dir="ltr" aria-live="polite"></bdi></div><span class="problem-track" dir="ltr"><i id="portion" style="transform:scaleX(0)"></i></span>';
  return build(r, body, mountCohort, [click("option-" + target[0]), check(false),
    ...target.slice(1).map(i => click("option-" + i)), check(true)], { target });
}
