import { html } from "../../recipeVisuals.mjs";

function mountLab({ turns, labels, exampleLang, task2 }) {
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
  const hint = get("hint");
  const audio = get("listen");
  const clock = get("clock");
  const clockGuide = get("clock-guide");
  const clockButton = get("clock-button");
  const prepButton = get("prep-button");
  const count = get("words");
  const saved = window.any.initialState;
  const entries = turns.map((turn, index) => ({
    draft: typeof saved?.entries?.[index]?.draft === "string" ? saved.entries[index].draft.slice(0, turn.mode === "essay" ? 3600 : 1250) : "",
    model: saved?.entries?.[index]?.model === true, cue: saved?.entries?.[index]?.cue === true,
    checked: saved?.entries?.[index]?.checked === true, sent: saved?.entries?.[index]?.sent === true,
  }));
  const segmenter = Intl.Segmenter && new Intl.Segmenter(exampleLang.split("-")[0], { granularity: "word" });
  let index = Number.isInteger(saved?.index) && entries[saved.index] ? saved.index : 0;
  let end = 0;
  let ticker;
  let preparing = false;
  const save = () => window.any.saveState({ index, entries });
  const normalize = (value) => value.normalize("NFKC").toLocaleLowerCase(exampleLang.split("-")[0]).replace(/[’‘]/g, "'")
    .trim().replace(/[.!?。！]+$/u, "").replace(/\s+/gu, " ").trim();
  const recallMatch = (turn, value) => turn.accept.some((answer) => normalize(answer) === normalize(value));
  const conversation = (turn) => turn.mode === "write" && Boolean(turn.reply);

  function tick() {
    const seconds = end ? Math.max(0, Math.ceil((end - performance.now()) / 1000)) : turns[index].seconds ?? 45;
    clock.textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    if (!seconds) { clearInterval(ticker); ticker = undefined; }
    clockGuide.textContent = ticker && preparing ? labels.prepGuide : labels.speak;
    clockButton.textContent = ticker && !preparing ? labels.stop : labels.start;
    prepButton.textContent = ticker && preparing ? labels.stop : labels.prepare;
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
    check.hidden = !recalling;
    check.disabled = !draft.value.trim();
    check.textContent = state.checked ? labels.checked : labels.check;
    if (state.checked) check.setAttribute("aria-disabled", "true");
    else check.removeAttribute("aria-disabled");
    const matched = recalling && state.checked && recallMatch(turn, state.draft);
    checkStatus.textContent = recalling && state.checked ? matched ? labels.matched : labels.tryAgain : "";
    checkStatus.toggleAttribute("data-matched", matched);
    get("tip").hidden = !state.cue;
    hint.setAttribute("aria-expanded", String(state.cue));
    reveal.setAttribute("aria-expanded", String(state.model));
    reveal.disabled = !state.model && turn.mode !== "speak" && !draft.value.trim();
    reveal.textContent = state.model ? labels.hide : labels.compare;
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
    cue.hidden = !turn.cue;
    audio.hidden = !turn.cue || conversation(turn);
    get("task").textContent = turn.task;
    const patterns = get("patterns");
    patterns.replaceChildren(...(turn.patterns ?? []).map((pattern) => {
      const item = document.createElement("li");
      item.dir = "auto";
      item.textContent = pattern;
      return item;
    }));
    patterns.hidden = turn.mode === "retrieve" || !turn.patterns?.length;
    get("tip").textContent = turn.hint ?? "";
    hint.hidden = !turn.hint;
    draft.maxLength = turn.mode === "essay" ? 3600 : 1250;
    draft.dataset.mode = turn.mode;
    draft.toggleAttribute("data-task2", task2 && turn.mode === "essay");
    draft.rows = turn.mode === "essay" ? 6 : 2;
    draft.value = entries[index].draft;
    get("draft-label").textContent = turn.mode === "speak" ? labels.typed : labels.draft;
    get("clock-row").hidden = turn.mode !== "speak";
    prepButton.hidden = !turn.prepare;
    count.hidden = turn.mode !== "essay";
    countWords();
    tick();
    get("progress").textContent = (index + 1) + " / " + turns.length;
    get("progress").setAttribute("aria-valuenow", String(index + 1));
    get("sample").textContent = turn.sample;
    get("reply").textContent = turn.reply ?? "";
    get("follow-up-text").textContent = turn.reply ?? "";
    get("reason").textContent = turn.note;
    back.hidden = index === 0;
    next.hidden = index === turns.length - 1;
    get("navigation").hidden = turns.length === 1;
    get("progress").hidden = turns.length === 1;
    showSupport();
  }
  function move(offset) {
    if (!turns[index + offset]) return;
    index += offset;
    showTurn();
    heading.focus({ preventScroll: true });
    save();
  }
  draft.addEventListener("input", () => {
    entries[index].draft = draft.value;
    entries[index].checked = false;
    entries[index].sent = false;
    if (!count.hidden) countWords();
    showSupport();
    save();
  });
  check.addEventListener("click", () => {
    const turn = turns[index];
    const state = entries[index];
    const answer = state.draft.trim();
    if (!answer || state.checked || turn.mode !== "retrieve") return;
    state.checked = true;
    showSupport();
    window.any.answer({ question: turn.task, answer: answer.slice(0, 500), expected: turn.accept.join(" / "), correct: recallMatch(turn, answer) });
    save();
  });
  hint.addEventListener("click", () => {
    entries[index].cue = !entries[index].cue;
    if (entries[index].cue) window.any.markHelp("hint");
    showSupport();
    save();
  });
  reveal.addEventListener("click", () => {
    entries[index].model = !entries[index].model;
    if (entries[index].model) window.any.markHelp("solution");
    showSupport();
    save();
  });
  send.addEventListener("click", () => {
    const state = entries[index];
    if (!conversation(turns[index]) || !state.draft.trim() || state.sent) return;
    state.sent = true;
    showSupport();
    save();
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
  clockButton.addEventListener("click", () => startClock(false));
  back.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  window.addEventListener("pagehide", stopClock);
  showTurn();
}

const style = `
  .recipe[data-scene-kind=language-lab] { gap:.58rem; }
  .recipe[data-scene-kind=language-lab] > [data-any-figure] {
    display:grid; gap:.52rem; padding:0; border-radius:0; background:transparent; color:var(--ink);
  }
  .recipe .lab-header { display:flex; justify-content:space-between; align-items:center; gap:.6rem; }
  .recipe .lab-header span { color:var(--muted); font-size:.79rem; text-wrap:nowrap; font-variant-numeric:tabular-nums; }
  .recipe .lab-situation { margin:0; font-size:.84rem; color:var(--muted); }
  .recipe .lab-task,.recipe .lab-target { margin:0; font-size:1rem; font-weight:750; }
  .recipe .lab-target { color:var(--primary); }
  .recipe .lab-cue { margin:0; display:block; justify-self:stretch; padding:.58rem .7rem; font-size:.94rem; line-height:1.55;
    border-inline-start:2px solid var(--accent-line); background:var(--stage); border-radius:var(--radius-control); overflow-wrap:anywhere; }
  .recipe .lab-editor { display:grid; min-width:0; gap:.28rem; }
  .recipe .lab-editor label,.recipe .lab-timer span { font-size:.82rem; color:var(--muted); }
  .recipe .lab-patterns { display:flex; flex-wrap:wrap; gap:.35rem; padding:0; margin:0; list-style:none; }
  .recipe .lab-patterns li { color:var(--on-accent); background:var(--accent); border-radius:7px; padding:.2rem .49rem; font-size:.82rem; }
  .recipe .lab-editor textarea { min-block-size:4.1rem; font-size:1rem; background:var(--paper); color:var(--ink); border-color:var(--line); text-align:start; }
  .recipe .lab-tip { color:var(--notice-ink); font-size:.82rem; margin:0; }
  .recipe .lab-timer { display:flex; gap:.45rem; flex-wrap:wrap; align-items:center; }
  .recipe .lab-timer:has(#lab-prep-button:not([hidden])) > span { flex-basis:100%; }
  .recipe .lab-timer bdi { font-size:.86rem; font-variant-numeric:tabular-nums; color:var(--primary); }
  .recipe .lab-timer button { min-block-size:44px; padding:.25rem .55rem; }
  .recipe .lab-words { justify-self:end; color:var(--muted); font-size:.78rem; font-variant-numeric:tabular-nums; }
  .recipe[data-scene-kind=language-lab] > [data-any-result] { padding:0; background:transparent; min-block-size:0; }
  .recipe .lab-example { display:grid; width:100%; gap:.34rem; padding:.48rem 0 .55rem .65rem; padding-inline:.65rem .12rem;
    border-inline-start:2px solid var(--notice-line); line-height:1.55; }
  .recipe .lab-example strong { font-size:.8rem; color:var(--notice-ink); }
  .recipe .lab-example span { display:block; overflow-wrap:anywhere; }
  .recipe .lab-check-status { font-size:.84rem; color:var(--notice-ink); }
  .recipe .lab-check-status[data-matched] { color:var(--success-ink); }
  .recipe .lab-check-status:empty, .recipe[data-scene-kind=language-lab] > output:not(:has(:is(.lab-example:not([hidden]),.lab-check-status:not(:empty)))) { display:none; }
  .recipe #lab-reason { font-size:.84rem; color:var(--muted); }
  .recipe #lab-reply { padding:.3rem .4rem; background:var(--success-fill); border-radius:5px; }
  .recipe #lab-follow-up { display:grid; gap:.18rem; padding:.46rem .65rem;
    border-inline-start:2px solid var(--accent-line); background:var(--accent); color:var(--on-accent);
    border-radius:var(--radius-control); overflow-wrap:anywhere; }
  .recipe #lab-follow-up strong { font-size:.78rem; }
  html .recipe #lab-send:not(:disabled,[aria-disabled=true]) { color:var(--on-primary); background:var(--primary); border-color:var(--primary); }
  .recipe .lab-navigation { display:flex; flex-wrap:wrap; gap:.4rem; margin-inline-start:auto; }
`;

export function languageLab({ lang, exampleLang, situation, turns, format }) {

  const labels = {
    draft: "Your response", typed: "Your typed response (optional)", speak: "Answer aloud or type your response.", prepGuide: "Plan your response.",
    start: "Start timer", prepare: "Time preparation", stop: "Stop timer", words: "words",
    compare: "See a sample", hide: "Hide sample", example: "One possible response", back: "Previous", next: "Next",
    hint: "Get a hint", listen: "Hear the line", progress: "Practice turn", recall: "Recall the phrase", check: "Check phrase", checked: "Checked",
    matched: "That works.", tryAgain: "That phrase doesn’t match this exercise. Try again or compare with the sample.",
    send: "Send reply", sent: "Reply sent", followUp: "Possible reply",
  };
  const first = turns[0];
  const task2 = format === "task2" || turns.some(turn => turn.mode === "essay" && /\btask\s*2\b/i.test(turn.task));
  const input = (id, value, verify = []) => ({ action: "input", control: id, value, verify: [{ target: id, expected: value, attribute: "value" }, ...verify] });
  const click = (id, target, expected, attribute) => ({ action: "click", control: id, verify: [{ target, expected, attribute }] });
  const verifyReveal = first.sample.length <= 220 ? click("lab-reveal", "lab-sample", first.sample) :
    click("lab-reveal", "lab-reveal", "true", "aria-expanded");
  return {
    figure: '<div class="lab-header" data-lab-layout="in-context"><p class="lab-target" id="lab-target" tabindex="-1" dir="auto" data-any-object>' + html(first.mode === "retrieve" ? labels.recall : first.target) +
      '</p><span role="progressbar" id="lab-progress" aria-label="' + labels.progress + '" aria-valuemin="1" aria-valuemax="' +
      turns.length + '" aria-valuenow="1" dir="ltr">1 / ' + turns.length + '</span></div>' +
      '<p class="lab-situation">' + html(situation) + '</p><p id="lab-cue" class="lab-cue" dir="auto" lang="' + exampleLang + '"></p>' +
      '<p class="lab-task" id="lab-task">' + html(first.task) + '</p><p class="lab-tip" id="lab-tip" hidden></p>' +
      '<ul class="lab-patterns" id="lab-patterns" lang="' + exampleLang + '" hidden></ul>' +
      '<div class="lab-timer" id="lab-clock-row" hidden><span id="lab-clock-guide">' + labels.speak + '</span><bdi id="lab-clock" dir="ltr"></bdi>' +
      '<button type="button" id="lab-prep-button" hidden>' + labels.prepare + '</button>' +
      '<button type="button" id="lab-clock-button">' + labels.start + '</button></div>' +
      '<div class="lab-editor"><label id="lab-draft-label" for="lab-draft">' + labels.draft + '</label>' +
      '<textarea id="lab-draft" aria-describedby="lab-task" lang="' + exampleLang + '" dir="auto" rows="2" maxlength="1250"></textarea>' +
      '<span class="lab-words" id="lab-words" hidden></span></div>' +
      '<div id="lab-follow-up" role="status" hidden><strong>' + labels.followUp + '</strong><span id="lab-follow-up-text" lang="' + exampleLang + '" dir="auto"></span></div>',
    controls: '<button type="button" id="lab-listen" hidden>' + labels.listen + '</button>' +
      '<button type="button" id="lab-hint" aria-controls="lab-tip" hidden>' + labels.hint + '</button>' +
      '<button type="button" id="lab-check" hidden>' + labels.check + '</button>' +
      '<button type="button" id="lab-send" aria-controls="lab-follow-up" hidden>' + labels.send + '</button>' +
      '<button type="button" id="lab-reveal" data-any-primary aria-controls="lab-example">' + labels.compare + '</button>' +
      '<span class="lab-navigation" id="lab-navigation"><button type="button" id="lab-back">' + labels.back + '</button>' +
      '<button type="button" id="lab-next">' + labels.next + '</button></span>',
    result: '<span class="lab-check-status" id="lab-check-status"></span><span class="lab-example" id="lab-example" hidden><strong>' + labels.example +
      '</strong><span id="lab-sample" dir="auto" lang="' + exampleLang + '"></span><span id="lab-reply" dir="auto" lang="' + exampleLang +
      '" hidden></span><span id="lab-reason" dir="auto"></span></span>',
    steps: [input("lab-draft", first.mode === "retrieve" ? first.accept[0] : "✎"),
      ...(first.mode === "retrieve" ? [click("lab-check", "lab-check-status", labels.matched)] : []),
      ...(first.mode === "write" && first.reply ? [click("lab-send", "lab-follow-up-text", first.reply)] : []), verifyReveal,
      ...(turns.length > 1 ? [click("lab-next", "lab-target", turns[1].mode === "retrieve" ? labels.recall : turns[1].target),
        click("lab-back", "lab-draft", first.mode === "retrieve" ? first.accept[0] : "✎", "value")] : [])],
    mount: mountLab, data: { turns, labels, exampleLang, task2 }, style, sharedStyle: false,
  };
}
