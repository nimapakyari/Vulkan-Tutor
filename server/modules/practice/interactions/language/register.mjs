import { reviewLabel } from "../../../../../shared/practice/reviewControl.ts";
import { html } from "../../recipeVisuals.mjs";

function mountRegister({ intent, contexts, labels, language, exampleLang }) {
  const get = (id) => document.getElementById("register-" + id);
  const tabs = contexts.map((_, index) => get("context-" + index));
  const draft = get("draft");
  const reveal = get("example");
  const coach = get("coach");
  const feedback = get("feedback");
  const saved = window.any.initialState;
  const notes = contexts.map((_, index) => ({
    draft: typeof saved?.notes?.[index]?.draft === "string" ? saved.notes[index].draft.slice(0, 900) : "",
    show: saved?.notes?.[index]?.show === true,
    feedback: "", waiting: false,
  }));
  let current = saved?.current === 1 ? 1 : 0;
  const save = () => window.any.saveState({ current, notes: notes.map(({ draft, show }) => ({ draft, show })) });

  function controls() {
    const note = notes[current];
    get("model").hidden = !note.show;
    reveal.disabled = !note.draft.trim() && !note.show;
    reveal.textContent = note.show ? labels.hide : labels.show;
    reveal.setAttribute("aria-expanded", String(note.show));
    coach.disabled = !note.draft.trim() || note.waiting;
    coach.textContent = note.waiting ? labels.pending : labels.coach;
    feedback.textContent = note.feedback;
  }

  function render() {
    const context = contexts[current];
    tabs.forEach((tab, index) => tab.setAttribute("aria-pressed", String(index === current)));
    get("message").dataset.context = String(current);
    get("relationship").textContent = context.relationship;
    get("cue").textContent = context.cue;
    get("sample").textContent = context.sample;
    get("why").textContent = context.why;
    draft.value = notes[current].draft;
    controls();
  }

  tabs.forEach((tab, index) => tab.addEventListener("click", () => {
    current = index;
    render();
    save();
  }));
  draft.addEventListener("input", () => {
    Object.assign(notes[current], { draft: draft.value, feedback: "" });
    controls();
    save();
  });
  reveal.addEventListener("click", () => {
    const note = notes[current];
    note.show = !note.show;
    if (note.show) window.any.markHelp("solution");
    controls();
    save();
  });
  coach.addEventListener("click", async () => {
    const note = notes[current];
    const context = contexts[current];
    const answer = note.draft.trim();
    if (!answer || note.waiting) return;
    note.waiting = true;
    controls();
    try {
      const response = await window.any.coach({
        prompt: [intent, context.person, context.relationship, context.cue].join(" · "), answer,
        rubric: labels.rubric, writing: { focus: "short", language, draftLanguage: exampleLang },
      });
      if (answer === note.draft.trim()) {
        note.feedback = response.feedback || labels.retry;
        if (response.feedback?.trim()) window.any.complete?.({ outcome: "reviewed" });
      }
    } catch {
      if (answer === note.draft.trim()) note.feedback = labels.retry;
    } finally {
      note.waiting = false;
      if (notes[current] === note) controls();
    }
  });
  render();
}

export function registerScene({ lang, exampleLang, situation, intent, contexts }) {

  const labels = { audience: "Audience", draft: "Your response", show: "See a sample", hide: "Hide sample", coach: reviewLabel, pending: "Reviewing…",
      retry: "Feedback is unavailable. Try again.", rubric: "Check this response for the intended audience. Point out one effective choice and suggest one short revision. Assess intent, register, and natural phrasing." };
  const answer = contexts[1].sample;
  return {
    figure: `<div class="register-intent" data-any-object><span>${html(situation)}</span><strong>${html(intent)}</strong></div>
      <div class="register-tabs" role="group" aria-label="${html(labels.audience)}">${contexts.map(({ person }, index) =>
        `<button type="button" id="register-context-${index}" aria-pressed="${index === 0}"><svg aria-hidden="true" viewBox="0 0 24 24">
          ${index === 0 ? '<path d="M20 11.4c0 3.4-3.5 6.1-8 6.1-.9 0-1.7-.1-2.5-.3L5 20l1.2-4.3C4.8 14.6 4 13.1 4 11.4 4 8 7.5 5 12 5s8 3 8 6.4Z"/><path d="M8 11h8"/>' :
            '<rect x="4" y="6" width="16" height="12" rx="3"/><path d="m5 8 7 5 7-5"/>'}</svg><bdi>${html(person)}</bdi></button>`).join("")}</div>
      <div id="register-message" class="register-message" data-context="0"><span id="register-relationship"></span><p id="register-cue" lang="${exampleLang}" dir="auto"></p></div>
      <label class="register-draft" for="register-draft">${html(labels.draft)}<textarea id="register-draft" rows="2" maxlength="900" lang="${exampleLang}" dir="auto"></textarea></label>`,
    controls: `<button id="register-example" type="button" aria-controls="register-model" aria-expanded="false" disabled>${html(labels.show)}</button>
      <button id="register-coach" type="button" data-any-primary disabled>${html(labels.coach)}</button>`,
    result: `<span id="register-model" hidden><strong id="register-sample" lang="${exampleLang}" dir="auto"></strong><span id="register-why"></span></span><span id="register-feedback"></span>`,
    steps: [
      { action: "click", control: "register-context-1", verify: [{ target: "register-message", expected: "1", attribute: "data-context" },
        { target: "register-cue", expected: contexts[1].cue }] },
      { action: "input", control: "register-draft", value: answer, verify: [{ target: "register-draft", attribute: "value", expected: answer }] },
      { action: "click", control: "register-example", verify: [{ target: "register-sample", expected: answer }] },
    ],
    mount: mountRegister, data: { intent, contexts, labels, language: "en", exampleLang }, style,
  };
}

const style = `
  html .recipe[data-scene-kind="register-shift"] > figure { display:grid; gap:.55rem; padding:0; background:transparent; color:var(--ink); }
  .recipe .register-intent { display:grid; gap:.1rem; color:var(--ink); }
  .recipe .register-intent span { font-size:.76rem; color:var(--muted); font-weight:700; }
  .recipe .register-intent strong { font-size:1rem; line-height:1.38; }
  .recipe .register-tabs { display:flex; flex-wrap:wrap; gap:.38rem; }
  .recipe .register-tabs button { display:inline-flex; align-items:center; gap:.32rem; min-block-size:44px; padding:.32rem .65rem; font-size:.83rem; }
  .recipe .register-tabs button svg { width:1.1rem; height:1.1rem; fill:none; stroke:currentColor; stroke-width:1.6; stroke-linecap:round; }
  .recipe .register-tabs button[aria-pressed="true"] { background:var(--accent); border-color:var(--brand-mist); color:var(--on-accent); }
  .recipe .register-message { display:grid; gap:.18rem; background:#edf7ed; border-radius:13px; color:#27483a; padding:.62rem .75rem; }
  .recipe .register-message[data-context="1"] { background:#f0ebfa; color:#3c386b; }
  .recipe .register-message span { font-size:.73rem; font-weight:750; }
  .recipe .register-message p { margin:0; font-size:.93rem; font-weight:660; overflow-wrap:anywhere; }
  .recipe label.register-draft { display:grid; gap:.25rem; font-weight:730; color:var(--ink); font-size:.82rem; }
  .recipe .register-draft textarea { padding:.5rem .6rem; min-block-size:4.3rem; max-block-size:10rem; resize:vertical; }
  html .recipe[data-scene-kind="register-shift"] > output { color:var(--ink); min-block-size:0; padding:0; background:transparent; border:0; }
  .recipe #register-model:not([hidden]) { display:grid; gap:.15rem; margin-block-end:.2rem; border-inline-start:2px solid #9b88ce;
    background:#f4effe; color:#3f366e; border-radius:9px; padding:.5rem .65rem; font-size:.82rem; }
  .recipe #register-feedback:not(:empty) { display:block; border:1px solid var(--soft-line); border-radius:9px; padding:.5rem .65rem; }
`;
