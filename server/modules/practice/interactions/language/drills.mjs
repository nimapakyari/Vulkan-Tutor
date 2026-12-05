import { actionButton, html } from "../../recipeVisuals.mjs";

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
  function draw() {
    const box = board.getBoundingClientRect();
    links.setAttribute("viewBox", "0 0 " + box.width + " " + box.height);
    links.replaceChildren(...[...done].map(index => {
      const a = get("match-left-" + index).getBoundingClientRect();
      const b = get("match-right-" + index).getBoundingClientRect();
      const x1 = a.right - box.left, x2 = b.left - box.left;
      const y1 = a.top + a.height / 2 - box.top, y2 = b.top + b.height / 2 - box.top;
      const center = (x1 + x2) / 2;
      const force = document.createElementNS("http://www.w3.org/2000/svg", "path");
      force.setAttribute("d", "M" + x1 + " " + y1 + "C" + center + " " + y1 + " " + center + " " + y2 + " " + x2 + " " + y2);
      return force;
    }));
  }
  function render() {
    for (const button of controls) {
      const matched = done.has(Number(button.dataset.index));
      button.setAttribute("aria-pressed", String(button === selected || matched));
      button.setAttribute("aria-disabled", String(matched));
      button.tabIndex = matched ? -1 : 0;
      button.toggleAttribute("data-matched", matched);
    }
    get("match-progress").textContent = done.size + " / " + pairs.length + " matched";
    get("match-reset").disabled = !done.size && !selected;
    draw();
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
    render();
    save();
    focus?.focus({ preventScroll: true });
  }
  controls.forEach(button => { button.onclick = () => choose(button); });
  get("match-reset").onclick = () => {
    selected = null;
    done.clear();
    result("");
    get("scene-result").removeAttribute("data-tone");
    render();
    save();
    controls[0].focus();
  };
  new ResizeObserver(draw).observe(board);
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
      <svg id="match-links" aria-hidden="true"></svg>${column("left", positions)}${column("right", right)}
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

function mountGap({ rounds, exampleLang }) {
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
    const moving = event.detail > 0 && !window.any.motion.matches;
    const origin = moving && button.getBoundingClientRect();
    field.value = choice;
    field.dispatchEvent(new Event("input"));
    field.focus({ preventScroll: true });
    if (!origin?.width) return;
    const target = field.getBoundingClientRect();
    const tile = document.createElement("span");
    tile.className = "gap-flying-word";
    tile.textContent = choice;
    tile.dir = "auto";
    tile.setAttribute("aria-hidden", "true");
    tile.style.left = (target.x + target.width / 2) + "px";
    tile.style.top = (target.y + target.height / 2) + "px";
    document.body.append(tile);
    field.setAttribute("data-gap-flying", "");
    const dx = origin.x + origin.width / 2 - target.x - target.width / 2;
    const dy = origin.y + origin.height / 2 - target.y - target.height / 2;
    flight = tile.animate([
      { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px)` },
      { transform: "translate(-50%, -50%)", opacity: .95 },
    ], { duration: 180, easing: getComputedStyle(field).getPropertyValue("--ease-out").trim() || "ease-out" });
    const current = flight;
    const cleanup = () => { tile.remove(); if (flight === current) field.removeAttribute("data-gap-flying"); };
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
  function feedback() {
    const round = rounds[index];
    const checked = entries[index].checked;
    const correct = checked && correctAt(index);
    if (checked) {
      output.dataset.tone = correct ? "success" : "hint";
      get("gap-feedback").textContent = correct ? round.reason : round.hint;
      field.setAttribute("aria-invalid", String(!correct));
    } else {
      output.removeAttribute("data-tone");
      get("gap-feedback").textContent = "";
      field.removeAttribute("aria-invalid");
    }
    next.hidden = !correct || index + 1 === rounds.length;
    restart.hidden = !correct || index + 1 !== rounds.length;
    checkButton.hidden = correct;
  }
  function render() {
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
  }
  function check() {
    if (!field.value.trim()) { field.focus(); return; }
    const entry = entries[index];
    if (entry.checked && correctAt(index)) return;
    const round = rounds[index];
    entry.answer = field.value;
    entry.checked = true;
    const correct = correctAt(index);
    if (entry.helped) window.any.markHelp("hint");
    window.any.answer({ question: `${round.before ?? ""} ___ ${round.after ?? ""}`.trim(), answer: entry.answer,
      expected: round.accept.join(" / "), correct });
    if (!correct) entry.helped = true;
    if (entries.every(value => value.checked)) {
      window.any.complete?.({ outcome: entries.every((_, slot) => correctAt(slot)) ? "correct" : "incorrect" });
    }
    feedback();
    save();
    if (correct) (next.hidden ? restart : next).focus({ preventScroll: true });
  }
  checkButton.onclick = check;
  field.addEventListener("keydown", event => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    check();
  });
  field.addEventListener("input", () => {
    sizeAnswer();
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
  next.onclick = () => { if (!entries[index + 1]) return; index++; render(); save(); field.focus(); };
  restart.onclick = () => {
    entries.forEach(entry => Object.assign(entry, { answer: "", checked: false, helped: false }));
    index = 0;
    render();
    save();
    field.focus();
  };
  render();
}

export function gapLab({ prompt, rounds, exampleLang = "en" }) {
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
    mount: mountGap,
    data: { rounds, exampleLang },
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
  .recipe #match-board { position:relative; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:clamp(22px,6%,62px) }
  .recipe #match-links { position:absolute; inset:0; inline-size:100%; block-size:100%; pointer-events:none; overflow:visible }
  .recipe #match-links path { fill:none; stroke:var(--success-line); stroke-width:2 }
  .recipe .match-column { display:grid; gap:var(--space-2); grid-auto-rows:1fr; position:relative; min-inline-size:0 }
  .recipe .match-column button { text-align:start; min-block-size:var(--control-size); white-space:normal; overflow-wrap:anywhere; padding:.45rem .6rem }
  .recipe .match-column button[data-matched] { color:var(--success-ink); border-color:var(--success-line); background:var(--success-fill); opacity:1 }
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
  .recipe #gap-answer[data-gap-flying] { color:transparent; }
  .gap-flying-word { position:fixed; z-index:12; pointer-events:none; white-space:nowrap; color:var(--ink);
    background:var(--paper); font-family:var(--font-ui); font-size:clamp(1.02rem,2cqw,1.22rem); line-height:1.2; }
  .recipe #gap-answer[aria-invalid=true] { border-color:var(--notice-line) }
  .recipe #gap-answer[aria-invalid=false] { border-color:var(--success-line) }
  .recipe #gap-bank { display:flex; flex-wrap:wrap; gap:var(--space-2) }
  .recipe #gap-bank:empty { display:none }
  .recipe #gap-transcript { margin:0; font-size:.84rem; color:var(--body-ink); padding:var(--space-2) var(--space-3);
    background:var(--paper); border-radius:var(--radius-control) }
`;
