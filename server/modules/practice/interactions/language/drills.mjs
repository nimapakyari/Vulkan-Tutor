import { actionButton, html } from "../../recipeVisuals.mjs";

function mountMatch({ pairs }) {
  const get = id => document.getElementById(id);
  const board = get("match-board");
  const links = get("match-links");
  const controls = [...board.querySelectorAll("button")];
  const done = new Set();
  let selected = null;
  const result = text => { get("match-feedback").textContent = text; };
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
      done.add(index);
      selected = null;
      status.dataset.tone = "success";
      result(pairs[index].reason);
      focus = controls.find(candidate => !done.has(Number(candidate.dataset.index))) ?? get("match-reset");
    } else {
      status.dataset.tone = "hint";
      result("Try a different match for " + selected.textContent.trim() + ".");
    }
    render();
    focus?.focus({ preventScroll: true });
  }
  controls.forEach(button => { button.onclick = () => choose(button); });
  get("match-reset").onclick = () => {
    selected = null;
    done.clear();
    result("");
    get("scene-result").removeAttribute("data-tone");
    render();
    controls[0].focus();
  };
  new ResizeObserver(draw).observe(board);
  render();
}

export function matchLab({ prompt, pairs }) {
  const positions = pairs.map((_, index) => index);
  const right = positions.toReversed();
  if (right.length % 2) [right[0], right[(right.length - 1) / 2]] = [right[(right.length - 1) / 2], right[0]];
  const column = (side, order) => `<div class="match-column" role="group" aria-label="${side === "left" ? "Left items" : "Right items"}">${order.map(index =>
    `<button id="match-${side}-${index}" type="button" aria-pressed="false" data-side="${side}" data-index="${index}">${html(pairs[index][side])}</button>`).join("")}</div>`;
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

function mountGap({ rounds }) {
  const get = id => document.getElementById(id);
  const normalize = value => value.normalize("NFKC").trim().toLowerCase().replace(/[‘’]/gu, "'").replace(/\s+/gu, " ");
  const field = get("gap-answer");
  const bank = get("gap-bank");
  const output = get("scene-result");
  const next = get("gap-next");
  const restart = get("gap-restart");
  const checkButton = get("gap-check");
  const listen = get("gap-listen");
  const transcriptToggle = get("gap-transcript-toggle");
  const transcript = get("gap-transcript");
  let index = 0;
  function render() {
    const round = rounds[index];
    get("gap-before").textContent = round.before ?? "";
    get("gap-after").textContent = round.after ?? "";
    get("gap-progress").textContent = (index + 1) + " / " + rounds.length;
    field.value = "";
    field.removeAttribute("aria-invalid");
    listen.hidden = !round.audio;
    transcriptToggle.hidden = !round.audio;
    transcriptToggle.setAttribute("aria-expanded", "false");
    transcript.hidden = true;
    transcript.textContent = round.audio ?? "";
    next.hidden = true;
    restart.hidden = true;
    checkButton.hidden = false;
    output.removeAttribute("data-tone");
    get("gap-feedback").textContent = "";
    bank.replaceChildren(...(round.choices ?? []).map(choice => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = choice;
      button.onclick = () => { field.value = choice; field.dispatchEvent(new Event("input")); field.focus(); };
      return button;
    }));
  }
  function check() {
    if (!field.value.trim()) { field.focus(); return; }
    const round = rounds[index];
    const correct = round.accept.some(answer => normalize(answer) === normalize(field.value));
    output.dataset.tone = correct ? "success" : "hint";
    get("gap-feedback").textContent = correct ? round.reason : round.hint;
    field.setAttribute("aria-invalid", String(!correct));
    next.hidden = !correct || index + 1 === rounds.length;
    restart.hidden = !correct || index + 1 !== rounds.length;
    checkButton.hidden = correct;
    if (correct) (next.hidden ? restart : next).focus({ preventScroll: true });
  }
  checkButton.onclick = check;
  field.addEventListener("keydown", event => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    check();
  });
  field.addEventListener("input", () => {
    field.removeAttribute("aria-invalid");
    output.removeAttribute("data-tone");
    get("gap-feedback").textContent = "";
    next.hidden = true;
    restart.hidden = true;
    checkButton.hidden = false;
  });
  listen.onclick = () => {
    if (window.any.soundMuted()) {
      get("gap-feedback").textContent = "Enable sound to hear the sentence.";
      return;
    }
    window.any.speak(rounds[index].audio, "en");
  };
  transcriptToggle.onclick = () => {
    transcript.hidden = !transcript.hidden;
    transcriptToggle.setAttribute("aria-expanded", String(!transcript.hidden));
  };
  next.onclick = () => { index++; render(); field.focus(); };
  restart.onclick = () => { index = 0; render(); field.focus(); };
  render();
}

export function gapLab({ prompt, rounds }) {
  return {
    figure: `<figcaption>${html(prompt)}</figcaption>
      <div class="gap-stage" data-any-object><div class="gap-top"><span id="gap-progress"></span>
        <div class="scene-actions">
          ${actionButton("gap-listen", "Listen to the sentence", "listen", { hidden: true, iconOnly: true })}
          ${actionButton("gap-transcript-toggle", "Transcript", "transcript", { hidden: true })}
        </div></div>
        <p id="gap-transcript" hidden></p>
        <div class="gap-line"><span id="gap-before"></span> <input id="gap-answer" aria-label="Missing words" type="text"
          autocapitalize="off" autocomplete="off" spellcheck="false"> <span id="gap-after"></span></div>
        <div id="gap-bank" aria-label="Word bank"></div>
      </div>`,
    controls: '<div class="scene-actions scene-actions--end">' + actionButton("gap-check", "Check answer", "check", { primary: true }) +
      actionButton("gap-next", "Next sentence", "next", { primary: true, hidden: true }) +
      actionButton("gap-restart", "Start over", "reset", { hidden: true }) + '</div>',
    result: '<span id="gap-feedback"></span>',
    style: drillStyle,
    mount: mountGap,
    data: { rounds },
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
  .recipe .gap-line { font-size:clamp(1.02rem,2cqw,1.22rem); line-height:1.95; overflow-wrap:anywhere }
  .recipe #gap-answer { display:inline-block; inline-size:min(100%,13rem); min-block-size:var(--control-size); padding:.3rem .6rem; color:var(--ink);
    background:var(--paper); border:1px solid var(--soft-line); border-block-end:2px solid var(--accent-line); border-radius:var(--radius-control);
    font:inherit; line-height:1.2; margin:.1rem 0 }
  .recipe #gap-answer[aria-invalid=true] { border-color:var(--notice-line) }
  .recipe #gap-answer[aria-invalid=false] { border-color:var(--success-line) }
  .recipe #gap-bank { display:flex; flex-wrap:wrap; gap:var(--space-2) }
  .recipe #gap-bank:empty { display:none }
  .recipe #gap-transcript { margin:0; font-size:.84rem; color:var(--body-ink); padding:var(--space-2) var(--space-3);
    background:var(--paper); border-radius:var(--radius-control) }
`;
