import { actionButton, html } from "../recipeVisuals.mjs";

export function requireBoard(condition, correction) {
  if (!condition) throw new Error(correction);
}

export const range = n => Array.from({ length:n }, (_, i) => i);
export const subgroups = ids => ids.reduce((all, i) => [...all, ...all.map(group => [...group, i])], [[]]);
export function cell(i, value, label = value, position = "") {
  return `<button type="button" class="piece" id="move-${i}" data-move="${i}" aria-label="${html(label)}"${position}>
    <bdi>${html(value)}</bdi><small></small></button>`;
}

// This function and one family-specific reducer run inside the sandbox.
// All displayed values are text. Restore by replaying the legal moves only.
function mount({ model, limit, toggle, solution, prompt, why, labels, exchange, paint }, evaluate) {
  const get = id => document.getElementById("board-" + id);
  const surface = get("surface");
  const controls = [...surface.querySelectorAll("[data-move]")];
  const check = get("check");
  const undo = get("undo");
  const peek = get("peek");
  const review = get("review");
  const step = get("step");
  const origin = get("origin");
  const previous = window.any.initialState;
  let moves = [];
  let checked = false;
  let assisted = false;
  const read = () => evaluate(model, moves);
  function canMove(i, view) {
    return !(view.locked || []).includes(i) && (moves.length < limit || toggle && moves.includes(i));
  }
  function apply(i) {
    if (toggle && moves.includes(i)) moves = moves.filter(n => n !== i);
    else moves.push(i);
  }
  if (Array.isArray(previous?.moves) && previous.moves.length <= limit) {
    for (const i of previous.moves) {
      if (!Number.isInteger(i) || i < 0 || !document.getElementById("move-" + i) || !canMove(i, read())) break;
      apply(i);
    }
    checked = moves.length > 0 && previous.checked === true;
    assisted = previous.assisted === true;
  }
  const save = () => window.any.saveState({ moves, checked, assisted });
  function animate(element) {
    if (window.any.motion.matches) return;
    element.getAnimations().filter(a => a.id === "step").forEach(a => a.cancel());
    element.animate([{ transform:"scale(.91)" }, { transform:"scale(1.05)", offset:.6 }, { transform:"scale(1)" }],
      { id:"step", duration:265, easing:"cubic-bezier(.17,.8,.28,1)" });
  }
  function render(live, swaps, inspecting = false) {
    const result = read();
    let view = result;
    const solved = checked && view.good;
    if (review) {
      review.hidden = !solved || moves.length < 2;
      if (!inspecting) {
        step.max = String(moves.length);
        step.value = step.max;
        if (origin) origin.value = String(model.goal.start);
      }
      if (origin) {
        const start = Number(origin.value);
        surface.querySelector(".play-note").textContent = model.notesByStart[start];
        surface.parentElement.querySelector(".play-prompt").textContent = start === model.goal.start ? prompt :
          (model.fa ? "ترتیب بازدید را از این نقطه مقایسه کن." : "Compare the visit order from this starting point.");
      }
      if (!review.hidden) {
        const start = Number(origin?.value);
        const sequence = origin ? model.traces[start] : moves;
        const replayModel = origin ? { ...model, goal:{...model.goal,start}, solution:sequence } : model;
        view = evaluate(replayModel,sequence.slice(0,Number(step.value)));
        get("position").textContent = step.value + " / " + step.max;
      }
    }
    surface.dataset.count = moves.length;
    surface.dataset.solved = String(solved);
    const active = view.hot ?? (inspecting ? moves.slice(0,Number(step.value)) : moves);
    for (const button of controls) {
      const i = Number(button.dataset.move);
      const on = active.includes(i);
      const tag = view.tags?.[i] ?? "";
      const value = view.text?.[i];
      const changed = button.getAttribute("aria-pressed") !== String(on) || button.lastElementChild.textContent !== String(tag) ||
        value != null && button.firstElementChild.textContent !== String(value);
      if (value != null) button.firstElementChild.textContent = value;
      button.lastElementChild.textContent = tag;
      if (view.names?.[i]) button.setAttribute("aria-label", view.names[i]);
      button.setAttribute("aria-pressed", String(on));
      // Keep focus on the last piece even when it can no longer be played.
      button.setAttribute("aria-disabled", String(solved || !canMove(i, view)));
      button.dataset.tone = view.tones?.[i] || "";
      if (live && changed && !swaps) animate(button);
    }
    surface.querySelectorAll("[data-segment]").forEach(segment => {
      segment.classList.toggle("used", (view.lines ?? []).includes(Number(segment.dataset.segment)));
    });
    surface.querySelectorAll("[data-display]").forEach(item => {
      const value = view.display?.[Number(item.dataset.display)];
      const text = peek && !solved && value!=null && peek.getAttribute("aria-pressed") !== "true" ? "●" : String(value ?? "");
      if (item.textContent === text) return;
      item.textContent = text;
      item.classList.toggle("filled", Boolean(text));
      if (live && text) animate(item);
    });
    const trace = get("trace");
    if (trace) trace.setAttribute("d", view.trace ?? "");
    const readout = get("readout");
    readout.textContent = view.readout ?? "";
    get("feedback").textContent = !checked ? "" : solved ? labels.ok + " " + (result.explanation ?? why) : view.issue;
    check.hidden = undo.hidden = solved;
    if (peek) peek.hidden = solved;
    undo.disabled = !moves.length;
    check.disabled = !moves.length || checked;
  }
  if (step) step.oninput = () => render(true,false,true);
  if (origin) origin.onchange = () => {
    step.value = "1";
    render(true,false,true);
    step.focus({preventScroll:true});
  };
  function update(added = true) {
    checked = false;
    const swaps = added && exchange && moves.length && moves.length%2 === 0 && !window.any.motion.matches;
    const pair = swaps && moves.slice(-2).map(i => document.getElementById("move-" + i));
    const incoming = pair && pair.map(b => b.getBoundingClientRect()).reverse();
    render(true,swaps);
    if (pair) pair.forEach((element,i) => {
      const box = element.getBoundingClientRect();
      const x = incoming[i].left - box.left + (incoming[i].width - box.width)/2;
      const y = incoming[i].top - box.top + (incoming[i].height - box.height)/2;
      element.getAnimations().filter(a => a.id === "step").forEach(a => a.cancel());
      element.animate([{transform:"translate("+x+"px,"+y+"px)"},
        {transform:"translate("+(x*.43)+"px,"+(y*.43+(i ? 12 : -12))+"px) scale(1.05)"},
        {transform:"none"}],{id:"step",duration:320,easing:"cubic-bezier(.22,.75,.22,1)"});
    });
    save();
  }
  // Keep taps and keyboard activation native. A stroke toggles each crossed
  // square once, even if the pointer doubles back.
  let stroke;
  if (paint) {
    surface.onpointerdown = event => {
      const first = event.target.closest("[data-move]");
      if (!event.isPrimary || event.button || !first || first.getAttribute("aria-disabled") === "true") return;
      stroke = { id:event.pointerId, first, seen:new Set() };
    };
    surface.onpointermove = event => {
      if (!stroke || stroke.id !== event.pointerId || !event.buttons) return;
      const cell = document.elementFromPoint(event.clientX,event.clientY)?.closest("[data-move]");
      if (!cell || !surface.contains(cell) || stroke.seen.has(cell) || (!stroke.seen.size && cell === stroke.first)) return;
      for (const tile of [stroke.first,cell]) {
        if (stroke.seen.has(tile)) continue;
        stroke.seen.add(tile);
        apply(Number(tile.dataset.move));
      }
      update();
    };
    surface.onpointercancel = () => { stroke = null; };
  }
  surface.addEventListener("click", event => {
    if (paint && event.detail && stroke?.seen.size) { stroke = null; return; }
    const button = event.target.closest("[data-move]");
    if (!button || button.getAttribute("aria-disabled") === "true") return;
    apply(Number(button.dataset.move));
    update();
  });
  surface.onkeydown = event => {
    const columns = Number(event.target.parentElement?.dataset.cols || 0);
    const delta = { ArrowRight:1, ArrowLeft:-1, ArrowUp:-columns, ArrowDown:columns }[event.key];
    if (!delta || !event.target.matches("[data-move]")) return;
    event.preventDefault();
    controls[controls.indexOf(event.target) + delta]?.focus({ preventScroll:true });
  };
  undo.onclick = () => {
    const i = moves.pop();
    update(false);
    if (undo.disabled) document.getElementById("move-" + i)?.focus({ preventScroll:true });
  };
  if (peek) peek.onclick = () => {
    const reveal = peek.getAttribute("aria-pressed") !== "true";
    peek.setAttribute("aria-pressed", String(reveal));
    peek.textContent = model.fa ? (reveal ? "پنهان" : "نمایش") : (reveal ? "Hide" : "Peek");
    if (reveal) assisted = true;
    render(true);
    save();
  };
  get("reset").onclick = () => {
    moves = [];
    assisted = false;
    if (peek) {
      peek.setAttribute("aria-pressed","false");
      peek.textContent = model.fa ? "نمایش" : "Peek";
    }
    update();
    controls.find(c => c.getAttribute("aria-disabled") !== "true")?.focus({ preventScroll:true });
  };
  check.onclick = () => {
    if (!moves.length || checked) return;
    const view = read();
    if (assisted) window.any.markHelp("hint");
    const describe = sequence => sequence.map(i => model.labels[i]).join(toggle ? " · " : " → ");
    const answer = describe(moves);
    window.any.check({ question:prompt, answer, expected:view.good ? answer : describe(solution) });
    assisted ||= !view.good;
    checked = true;
    render(true);
    save();
    get("feedback").focus({preventScroll:true});
    if (view.good) window.any.complete({ outcome:"correct" });
  };
  render(false);
}

const style = `
  html .recipe > figure:has(.play-board) { display:grid; gap:.68rem; background:transparent; padding:0; }
  .play-prompt { color:var(--lab-ink); line-height:1.45; font-weight:550; }
  .play-board { min-inline-size:0; width:100%; display:grid; gap:.9rem; font-variant-numeric:tabular-nums;
    --shade:color-mix(in srgb,var(--lab-active) 13%,var(--lab-paper));
    --other:color-mix(in srgb,var(--lab-compare) 16%,var(--lab-paper)); }
  .play-board .piece { display:grid; align-content:center; justify-items:center; gap:0; min-width:0; min-height:36px;
    background:var(--lab-paper); color:var(--lab-ink); box-shadow:none; border:1px solid var(--lab-grid);
    border-radius:.72rem; font:inherit; font-size:clamp(.83rem,3.8vw,1.05rem); line-height:1.22;
    padding:.3rem; overflow-wrap:anywhere; cursor:pointer; touch-action:manipulation; }
  .play-board .piece[aria-pressed=true] { background:var(--shade); border-color:var(--lab-active); }
  .play-board .piece[data-tone=b] { background:var(--other); border-color:var(--lab-compare); }
  .play-board .piece[data-tone=c] { background:var(--lab-ink); color:var(--lab-paper); }
  .play-board .piece[aria-disabled=true] { cursor:default; }
  .play-board .piece:focus-visible { outline:2px solid var(--lab-active); outline-offset:3px; z-index:4; }
  .play-board .piece small { font-size:.73rem; font-weight:600; }
  .play-board .piece small:empty { display:none; }
  .play-board [data-display].filled { background:var(--shade); color:var(--lab-ink); }
  .play-note,#board-readout { text-align:center; font-size:.9rem; line-height:1.45; overflow-wrap:anywhere; }
  .play-note { color:var(--lab-muted); }
  #board-readout { font-variant-numeric:tabular-nums; min-height:1.5em; color:var(--lab-ink); }
  .play-board svg { display:block; width:100%; overflow:visible; }
  .play-board line { stroke:var(--lab-muted); stroke-width:1.25; }
  #board-review { display:flex; flex-wrap:wrap; align-items:center; gap:.55rem; margin-inline:auto; width:min(100%,26rem);
    font-size:.84rem; color:var(--lab-ink); font-variant-numeric:tabular-nums; }
  #board-review[hidden] { display:none; }
  #board-review label { display:flex; align-items:center; gap:.4rem; }
  #board-review select { padding:.15rem 1.65rem .15rem .55rem; min-height:32px; min-width:3.75rem; width:auto; font:inherit; }
  #board-review input { flex:1 1 5rem; min-width:4rem; width:auto; accent-color:var(--lab-active); }
  .play-board line.used,#board-trace { fill:none; stroke:var(--lab-active); stroke-width:3; stroke-linecap:round; stroke-linejoin:round; }
  @media (hover:hover) { .play-board .piece[aria-disabled=false]:hover { border-color:var(--lab-active); } }
  @media (prefers-reduced-motion:no-preference) {
    .play-board .piece,.play-board line { transition:background-color .19s,border-color .2s,stroke .18s,stroke-width .18s; }
    .play-board .piece[aria-disabled=false]:active { scale:.95; }
  }
`;

export function makeBoard(recipe, build) {
  const { prompt, why } = recipe;
  const fa = recipe.lang === "fa";
  const { art, note, model, evaluate, solution, css, exchange, paint, limit = model.labels.length, toggle = false } = build(recipe, fa);
  requireBoard(solution?.length && solution.length <= limit, "Supply a reachable, non-empty challenge.");
  const steps = [];
  const moves = [];
  for (const index of solution) {
    const view = evaluate(model, moves);
    requireBoard(!view.locked?.includes(index) && model.labels[index] != null, "Make every move playable.");
    moves.push(index);
    if (moves.length <= 7) steps.push({ action:"click", control:"move-" + index, verify:[
      { target:"board-surface", attribute:"data-count", expected:String(moves.length) },
    ] });
  }
  requireBoard(evaluate(model, moves).good, "The target is not reachable with these pieces.");
  if (moves.length <= 7) steps.push({ action:"click", control:"board-check", verify:[
    { target:"board-surface", attribute:"data-solved", expected:"true" },
  ] });
  const labels = fa ? { ok:"درست است.", check:"بررسی پاسخ", reset:"از اول", undo:"برگشت" } :
    { ok:"Correct.", check:"Check answer", reset:"Start over", undo:"Undo" };
  const sequential = recipe.kind === "rule-lab" || ["visit","path","swap","heap","merge","subsequence","route"].includes(recipe.goal?.type);
  const replay = fa ? "مرور گام‌ها" : "Review steps";
  const source = model.traces ? `<label>${fa ? "شروع از" : "Replay from"}
    <select id="board-origin">${model.nodes.map((name,i)=>`<option value="${i}">${html(name)}</option>`).join("")}</select></label>` : html(replay);
  const review = sequential ? `<div id="board-review" hidden>${source}
    <input id="board-step" type="range" min="0" max="${solution.length}" value="${solution.length}" aria-label="${replay}">
    <span id="board-position"></span></div>` : "";
  return {
    figure:`<div class="play-prompt">${html(prompt)}</div>
      <div id="board-surface" class="play-board" data-any-object dir="ltr">
        ${note ? `<div class="play-note" dir="auto">${html(note)}</div>` : ""}${art}
      </div>${review}<div id="board-readout" dir="auto" aria-live="polite"></div>`,
    controls:`<div class="scene-actions scene-actions--end">${actionButton("board-undo",labels.undo,"undo",{iconOnly:true})}
      ${actionButton("board-check",labels.check,"check",{primary:true})}${actionButton("board-reset",labels.reset,"reset")}</div>`,
    result:'<span id="board-feedback" tabindex="-1" dir="auto"></span>',
    data:{ model, limit, toggle, solution, labels, prompt, why, exchange, paint }, mount, helper:evaluate, steps, style:style + css,
  };
}
