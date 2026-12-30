import { calculateCascadeStep, cascadeRows } from "../../../shared/contracts/cascadeLab.ts";
import { actionButton, html } from "./recipeVisuals.mjs";

function mount({ rows, names, labels, prompt, why, operations }, calculate) {
  const get = name => document.getElementById("cascade-" + name);
  const answer = get("answer");
  const selector = get("select");
  const check = get("check");
  const next = get("next");
  const feedback = get("feedback");
  const end = rows.length - 1;
  const saved = window.any.initialState;
  let round = saved?.round === 2 ? 2 : 1;
  let assisted = saved?.assisted === true;
  answer.value = typeof saved?.answer === "string" ? saved.answer.slice(0, 22) : "";
  const normalized = () => {
    if (answer.tagName === "SELECT") return answer.value;
    const value = answer.value.trim().replace(/[۰-۹٠-٩]/g, ch => String(ch.charCodeAt(0) & 15));
    return /^\d+$/.test(value) ? String(Number(value)) : value;
  };
  let checked = saved?.checked === true && Boolean(normalized());
  const solved = () => checked && normalized() === String(rows[end][round]);
  const resetValue = () => operations ? rows[0][round] : round;
  selector.value = String(solved() && round === 2 && Number.isInteger(saved?.scenario) &&
    (operations || saved.scenario >= 0 && saved.scenario < rows[0].length) ? saved.scenario : resetValue());
  const save = () => window.any.saveState({ round, assisted, answer:answer.value, checked, scenario:Number(selector.value) });
  function render() {
    const correct = solved();
    const explore = correct && round === 2;
    const col = explore ? Number(selector.value) : round;
    const current = explore && operations ? [col] : rows.map(row => row[col]);
    if (explore && operations) {
      for (const step of operations) current.push(calculate(current.at(-1), step));
    }
    const instruction = explore ? labels.explore : prompt;
    if (get("prompt").textContent !== instruction) get("prompt").textContent = instruction;
    const count = explore ? "" : round + " / 2";
    if (get("count").textContent !== count) get("count").textContent = count;
    selector.hidden = !explore;
    answer.hidden = correct;
    answer.setAttribute("aria-invalid", String(checked && !correct));
    answer.setAttribute("aria-label", names[end] + " · " + names[0] + " " + rows[0][round]);
    rows.forEach((row, i) => {
      const target = get("value-" + i);
      const masked = i > 0 && round === 2 && !assisted && !correct;
      const visible = !(i === 0 && explore && !operations || i === end && !correct);
      const text = !visible ? "" : masked ? "?" : String(current[i]);
      target.hidden = !visible;
      target.parentElement.toggleAttribute("data-masked", masked);
      if (typeof row[0] === "number") {
        target.parentElement.style.setProperty("--share", visible && !masked ? current[i] / Math.max(1, ...row) : 0);
      }
      if (target.textContent !== text) {
        target.textContent = text;
        if (text && !(explore && operations) && !window.any.motion.matches) {
          target.getAnimations().forEach(a => a.cancel());
          target.animate([{ opacity:.4, transform:"translateY(-4px)" }, { opacity:1, transform:"none" }],
            { duration:220, delay:i * 46, fill:"backwards", easing:"ease-out" });
        }
      }
    });
    check.hidden = correct;
    check.disabled = checked || !normalized();
    next.hidden = !correct || explore;
    const compare = i => names[i] + " · " + rows[i][0] + " → " + current[i];
    const message = !checked ? "" : correct ? compare(end) + ". " + why :
      labels.retry + " " + compare(end - 1) + ". " + (typeof rows[end][0] !== "number" ? why : "");
    if (feedback.textContent !== message) feedback.textContent = message;
    feedback.parentElement.dataset.tone = correct ? "success" : "hint";
  }
  answer.oninput = () => {
    checked = false;
    render();
    save();
  };
  if (answer.tagName === "INPUT") answer.onkeydown = event => {
    if (event.key === "Enter" && !event.isComposing && !check.disabled) check.click();
  };
  check.onclick = () => {
    if (checked || !normalized()) return;
    if (assisted) window.any.markHelp("hint");
    window.any.check({
      question:prompt + " · " + names[0] + " = " + rows[0][round],
      answer:normalized(), expected:String(rows[end][round]),
    });
    checked = true;
    assisted ||= !solved();
    render();
    save();
    if (solved() && round === 2) window.any.complete({outcome:"correct"});
    const focus = !solved() ? answer : round === 1 ? next : selector;
    focus.focus({preventScroll:true});
    if (focus === answer && answer.tagName === "INPUT") answer.select();
  };
  function start(index) {
    round = index;
    selector.value = String(resetValue());
    answer.value = "";
    checked = assisted = false;
    render();
    save();
    answer.focus({preventScroll:true});
  }
  next.onclick = () => { if (!next.hidden) start(2); };
  get("reset").onclick = () => start(1);
  selector.oninput = render;
  selector.onchange = save;
  render();
}

function rule(step, fa) {
  if (!step || step.op === "map") return "";
  const ops = fa ? { floorDiv:"گرد به پایین", ceilDiv:"گرد به بالا", min:"حداکثر", max:"حداقل" } :
    { floorDiv:"round down", ceilDiv:"round up", min:"cap at", max:"at least" };
  if (step.op.endsWith("Div")) return "÷ " + step.by + " · " + ops[step.op];
  return ({ add:"+", multiply:"×", ...ops })[step.op] + " " + step.by;
}

export function cascadeLab(recipe) {
  const fa = recipe.lang === "fa";
  const labels = fa ?
    { check:"بررسی پاسخ", next:"پیش‌بینی بعدی", reset:"از اول", retry:"دوباره بررسی کن.", reference:"نمونه", change:"تغییر", explore:"ورودی را عوض کن و نتیجه را مقایسه کن." } :
    { check:"Check answer", next:"Next prediction", reset:"Start over", retry:"Check the last step.", reference:"Example", change:"What if?", explore:"Change the input to compare outcomes." };
  const { prompt, why, steps, input } = recipe;
  const names = [input, ...steps.map(s => s.label)];
  const rows = cascadeRows(recipe);
  const end = rows.length - 1;
  const outputs = rows[end];
  const numeric = typeof outputs[0] === "number";
  const option = (item, key) => `<option value="${html(key)}">${html(item)}</option>`;
  // The arithmetic operators are monotone over nonnegative integers. Endpoints bound all intermediate outcomes.
  const operations = steps.every(step => step.op !== "map") ? steps.map(({ op, by }) => ({ op, by })) : null;
  const selector = operations ?
    `<input type="range" id="cascade-select" aria-label="${html(input)}" hidden min="${Math.min(...rows[0])}" max="${Math.max(...rows[0])}">` :
    `<select id="cascade-select" aria-label="${html(input)}" hidden>${rows[0].map(option).join("")}</select>`;
  const answer = numeric ? '<input type="text" id="cascade-answer" inputmode="numeric" maxlength="10" dir="ltr" placeholder="?" autocomplete="off">' :
    `<select id="cascade-answer"><option disabled value="">?</option>${[...new Set(outputs)].sort().map(v => option(v,v)).join("")}</select>`;
  const table = rows.map((row, i) => {
    const op = rule(steps[i - 1], fa);
    const ratio = typeof row[0] === "number" ? row[0] / Math.max(1, ...row) : null;
    return `<tr><th scope="row"><bdi>${html(names[i])}</bdi>${op ? '<small dir="ltr">' + op + '</small>' : ""}</th>
      <td><bdi>${html(row[0])}</bdi>${ratio === null ? "" : '<i aria-hidden="true" style="--share:' + ratio + '"></i>'}</td>
      <td style="--step:${i}"><bdi id="cascade-value-${i}"></bdi>${i === 0 ? selector : i === end ? answer : ""}${ratio === null ? "" : '<i aria-hidden="true"></i>'}</td></tr>`;
  }).join("");
  const predict = i => [
    { action:numeric ? "input" : "select", control:"cascade-answer", value:String(outputs[i]),
      verify:[{ target:"cascade-answer", attribute:"value", expected:String(outputs[i]) }] },
    { action:"click", control:"cascade-check", verify:[{ target:"cascade-value-" + end, expected:String(outputs[i]) }] },
  ];
  return {
    figure:`<div class="cascade-question"><strong id="cascade-prompt"></strong><bdi id="cascade-count"></bdi></div>
      <table data-any-object class="cascade-model" aria-labelledby="cascade-prompt">
        <thead><tr><td></td><th scope="col">${labels.reference}</th><th scope="col">${labels.change}</th></tr></thead>
        <tbody>${table}</tbody>
      </table>`,
    controls:'<div class="scene-actions scene-actions--end">' + actionButton("cascade-check",labels.check,"check",{primary:true}) +
      actionButton("cascade-next",labels.next,"next",{primary:true,hidden:true}) + actionButton("cascade-reset",labels.reset,"reset") + '</div>',
    result:'<span id="cascade-feedback" dir="auto"></span>',
    style:`
      html .recipe[data-scene-kind=cascade-lab] > [data-any-figure] { display:grid; gap:.7rem; background:none; padding:0; }
      .cascade-question { display:flex; justify-content:space-between; gap:.7rem; align-items:baseline; }
      #cascade-count { color:var(--muted); font-size:.84rem; white-space:nowrap; }
      .cascade-model { table-layout:fixed; width:100%; border-collapse:separate; border-spacing:0 .25rem; font-variant-numeric:tabular-nums; }
      .cascade-model :is(td,th) { padding:.5rem .35rem; text-align:center; font-size:.94rem; overflow-wrap:anywhere; }
      .cascade-model th { color:var(--body-ink); font-weight:590; }
      .cascade-model thead th,.cascade-model small { color:var(--muted); font-size:.8rem; }
      .cascade-model small { display:block; font-weight:500; }
      .cascade-model tr > :first-child { text-align:start; padding-inline-start:0; }
      .cascade-model tbody td { position:relative; background:var(--stage); border-radius:.6rem; }
      .cascade-model tbody td:last-child { background:var(--interaction-selection); font-weight:680; border-inline-start:.28rem solid transparent; background-clip:padding-box; }
      .cascade-model tbody td[data-masked] { color:var(--muted); }
      .cascade-model td bdi:not([hidden]) { display:inline-block; }
      .cascade-model td i { display:block; height:.21rem; border-radius:1rem; background:var(--canvas-violet); transform-origin:left; transform:scaleX(var(--share,0)); margin-top:.25rem; }
      .cascade-model td:last-child i { background:var(--canvas-teal); }
      .cascade-model :is(input,select) { width:100%; min-width:0; padding-inline:.35rem; text-align:center; }
      .cascade-model input[type=range] { margin:0; padding:0; cursor:ew-resize; }
      .cascade-model input[type=range]:not([hidden]) + i { display:none; }
      @media(prefers-reduced-motion:no-preference) {
        html:not([data-practice-motion=reduced]) .cascade-model td i { transition:transform .32s var(--ease-out) calc(var(--step,0) * 46ms); }
      }`,
    data:{ rows, names, labels, prompt, why, operations }, mount, helper:operations ? calculateCascadeStep : undefined,
    steps:[...predict(1),
      { action:"click", control:"cascade-next", verify:[{ target:"cascade-value-0", expected:String(rows[0][2]) }] },
      ...predict(2),
      operations ? { action:"key", control:"cascade-select", key:"Home",
        verify:[{ target:"cascade-value-" + end, expected:String(Math.min(...outputs)) }] } :
        { action:"select", control:"cascade-select", value:"1", verify:[{ target:"cascade-value-" + end, expected:String(outputs[1]) }] }],
  };
}
