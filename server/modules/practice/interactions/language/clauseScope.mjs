import { html } from "../../recipeVisuals.mjs";
import { sceneGlyph } from "./focus.mjs";

function mountScope({ cases, labels }) {
  const get = (id) => document.getElementById("scope-" + id);
  const saved = window.any.initialState;
  const modes = ["limit", "add"];
  let round = saved?.round === 1 ? 1 : 0;
  let guided = saved?.guided === "add" ? "add" : "limit";
  let chosen = modes.includes(saved?.chosen) ? saved.chosen : null;
  let checked = Boolean(chosen && saved?.checked === true);

  function render() {
    const item = cases[round];
    const current = round === 0 ? guided : chosen;
    const visible = round === 0 || checked;
    const add = current === "add";
    const conflicts = visible && add && item.members.some((member) => !member.matches);
    get("panel-0").hidden = round !== 0;
    get("panel-1").hidden = round !== 1;
    get("first").setAttribute("aria-pressed", String(round === 0));
    get("next").setAttribute("aria-pressed", String(round === 1));
    modes.forEach((mode) => get(mode).setAttribute("aria-pressed", String(mode === current)));
    get("check").hidden = round === 0;
    get("check").disabled = !chosen || checked;
    get("left-" + round).textContent = add ? ", " : " ";
    get("right-" + round).textContent = add ? ", " : " ";
    let count = 0;
    item.members.forEach(({ matches }, index) => {
      const member = get("member-" + round + "-" + index);
      const included = visible && (add || matches);
      member.toggleAttribute("data-scope-in", included);
      member.toggleAttribute("data-scope-conflict", included && !matches);
      get("status-" + round + "-" + index).textContent = included ? labels.included : visible ? labels.outside : "";
      if (included) count++;
    });
    const result = get("feedback");
    result.hidden = !visible;
    result.dataset.covered = String(count);
    result.dataset.outcome = round === 0 ? conflicts ? "conflict" : "shown" : current === item.intent ? "fit" : "retry";
    get("coverage").textContent = count.toLocaleString(labels.locale) + labels.of + item.members.length.toLocaleString(labels.locale);
    get("message").textContent = conflicts ? labels.conflict : add ? labels.all : labels.some;
    get("suggestion").textContent = round === 1 && current !== item.intent ?
      item.intent === "add" ? labels.needAdd : labels.needLimit : "";
  }

  function save() { window.any.saveState({ round, guided, chosen, checked }); }
  function show(index) {
    round = index;
    render();
    get("task-" + index).focus({ preventScroll: true });
    save();
  }
  modes.forEach((mode) => get(mode).addEventListener("click", () => {
    if (round === 0) guided = mode;
    else if (chosen !== mode) { chosen = mode; checked = false; }
    render();
    save();
  }));
  get("first").addEventListener("click", () => show(0));
  get("next").addEventListener("click", () => show(1));
  get("check").addEventListener("click", () => {
    checked = true;
    window.any.complete?.({ outcome: chosen === cases[round].intent ? "correct" : "incorrect" });
    render();
    get("feedback").focus({ preventScroll: true });
    save();
  });
  render();
}

const style = `
  .recipe[data-scene-kind=clause-scope] { gap:.65rem; }
  html .recipe[data-scene-kind=clause-scope] > [data-any-figure],
  html .recipe[data-scene-kind=clause-scope] > [data-any-result] {
    padding:0; min-block-size:0; border:0; color:var(--ink); background:transparent; overflow:visible;
  }
  .recipe .scope-task { margin:0 0 .6rem; color:var(--muted); font-size:.9rem; line-height:1.55; }
  .recipe .scope-sentence {
    margin:0; padding:.62rem .75rem; border-inline-start:2px solid var(--accent-line);
    background:var(--stage); border-radius:7px; font-size:1.03rem; font-weight:680; line-height:1.62; overflow-wrap:anywhere;
  }
  .recipe .scope-clause { background:var(--accent); color:var(--on-accent); padding:.12em .14em; border-radius:4px; box-decoration-break:clone; -webkit-box-decoration-break:clone; }
  .recipe .scope-roster { display:flex; justify-content:center; flex-wrap:wrap; gap:.4rem; padding:0; margin:.72rem 0 0; list-style:none; }
  .recipe .scope-member {
    display:grid; justify-items:center; align-content:start; gap:.13rem; min-inline-size:4.5rem;
    flex:1 1 18%; max-inline-size:10rem; padding:.4rem .28rem; border:1px solid var(--soft-line); border-radius:12px;
    text-align:center; min-block-size:6.4rem; overflow-wrap:anywhere; transition:background .18s,border-color .18s;
  }
  .recipe .scope-member bdi { font-size:.84rem; font-weight:750; }
  .recipe .scope-member small { font-size:.72rem; line-height:1.25; color:var(--muted); }
  .recipe .scope-member .scope-member-status { color:var(--on-accent); }
  .recipe .scope-glyph {
    --soft:#a7bddf; color:#405e85; display:grid; place-items:center; inline-size:2.3rem; block-size:2.3rem;
    border-radius:50%; background:#e8eef8; transition:transform .2s cubic-bezier(.2,.8,.2,1),background .18s;
  }
  .recipe .scope-member:nth-child(2n) .scope-glyph { --soft:#bca9e1; color:#624d85; background:#f1ebfa; }
  .recipe .scope-member[data-scope-in] { background:var(--accent); border-color:var(--accent-line); }
  .recipe .scope-member[data-scope-in] .scope-glyph { transform:translateY(-2px); }
  .recipe .scope-member[data-scope-conflict] { background:#fff2da; border-color:#b97b2f; }
  .recipe .scope-rounds { display:flex; flex-wrap:wrap; gap:.38rem; margin-inline-start:auto; }
  .recipe .scope-rounds button {
    border:1px solid var(--soft-line); background:var(--paper); color:var(--ink); border-radius:10px;
    min-block-size:44px; padding:.32rem .56rem; font:inherit; font-size:.82rem; font-weight:650;
  }
  .recipe .scope-rounds button[aria-pressed=true] { background:var(--accent); color:var(--on-accent); border-color:var(--accent-line); }
  .recipe .scope-rounds button:focus-visible { outline:2px solid var(--primary); outline-offset:2px; }
  .recipe .scope-feedback { display:grid; gap:.24rem; padding:.15rem .62rem; border-inline-start:2px solid var(--accent-line); font-size:.88rem; line-height:1.6; }
  .recipe .scope-feedback[data-outcome=conflict], .recipe .scope-feedback[data-outcome=retry] { border-color:var(--canvas-copper); }
  .recipe .scope-feedback[data-outcome=fit] { border-color:var(--success-ink); }
  .recipe #scope-suggestion:empty { display:none; }
  .recipe[data-scene-kind=clause-scope] [hidden] { display:none !important; }
  @media (max-width:390px) {
    .recipe .scope-member { flex-basis:29%; }
    .recipe .scope-rounds { margin-inline-start:0; }
  }
  @media (prefers-reduced-motion:reduce) {
    .recipe .scope-member, .recipe .scope-glyph { transition:none; }
  }
`;

export function clauseScope({ lang, icon, guided, transfer }) {

  const labels = {
    limit: "No commas", add: "With commas", check: "Check notice", first: "Explore", next: "New notice",
    included: "In this notice", outside: "Outside the notice", locale: "en", of: " of ",
    some: "The clause picks out which members the notice is about.",
    all: "The notice is about the whole group. The clause adds a detail about them.",
    conflict: "With commas, the detail describes the whole group. That conflicts with this roster.",
    needAdd: "The audience knows the group already. Use commas to set off the extra detail.",
    needLimit: "The message is for a subset. A clause without commas picks those members out.",
  };
  const cases = [guided, transfer];
  const panels = cases.map(({ group, clause, action, task, members, property }, round) => {
    const roster = members.map(({ name, matches }, index) => '<li class="scope-member" id="scope-member-' + round + "-" + index +
      '"><span class="scope-glyph">' + sceneGlyph(icon, 27) + '</span><bdi>' + html(name) + '</bdi><small>' +
      html(property[matches ? 0 : 1]) + '</small><small class="scope-member-status" id="scope-status-' + round + "-" + index + '"></small></li>').join("");
    return '<div id="scope-panel-' + round + '"' + (round ? " hidden" : "") + '><p class="scope-task" id="scope-task-' + round +
      '" tabindex="-1">' + html(task) + '</p><p class="scope-sentence" lang="en" dir="ltr">' + html(group) +
      '<span id="scope-left-' + round + '"> </span><span class="scope-clause">' + html(clause) +
      '</span><span id="scope-right-' + round + '"> </span>' + html(action) + '.</p><ul data-any-object class="scope-roster">' + roster + '</ul></div>';
  }).join("");
  const button = (id, extra = "") => '<button type="button" id="scope-' + id + '" ' + extra + '>' + labels[id] + '</button>';
  const step = (control, target, expected, attribute) => ({ action: "click", control: "scope-" + control,
    verify: [{ target: "scope-" + target, expected, attribute }] });
  return {
    figure: panels,
    controls: button("limit", 'aria-pressed="true"') + button("add", 'aria-pressed="false"') + button("check", "hidden disabled data-any-primary") +
      '<div class="scope-rounds">' + button("first", 'aria-pressed="true"') + button("next", 'aria-pressed="false"') + '</div>',
    result: '<span class="scope-feedback" id="scope-feedback" tabindex="-1"><bdi id="scope-coverage"></bdi>' +
      '<span id="scope-message"></span><span id="scope-suggestion"></span></span>',
    steps: [step("add", "feedback", String(guided.members.length), "data-covered"),
      step("next", "task-1", transfer.task), step(transfer.intent, transfer.intent, "true", "aria-pressed"),
      step("check", "feedback", "fit", "data-outcome")],
    mount: mountScope, data: { cases, labels }, style,
  };
}
