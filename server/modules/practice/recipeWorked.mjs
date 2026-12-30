import { reviewLabel } from "../../../shared/practice/reviewControl.ts";
import katex from "katex";
import { html } from "./recipeVisuals.mjs";

function mathMarkup(text) {
  const spans = /\\\((.+?)\\\)|\$(?!\$)([^$\r\n]+)\$(?![0-9$])/g;
  let markup = "";
  let cursor = 0;
  for (const match of text.matchAll(spans)) {
    const source = (match[1] ?? match[2]).trim();
    if (!source) continue;
    markup += html(text.slice(cursor, match.index));
    try {
      markup += katex.renderToString(source, { output: "mathml", trust: false, maxExpand: 75, maxSize: 5 });
    } catch {
      markup += html(source);
    }
    cursor = match.index + match[0].length;
  }
  return cursor ? markup + html(text.slice(cursor)) : null;
}

function mountWorked({ steps, transfer, labels }) {
  const get = (name) => document.getElementById("scene-worked-" + name);
  const action = get("action");
  const hint = get("cue");
  const draft = get("draft");
  const review = get("review");
  const feedback = get("feedback");
  const result = document.getElementById("scene-result");
  result.tabIndex = -1;
  const progress = get("progress");
  const track = [...get("track").children];
  const cases = transfer ? [...steps, transfer] : steps;
  const saved = window.any.initialState;
  const entries = cases.map((item, index) => {
    const previous = saved?.entries?.[index];
    const draft = typeof previous?.draft === "string" ? previous.draft.slice(0, 420) : "";
    return { draft, feedback: typeof previous?.feedback === "string" ? previous.feedback.slice(0,2400) : undefined, cue: Boolean(item.hint && previous?.cue),
      revealed: Boolean(previous?.revealed && (item.hint || draft.trim())) };
  });
  const reduced = window.any?.motion ?? matchMedia("(prefers-reduced-motion: reduce)");
  let index = Number.isInteger(saved?.index) && cases[saved.index] ? saved.index : 0;
  let animation;
  let reviewing = false;

  function isTransfer() { return index >= steps.length; }
  function save() { window.any.saveState({ index, entries }); }
  function show(name, text) {
    const node = get(name);
    const template = text && get(`math-${index}-${name}`);
    if (template) {
      node.replaceChildren(template.content.cloneNode(true));
      node.dataset.sourceText = text.trim().replace(/\s+/g, " ");
    } else {
      node.textContent = text;
      delete node.dataset.sourceText;
    }
  }
  function updateAction() {
    const locked = isTransfer() && !entries[index].revealed && !entries[index].draft.trim();
    action.disabled = locked;
    action.setAttribute("aria-disabled", String(locked));
    review.disabled = reviewing || !entries[index].draft.trim();
  }

  function render() {
    const item = cases[index];
    const { revealed, cue } = entries[index];
    feedback.textContent = entries[index].feedback ?? "";
    const independent = isTransfer();
    const comparison = independent && revealed;
    progress.textContent = (index + 1) + " / " + cases.length;
    progress.setAttribute("aria-valuenow", String(index + 1));
    track.forEach((segment, position) => {
      segment.dataset.step = position < index ? "past" : position === index ? "current" : "later";
      segment.setAttribute("aria-current", position === index ? "step" : "false");
    });
    get("phase").textContent = independent ? labels.independent : labels.guided;
    get("phase").toggleAttribute("data-independent", independent);
    show("given", item.given);
    show("question", item.question);
    if (draft.value !== entries[index].draft) draft.value = entries[index].draft;
    draft.maxLength = independent ? 420 : 280;
    draft.rows = independent ? 3 : 2;
    draft.hidden = comparison;
    hint.hidden = independent || revealed || cue;
    action.hidden = revealed && index === cases.length - 1;
    action.textContent = !revealed ? (independent ? labels.compare : labels.reveal) :
      index + 1 === steps.length && transfer ? labels.newCase : labels.next;
    updateAction();

    get("status").hidden = !cue || revealed;
    show("status", cue && !revealed ? item.hint : "");
    get("attempt-cell").hidden = !comparison;
    get("attempt").textContent = comparison ? entries[index].draft : "";
    get("answer-cell").hidden = !revealed;
    get("model-label").hidden = !comparison;
    show("answer", revealed ? item.answer : "");
    get("answer").hidden = !revealed;
    show("why", revealed ? item.why : "");
    get("why").hidden = !revealed;
    result.dataset.view = comparison ? "compare" : revealed ? "step" : cue ? "hint" : "empty";
  }

  track.forEach((tab, position) => tab.addEventListener("click", () => {
    index = position;
    render();
    save();
  }));
  hint.addEventListener("click", () => {
    entries[index].cue = true;
    window.any.markHelp("hint");
    render();
    save();
  });
  draft.addEventListener("input", () => {
    entries[index].draft = draft.value;
    delete entries[index].feedback;
    feedback.textContent = "";
    updateAction();
    save();
  });
  review.addEventListener("click", async () => {
    const current = index;
    const entry = entries[current];
    const answer = entry.draft.trim();
    if (!answer || reviewing) return;
    const item = cases[current];
    reviewing = true;
    updateAction();
    feedback.textContent = labels.reviewing;
    try {
      const result = await window.any.coach({ prompt: (item.given + "\n" + item.question).slice(0, 1200), answer,
        rubric: (item.answer + "\n" + item.why).slice(0, 1200) });
      if (entry.draft.trim() === answer) { entry.feedback = [result.feedback, result.hint].filter(Boolean).join(" "); save(); }
    } catch { if (entry.draft.trim() === answer) entry.feedback = labels.retry; }
    finally {
      reviewing = false;
      feedback.textContent = entries[index].feedback ?? "";
      updateAction();
    }
  });
  action.addEventListener("click", (event) => {
    const entry = entries[index];
    if (entry.revealed) {
      index = (index + 1) % cases.length;
      render();
      (draft.hidden ? action : draft).focus({ preventScroll: true });
    } else {
      if (action.disabled) return;
      entry.revealed = true;
      window.any.markHelp("solution");
      render();
      if (action.hidden) result.focus({ preventScroll: true });
      if (event.detail && !reduced.matches) {
        animation?.cancel();
        animation = result.animate([{ translate: "0 3px", opacity: .65 }, { translate: "0 0", opacity: 1 }],
          { duration: 160, easing: "cubic-bezier(.2,.8,.2,1)" });
      }
    }
    save();
  });
  render();
}

const style = `
  .recipe[data-scene-kind=worked] { gap:.65rem; }
  .recipe[data-scene-kind=worked] > [data-any-figure] { padding:0; margin:0; background:transparent; overflow:visible; }
  .scene-worked { display:grid; min-inline-size:0; gap:.7rem; }
  .worked-head { display:flex; flex-wrap:wrap; align-items:center; gap:.38rem .65rem; }
  .worked-head strong { color:var(--muted); font-size:.77rem; font-weight:760; }
  .worked-head strong[data-independent] { color:var(--on-accent); }
  .worked-track { flex:1 1 7rem; display:flex; align-items:center; gap:.28rem; }
  .recipe .worked-track button { display:grid;place-items:center;min-height:44px;min-width:44px;padding:0;border-radius:50%;border:1px solid var(--soft-line);background:var(--paper);color:var(--muted);font:inherit;font-weight:650; }
  .recipe .worked-track button[data-step=current] { background:var(--accent);border-color:var(--focus);color:var(--on-accent); }
  #scene-worked-progress { color:var(--muted); font-size:.72rem; font-variant-numeric:tabular-nums; white-space:nowrap; }
  .worked-given {
    min-inline-size:0; margin:0; padding:.64rem .72rem; background:var(--accent);
    border-inline-start:3px solid var(--accent-line); border-radius:3px 10px 10px 3px;
    color:var(--ink); line-height:1.5; font-weight:730; overflow-wrap:anywhere;
  }
  .recipe[dir=rtl] .worked-given { border-radius:10px 3px 3px 10px; }
  .worked-editor { display:grid; gap:.36rem; min-inline-size:0; }
  .worked-editor label { color:var(--body-ink); font-size:.9rem; font-weight:660; }
  .recipe[data-scene-kind=worked] math { direction:ltr; unicode-bidi:isolate; }
  .worked-editor textarea {
    inline-size:100%; min-block-size:3.2rem; resize:vertical; border-radius:11px;
    padding:.52rem .66rem; background:var(--paper,var(--surface-bright)); color:var(--ink); font-size:1rem;
    line-height:1.44;
  }
  .recipe[data-scene-kind=worked] > [data-any-controls] { gap:.5rem; }
  .recipe[data-scene-kind=worked] > [data-any-controls] button { padding-inline:.78rem; font-size:.83rem; }
  .worked-teacher-feedback { color:var(--on-accent); background:var(--accent); border-radius:10px; padding:.5rem .65rem; font-size:.84rem; }
  .worked-teacher-feedback:empty { display:none; }
  .recipe[data-scene-kind=worked] > [data-any-result] {
    display:grid; gap:.45rem; min-block-size:0; padding-block:.45rem .4rem; padding-inline:.75rem 0;
    background:transparent; border:0; border-inline-start:2px solid var(--accent-line); border-radius:0;
    color:var(--body-ink); font-size:.87rem; overflow-wrap:anywhere;
  }
  .recipe[data-scene-kind=worked] > [data-view=empty] { display:none; }
  .recipe[data-scene-kind=worked] > [data-view=compare] { border:none; padding-inline:0; }
  .worked-review { display:grid; gap:.5rem; }
  [data-view=compare] .worked-review { grid-template-columns:repeat(2,minmax(0,1fr)); }
  [data-view=compare] .worked-review > span { min-inline-size:0; padding:.53rem .64rem; border-radius:10px; background:var(--stage); }
  [data-view=compare] .worked-review > span:nth-child(2) { background:var(--success-fill,#e8f5ef); }
  .worked-review small { display:block; margin-block-end:.24rem; color:var(--muted); font-size:.73rem; font-weight:760; }
  #scene-worked-attempt, #scene-worked-answer { display:block; color:var(--ink); white-space:pre-wrap; unicode-bidi:plaintext; }
  [data-view=compare] #scene-worked-why { padding:.43rem .64rem; }
  @media (max-width:335px) { [data-view=compare] .worked-review { grid-template-columns:1fr; } }
`;

export function worked({ steps, transfer, lang }) {
  const labels = {
    hint: "Get a hint", reveal: "See the worked step", next: "Next step",
    guided: "Guided practice", independent: "On your own", progress: "Practice step", newCase: "Try a new problem",
    compare: "Compare with a sample", attempt: "Your attempt", model: "Sample answer",
    review: reviewLabel, reviewing: "Reviewing…", retry: "Feedback didn’t finish. Try again.",
  };
  const cases = transfer ? [...steps, transfer] : steps;
  const first = steps[0];
  const rich = cases.map(({ given, question, hint, answer, why }) => Object.fromEntries(
    Object.entries({ given, question, status: hint, answer, why }).flatMap(([field, text]) => {
      const markup = text && mathMarkup(text);
      return markup ? [[field, markup]] : [];
    })));
  const target = (name, expected, attribute) => ({ target: "scene-worked-" + name, expected, attribute });
  const field = (index, name, expected) => target(name, expected, rich[index][name] ? "data-source-text" : undefined);
  const click = (name, ...verify) => ({ action: "click", control: "scene-worked-" + name, verify });
  const input = (value) => ({ action: "input", control: "scene-worked-draft", value, verify: [target("draft", value, "value")] });
  const checks = transfer ? steps.flatMap((step, index) => [
    click("action", field(index, "answer", step.answer), field(index, "why", step.why)),
    click("action", field(index + 1, "question", cases[index + 1].question),
      ...(index + 1 === steps.length ? [target("action", "true", "aria-disabled")] : [])),
  ]).concat(input("42"), click("action", target("attempt", "42"), field(steps.length, "answer", transfer.answer),
    field(steps.length, "why", transfer.why))) : [
    click("cue", field(0, "status", first.hint)), input("✎"),
    click("action", field(0, "answer", first.answer), field(0, "why", first.why), target("draft", "✎", "value")),
    click("action", field(1, "question", steps[1].question)),
  ];
  return {
    sharedStyle: false, style,
    figure: `<div data-any-object class="scene-worked">
      <div class="worked-head"><strong id="scene-worked-phase">${labels.guided}</strong>
        <span class="worked-track" id="scene-worked-track" role="group" aria-label="Choose a practice step">${cases.map((_, index) =>
          `<button type="button" aria-label="Go to step ${index+1}"${index === steps.length ? " data-transfer" : ""}>${index+1}</button>`).join("")}</span>
        <span id="scene-worked-progress" role="progressbar" aria-label="${labels.progress}" aria-valuemin="1" aria-valuemax="${cases.length}" aria-valuenow="1" dir="ltr">1 / ${cases.length}</span>
      </div>
      <p class="worked-given" id="scene-worked-given" dir="auto">${rich[0].given ?? html(first.given)}</p>
      <div class="worked-editor">
        <label id="scene-worked-question" for="scene-worked-draft" dir="auto">${rich[0].question ?? html(first.question)}</label>
        <textarea id="scene-worked-draft" rows="2" maxlength="280" dir="auto"></textarea>
      </div>
      <div class="worked-teacher-feedback" id="scene-worked-feedback" role="status" dir="auto"></div>
      ${rich.flatMap((item, index) => Object.entries(item).map(([field, markup]) =>
        `<template id="scene-worked-math-${index}-${field}">${markup}</template>`)).join("")}
    </div>`,
    controls: `<button type="button" id="scene-worked-cue">${labels.hint}</button>
      <button type="button" id="scene-worked-review" disabled>${labels.review}</button>
      <button type="button" id="scene-worked-action" data-any-primary>${labels.reveal}</button>`,
    result: `<span id="scene-worked-status" dir="auto" hidden></span><span class="worked-review">
      <span id="scene-worked-attempt-cell" hidden><small>${labels.attempt}</small><span id="scene-worked-attempt" dir="auto"></span></span>
      <span id="scene-worked-answer-cell" hidden><small id="scene-worked-model-label" hidden>${labels.model}</small>
        <strong id="scene-worked-answer" dir="auto" hidden></strong></span>
    </span><span id="scene-worked-why" dir="auto" hidden></span>`,
    steps: checks, mount: mountWorked, data: { steps, transfer, labels },
  };
}
