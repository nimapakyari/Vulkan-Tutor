import { check, lastStep } from "../../recipeLab.mjs";
import { actionButton, html, sceneSelect } from "../../recipeVisuals.mjs";
import { sortFrames } from "./sortFrames.mjs";

const style = `
  .recipe:has(#lab-stage) > [data-any-figure] { background:transparent; border:none; padding:0; }
  .recipe[dir=rtl] :is(#lab-back,#lab-next) .scene-action-icon { transform:scaleX(-1); }
  #lab-stage { display:grid; gap:var(--space-3); }
  #lab-stage > div { display:flex; align-items:baseline; justify-content:space-between; gap:var(--space-2); flex-wrap:wrap; }
  #lab-heading { color:var(--interaction-ink); font-size:var(--interaction-body-size); }
  #lab-stage small { color:var(--interaction-muted); font-variant-numeric:tabular-nums; }
  #lab-stage ol { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,var(--cell)),1fr)); margin:0;
    padding:0; gap:var(--space-1); list-style:none; }
  #lab-stage [data-cell] { position:relative; display:grid; place-items:center; min-block-size:2.8rem; border-radius:var(--radius-small);
    background:var(--interaction-field); font:600 .94rem ui-monospace,monospace; color:var(--interaction-ink); overflow-wrap:anywhere; }
  #lab-stage [data-cell][data-vacant] { background:transparent; border:1px dashed var(--interaction-outline); color:var(--interaction-muted); }
  #lab-stage [data-cell][data-fixed] { background:var(--success-fill); color:var(--success-ink); }
  #lab-stage [data-cell][data-active] { background:var(--interaction-selection); color:var(--interaction-accent);
    box-shadow:inset 0 -3px var(--interaction-accent); }
  #lab-stage [data-cell] bdi { max-inline-size:100%; }
  @media (prefers-reduced-motion:no-preference) {
    html:not([data-practice-motion=reduced]) #lab-stage [data-cell] { transition:background-color 170ms ease,color 170ms ease; }
  }
`;

// Keep identity independent of value. Equal numbers and repeated queue entries
// must still travel from their own positions when scrubbing in either direction.
function mountCells({ rows }) {
  const get = id => document.getElementById(id);
  const stage = get("lab-stage");
  const cells = [...stage.querySelectorAll("[data-cell]")];
  const picker = get("lab-step"), next = get("lab-next"), back = get("lab-back");
  const motion = window.any?.motion ?? matchMedia("(prefers-reduced-motion: reduce)");
  const stop = () => cells.forEach(cell => cell.firstChild.getAnimations().forEach(animation => animation.cancel()));
  motion.addEventListener("change", stop);
  let index = -1;
  function render(to) {
    if (to < 0 || to >= rows.length || to === index) return;
    const row = rows[to];
    const animate = index >= 0 && !motion.matches;
    const before = new Map();
    if (animate) rows[index].cells.forEach(({ id }, i) => before.set(id, cells[i].firstChild.getBoundingClientRect()));
    stop();
    cells.forEach((cell, i) => {
      const item = row.cells[i];
      cell.firstChild.textContent = item?.value ?? "–";
      cell.toggleAttribute("data-vacant", !item);
      cell.toggleAttribute("data-active", Boolean(item?.active));
      cell.toggleAttribute("data-fixed", Boolean(item?.fixed));
    });
    get("lab-heading").textContent = row.label;
    get("lab-count").textContent = row.count;
    get("lab-meter").textContent = row.note;
    stage.dataset.step = String(to + 1);
    back.setAttribute("aria-disabled", String(to === 0));
    next.setAttribute("aria-disabled", String(to === rows.length - 1));
    picker.value = String(to);
    index = to;
    if (!animate) return;
    row.cells.forEach(({ id }, i) => {
      const value = cells[i].firstChild;
      const anchor = before.get(id);
      const here = value.getBoundingClientRect();
      const x = anchor ? anchor.left - here.left : 0;
      const y = anchor ? anchor.top - here.top : 9;
      if (Math.abs(x) + Math.abs(y) < 1) return;
      value.animate([
        { transform: "translate(" + x + "px," + y + "px)", opacity: anchor ? 1 : 0 },
        { transform: "translate(" + x / 2 + "px," + (y / 2 + (x > 0 ? -9 : 9)) + "px)" },
        { transform: "translate(0,0)", opacity: 1 },
      ], { duration: 275, easing: "cubic-bezier(.2,.65,.25,1)" });
    });
  }
  picker.onchange = () => render(Number(picker.value));
  back.onclick = () => render(index - 1);
  next.onclick = () => render(index + 1);
  render(0);
}

function cellPlayer(rows, persian, steps) {
  const capacity = Math.max(...rows.map(({ cells }) => cells.length));
  const width = Math.max(2, ...rows.flatMap(row => row.cells.map(c => String(c.value).length)));
  const cells = '<ol role="list" dir="ltr" style="--cell:' + (width + 1) + 'ch">' +
    '<li data-cell><bdi></bdi></li>'.repeat(capacity) + '</ol>';
  const controls = actionButton("lab-back", persian ? "گام قبل" : "Previous", "previous", { iconOnly: true }) +
    sceneSelect("lab-step", persian ? "گام" : "Step", rows.map((_, i) => (i + 1) + " / " + rows.length)) +
    actionButton("lab-next", persian ? "گام بعد" : "Next", "next", { primary: true });
  return { style, data: { rows }, mount: mountCells, steps, controls,
    figure: '<div id="lab-stage" data-any-object data-step="1"><div><strong id="lab-heading">' + html(rows[0].label) + '</strong><small id="lab-count"></small></div>' + cells + '</div>',
    result: '<span id="lab-meter" dir="auto">' + html(rows[0].note) + '</span>' };
}

export function algorithmSort({ lang, algorithm, values }) {
  const persian = lang === "fa";
  const events = persian ? ["شروع", "مقایسه", "تعویض", "بخش مرتب‌شده", "پایان"]
    : ["Start", "Compare", "Swap", "Sorted prefix", "Finished"];
  const eventNames = Object.fromEntries(["start", "compare", "swap", "prefix", "done"].map((name, index) => [name, events[index]]));
  const ids = values.map((_, index) => index);
  const rows = sortFrames(algorithm, values).map(({ values, active, fixed, comparisons, moves, event }) => {
    const [left, right] = active;
    if (event === "swap") [ids[left], ids[right]] = [ids[right], ids[left]];
    const count = persian ? `مقایسه‌ها ${comparisons} · تعویض‌ها ${moves}` : `Comparisons ${comparisons} · Swaps ${moves}`;
    const notes = persian
      ? { start: "از کوچک به بزرگ مرتب کن.", prefix: `تعداد مقادیر مرتب‌شده از ابتدا: ${fixed}`, done: "همهٔ مقادیر مرتب شدند." }
      : { start: algorithm === "selection" ? "Move the smallest remaining value to the first unsorted spot." : "Move each new value left until it fits.",
        prefix: `Sorted from the start: ${fixed} of ${values.length}.`, done: "All values are in order." };
    const relation = values[left] > values[right] ? " > " : values[left] < values[right] ? " < " : " = ";
    const note = event === "compare" ? values[left] + relation + values[right] :
      event === "swap" ? values[right] + " ↔ " + values[left] : notes[event];
    return { label: eventNames[event], count, note,
      cells: values.map((value, i) => ({ id: ids[i], value, active: active.includes(i), fixed: i < fixed })) };
  });
  return cellPlayer(rows, persian, [check("lab-next", "lab-heading", events[1]),
    lastStep(rows, "lab-meter", rows.at(-1).note)]);
}

export function bufferTrace({ lang, mode, operations }) {
  const persian = lang === "fa";
  const stack = mode === "stack";
  const rule = persian ? stack ? "آخرین ورودی اول خارج می‌شود." : "اولین ورودی اول خارج می‌شود."
    : stack ? "Remove the newest item first." : "Remove the oldest item first.";
  const labels = persian
    ? { start: "بافر خالی است", next: "خروج بعدی", add: "افزودن", take: "برداشتن", unavailable: "عنصری برای برداشتن نیست" }
    : { start: "Empty", next: "Next out", add: "Added", take: "Removed", unavailable: "Nothing to remove" };
  const values = [];
  const rows = [{ label: rule, cells: [], note: labels.start, count: "" }];
  for (const [id, operation] of operations.entries()) {
    const adding = operation.op === "add";
    const moved = adding ? { id, value: operation.value } : stack ? values.pop() : values.shift();
    if (adding) values.push(moved);
    const next = stack ? values.length - 1 : 0;
    rows.push({ label: rule, count: values.length ? labels.next + " · " + values[next].value : labels.start,
      cells: values.map((item, position) => ({ ...item, active: position === next })),
      note: !moved ? labels.unavailable : (adding ? labels.add : labels.take) + " " + (persian ? "\u2066" + moved.value + "\u2069" : moved.value) });
  }
  return cellPlayer(rows, persian, [check("lab-next", "lab-meter", rows[1].note),
    lastStep(rows, "lab-stage", String(rows.length), "data-step")]);
}
