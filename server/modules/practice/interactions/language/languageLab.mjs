import { html } from "../../recipeVisuals.mjs";
import { recallFeedback } from "./recallFeedback.mjs";

function mountLab({ turns, labels, exampleLang, task2, exam, lang }, diagnose) {
  const get = (part) => document.getElementById("lab-" + part);
  const heading = get("target");
  const cue = get("cue");
  const draft = get("draft");
  const back = get("back");
  const next = get("next");
  const example = get("example");
  const reveal = get("reveal");
  const send = get("send");
  const followUp = get("follow-up");
  const check = get("check");
  const checkStatus = get("check-status");
  const reason = get("check-reason");
  const hint = get("hint");
  const audio = get("listen");
  const prompt = get("prompt");
  const progress = get("progress");
  const clock = get("clock");
  const clockGuide = get("clock-guide");
  const clockButton = get("clock-button");
  const prepButton = get("prep-button");
  const count = get("words");
  const focused = document.documentElement.hasAttribute("data-language-practice");
  const task = get("task");
  if (focused) {
    task.tabIndex = -1;
    document.querySelector(".lab-response-actions")?.prepend(hint);
  }
  const saved = window.any.initialState;
  const previous = get("previous");
  const version = get("original");
  const entries = turns.map((turn, index) => ({
    original: typeof saved?.entries?.[index]?.original === "string" ? saved.entries[index].original.slice(0, 3600) : "",
    draft: typeof saved?.entries?.[index]?.draft === "string" ? saved.entries[index].draft.slice(0, turn.mode === "essay" ? 3600 : 1250) : "",
    model: saved?.entries?.[index]?.model === true, cue: saved?.entries?.[index]?.cue === true,
    checked: saved?.entries?.[index]?.checked === true, sent: saved?.entries?.[index]?.sent === true,
    reviewed: saved?.entries?.[index]?.reviewed === true,
    compared: saved?.entries?.[index]?.compared === true,
    help: saved?.entries?.[index]?.model || saved?.entries?.[index]?.help === "solution" ? "solution"
      : saved?.entries?.[index]?.cue || saved?.entries?.[index]?.help === "hint" ? "hint" : "",
  }));
  const segmenter = Intl.Segmenter && new Intl.Segmenter(exampleLang.split("-")[0], { granularity: "word" });
  let index = Number.isInteger(saved?.index) && entries[saved.index] ? saved.index : 0;
  let end = 0;
  let ticker;
  let preparing = false;
  function save() {
    // Prioritize live answers over older comparison copies in the host's 16k state budget.
    const state = { index, entries: entries.map(entry => ({ ...entry })) };
    for (const entry of [...state.entries.filter((_, i) => i !== index), state.entries[index]]) {
      if (JSON.stringify(state).length <= 16_000) break;
      entry.original = "";
    }
    window.any.saveState(state);
  }
  const normalize = (value) => value.normalize("NFKC").toLocaleLowerCase(exampleLang.split("-")[0]).replace(/[’‘]/g, "'")
    .trim().replace(/[.!?。！]+$/u, "").replace(/\s+/gu, " ").trim();
  const recallMatch = (turn, value) => turn.accept.some((answer) => normalize(answer) === normalize(value));
  const conversation = (turn) => turn.mode === "write" && Boolean(turn.reply);
  function reportCompletion() {
    if (!entries.every((entry, slot) => entry.checked || entry.sent || entry.reviewed ||
      entry.compared && turns[slot].mode !== "retrieve")) return;
    const outcome = turns.some((turn, slot) => turn.mode === "retrieve" && !recallMatch(turn, entries[slot].draft))
      ? "incorrect" : entries.some(entry => entry.reviewed) ? "reviewed" :
        turns.every(turn => turn.mode === "retrieve") ? "correct" : "finished";
    window.any.complete?.({ outcome });
  }

  function tick() {
    const turn = turns[index];
    const seconds = end ? Math.max(0, Math.ceil((end - performance.now()) / 1000)) : (focused && turn.prepare ? turn.prepare : turn.seconds ?? 45);
    clock.textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    if (!seconds && focused && preparing && ticker) { startClock(false); return; }
    if (!seconds) { clearInterval(ticker); ticker = undefined; }
    clockGuide.textContent = focused ? (preparing ? "Preparation" : "Response time") : ticker && preparing ? labels.prepGuide : labels.speak;
    setTimerButton(clockButton, Boolean(ticker && (!preparing || focused)), labels.start);
    setTimerButton(prepButton, Boolean(ticker && preparing), labels.prepare);
  }
  function setTimerButton(button, active, idleLabel) {
    const label = active ? labels.stop : idleLabel;
    if (button.getAttribute("aria-label") === label && button.hasAttribute("aria-pressed")) return;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.setAttribute("aria-pressed", String(active));
  }
  function stopClock() { clearInterval(ticker); ticker = undefined; end = 0; }
  function countWords() {
    const text = draft.value;
    const words = segmenter ? [...segmenter.segment(text)].filter(({ isWordLike }) => isWordLike).length :
      text.trim().split(/\s+/).filter(Boolean).length;
    count.textContent = words + (draft.hasAttribute("data-task2") ? " / 250 " : " ") + labels.words;
  }
  function showSupport() {
    const turn = turns[index];
    const state = entries[index];
    const recalling = turn.mode === "retrieve";
    const revising = !recalling && state.original && state.original !== state.draft.trim();
    previous.hidden = !revising;
    if (!revising) previous.open = false;
    if (version.textContent !== state.original) version.textContent = state.original;
    check.hidden = !recalling;
    check.disabled = !normalize(draft.value);
    check.textContent = state.checked ? labels.checked : labels.check;
    if (state.checked) check.setAttribute("aria-disabled", "true");
    else check.removeAttribute("aria-disabled");
    const matched = recalling && state.checked && recallMatch(turn, state.draft);
    const missed = recalling && state.checked && !matched;
    const clue = missed ? diagnose(normalize(state.draft), turn.accept.map(normalize), lang) ||
      (!state.cue && turn.hint) : "";
    checkStatus.textContent = matched ? labels.matched : missed ? labels.tryAgain : "";
    reason.textContent = state.model ? "" : matched ? turn.note : clue || "";
    checkStatus.toggleAttribute("data-matched", matched);
    draft.setAttribute("aria-invalid", String(missed));
    const showPatterns = !recalling && state.cue && Boolean(turn.patterns?.length);
    get("patterns").hidden = !showPatterns;
    get("tip").hidden = !state.cue || !turn.hint;
    draft.setAttribute("aria-describedby", ["lab-task", turn.cue && "lab-cue", showPatterns && "lab-patterns",
      state.cue && turn.hint && "lab-tip", state.checked && "lab-check-status",
      reason.textContent && "lab-check-reason"].filter(Boolean).join(" "));
    hint.setAttribute("aria-expanded", String(state.cue));
    reveal.setAttribute("aria-expanded", String(state.model));
    reveal.hidden = !state.model && (recalling ? !state.checked : turn.mode !== "speak" && !draft.value.trim());
    reveal.textContent = state.model ? labels.hide : focused ? labels.sample : labels.compare;
    example.hidden = !state.model;
    send.hidden = !conversation(turn);
    send.disabled = !state.draft.trim();
    send.setAttribute("aria-disabled", String(state.sent));
    send.textContent = state.sent ? labels.sent : labels.send;
    followUp.hidden = !conversation(turn) || !state.sent;
    get("reply").hidden = !turn.reply || !followUp.hidden;
  }
  function showTurn() {
    const turn = turns[index];
    stopClock();
    heading.textContent = turn.mode === "retrieve" ? labels.recall : turn.target;
    cue.textContent = turn.cue ?? "";
    prompt.hidden = !turn.cue;
    audio.hidden = !window.any.speechAvailable || !turn.cue;
    task.textContent = turn.task;
    const patterns = get("patterns");
    patterns.replaceChildren(...(turn.patterns ?? []).map((pattern) => {
      const item = document.createElement("li");
      item.dir = "auto";
      item.textContent = pattern;
      return item;
    }));
    get("tip").textContent = turn.hint ?? "";
    hint.hidden = !turn.hint && (turn.mode === "retrieve" || !turn.patterns?.length);
    draft.maxLength = turn.mode === "essay" ? 3600 : 1250;
    draft.dataset.mode = turn.mode;
    draft.toggleAttribute("data-task2", task2 && turn.mode === "essay");
    draft.rows = turn.mode === "essay" ? 6 : turn.mode === "retrieve" ? 1 : 2;
    if (turn.mode === "retrieve") draft.setAttribute("enterkeyhint", "done");
    else draft.removeAttribute("enterkeyhint");
    draft.value = entries[index].draft;
    get("draft-label").textContent = turn.mode === "speak" && !focused ? labels.typed : labels.draft;
    get("clock-row").hidden = turn.mode !== "speak" || focused && !exam &&
      !document.documentElement.hasAttribute("data-language-exam") && !(turn.prepare >= 60 && turn.seconds >= 60);
    prepButton.hidden = focused || !turn.prepare;
    count.hidden = turn.mode !== "essay";
    countWords();
    tick();
    progress.textContent = (index + 1) + " / " + turns.length;
    progress.setAttribute("aria-valuenow", String(index + 1));
    progress.setAttribute("aria-valuetext", (index + 1) + " of " + turns.length);
    get("sample").textContent = turn.sample;
    get("reply").textContent = turn.reply ?? "";
    get("follow-up-text").textContent = turn.reply ?? "";
    get("reason").textContent = turn.note;
    back.hidden = index === 0;
    next.hidden = index === turns.length - 1;
    get("navigation").hidden = turns.length === 1;
    progress.hidden = turns.length === 1;
    showSupport();
  }
  let turnMotion = [];
  function move(offset) {
    if (!turns[index + offset]) return;
    index += offset;
    previous.open = false;
    turnMotion.forEach(animation => animation.cancel());
    showTurn();
    if (!window.any.motion.matches) {
      const easing = getComputedStyle(task).getPropertyValue("--ease-out").trim() || "ease-out";
      turnMotion = [prompt, task.closest(".lab-task-card")].filter(element => !element.hidden).map((element, i) =>
        element.animate([{ opacity:.4, translate:"0 " + offset * 5 + "px" }, { opacity:1, translate:"0 0" }],
          { duration:180, delay:i * 35, fill:"backwards", easing }));
    }
    (get("clock-row").hidden ? draft : prepButton.hidden ? clockButton : prepButton).focus({ preventScroll: true });
    save();
  }
  draft.addEventListener("input", () => {
    entries[index].draft = draft.value;
    entries[index].checked = false;
    entries[index].sent = false;
    entries[index].reviewed = false;
    entries[index].compared = false;
    if (!count.hidden) countWords();
    showSupport();
    save();
  });
  draft.addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.isComposing || event.shiftKey || event.altKey || turns[index].mode !== "retrieve") return;
    event.preventDefault();
    if (!check.disabled && !entries[index].checked) check.click();
  });
  check.addEventListener("click", () => {
    const turn = turns[index];
    const state = entries[index];
    const answer = state.draft.trim();
    if (!normalize(answer) || state.checked || turn.mode !== "retrieve") return;
    state.checked = true;
    showSupport();
    if (state.help) window.any.markHelp(state.help);
    const { correct } = window.any.check({ question:turn.task, answer:normalize(answer), expected:turn.accept.map(normalize),
      mode:"words", misconception:reason.textContent || turn.hint });
    if (!correct) {
      if (reason.textContent) state.help ||= "hint";
      draft.focus({ preventScroll:true });
      draft.select();
    } else if (!next.hidden) next.focus({ preventScroll:true });
    save();
    reportCompletion();
  });
  hint.addEventListener("click", () => {
    entries[index].cue = !entries[index].cue;
    if (entries[index].cue) {
      entries[index].help ||= "hint";
      window.any.markHelp("hint");
    }
    showSupport();
    save();
  });
  reveal.addEventListener("click", () => {
    const entry = entries[index];
    entry.model = !entry.model;
    if (entry.model) {
      entry.help = "solution";
      window.any.markHelp("solution");
      if (turns[index].mode !== "retrieve") entry.original ||= entry.draft.trim();
      if (/[\p{L}\p{N}]/u.test(entry.draft)) entry.compared = true;
    }
    showSupport();
    save();
    reportCompletion();
  });
  send.addEventListener("click", () => {
    const state = entries[index];
    if (!conversation(turns[index]) || !state.draft.trim() || state.sent) return;
    state.sent = true;
    showSupport();
    save();
    reportCompletion();
  });
  draft.addEventListener("language-review", (event) => {
    const slot = Number(event.detail?.step) - 1;
    const entry = entries[slot];
    if (!entry || entry.draft.trim() !== event.detail.answer) return;
    entry.reviewed = true;
    entry.original ||= entry.draft.trim();
    if (slot === index) showSupport();
    save();
    reportCompletion();
  });
  audio.addEventListener("click", () => window.any.speak(turns[index].cue, exampleLang));
  function startClock(isPrep) {
    if (ticker && preparing === isPrep) { stopClock(); tick(); return; }
    stopClock();
    preparing = isPrep;
    const seconds = preparing ? turns[index].prepare : turns[index].seconds ?? 45;
    end = performance.now() + seconds * 1000;
    ticker = setInterval(tick, 150);
    tick();
  }
  prepButton.addEventListener("click", () => startClock(true));
  clockButton.addEventListener("click", () => {
    if (focused && ticker) { stopClock(); tick(); return; }
    startClock(focused && Boolean(turns[index].prepare));
  });
  back.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  window.addEventListener("pagehide", stopClock);
  showTurn();
}

const style = `
  .recipe[data-scene-kind=language-lab] { gap:var(--space-2); }
  .recipe[data-scene-kind=language-lab] > [data-any-figure] {
    display:grid; gap:var(--space-4); padding:0; border-radius:0; background:transparent; color:var(--ink);
  }
  .recipe .lab-header, .recipe .lab-editor-heading { display:flex; justify-content:space-between; align-items:center; gap:var(--space-2); }
  .recipe .lab-header span { padding:.18rem .48rem; border-radius:var(--radius-small); background:var(--stage); color:var(--body-ink);
    font-size:.81rem; font-weight:740; text-wrap:nowrap; font-variant-numeric:tabular-nums; }
  .recipe .lab-context,.recipe .lab-instructions { display:grid; gap:var(--space-2); min-inline-size:0; }
  .recipe .lab-situation { margin:0; font-size:.87rem; font-weight:500; color:var(--muted); }
  .recipe .lab-task-card { display:grid; gap:var(--space-2); min-inline-size:0; }
  .recipe .lab-task { margin:0; font:740 1.03rem/1.45 var(--activity-heading-font); color:var(--ink); }
  .recipe .lab-target { margin:0; font:780 1.25rem/1.26 var(--activity-heading-font); color:var(--ink); overflow-wrap:anywhere; }
  .recipe .lab-prompt { display:flex; min-inline-size:0; align-items:center; gap:var(--space-2); padding-inline:var(--space-3) var(--space-1);
    background:var(--stage); border-radius:var(--radius-control) var(--radius-control) var(--radius-control) var(--space-1); }
  .recipe .lab-cue { flex:1; margin:0; padding-block:var(--space-2); font-size:.94rem; line-height:1.5; overflow-wrap:anywhere; }
  .recipe .lab-editor { display:grid; min-inline-size:0; gap:var(--space-1); }
  .recipe .lab-editor label { font-size:.86rem; font-weight:680; color:var(--body-ink); }
  .recipe .lab-patterns { display:flex; flex-wrap:wrap; gap:var(--space-1); padding:0; margin:0; list-style:none; }
  .recipe .lab-patterns li { padding:.15rem .43rem; border-radius:var(--radius-small); background:color-mix(in srgb,var(--paper) 64%,var(--accent));
    color:var(--on-accent); font-size:.85rem; font-weight:580; overflow-wrap:anywhere; }
  html .recipe .lab-editor textarea { min-block-size:4.75rem; font-size:1rem; text-align:start; }
  html .recipe .lab-editor textarea[data-mode=essay] { min-block-size:8rem; }
  .recipe .lab-tip { color:var(--notice-ink); font-size:.84rem; margin:0; padding:var(--space-2) var(--space-3); background:var(--notice-fill); border-radius:var(--radius-control); }
  .recipe .lab-timer { display:flex; gap:var(--space-1) var(--space-2); align-items:center; flex-wrap:wrap; }
  .recipe .lab-timer > span { flex:1 1 9rem; min-inline-size:0; font-size:.84rem; color:var(--muted); }
  .recipe .lab-clock-tools { display:flex; align-items:center; margin-inline-start:auto; }
  .recipe .lab-timer bdi { margin-inline-end:var(--space-1); font-size:.87rem; font-weight:740; font-variant-numeric:tabular-nums; color:var(--body-ink); }
  html .recipe button.lab-icon { display:inline-grid; place-items:center; box-sizing:border-box; inline-size:var(--control-size); min-block-size:var(--control-size);
    padding:0; border:1px solid transparent; border-radius:var(--radius-control); color:var(--body-ink); background:transparent; box-shadow:none; }
  html .recipe button.lab-icon:not([hidden]):is(:hover,:focus-visible,[aria-expanded=true],[aria-pressed=true]) { color:var(--primary); background:var(--accent); }
  .recipe .lab-icon svg { inline-size:17px; block-size:17px; pointer-events:none; }
  .recipe .lab-icon[aria-pressed=true] svg:first-child, .recipe .lab-icon[aria-pressed=false] svg:nth-child(2) { display:none; }
  .recipe .lab-navigation:dir(rtl) svg { scale:-1 1; }
  .recipe .lab-words { justify-self:end; color:var(--muted); font-size:.78rem; font-variant-numeric:tabular-nums; }
  .recipe[data-scene-kind=language-lab] > [data-any-result] { padding:0; background:transparent; min-block-size:0; }
  html .recipe .lab-editor textarea[data-mode=retrieve] { min-block-size:2.9rem; }
  .recipe .lab-example { display:grid; width:100%; gap:.34rem; padding:.48rem 0 .55rem; line-height:1.55; }
  .recipe .lab-example strong { font-size:.8rem; color:var(--notice-ink); }
  .recipe .lab-example span { display:block; overflow-wrap:anywhere; }
  .recipe .lab-check-status { font-size:.84rem; color:var(--notice-ink); }
  .recipe .lab-check-status[data-matched] { color:var(--success-ink); }
  .recipe #lab-check-reason { color:var(--body-ink); font-size:.92rem; margin-inline-start:.35rem; }
  .recipe #lab-check-reason:empty { display:none; }
  .recipe .lab-example:not([hidden]) { transition:opacity var(--disclosure-duration) var(--ease-out),transform var(--disclosure-duration) var(--ease-spring); }
  @starting-style { .recipe .lab-example:not([hidden]) { opacity:0; transform:translateY(3px); } }
  html[data-practice-motion=reduced] .recipe .lab-example { transition:none; }
  @media(prefers-reduced-motion:reduce) { .recipe .lab-example { transition:none; } }
  .recipe .lab-check-status:empty, .recipe[data-scene-kind=language-lab] > output:not(:has(:is(.lab-example:not([hidden]),.lab-check-status:not(:empty)))) { display:none; }
  .recipe #lab-reason { font-size:.84rem; color:var(--muted); }
  .recipe #lab-reply { padding:.3rem .4rem; background:var(--success-fill); border-radius:5px; }
  .recipe #lab-follow-up { display:grid; gap:.18rem; padding:.46rem .65rem;
    background:var(--accent); color:var(--on-accent);
    border-radius:var(--radius-control); overflow-wrap:anywhere; }
  .recipe #lab-follow-up strong { font-size:.78rem; }
  html .recipe .lab-response-actions { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-1) var(--space-2); }
  html .recipe .lab-response-actions:not(:has(button:not([hidden]))) { display:none; }
  html .recipe[data-scene-kind=language-lab] > [data-any-controls]:not(:has(button:not([hidden]))) { display:none; }
  html .recipe .lab-response-actions button { min-block-size:var(--control-size); }
  html .recipe .lab-response-actions :is(#lab-send,#lab-check):not(:disabled,[aria-disabled=true]) { color:var(--on-primary); background:var(--primary); border-color:var(--primary); }
  html .recipe #lab-reveal { padding-inline:var(--space-1); font-size:.83rem; font-weight:720;
    background:transparent; border-color:transparent; color:var(--primary); box-shadow:none; }
  html .recipe #lab-reveal:hover, html .recipe #lab-reveal[aria-expanded=true] { background:var(--accent); }
`;

const icon = (shape) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + shape + '</svg>';
const play = icon('<path d="m9 6 10 6-10 6Z"/>');
const stop = icon('<rect x="7" y="7" width="10" height="10" rx="1"/>');
const prep = icon('<path d="M10 2h4m-2 8v4m6-7 2-2"/><circle cx="12" cy="14" r="8"/>');
const listen = icon('<path d="M11 5 6 9H3v6h3l5 4zm4 4a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>');
const hint = icon('<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4m.1 3h.01"/>');
const arrow = (back) => icon(back ? '<path d="m14 7-5 5 5 5"/>' : '<path d="m10 7 5 5-5 5"/>');

function iconButton(id, label, content, attributes = "") {
  return `<button type="button" class="lab-icon" id="lab-${id}" aria-label="${label}" title="${label}" ${attributes}>${content}</button>`;
}

export function languageLab({ lang, exampleLang, situation, turns, format }) {

  const labels = {
    draft: "Your response", typed: "Your typed response (optional)", speak: "Answer aloud or type your response.", prepGuide: "Plan your response.",
    start: "Start timer", prepare: "Time preparation", stop: "Stop timer", words: "words",
    compare: "See a sample", sample: "Sample", hide: "Hide sample", example: "One possible response", back: "Previous turn", next: "Next turn",
    hint: "Get a hint", listen: "Hear the line", progress: "Practice turn", recall: "Recall the phrase", check: "Check phrase", checked: "Checked",
    matched: "That works.", tryAgain: "Try again.",
    send: "Send reply", sent: "Reply sent", followUp: "Possible reply",
  };
  const first = turns[0];
  const task2 = format === "task2" || turns.some(turn => turn.mode === "essay" && /\btask\s*2\b/i.test(turn.task));
  const input = (id, value, verify = []) => ({ action: "input", control: id, value, verify: [{ target: id, expected: value, attribute: "value" }, ...verify] });
  const click = (id, target, expected, attribute) => ({ action: "click", control: id, verify: [{ target, expected, attribute }] });
  const verifyReveal = first.sample.length <= 220 ? click("lab-reveal", "lab-sample", first.sample) :
    click("lab-reveal", "lab-reveal", "true", "aria-expanded");
  return {
    figure: '<div class="lab-context" data-lab-layout="card-header"><div class="lab-header"><h2 class="lab-target" id="lab-target" tabindex="-1" dir="auto" data-any-object>' + html(first.mode === "retrieve" ? labels.recall : first.target) +
      '</h2><span role="progressbar" id="lab-progress" aria-label="' + labels.progress + '" aria-valuemin="1" aria-valuemax="' +
      turns.length + '" aria-valuenow="1" dir="ltr">1 / ' + turns.length + '</span></div>' +
      '<p class="lab-situation">' + html(situation) + '</p><div id="lab-prompt" class="lab-prompt" hidden><p id="lab-cue" class="lab-cue" dir="auto" lang="' + exampleLang + '"></p>' +
      iconButton("listen", labels.listen, listen, "hidden") + '</div></div>' +
      '<div class="lab-instructions"><div class="lab-task-card"><p class="lab-task" id="lab-task">' + html(first.task) + '</p>' +
      '</div>' +
      '<div class="lab-timer" id="lab-clock-row" hidden><span id="lab-clock-guide">' + labels.speak + '</span><div class="lab-clock-tools"><bdi id="lab-clock" dir="ltr"></bdi>' +
      iconButton("prep-button", labels.prepare, prep + stop, "hidden") + iconButton("clock-button", labels.start, play + stop) + '</div></div></div>' +
      '<div class="lab-editor"><div class="lab-editor-heading"><label id="lab-draft-label" for="lab-draft">' + labels.draft + '</label>' +
      iconButton("hint", labels.hint, hint, 'aria-controls="lab-tip lab-patterns" hidden') + '</div><p class="lab-tip" id="lab-tip" hidden></p>' +
      '<ul class="lab-patterns" id="lab-patterns" lang="' + exampleLang + '" hidden></ul>' +
      '<textarea id="lab-draft" aria-describedby="lab-task" lang="' + exampleLang + '" dir="auto" rows="2" maxlength="1250"></textarea>' +
      '<span class="lab-words" id="lab-words" hidden></span></div>' +
      '<details class="lab-revision" id="lab-previous" hidden><summary>' + (lang === "fa" ? "پیش‌نویس اول" : "Your first draft") +
      '</summary><p id="lab-original" dir="auto" lang="' + exampleLang + '"></p></details>' +
      '<div id="lab-follow-up" role="status" hidden><strong>' + labels.followUp + '</strong><span id="lab-follow-up-text" lang="' + exampleLang + '" dir="auto"></span></div>',
    controls: '<div class="lab-response-actions" data-any-action-row><button type="button" id="lab-check" data-any-primary hidden>' + labels.check + '</button>' +
      '<button type="button" id="lab-send" data-any-primary aria-controls="lab-follow-up" hidden>' + labels.send + '</button>' +
      '<button type="button" id="lab-reveal" aria-controls="lab-example">' + labels.compare + '</button></div>' +
      '<div class="lab-navigation" id="lab-navigation">' + iconButton("back", labels.back, arrow(true)) +
      iconButton("next", labels.next, '<span class="lab-next-label">' + (lang === "fa" ? "بعدی" : "Next") + '</span>' + arrow(false)) + '</div>',
    result: '<span class="lab-check-status" id="lab-check-status"></span><span id="lab-check-reason"></span><span class="lab-example" id="lab-example" hidden><strong>' + labels.example +
      '</strong><span id="lab-sample" dir="auto" lang="' + exampleLang + '"></span><span id="lab-reply" dir="auto" lang="' + exampleLang +
      '" hidden></span><span id="lab-reason" dir="auto"></span></span>',
    steps: [input("lab-draft", first.mode === "retrieve" ? first.accept[0] : "✎"),
      ...(first.mode === "retrieve" ? [click("lab-check", "lab-check-status", labels.matched)] : []),
      ...(first.mode === "write" && first.reply ? [click("lab-send", "lab-follow-up-text", first.reply)] : []), verifyReveal,
      ...(turns.length > 1 ? [click("lab-next", "lab-target", turns[1].mode === "retrieve" ? labels.recall : turns[1].target),
        click("lab-back", "lab-draft", first.mode === "retrieve" ? first.accept[0] : "✎", "value")] : [])],
    mount: mountLab, helper: recallFeedback, data: { turns, labels, exampleLang, task2, exam: Boolean(format), lang }, style, sharedStyle: false,
  };
}
