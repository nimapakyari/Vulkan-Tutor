import { actionButton, html } from "../../recipeVisuals.mjs";

function mountListening({ script, audioLanguage, questions }) {
  const get = id => document.getElementById(id);
  const source = window.any.initialState;
  const fields = questions.map((_, index) => get(`listening-question-${index}`));
  const progress = get("listening-progress");
  const submit = get("listening-check");
  const retry = get("listening-retry");
  const transcript = get("listening-transcript");
  const output = get("scene-result");
  const normalize = value => value.normalize("NFKC").trim().toLowerCase().replace(/[‘’]/gu, "'").replace(/\s+/gu, " ");
  const answers = questions.map((question, index) => {
    const saved = Array.isArray(source?.answers) && source.answers[index];
    return typeof saved === "string" && saved.length <= 90 && (!question.choices || question.choices.includes(saved)) ? saved : "";
  });
  let submitted = source?.submitted === true && answers.some(value => value.trim());
  const isCorrect = index => questions[index].accept.some(answer => normalize(answer) === normalize(answers[index]));
  const save = () => window.any.saveState({ answers, submitted, completed: submitted && answers.every(value => value.trim()) });

  function show() {
    const answered = answers.filter(value => value.trim()).length;
    const correct = submitted ? answers.filter((_, index) => isCorrect(index)).length : 0;
    progress.textContent = `${answered} / ${questions.length} answered`;
    output.textContent = submitted ? `${correct} / ${questions.length} correct` : "";
    output.dataset.tone = submitted && correct === questions.length ? "success" : "";
    submit.hidden = submitted;
    submit.disabled = document.documentElement.hasAttribute("data-language-practice") ? answered < questions.length : answered === 0;
    retry.hidden = !submitted || correct === questions.length;
    transcript.hidden = !submitted && window.any.speechAvailable !== false;
    if (!submitted && window.any.speechAvailable !== false) transcript.open = false;
    fields.forEach((field, index) => {
      const input = field.querySelector("input");
      if (input) {
        input.readOnly = submitted;
        if (input.value !== answers[index]) input.value = answers[index];
      }
      for (const option of field.querySelectorAll("button[data-choice]")) {
        option.setAttribute("aria-pressed", String(answers[index] === questions[index].choices[Number(option.dataset.choice)]));
        option.setAttribute("aria-disabled", String(submitted));
      }
      const feedback = get(`listening-feedback-${index}`);
      feedback.hidden = !submitted;
      if (submitted) {
        const correct = isCorrect(index);
        feedback.dataset.result = correct ? "correct" : "review";
        get(`listening-status-${index}`).textContent = correct ? "Correct" : `Answer: ${questions[index].accept[0]}`;
      }
    });
  }

  function answer(index, value) {
    if (submitted) return;
    answers[index] = value;
    show();
    save();
  }
  fields.forEach((field, index) => {
    field.querySelector("input")?.addEventListener("input", event => answer(index, event.target.value));
    field.addEventListener("click", event => {
      const option = event.target.closest("button[data-choice]");
      if (option) answer(index, questions[index].choices[Number(option.dataset.choice)]);
    });
  });
  get("listening-play").addEventListener("click", () => {
    if (window.any.soundMuted()) {
      get("listening-audio-status").textContent = "Enable sound to hear the recording.";
      return;
    }
    get("listening-audio-status").textContent = "";
    window.any.speak(script, audioLanguage);
  });
  submit.addEventListener("click", () => {
    if (submitted) return;
    submitted = true;
    questions.forEach((question, index) => {
      if (answers[index].trim()) window.any.answer({ question: question.prompt, answer: answers[index],
        expected: question.accept.join(" / "), correct: isCorrect(index) });
    });
    const correct = answers.every((_, index) => isCorrect(index));
    if (!correct) window.any.markHelp("solution");
    if (answers.every(value => value.trim())) window.any.complete?.({ outcome: correct ? "correct" : "incorrect" });
    show();
    save();
    output.focus();
  });
  retry.addEventListener("click", () => {
    const first = answers.findIndex((_, index) => !isCorrect(index));
    for (let index = 0; index < answers.length; index++) if (!isCorrect(index)) answers[index] = "";
    submitted = false;
    show();
    save();
    fields[first]?.querySelector("input, button")?.focus();
  });
  output.tabIndex = -1;
  show();
}

export function listeningSet({ context, script, audioLanguage, questions }) {
  const items = questions.map(({ prompt, choices, evidence, reason }, index) => {
    const id = `listening-question-${index}`;
    const label = `${id}-label`;
    return `<li id="${id}"><div class="listening-item"><span class="listening-number" aria-hidden="true">${index + 1}</span>
      <div><p id="${label}">${html(prompt)}</p>${choices ? `<div class="listening-choices" role="group" aria-labelledby="${label}">
        ${choices.map((choice, i) => `<button id="listening-${index}-${i}" type="button" data-choice="${i}" dir="auto" aria-pressed="false">${html(choice)}</button>`).join("")}</div>` :
        `<input id="listening-answer-${index}" aria-labelledby="${label}" lang="${html(audioLanguage)}" dir="auto" type="text" spellcheck="false" autocomplete="off" maxlength="90">`}
      <div class="listening-feedback" id="listening-feedback-${index}" hidden><strong id="listening-status-${index}"></strong>
        <blockquote lang="${html(audioLanguage)}" dir="auto">${html(evidence)}</blockquote><p>${html(reason)}</p></div></div></div></li>`;
  });
  const [first] = questions;
  const pick = first.choices?.indexOf(first.accept[0]) ?? -1;
  return {
    figure: `<div class="listening-recording" data-any-object><p>${html(context)}</p>
      ${actionButton("listening-play", "Play recording", "play", { iconOnly: true })}
      <p class="listening-audio-status" id="listening-audio-status" role="status"></p></div>
      <ol class="listening-questions">${items.join("")}</ol>`,
    controls: `<div class="listening-actions"><span id="listening-progress">0 / ${questions.length} answered</span>
      ${actionButton("listening-check", "Check answers", "check", { primary: true })}
      ${actionButton("listening-retry", "Retry missed questions", "retry", { hidden: true })}</div>
      <details class="listening-transcript" id="listening-transcript" hidden><summary>Transcript</summary>
       <p lang="${html(audioLanguage)}" dir="auto">${html(script)}</p></details>`,
    result: "", data: { script, audioLanguage, questions }, mount: mountListening, style, sharedStyle: false,
    steps: [
      pick >= 0 ? { action: "click", control: `listening-0-${pick}`,
        verify: [{ target: `listening-0-${pick}`, attribute: "aria-pressed", expected: "true" }] } :
        { action: "input", control: "listening-answer-0", value: first.accept[0],
          verify: [{ target: "listening-answer-0", attribute: "value", expected: first.accept[0] }] },
      { action: "click", control: "listening-check", verify: [{ target: "listening-status-0", expected: "Correct" },
        { target: "scene-result", expected: `1 / ${questions.length} correct` }] },
    ],
  };
}

const style = `
.recipe[data-scene-kind=listening-set] { color:var(--ink); gap:.55rem; }
.recipe[data-scene-kind=listening-set] > :is([data-any-figure],[data-any-controls]) { display:grid; grid-template-columns:minmax(0,1fr); padding:0; border:0; background:transparent; }
.recipe[data-scene-kind=listening-set] > [data-any-result] { padding:.48rem .7rem; }
.recipe[data-scene-kind=listening-set] > [data-any-result]:empty { display:none; }
.listening-recording { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:.3rem .8rem;
  border:1px solid #28968870; border-radius:1rem; padding:.75rem .9rem; color:#f2fbf8; background:linear-gradient(115deg,#12424c,#215e65); }
.listening-recording p { margin:0; line-height:1.45; }
.recipe .listening-recording button { display:grid; place-items:center; inline-size:46px; block-size:46px; padding:0; border-radius:50%; color:#103e43; background:#bceee1; border-color:#c4f6ed; }
.listening-recording svg { inline-size:19px; block-size:19px; fill:currentColor; }
.listening-audio-status { grid-column:1/-1; font-size:.83rem; color:#e4fffa; }
.listening-audio-status:empty { display:none; }
.listening-questions { padding:0; margin:.2rem 0 0; list-style:none; }
.listening-questions li { border-block-end:1px solid var(--soft-line); padding:.75rem 0; }
.listening-item { display:grid; grid-template-columns:1.55rem minmax(0,1fr); gap:.45rem; }
.listening-item p { margin:0 0 .45rem; line-height:1.45; }
.listening-number { color:var(--muted); font-size:.81rem; font-variant-numeric:tabular-nums; align-self:start; margin-block-start:.15rem; }
.listening-choices { display:flex; flex-wrap:wrap; gap:.35rem; }
.recipe .listening-choices button { min-block-size:44px; padding:.37rem .65rem; text-align:start; }
.recipe .listening-choices button[aria-pressed=true] { border-color:var(--accent-line); color:var(--on-accent); background:var(--accent); }
.listening-item input { inline-size:min(100%,18rem); min-block-size:44px; padding:.4rem .55rem; font-size:1rem; }
.listening-feedback { font-size:.86rem; padding:.5rem .65rem; margin-block-start:.55rem; border-inline-start:2px solid var(--accent-line); }
.listening-feedback blockquote { margin:.3rem 0; color:var(--ink); }
.listening-feedback p { color:var(--muted); margin:0; }
.listening-actions { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.4rem; color:var(--muted); font-size:.83rem; }
.recipe .listening-actions button { display:inline-flex; align-items:center; gap:.4rem; min-block-size:44px; padding:.35rem .7rem; }
.listening-actions svg { flex:none; inline-size:16px; block-size:16px; }
.listening-transcript summary { min-block-size:44px; align-content:center; cursor:pointer; }
.listening-transcript p { margin:0 0 .45rem; }
`;
