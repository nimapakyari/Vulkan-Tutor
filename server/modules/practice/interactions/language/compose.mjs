import { sceneGlyph } from "./focus.mjs";
import { html } from "../../recipeVisuals.mjs";

function mountCompose({ tiles, prompt, answers, repair, hint, end, labels }) {
  const get = (id) => document.getElementById(id);
  const draft = get("compose-draft");
  const placeholder = get("compose-placeholder");
  const gap = get("compose-gap");
  const punctuation = get("compose-end");
  const result = get("scene-result");
  const note = get("compose-note");
  const reply = get("compose-reply");
  const example = get("compose-example");
  const model = get("compose-model");
  const submit = get("compose-send");
  const cue = get("compose-hint");
  const verdict = get("compose-verdict");
  const focused = document.documentElement.hasAttribute("data-language-practice");
  const bank = tiles.map((_, index) => get("compose-tile-" + index));
  const picked = tiles.map((_, index) => get("compose-picked-" + index));
  const tileMotion = new WeakMap();
  const canAnimate = event => event.detail > 0 && !window.any.motion.matches;
  const easing = getComputedStyle(document.documentElement).getPropertyValue("--ease-out").trim() || "cubic-bezier(.23,1,.32,1)";
  const saved = window.any.initialState;
  const selected = Array.isArray(saved?.selected) ? [...new Set(saved.selected.filter((tile) =>
    Number.isInteger(tile) && tile >= 0 && tile < tiles.length))] : [];
  let help = ["hint", "solution"].includes(saved?.help) ? saved.help : "none";
  let canCompare = help !== "none";
  let insertion = null;
  let sent = saved?.completed === true;
  const phrase = (order) => order.map((index) => tiles[index]).join(" ") + end;
  const equal = (order) => selected.join() === order.join();
  const save = () => window.any.saveState({ selected, help, completed: sent });
  const show = (state, text, response = "", sample = "", changed = null) => {
    if (state) result.dataset.composeState = state;
    else delete result.dataset.composeState;
    const success = state === "sent";
    const mistake = state === "adjust";
    const status = success ? labels.correct : mistake ? labels.incorrect : "";
    verdict.hidden = !status;
    verdict.textContent = status;
    draft.toggleAttribute("data-sent", success);
    draft.setAttribute("aria-invalid", String(mistake));
    cue.setAttribute("aria-expanded", String(state === "hint"));
    model.setAttribute("aria-expanded", String(state === "model"));
    note.textContent = text;
    reply.textContent = response;
    reply.hidden = !response;
    example.textContent = sample;
    example.hidden = !sample;
    submit.hidden = focused && success;
    cue.hidden = focused && success;
    model.hidden = (focused && success) || !canCompare;
    picked.forEach((button, index) => button.toggleAttribute("data-adjust", index === changed));
  };
  function renderDraft() {
    bank.forEach((button, index) => {
      const placed = selected.includes(index);
      button.setAttribute("aria-pressed", String(placed));
      if (!placed) picked[index].hidden = true;
    });
    selected.forEach((index, position) => {
      if (position === insertion) draft.append(gap);
      picked[index].hidden = false;
      draft.append(picked[index]);
    });
    gap.hidden = insertion === null || insertion >= selected.length;
    if (selected.length) picked[selected.at(-1)].lastElementChild.before(punctuation);
    draft.dataset.count = String(selected.length);
    placeholder.hidden = selected.length > 0;
    punctuation.hidden = selected.length === 0;
  }
  function toggle(index, event, fromDraft) {
    const position = selected.indexOf(index);
    const source = position < 0 ? bank[index] : picked[index];
    const destination = position < 0 ? picked[index] : bank[index];
    const from = canAnimate(event) && source.getBoundingClientRect();
    const neighbors = from ? picked.filter(tile => tile !== source && !tile.hidden)
      .map(tile => [tile, tile.getBoundingClientRect()]) : [];
    source.removeAttribute("data-compose-moving");
    tileMotion.get(source)?.cancel();
    tileMotion.get(destination)?.cancel();
    for (const [tile] of neighbors) { tile.removeAttribute("data-compose-moving"); tileMotion.get(tile)?.cancel(); }
    if (position < 0) {
      selected.splice(insertion ?? selected.length, 0, index);
      insertion = null;
    } else {
      selected.splice(position, 1);
      insertion = position < selected.length ? position : null;
    }
    if (result.dataset.composeState) show(null, "");
    renderDraft();
    if (fromDraft) bank[index].focus({ preventScroll: true });
    if (from?.width) {
      const to = destination.getBoundingClientRect();
      const x = from.left + (from.width - to.width) / 2 - to.left;
      const y = from.top + (from.height - to.height) / 2 - to.top;
      // Keep the rest of the sentence legible as a word leaves or wraps.
      for (const [tile, start] of neighbors) {
        const end = tile.getBoundingClientRect();
        const dx = start.left - end.left, dy = start.top - end.top;
        if (Math.abs(dx) + Math.abs(dy) < 1) continue;
        tileMotion.set(tile, tile.animate([{ transform:`translate(${dx}px,${dy}px)` }, { transform:"none" }],
          { duration:180, easing }));
      }
      destination.setAttribute("data-compose-moving", "");
      const lift = Math.min(18, Math.hypot(x, y) * .16);
      const animation = destination.animate([
        { transform: `translate(${x}px, ${y}px) scale(.96)`, opacity: .68 },
        { transform: `translate(${x * .5}px, ${y * .5 - lift}px) scale(1.04)`, opacity: 1, offset:.5 },
        { transform: "none", opacity: 1 },
      ], { duration: 240, easing });
      tileMotion.set(destination, animation);
      const unlock = () => {
        if (tileMotion.get(destination) !== animation) return;
        tileMotion.delete(destination);
        destination.removeAttribute("data-compose-moving");
      };
      void animation.finished.then(unlock, unlock);
    }
    sent = false;
    save();
  }
  function useHelp(level) {
    if (help !== "solution") help = level;
    window.any.markHelp(help);
    canCompare = true;
    save();
  }
  bank.forEach((button, index) => button.addEventListener("click", (event) => toggle(index, event, false)));
  picked.forEach((button, index) => button.addEventListener("click", (event) => toggle(index, event, true)));
  submit.addEventListener("click", () => {
    const answer = answers.find(({ order }) => equal(order));
    const different = repair && equal(repair.order) ? repair : null;
    if (!answer && !different && selected.length < Math.min(...answers.map(({ order }) => order.length))) {
      show("continue", selected.length ? labels.keepGoing : labels.empty);
      return;
    }
    if (help !== "none") window.any.markHelp(help);
    window.any.check({ question: prompt, answer: phrase(selected), expected: answers.map(({ order }) => phrase(order)),
      misconception: different?.note });
    window.any.complete?.({ outcome: answer ? "correct" : "incorrect" });
    if (answer) {
      show("sent", answer.note, answer.reply);
      if (focused) {
        result.tabIndex = -1;
        result.focus({ preventScroll: true });
      }
      sent = true;
      save();
    }
    else {
      useHelp("hint");
      let changed = null;
      if (different) {
        for (const { order } of answers) {
          if (order.length !== selected.length) continue;
          const differences = selected.filter((tile, position) => tile !== order[position]);
          if (differences.length === 1) {
            changed = differences[0];
            break;
          }
        }
      }
      show("adjust", different?.note ?? hint, different?.reply, "", changed);
    }
  });
  cue.addEventListener("click", () => {
    if (result.dataset.composeState === "hint") return show(null, "");
    useHelp("hint");
    show("hint", hint);
  });
  model.addEventListener("click", () => {
    if (result.dataset.composeState === "model") return show(null, "");
    useHelp("solution");
    show("model", answers[0].note, "", phrase(answers[0].order));
  });
  renderDraft();
  const restored = sent && answers.find(({ order }) => equal(order));
  if (restored) show("sent", restored.note, restored.reply);
  else model.hidden = !canCompare;
}

export function compose({ lang, exampleLang, icon, incoming, prompt, end, tiles, answers, repair, hint }) {

  const direction = /^(?:ar|fa|he|ur|ps|ckb)(?:-|$)/i.test(exampleLang) ? "rtl" : "ltr";
  const targetLanguage = `lang="${exampleLang}" dir="${direction}"`;
  const labels = {
    correct: lang === "fa" ? "✓ درست بود" : "✓ Correct",
    incorrect: lang === "fa" ? "دوباره امتحان کن" : "Try again",
    draft: "Your reply", bank: "Phrase pieces", remove: "Remove", placeholder: "Build your reply here",
    send: "Send reply", hint: "Get a hint", model: "See an example",
    empty: "Pick a piece to start.", keepGoing: "Keep building your reply.", insert: "Next piece goes here",
  };
  const click = (control, ...verify) => ({ action: "click", control, verify });
  const target = (target, expected, attribute) => ({ target, expected, attribute });
  const first = answers[0];
  return {
    figure: `<div class="compose-card" data-compose-layout="conversation" data-any-object>
      <div class="compose-scene">
        <span class="compose-icon" aria-hidden="true">${sceneGlyph(icon, 42)}</span>
        <p class="compose-incoming" ${targetLanguage}>${html(incoming)}</p>
      </div>
      <p class="compose-prompt">${html(prompt)}</p>
      <div id="compose-draft" class="compose-draft" role="group" aria-label="${labels.draft}" dir="${direction}" data-count="0">
        <span id="compose-placeholder" dir="auto">${labels.placeholder}</span>
        ${tiles.map((tile, index) => `<button type="button" class="compose-placed" id="compose-picked-${index}" title="${labels.remove}" lang="${exampleLang}" hidden>${html(tile)}<span aria-hidden="true">×</span></button>`).join("")}
        <span id="compose-gap" role="img" aria-label="${labels.insert}" hidden>+</span>
        <span id="compose-end" aria-hidden="true" hidden>${end}</span>
      </div>
      <span id="compose-reply" ${targetLanguage} aria-live="polite" hidden></span>
      <div class="compose-bank" role="group" aria-label="${labels.bank}" dir="${direction}">
        ${tiles.map((tile, index) => `<button type="button" id="compose-tile-${index}" aria-pressed="false" lang="${exampleLang}">${html(tile)}</button>`).join("")}</div></div>`,
    controls: `<div class="compose-actions" data-any-action-row><button type="button" id="compose-send" data-any-primary>${labels.send}</button>
        <button type="button" id="compose-hint" aria-controls="scene-result" aria-expanded="false">${labels.hint}</button>
        <button type="button" id="compose-model" aria-controls="scene-result" aria-expanded="false" hidden>${labels.model}</button></div>`,
    result: `<strong id="compose-verdict" hidden></strong>
      <span id="compose-example" ${targetLanguage} hidden></span><span id="compose-note"></span>`,
    steps: [
      ...first.order.map((index, position) => click("compose-tile-" + index,
        target("compose-draft", String(position + 1), "data-count"))),
      click("compose-send", target("compose-reply", first.reply), target("compose-note", first.note)),
      click("compose-hint", target("compose-note", hint)),
      click("compose-model", target("compose-example", first.order.map((index) => tiles[index]).join(" ") + end)),
    ],
    data: { tiles, prompt, answers, repair, hint, end, labels }, mount: mountCompose, style: composeStyle, sharedStyle: false,
  };
}

const composeStyle = `
  .recipe[data-scene-kind=compose] { gap:0; }
  .recipe[data-scene-kind=compose] > [data-any-figure] {
    padding:0; background:var(--paper); color:var(--ink); border:1px solid var(--activity-line); border-radius:var(--radius-control,12px);
  }
  .compose-card { padding:.72rem; display:grid; gap:.65rem; }
  .compose-scene {
    display:grid; grid-template-columns:auto minmax(0,1fr); align-items:center; gap:.68rem;
    background:var(--accent); border-radius:8px; padding:.42rem .55rem; min-block-size:3.2rem;
  }
  .compose-icon { --soft:var(--brand-ice); color:var(--primary); display:grid; place-items:center; inline-size:clamp(32px,9vw,42px); }
  .compose-icon svg { display:block; inline-size:100%; block-size:auto; }
  .compose-incoming {
    justify-self:start; margin:0; padding:.42rem .64rem; position:relative;
    background:var(--paper); color:var(--ink); border-radius:8px; font-weight:680; font-size:.94rem;
  }
  .compose-prompt { margin:0; padding-inline:.15rem; font-weight:500; line-height:1.45; font-size:.91rem; }
  .compose-draft {
    display:flex; align-items:center; flex-wrap:wrap; gap:.32rem; min-block-size:3.05rem;
    padding:.18rem .35rem; border-radius:9px; border:1.5px dashed var(--success-line); background:var(--paper);
  }
  .compose-draft[data-count]:not([data-count="0"]) { border-style:solid; border-color:var(--activity-line); }
  #compose-placeholder { flex:1; padding-inline:.2rem; color:var(--muted); font-size:.86rem; }
  #compose-gap {
    display:grid; place-items:center; inline-size:2.2rem; min-block-size:2.2rem; color:var(--success-ink);
    background:var(--success-fill); border:1.5px dashed var(--success-line); border-radius:7px; font-weight:750;
  }
  .compose-placed #compose-end { font-weight:800; color:var(--success-ink); margin-inline-start:-.34rem; }
  .compose-draft .compose-placed {
    display:inline-flex; align-items:center; gap:.34rem; min-block-size:44px;
    border-radius:7px; border:1px solid var(--success-line); background:var(--success-fill); color:var(--success-ink);
    padding:.22rem .43rem; max-inline-size:100%; text-align:start; box-shadow:none; font-size:.91rem; font-weight:675;
  }
  .compose-placed span { color:var(--success-ink); font-weight:550; }
  .compose-placed:focus-visible { outline-color:var(--focus); }
  .compose-draft .compose-placed[data-adjust] { background:var(--notice-fill); color:var(--rose-ink); border-color:var(--notice-line); }
  .compose-draft .compose-placed[data-adjust] span { color:inherit; }
  .recipe[data-scene-kind=compose] > [data-any-controls] { display:grid; gap:.45rem; margin-block-start:.55rem; }
  .compose-bank,.compose-actions { display:flex; flex-wrap:wrap; align-items:center; gap:.35rem; min-inline-size:0; }
  .compose-card [data-compose-moving] { pointer-events:none; }
  .compose-bank button { min-block-size:44px; padding:.23rem .6rem; font-size:.88rem; font-weight:650; }
  .recipe[data-scene-kind=compose] .compose-bank button[aria-pressed=true] { border-style:dashed; border-color:var(--activity-line); background:transparent; color:var(--muted); }
  .compose-actions button { min-block-size:44px; padding:.2rem .58rem; font-size:.87rem; }
  .compose-actions button:not([data-any-primary]) { background:transparent; border-color:transparent; color:var(--muted); }
  .recipe[data-scene-kind=compose] > [data-any-result] {
    display:grid; gap:.36rem; padding:.4rem .65rem; min-block-size:2.25rem; align-items:start;
    background:var(--accent); color:var(--ink); font-size:.86rem;
  }
  .recipe[data-scene-kind=compose] > [data-any-result]:not([data-compose-state]) { min-block-size:0; padding:0; background:transparent; }
  .recipe[data-scene-kind=compose] > [data-compose-state] { margin-block-start:.55rem; }
  .recipe[data-scene-kind=compose] > [data-compose-state=sent] { background:var(--success-fill); color:var(--success-ink); }
  .recipe[data-scene-kind=compose] > [data-compose-state=adjust] { background:var(--notice-fill); color:var(--notice-ink); }
  #compose-example {
    grid-row:1; justify-self:start; border-radius:7px; padding:.31rem .52rem; font-weight:730;
    background:var(--success-fill); color:var(--success-ink); font-size:.91rem;
  }
  .compose-card #compose-reply {
    justify-self:start; max-inline-size:94%; padding:.45rem .75rem; border-radius:4px 15px 15px;
    font-size:.92rem; line-height:1.45; transform-origin:left bottom;
  }
  .compose-card .compose-draft[data-sent] {
    justify-self:end; justify-content:end; border:0; border-radius:15px 15px 4px;
    padding-inline:.55rem; gap:0; background:var(--success-fill);
  }
  .compose-draft[data-sent] .compose-placed { padding-inline:.14rem; border:none; }
  .compose-draft[data-sent] .compose-placed span:not(#compose-end) { display:none; }
  .compose-draft[data-sent] + #compose-reply + .compose-bank { display:none; }
  .compose-draft[aria-invalid=true] + #compose-reply { color:var(--ink); background:var(--accent); }
  .compose-card .compose-draft[aria-invalid=true] { border-color:var(--error-ink); }
  #compose-verdict { font-size:.9rem; }
  #compose-note { color:var(--ink); }
  .recipe[data-scene-kind=compose] > [data-any-controls]:has(#compose-send[hidden]) { display:none; }
  @media (min-width:500px) {
    .compose-card { padding:.88rem; }
    .compose-draft { padding:.25rem .43rem; }
  }
  @media (hover:hover) { .compose-bank button:not([aria-pressed=true]):hover { border-color:var(--brand-ice); } }
`;
