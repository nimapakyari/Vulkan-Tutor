import { actionButton, html } from "./recipeVisuals.mjs";

// Serialized into the sandbox. A filter always runs before aggregation.
function summarize(rows, group, filter, operation) {
  const buckets = new Map();
  rows.forEach(row => {
    if (filter && row[filter.column] !== filter.value) return;
    const key = group === null ? "" : row[group];
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(Math.round(row[2] * 100));
  });
  return Array.from(buckets, ([name, amounts]) => {
    const total = amounts.reduce((sum, amount) => sum + amount, 0);
    const value = operation === "count" ? amounts.length :
      operation === "mean" ? total / (100 * amounts.length) :
      (operation === "min" ? Math.min(...amounts) : operation === "max" ? Math.max(...amounts) : total) / 100;
    return { name, value, count: amounts.length };
  });
}

function mount({ columns, rows, target, labels, question, why }, summarize) {
  const get = name => document.getElementById("table-" + name);
  const check = get("check");
  const operation = get("operation");
  const reset = get("reset");
  const saved = window.any.initialState;
  const state = {
    group: [0, 1].includes(saved?.group) ? saved.group : null,
    filter: [0, 1].includes(saved?.filter?.column) && rows.some(row => row[saved.filter.column] === saved.filter.value)
      ? saved.filter : null,
    operation: Object.hasOwn(labels.ops, saved?.operation) ? saved.operation : "",
    helped: saved?.helped === true,
    checked: saved?.checked === true,
  };
  operation.value = state.operation;
  const sameFilter = () => target.filter?.column === state.filter?.column && target.filter?.value === state.filter?.value;
  const matches = () => sameFilter() && state.group === target.group && state.operation === target.operation;
  const solved = () => state.checked && matches();
  const describe = ({ group, operation, filter }) => JSON.stringify([
    labels.ops[operation], columns[group], ...(filter ? [columns[filter.column], filter.value] : []),
  ]);
  // Retain each group's bar across filters so that changes have a visible starting point.
  const output = get("output");
  const summaries = new Map();
  function render() {
    const done = solved();
    const value = state.operation || "count";
    const result = summarize(rows, state.group, state.filter, value);
    const peak = Math.max(.01, ...result.map(item => Math.abs(item.value)));
    const keys = result.map(({ name }) => state.group + ":" + name);
    for (const [key, {line}] of summaries) {
      if (keys.includes(key)) continue;
      line.remove();
      summaries.delete(key);
    }
    result.forEach(({ name, value, count }, i) => {
      const key = keys[i];
      if (!summaries.has(key)) {
        const line = document.createElement("div");
        const label = document.createElement("bdi");
        const bar = document.createElement("i");
        const metric = document.createElement("bdi");
        label.textContent = name || labels.all;
        metric.dir = "ltr";
        line.append(label, bar, metric);
        summaries.set(key, {line, bar, metric});
      }
      const {line, bar, metric} = summaries.get(key);
      if (output.children[i] !== line) output.insertBefore(line, output.children[i] ?? null);
      bar.style.setProperty("--fraction", Math.abs(value) / peak);
      bar.toggleAttribute("data-negative", value < 0);
      const rounded = Number(value.toFixed(2));
      const text = (rounded !== value ? "≈ " : "") + rounded;
      if (metric.textContent !== text) metric.textContent = text;
      line.title = count + " " + labels.rows;
    });
    [0, 1].forEach(column => {
      const header = get("group-" + column);
      header.setAttribute("aria-pressed", String(state.group === column));
      header.setAttribute("aria-disabled", String(done));
      rows.forEach((row, index) => {
        const cell = get("cell-" + index + "-" + column);
        const keep = !state.filter || row[state.filter.column] === state.filter.value;
        cell.closest("tr").toggleAttribute("data-excluded", !keep);
        cell.setAttribute("aria-pressed", String(keep && state.filter?.column === column));
        cell.setAttribute("aria-disabled", String(done));
      });
    });
    operation.disabled = done;
    get("size").textContent = result.reduce((sum, item) => sum + item.count, 0) + " / " + rows.length + " " + labels.rows;
    check.hidden = done;
    check.disabled = !state.operation || state.group === null || state.checked;
    const note = get("note");
    note.textContent = !state.checked ? "" : done ? why : !sameFilter() ? labels.fixFilter :
      state.group !== target.group ? labels.fixGroup : labels.fixOperation;
    note.parentElement.dataset.tone = done ? "success" : "hint";
  }
  function change() {
    state.checked = false;
    render();
    window.any.saveState(state);
  }
  [0, 1].forEach(column => {
    get("group-" + column).onclick = () => {
      if (solved()) return;
      state.group = state.group === column ? null : column;
      change();
    };
    rows.forEach((row, i) => {
      get("cell-" + i + "-" + column).onclick = () => {
        if (solved()) return;
        const value = row[column];
        state.filter = state.filter?.column === column && state.filter.value === value ? null : { column, value };
        change();
      };
    });
  });
  operation.onchange = () => { state.operation = operation.value; change(); };
  check.onclick = () => {
    if (check.disabled) return;
    if (state.helped) window.any.markHelp("hint");
    window.any.check({ question, answer:describe(state), expected:describe(target) });
    state.checked = true;
    state.helped ||= !matches();
    render();
    window.any.saveState(state);
    if (solved()) {
      window.any.complete({ outcome:"correct" });
      reset.focus({ preventScroll:true });
    }
  };
  reset.onclick = () => {
    state.group = state.filter = null;
    state.helped = false;
    state.operation = operation.value = "";
    change();
    get("group-0").focus({ preventScroll:true });
  };
  render();
}

export function tableLab({ columns, rows, group, filter, operation, why, lang }) {
  const fa = lang === "fa";
  const labels = fa ? {
    ops: { count:"تعداد ردیف‌ها", sum:"مجموع", mean:"میانگین", min:"کمینه", max:"بیشینه" },
    group:"گروه‌بندی", filter:"فیلتر", all:"همه", rows:"ردیف", check:"بررسی پاسخ", reset:"از اول",
    guide:"برای گروه‌بندی عنوان و برای فیلتر مقدار را بزن. با لمس دوباره لغو کن.",
    fixFilter:"ردیف‌های باقی‌مانده را دوباره بررسی کن.", fixGroup:"هر ردیف خروجی نمایندهٔ چه گروهی است؟",
    fixOperation:"به نوع محاسبه برای هر گروه دقت کن.",
  } : {
    ops: { count:"Row count", sum:"Sum", mean:"Mean", min:"Minimum", max:"Maximum" },
    group:"Group by", filter:"Filter", all:"All", rows:"rows", check:"Check answer", reset:"Start over",
    guide:"Group by a header. Filter by a category value. Tap again to undo.",
    fixFilter:"Check which rows should remain before grouping.", fixGroup:"What should each output row represent?",
    fixOperation:"Check which calculation belongs inside each group.",
  };
  const criterion = filter ? columns[1 - group] + " = " + filter : "";
  const measure = labels.ops[operation] + (operation === "count" ? "" : " " + columns[2]);
  const aim = { count:"How many rows", sum:"Find the total", mean:"Find the average", min:"Find the lowest", max:"Find the highest" };
  const question = fa ? measure + " به تفکیک " + columns[group] + (filter ? " · " + criterion : "") :
    (operation === "count" ? "How many rows belong to each " + columns[group] + "?" :
      aim[operation] + " " + columns[2] + " for each " + columns[group] + ".") + (filter ? " Keep only " + criterion + "." : "");
  const target = { group, operation, filter: filter ? { column:1 - group, value:filter } : null };
  const button = (id, label, value) => `<button type="button" id="table-${id}" aria-pressed="false"
    aria-label="${html(label)} ${html(value)}">${html(value)}</button>`;
  const header = columns.slice(0, 2).map((name, i) => '<th scope="col">' +
    button("group-" + i, labels.group, name) + '</th>').join("");
  const body = rows.map(([a, b, n], i) => "<tr>" + [a, b].map((v, j) =>
    "<td>" + button("cell-" + i + "-" + j, labels.filter + " " + columns[j], v) + "</td>").join("") +
    '<td><bdi dir="ltr">' + n + "</bdi></td></tr>").join("");
  const press = control => ({ action:"click", control:"table-" + control,
    verify:[{ target:"table-" + control, attribute:"aria-pressed", expected:"true" }] });
  return {
    figure:`<strong>${html(question)}</strong><small>${labels.guide}</small>
      <table data-any-object aria-label="${html(question)}"><thead><tr>${header}<th scope="col">${html(columns[2])}</th></tr></thead>
      <tbody>${body}</tbody></table>
      <div class="table-summary"><select id="table-operation" aria-label="${fa ? "محاسبه" : "Calculation"}">
        <option value="" disabled>${fa ? "نمایش تعداد" : "Preview count"}</option>${Object.entries(labels.ops).map(([id, name]) =>
          '<option value="' + id + '">' + name + '</option>').join("")}</select><small id="table-size"></small></div>
      <div id="table-output" aria-live="polite"></div>`,
    controls:'<div class="scene-actions scene-actions--end">' + actionButton("table-check", labels.check, "check", {primary:true}) +
      actionButton("table-reset", labels.reset, "reset") + '</div>',
    result:'<span id="table-note"></span>',
    data:{ columns, rows, target, labels, question, why }, mount, helper:summarize,
    steps:[press("group-" + group),
      ...(filter ? [press("cell-" + rows.findIndex(row => row[1 - group] === filter) + "-" + (1 - group))] : []),
      { action:"select", control:"table-operation", value:operation, verify:[{ target:"table-operation", attribute:"value", expected:operation }] },
      { action:"click", control:"table-check", verify:[{ target:"table-note", expected:why }] }],
    style:`
      .recipe[data-scene-kind=table-lab] > [data-any-figure] { display:grid; gap:.5rem; background:none; padding:0; font-variant-numeric:tabular-nums; }
      .recipe[data-scene-kind=table-lab] small { color:var(--muted); line-height:1.45; }
      .recipe[data-scene-kind=table-lab] table { table-layout:fixed; width:100%; border-collapse:collapse; font-size:.9rem; }
      .recipe[data-scene-kind=table-lab] :is(th,td) { padding:.05rem; text-align:end; border-bottom:1px solid var(--soft-line); overflow-wrap:anywhere; }
      .recipe[data-scene-kind=table-lab] table button { width:100%; min-width:0; padding:.18rem .25rem; min-height:44px;
        border:none; border-radius:.4rem; box-shadow:none; color:inherit; font:inherit; background:transparent; justify-content:start; text-align:start; white-space:normal; overflow-wrap:anywhere; }
      .recipe[data-scene-kind=table-lab] th button::after { content:""; flex:none; width:.55rem; height:.2rem; margin-inline-start:.3rem; border-block:1.5px solid currentColor; }
      .recipe[data-scene-kind=table-lab] table button:is(:hover,[aria-pressed=true]) { background:color-mix(in srgb,var(--primary) 13%,transparent); }
      .recipe[data-scene-kind=table-lab] table button[aria-pressed=true] { color:var(--primary); box-shadow:inset 0 -2px var(--primary); }
      .recipe[data-scene-kind=table-lab] tr[data-excluded] { color:var(--muted); background:var(--stage); }
      .recipe[data-scene-kind=table-lab] tr[data-excluded] bdi { text-decoration:line-through; }
      .table-summary { display:flex; justify-content:space-between; align-items:center; gap:.5rem; flex-wrap:wrap; }
      #table-output { display:grid; gap:.25rem; font-size:.92rem; }
      #table-output div { display:grid; grid-template-columns:minmax(4rem,30%) 1fr auto; align-items:center; gap:.65rem; overflow-wrap:anywhere; }
      #table-output i { display:block; height:.48rem; border-radius:99px; background:var(--canvas-teal); transform-origin:left; transform:scaleX(var(--fraction)); }
      #table-output i[data-negative] { background:var(--canvas-violet); }
      @media(prefers-reduced-motion:no-preference) {
        html:not([data-practice-motion=reduced]) #table-output i { transition:transform .28s var(--ease-out),background-color .18s ease; }
        @starting-style { html:not([data-practice-motion=reduced]) #table-output i { transform:scaleX(0); } }
        html:not([data-practice-motion=reduced]) .recipe[data-scene-kind=table-lab] tr { transition:background-color .18s ease,color .18s ease; }
      }
    `,
  };
}
