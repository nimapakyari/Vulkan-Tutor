import { trendWinner, trendQuestion } from "../../../shared/practice/trends.ts";
import { actionButton, html } from "./recipeVisuals.mjs";

function mount({ prompts, rows, labels }) {
  const get = id => document.getElementById("trend-" + id);
  const saved = window.any.initialState;
  const entries = prompts.map((_, i) => {
    const old = saved?.entries?.[i];
    const selected = Number.isInteger(old?.selected) && rows[old.selected] ? old.selected : -1;
    return { selected, checked:selected >= 0 && old?.checked === true, helped:old?.helped === true };
  });
  let index = Number.isInteger(saved?.index) && entries[saved.index] ? saved.index : 0;
  const check = get("check");
  const next = get("next");
  const again = get("again");
  const save = () => window.any.saveState({ index, entries });
  function render() {
    const { selected, checked } = entries[index];
    const { question, winner, reason } = prompts[index];
    const correct = checked && selected === winner;
    get("prompt").textContent = question;
    get("count").textContent = (index + 1) + " / " + prompts.length;
    get("count").hidden = prompts.length === 1;
    rows.forEach((_, i) => {
      const button = get("row-" + i);
      button.setAttribute("aria-pressed", String(i === selected));
      button.setAttribute("aria-disabled", String(correct));
      get("change-" + i).hidden = !checked;
    });
    check.hidden = correct;
    check.disabled = selected < 0 || checked;
    next.hidden = !correct || index === prompts.length - 1;
    again.hidden = !correct || !next.hidden;
    get("feedback").textContent = !checked ? "" : correct ? reason : labels.retry + " " + rows[selected].detail;
    get("feedback").parentElement.dataset.tone = correct ? "success" : "hint";
  }
  rows.forEach((_, i) => {
    get("row-" + i).onclick = () => {
      const state = entries[index];
      if (state.checked && state.selected === prompts[index].winner) return;
      state.selected = i;
      state.checked = false;
      render();
      save();
    };
  });
  check.onclick = () => {
    const state = entries[index];
    const { question, winner } = prompts[index];
    if (state.checked || state.selected < 0) return;
    if (state.helped) window.any.markHelp("hint");
    window.any.check({ question, answer:rows[state.selected].name, expected:rows[winner].name });
    state.checked = true;
    state.helped ||= state.selected !== winner;
    render();
    save();
    if (state.selected === winner) {
      if (index === prompts.length - 1) window.any.complete({ outcome:"correct" });
      (next.hidden ? again : next).focus({ preventScroll:true });
    } else get("row-" + state.selected).focus({ preventScroll:true });
  };
  function move() {
    render();
    save();
    get("prompt").focus({ preventScroll:true });
  }
  next.onclick = () => { if (!next.hidden) { index++; move(); } };
  again.onclick = () => {
    entries.forEach(entry => Object.assign(entry, { selected:-1, checked:false, helped:false }));
    index = 0;
    move();
  };
  render();
}

export function trendLab({ rows, targets, unit, periods, lang }) {
  const labels = lang === "fa" ? { check:"بررسی پاسخ", next:"مقایسه بعدی", again:"از اول", retry:"دوباره مقایسه کن." } :
    { check:"Check answer", next:"Next comparison", again:"Start over", retry:"Compare again." };
  const scale = Math.max(1, ...rows.flatMap(row => [row.start, row.end]));
  const readings = rows.map(({ name, start, end }) => {
    const delta = Number((end - start).toFixed(2));
    const change = (delta > 0 ? "+" : "") + delta;
    return { name, change, detail:name + " · " + start + " → " + end + " " + unit + " (" + change + ")" };
  });
  const prompts = targets.map(target => {
    const winner = trendWinner(rows, target);
    return { question:trendQuestion(target, periods, lang), winner, reason:readings[winner].detail };
  });
  const digits = Math.max(...rows.flatMap(({start,end}) => [String(start).length,String(end).length]));
  const bars = rows.map(({ name, start, end }, index) =>
    `<button type="button" id="trend-row-${index}" aria-pressed="false" aria-label="${html(name)} · ${html(periods[0])} ${start}, ${html(periods[1])} ${end} ${html(unit)}">
      <bdi>${html(name)}</bdi><span class="trend-bars">` +
    [start, end].map((value, k) => `<span><i style="--length:${value / scale}"></i><bdi aria-label="${html(periods[k])}">${value}</bdi></span>`).join("") +
    `</span><bdi dir="ltr"><span hidden id="trend-change-${index}">${readings[index].change}</span></bdi></button>`).join("");
  const first = prompts[0];
  return {
    figure:`<div class="trend-header"><strong id="trend-prompt" tabindex="-1" data-any-object></strong><bdi id="trend-count"></bdi></div>
      <div class="trend-key"><bdi>${html(periods[0])}</bdi><bdi>${html(periods[1])}</bdi><bdi>${html(unit)}</bdi></div>
      <div class="trend-rows" dir="ltr">${bars}</div>`,
    controls:'<div class="scene-actions scene-actions--end">' + actionButton("trend-check",labels.check,"check",{primary:true}) +
      actionButton("trend-next",labels.next,"next",{hidden:true,primary:true}) + actionButton("trend-again",labels.again,"reset",{hidden:true}) + '</div>',
    result:'<span id="trend-feedback" dir="auto"></span>',
    style:`
      .recipe[data-scene-kind=trend-lab] > [data-any-figure] { display:grid; gap:1rem; padding:0; background:transparent; }
      .trend-header,.trend-key { display:flex; gap:.65rem; align-items:baseline; justify-content:space-between; }
      #trend-count,.trend-key { font:600 .84rem/1.5 var(--font-ui); color:var(--muted); }
      #trend-count { white-space:nowrap; }
      .trend-key { flex-wrap:wrap; justify-content:start; }
      .trend-key bdi:first-child:before,.trend-key bdi:nth-child(2):before { content:""; display:inline-block; width:.6rem; height:.6rem; margin-inline-end:.35rem; border-radius:50%; background:var(--canvas-violet); }
      .trend-key bdi:nth-child(2):before { background:var(--canvas-teal); }
      .trend-rows { display:grid; gap:.38rem; min-width:0; }
      html .recipe .trend-rows button { display:grid; grid-template-columns:minmax(0,26%) minmax(0,1fr) minmax(0,16%); gap:.58rem; align-items:center;
        padding:.6rem .4rem; color:var(--ink); background:transparent; border:1px solid transparent; border-radius:12px; font-size:.87rem;
        text-align:start; overflow-wrap:anywhere; font-variant-numeric:tabular-nums; }
      html .recipe .trend-rows button[aria-pressed=true] { border-color:var(--primary); background:var(--stage); }
      .trend-bars { display:grid; gap:.32rem; }
      .trend-bars > span { display:grid; grid-template-columns:1fr min(55%,${digits + 1}ch); align-items:center; gap:.4rem; }
      .trend-bars bdi { text-align:end; }
      .trend-bars i { height:.61rem; border-radius:.24rem; background:var(--canvas-violet); transform:scaleX(var(--length)); transform-origin:left; }
      .trend-bars span+span i { background:var(--canvas-teal); }
      @media(prefers-reduced-motion:no-preference) {
        html:not([data-practice-motion=reduced]) .trend-bars i { animation:trend-grow .38s var(--ease-out) backwards; }
        html:not([data-practice-motion=reduced]) [id^=trend-change-]:not([hidden]) { display:inline-block; animation:vk-ink-in .22s var(--ease-out); }
      }
      @keyframes trend-grow { from { transform:scaleX(0); } }
    `,
    data:{ prompts, rows:readings, labels }, mount,
    steps:[{ action:"click", control:"trend-row-" + first.winner, verify:[{ target:"trend-row-" + first.winner, attribute:"aria-pressed", expected:"true" }] },
      { action:"click",control:"trend-check",verify:[{ target:"trend-feedback",expected:first.reason }] }],
  };
}
