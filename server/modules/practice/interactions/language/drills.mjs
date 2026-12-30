import { actionButton, html } from "../../recipeVisuals.mjs";
import { recallFeedback } from "./recallFeedback.mjs";

function mountMatch({ pairs }) {
  const get = id => document.getElementById(id);
  const board = get("match-board");
  const links = get("match-links");
  const controls = [...board.querySelectorAll("button")];
  const saved = window.any.initialState;
  const done = new Set(Array.isArray(saved?.done) ? saved.done.filter(index => Number.isInteger(index) && pairs[index]) : []);
  let selected = null;
  const result = text => { get("match-feedback").textContent = text; };
  const save = () => window.any.saveState({ done: [...done], completed: done.size === pairs.length });
  const preview = get("match-preview");
  const easing = getComputedStyle(board).getPropertyValue("--ease-out").trim() || "ease-out";
  function connect(path, from, to, box) {
    // Use the physical inner edges even when the surrounding lesson is RTL.
    const forward = from.left < to.left;
    const x1 = (forward ? from.right : from.left) - box.left;
    const x2 = (forward ? to.left : to.right) - box.left;
    const y1 = from.top + from.height / 2 - box.top;
    const y2 = to.top + to.height / 2 - box.top;
    const center = (x1 + x2) / 2;
    path.setAttribute("d", "M" + x1 + " " + y1 + "C" + center + " " + y1 + " " + center + " " + y2 + " " + x2 + " " + y2);
  }
  function draw(newPair, reverse) {
    const box = board.getBoundingClientRect();
    if (!box.width || !box.height) return;
    links.setAttribute("viewBox", "0 0 " + box.width + " " + box.height);
    for (const index of done) {
      const a = get("match-left-" + index);
      const b = get("match-right-" + index);
      let path = links.querySelector('[data-pair="' + index + '"]');
      if (!path) {
        path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.dataset.pair = String(index);
        links.prepend(path);
      }
      connect(path, a.getBoundingClientRect(), b.getBoundingClientRect(), box);
      if (index !== newPair || window.any.motion.matches) continue;
      const length = path.getTotalLength();
      path.animate([{ strokeDasharray:String(length), strokeDashoffset:String(reverse ? -length : length) },
        { strokeDasharray:String(length), strokeDashoffset:"0" }], { duration:220, easing });
      (reverse ? a : b).animate([{ scale:"1" }, { scale:".97", offset:.45 }, { scale:"1" }], { duration:200, easing });
    }
  }
  let candidate;
  function showTarget(origin, target, event) {
    candidate?.removeAttribute("data-target");
    candidate = target && origin && target.dataset.side !== origin.dataset.side && !done.has(Number(target.dataset.index)) ? target : null;
    candidate?.setAttribute("data-target", "");
    if (!origin || (!candidate && !event)) return preview.removeAttribute("d");
    const end = candidate?.getBoundingClientRect() ?? { left:event.clientX, right:event.clientX, top:event.clientY, height:0 };
    connect(preview, origin.getBoundingClientRect(), end, board.getBoundingClientRect());
  }
  function render(newPair, reverse) {
    for (const button of controls) {
      const matched = done.has(Number(button.dataset.index));
      button.setAttribute("aria-pressed", String(button === selected || matched));
      button.setAttribute("aria-disabled", String(matched));
      button.tabIndex = matched ? -1 : 0;
      button.toggleAttribute("data-matched", matched);
    }
    get("match-progress").textContent = done.size + " / " + pairs.length + " matched";
    get("match-reset").disabled = !done.size && !selected;
    showTarget(null);
    draw(newPair, reverse);
  }
  function choose(button) {
    if (done.has(Number(button.dataset.index))) return;
    const status = get("scene-result");
    let focus;
    if (button === selected || !selected || selected.dataset.side === button.dataset.side) {
      selected = button === selected ? null : button;
      status.removeAttribute("data-tone");
      result("");
    } else if (selected.dataset.index === button.dataset.index) {
      const index = Number(button.dataset.index);
      window.any.check({ question: pairs[index].left, answer: pairs[index].right, expected: pairs[index].right });
      done.add(index);
      if (done.size === pairs.length) window.any.complete?.({ outcome: "correct" });
      selected = null;
      status.dataset.tone = "success";
      result(pairs[index].reason);
      focus = controls.find(candidate => !done.has(Number(candidate.dataset.index))) ?? get("match-reset");
    } else {
      const left = Number((selected.dataset.side === "left" ? selected : button).dataset.index);
      const right = Number((selected.dataset.side === "right" ? selected : button).dataset.index);
      window.any.check({ question: pairs[left].left, answer: pairs[right].right, expected: pairs[left].right });
      status.dataset.tone = "hint";
      result("Try a different match for " + selected.textContent.trim() + ".");
    }
    render(focus ? Number(button.dataset.index) : undefined, button.dataset.side === "left");
    save();
    focus?.focus({ preventScroll: true });
  }
  // Tapping or using the keyboard works alongside drag. Wait for horizontal intent
  // before capture so vertical touch gestures still scroll the lesson.
  let drag;
  function finishDrag(event) {
    if (event.pointerId !== drag?.id) return;
    const { start, active } = drag;
    drag = null;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest(".match-column button");
    showTarget(null);
    if (event.type !== "pointerup" || !active || !target || target.dataset.side === start.dataset.side || done.has(Number(target.dataset.index))) return;
    selected = start;
    choose(target);
  }
  board.onpointerdown = event => {
    const start = event.target.closest("button");
    if (!start || !event.isPrimary || event.button || done.has(Number(start.dataset.index))) return;
    drag = { start, id:event.pointerId, x:event.clientX, active:false };
  };
  board.onpointerleave = event => {
    if (drag?.id === event.pointerId && !drag.active) drag = null;
  };
  board.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.active && Math.abs(event.clientX - drag.x) < 6) return;
    if (!drag.active) {
      board.setPointerCapture(event.pointerId);
      drag.active = true;
    }
    const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest(".match-column button");
    showTarget(drag.start, hit, event);
  };
  board.onpointerup = board.onpointercancel = board.onlostpointercapture = finishDrag;
  controls.forEach(button => {
    button.onclick = () => choose(button);
    button.onfocus = button.onpointerenter = () => { if (!drag) showTarget(selected, button); };
    button.onblur = button.onpointerleave = () => { if (!drag) showTarget(null); };
  });
  get("match-reset").onclick = () => {
    selected = null;
    done.clear();
    links.replaceChildren(preview);
    result("");
    get("scene-result").removeAttribute("data-tone");
    render();
    save();
    controls[0].focus();
  };
  new ResizeObserver(() => draw()).observe(board);
  render();
}

export function matchLab({ prompt, pairs, exampleLang }) {
  const positions = pairs.map((_, index) => index);
  const right = positions.toReversed();
  if (right.length % 2) [right[0], right[(right.length - 1) / 2]] = [right[(right.length - 1) / 2], right[0]];
  const column = (side, order) => `<div class="match-column" role="group" aria-label="${side === "left" ? "Left items" : "Right items"}">${order.map(index =>
    `<button id="match-${side}-${index}" type="button" dir="auto"${side === "left" && exampleLang ? ' lang="' + html(exampleLang) + '"' : ""}
      aria-pressed="false" data-side="${side}" data-index="${index}">${html(pairs[index][side])}</button>`).join("")}</div>`;
  return {
    figure: `<figcaption>${html(prompt)}</figcaption><div id="match-board" data-any-object>
      <svg id="match-links" aria-hidden="true"><path id="match-preview"/></svg>${column("left", positions)}${column("right", right)}
    </div>`,
    controls: '<div class="scene-actions match-toolbar"><span id="match-progress"></span>' +
      actionButton("match-reset", "Reset pairs", "reset") + '</div>',
    result: '<span id="match-feedback"></span>',
    style: drillStyle,
    mount: mountMatch,
    data: { pairs },
    steps: [
      { action: "click", control: "match-left-0", verify: [{ target: "match-left-0", attribute: "aria-pressed", expected: "true" }] },
      { action: "click", control: "match-right-1", verify: [{ target: "scene-result", attribute: "data-tone", expected: "hint" }] },
      { action: "click", control: "match-right-0", verify: [{ target: "match-progress", expected: "1 / " + pairs.length + " matched" }] },
    ],
  };
}

function mountGap({ rounds, exampleLang, lang }, diagnose) {
  const get = id => document.getElementById(id);
  const normalize = value => value.normalize("NFKC").trim().toLocaleLowerCase(exampleLang).replace(/[‘’]/gu, "'").replace(/\s+/gu, " ");
  const field = get("gap-answer");
  const bank = get("gap-bank");
  const output = get("scene-result");
  const next = get("gap-next");
  const restart = get("gap-restart");
  const checkButton = get("gap-check");
  const listen = get("gap-listen");
  const transcriptToggle = get("gap-transcript-toggle");
  const transcript = get("gap-transcript");
  let flight;
  function sizeAnswer() {
    const choices = rounds[index].choices;
    const characters = choices?.length ? Math.max(...choices.map(choice => [...choice].length)) : [...field.value].length;
    field.style.setProperty("--gap-width", Math.max(7, Math.min(22, characters + 1)) + "ch");
  }
  function chooseWord(button, choice, event) {
    flight?.cancel();
    flight = undefined;
    field.removeAttribute("data-gap-flying");
    const moving = event.detail > 0 && !window.any.motion.matches;
    const origin = moving && button.getBoundingClientRect();
    field.value = choice;
    field.dispatchEvent(new Event("input"));
    if (event.detail === 0) field.focus({ preventScroll: true });
    if (!origin?.width) return;
    const target = field.getBoundingClientRect();
    const tile = document.createElement("span");
    tile.className = "gap-flying-word";
    tile.textContent = choice;
    tile.dir = "auto";
    tile.setAttribute("aria-hidden", "true");
    const type = getComputedStyle(field);
    tile.style.font = type.font;
    tile.style.letterSpacing = type.letterSpacing;
    tile.style.maxWidth = target.width + "px";
    tile.style.overflow = "hidden";
    tile.style.left = (target.x + target.width / 2) + "px";
    tile.style.top = (target.y + target.height / 2) + "px";
    document.body.append(tile);
    field.setAttribute("data-gap-flying", "");
    const dx = origin.x + origin.width / 2 - target.x - target.width / 2;
    const dy = origin.y + origin.height / 2 - target.y - target.height / 2;
    const lift = Math.min(24, Math.hypot(dx, dy) * .2);
    flight = tile.animate([
      { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px)` },
      { transform: `translate(-50%, -50%) translate(${dx * .5}px, ${dy * .5 - lift}px) scale(1.06)`, offset: .5 },
      { transform: "translate(-50%, -50%)" },
    ], { duration: 260, easing: type.getPropertyValue("--ease-out").trim() || "ease-out" });
    const current = flight;
    const cleanup = () => {
      tile.remove();
      if (flight !== current) return;
      field.removeAttribute("data-gap-flying");
      flight = undefined;
    };
    void current.finished.then(cleanup, cleanup);
  }
  const saved = window.any.initialState;
  const entries = rounds.map((_, slot) => ({
    answer: typeof saved?.entries?.[slot]?.answer === "string" ? saved.entries[slot].answer.slice(0, 100) : "",
    checked: saved?.entries?.[slot]?.checked === true,
    helped: saved?.entries?.[slot]?.helped === true,
  }));
  let index = Number.isInteger(saved?.index) && entries[saved.index] ? saved.index : 0;
  const correctAt = (slot) => rounds[slot].accept.some(answer => normalize(answer) === normalize(entries[slot].answer));
  const save = () => window.any.saveState({ index, entries, completed: entries.every((entry, slot) => entry.checked && correctAt(slot)) });
  function markChoice() {
    for (const button of bank.children) {
      button.setAttribute("aria-pressed", String(button.textContent === field.value));
    }
  }
  function feedback() {
    const round = rounds[index];
    const checked = entries[index].checked;
    const correct = checked && correctAt(index);
    if (checked) {
      output.dataset.tone = correct ? "success" : "hint";
      get("gap-feedback").textContent = correct ? round.reason :
        diagnose(normalize(field.value), round.accept.map(normalize), lang) || round.hint;
      field.setAttribute("aria-invalid", String(!correct));
    } else {
      output.removeAttribute("data-tone");
      get("gap-feedback").textContent = "";
      field.removeAttribute("aria-invalid");
    }
    next.hidden = !correct || index + 1 === rounds.length;
    restart.hidden = !correct || index + 1 !== rounds.length;
    checkButton.hidden = correct;
    checkButton.disabled = checked || !field.value.trim();
  }
  function render() {
    flight?.cancel();
    const round = rounds[index];
    get("gap-before").textContent = round.before ?? "";
    get("gap-after").textContent = round.after ?? "";
    get("gap-progress").textContent = (index + 1) + " / " + rounds.length;
    get("gap-progress").hidden = rounds.length === 1;
    field.value = entries[index].answer;
    sizeAnswer();
    listen.hidden = !round.audio;
    transcriptToggle.hidden = !round.audio;
    transcriptToggle.setAttribute("aria-expanded", "false");
    transcript.hidden = true;
    transcript.textContent = round.audio ?? "";
    feedback();
    bank.replaceChildren(...(round.choices ?? []).map(choice => {
      const button = document.createElement("button");
      button.type = "button";
      button.dir = "auto";
      button.textContent = choice;
      button.onclick = event => chooseWord(button, choice, event);
      return button;
    }));
    markChoice();
  }
  function check() {
    if (!field.value.trim()) { field.focus(); return; }
    const entry = entries[index];
    if (entry.checked) return;
    const round = rounds[index];
    entry.answer = field.value;
    entry.checked = true;
    const correct = correctAt(index);
    if (entry.helped) window.any.markHelp("hint");
    window.any.check({ question: `${round.before ?? ""} ___ ${round.after ?? ""}`.trim(), answer: normalize(entry.answer),
      expected: round.accept.map(normalize), mode:"words", misconception:round.hint });
    if (!correct) entry.helped = true;
    if (entries.every(value => value.checked)) {
      window.any.complete?.({ outcome: entries.every((_, slot) => correctAt(slot)) ? "correct" : "incorrect" });
    }
    feedback();
    save();
    if (correct) (next.hidden ? restart : next).focus({ preventScroll: true });
    else {
      field.focus({ preventScroll:true });
      field.select();
    }
  }
  checkButton.onclick = check;
  field.addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    check();
  });
  field.addEventListener("input", () => {
    flight?.cancel();
    sizeAnswer();
    markChoice();
    entries[index].answer = field.value;
    entries[index].checked = false;
    feedback();
    save();
  });
  listen.onclick = () => {
    if (window.any.soundMuted()) {
      get("gap-feedback").textContent = "Enable sound to hear the sentence.";
      return;
    }
    window.any.speak(rounds[index].audio, exampleLang);
  };
  transcriptToggle.onclick = () => {
    transcript.hidden = !transcript.hidden;
    transcriptToggle.setAttribute("aria-expanded", String(!transcript.hidden));
    if (!transcript.hidden) { entries[index].helped = true; save(); }
  };
  next.onclick = () => {
    if (!entries[index + 1]) return;
    index++;
    render();
    save();
    (bank.firstElementChild ?? field).focus({ preventScroll:true });
    if (!window.any.motion.matches) {
      field.closest(".gap-stage").animate([{ opacity:.45, translate:"8px 0" }, { opacity:1, translate:"0 0" }],
        { duration:180, easing:"ease-out" });
    }
  };
  restart.onclick = () => {
    entries.forEach(entry => Object.assign(entry, { answer: "", checked: false, helped: false }));
    index = 0;
    render();
    save();
    field.focus();
  };
  render();
}

export function gapLab({ prompt, rounds, exampleLang = "en", lang }) {
  return {
    figure: `<figcaption>${html(prompt)}</figcaption>
      <div class="gap-stage" data-any-object><div class="gap-top"><span id="gap-progress"></span>
        <div class="scene-actions">
          ${actionButton("gap-listen", "Listen to the sentence", "listen", { hidden: true, iconOnly: true })}
          ${actionButton("gap-transcript-toggle", "Transcript", "transcript", { hidden: true })}
        </div></div>
        <p id="gap-transcript" lang="${html(exampleLang)}" dir="auto" hidden></p>
        <div class="gap-line" lang="${html(exampleLang)}" dir="auto"><span id="gap-before"></span> <input id="gap-answer" aria-label="Missing words" dir="auto" type="text" maxlength="100"
          autocapitalize="off" autocomplete="off" spellcheck="false"> <span id="gap-after"></span></div>
        <div id="gap-bank" lang="${html(exampleLang)}" aria-label="Word bank"></div>
      </div>`,
    controls: '<div class="scene-actions scene-actions--end">' + actionButton("gap-check", "Check answer", "check", { primary: true }) +
      actionButton("gap-next", "Next sentence", "next", { primary: true, hidden: true }) +
      actionButton("gap-restart", "Start over", "reset", { hidden: true }) + '</div>',
    result: '<span id="gap-feedback"></span>',
    style: drillStyle,
    mount: mountGap, helper:recallFeedback,
    data: { rounds, exampleLang, lang },
    steps: [
      { action: "input", control: "gap-answer", value: rounds[0].accept[0],
        verify: [{ target: "gap-answer", attribute: "value", expected: rounds[0].accept[0] }] },
      { action: "click", control: "gap-check", verify: [{ target: "gap-feedback", expected: rounds[0].reason }] },
    ],
  };
}

const drillStyle = `
  .recipe:is([data-scene-kind=gap-lab],[data-scene-kind=match-lab]) [data-any-figure] {
    display:grid; gap:var(--space-2); padding:0; background:none; overflow:visible; border-radius:0;
  }
  .recipe:is([data-scene-kind=gap-lab],[data-scene-kind=match-lab]) figcaption { margin:0; color:var(--body-ink); font-size:.875rem; line-height:1.45 }
  .recipe:is([data-scene-kind=gap-lab],[data-scene-kind=match-lab]) [data-any-result]:has(span:empty) { display:none }
  .recipe #match-board { position:relative; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:clamp(32px,11%,76px) }
  .recipe #match-links { position:absolute; inset:0; inline-size:100%; block-size:100%; pointer-events:none; overflow:visible }
  .recipe #match-links path { fill:none; stroke:var(--success-line); stroke-width:2.5; stroke-linecap:round }
  .recipe #match-links #match-preview { stroke:var(--primary); stroke-dasharray:4 5 }
  .recipe .match-column button[data-target] { background:var(--accent); border-color:var(--primary); box-shadow:inset 0 0 0 1px var(--primary) }
  .recipe .match-column { display:grid; gap:var(--space-2); grid-auto-rows:1fr; position:relative; min-inline-size:0 }
  .recipe .match-column button { touch-action:pan-y pinch-zoom; user-select:none; cursor:grab; text-align:start; min-block-size:var(--control-size); white-space:normal; overflow-wrap:anywhere; padding:.45rem .6rem }
  .recipe .match-column button[data-matched] { cursor:default; color:var(--success-ink); border-color:var(--success-line); background:var(--success-fill); opacity:1 }
  .recipe .match-column button[data-matched]::after { content:"✓"; padding-inline-start:.35rem }
  .recipe :is(#match-progress,#gap-progress) { color:var(--muted); font-size:.78rem; font-variant-numeric:tabular-nums }
  .recipe .match-toolbar { justify-content:space-between; inline-size:100% }
  .recipe .gap-stage { display:grid; gap:var(--space-3); padding:var(--space-3); background:var(--stage); border-radius:var(--radius-control); min-inline-size:0 }
  .recipe .gap-top { display:flex; align-items:center; justify-content:space-between; gap:var(--space-2) }
  .recipe .gap-top:not(:has(#gap-progress:not([hidden]),button:not([hidden]))) { display:none }
  .recipe .gap-line { font-size:clamp(1.02rem,2cqw,1.22rem); line-height:1.95; overflow-wrap:anywhere }
  .recipe #gap-answer { display:inline-block; inline-size:min(100%,var(--gap-width,7ch)); min-block-size:1.7em; padding:.06em .08em; color:var(--ink);
    background:transparent; border:0; border-block-end:2px solid var(--focus); border-radius:0;
    font:inherit; line-height:1.2; margin:0; vertical-align:baseline; text-align:center }
  .recipe #gap-answer:focus-visible { outline:0; border-block-end-color:var(--primary); box-shadow:0 2px 0 var(--primary); }
  .recipe #gap-answer[data-gap-flying] { color:transparent; caret-color:transparent; }
  .gap-flying-word { position:fixed; z-index:12; pointer-events:none; white-space:nowrap; color:var(--ink);
    background:transparent; font-family:var(--font-ui); font-size:clamp(1.02rem,2cqw,1.22rem); line-height:1.2; }
  .recipe #gap-answer[aria-invalid=true] { border-color:var(--notice-line) }
  .recipe #gap-answer[aria-invalid=false] { border-color:var(--success-line) }
  .recipe #gap-bank { display:flex; flex-wrap:wrap; gap:var(--space-2) }
  .recipe #gap-bank button[aria-pressed=true] { color:var(--on-accent); background:var(--accent); border-color:var(--accent-line) }
  .recipe #gap-bank:empty { display:none }
  @media (prefers-reduced-motion:no-preference) {
    html:not([data-practice-motion=reduced]) .recipe :is(#gap-bank button,.match-column button) {
      transition:background-color var(--press-duration) ease-out,border-color var(--press-duration) ease-out,box-shadow var(--press-duration) ease-out;
    }
    html:not([data-practice-motion=reduced]) #gap-transcript:not([hidden]) { animation:gap-reveal var(--disclosure-duration) var(--ease-out); }
  }
  @keyframes gap-reveal { from { opacity:.35; translate:0 3px; } }
  .recipe #gap-transcript { margin:0; font-size:.84rem; color:var(--body-ink); padding:var(--space-2) var(--space-3);
    background:var(--paper); border-radius:var(--radius-control) }
`;
