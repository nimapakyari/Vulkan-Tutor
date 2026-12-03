import { html } from "./recipeVisuals.mjs";

function mountQuiz({ questions, labels, lang }) {
  const get = (id) => document.getElementById("quiz-" + id);
  const form = get("form");
  const answers = [...get("choices").querySelectorAll("button")];
  const field = get("answer");
  const prompt = get("question");
  const feedback = get("feedback");
  const next = get("next");
  const check = get("check");
  const bar = get("progress");
  const wrap = get("stage");
  const numerals = new Intl.NumberFormat(lang);
  const saved = window.any.initialState;
  const accepted = (question) => question.type === "choice" ? [question.options[question.answer]] : question.accepted;
  const normalize = (text) => text.normalize("NFKC").replace(/’/g, "'");
  const initial = () => questions.map(() => ({ answer: "", correct: null }));
  let entries = questions.map((question, position) => {
    const value = saved?.entries?.[position];
    const answer = typeof value?.answer === "string" ? value.answer.slice(0, 120) : "";
    return { answer: question.type === "choice" && !question.options.includes(answer) ? "" : answer,
      correct: answer && typeof value?.correct === "boolean" ? value.correct : null };
  });
  let index = Number.isInteger(saved?.index) && saved.index >= 0 && saved.index <= questions.length ? saved.index : 0;

  function save() { window.any.saveState({ index, entries }); }
  function options() {
    const { answer, correct } = entries[index];
    answers.forEach((button, position) => {
      const value = questions[index].options?.[position];
      button.setAttribute("aria-pressed", String(value === answer));
      button.setAttribute("aria-disabled", String(correct !== null));
      button.toggleAttribute("data-key", correct !== null && questions[index].answer === position);
    });
    field.readOnly = correct !== null;
    check.disabled = correct !== null;
  }
  function showFeedback(question, entry) {
    feedback.dataset.result = entry.correct ? "correct" : "review";
    get("outcome").textContent = entry.correct ? labels.correct : labels.review;
    get("key").textContent = entry.correct ? "" : accepted(question)[0];
    get("reason").textContent = question.reason;
    feedback.hidden = false;
    next.hidden = false;
  }
  function render() {
    const done = index === questions.length;
    wrap.hidden = done;
    get("summary").hidden = !done;
    feedback.hidden = true;
    next.hidden = true;
    check.hidden = done;
    bar.style.setProperty("--quiz-progress", (done ? 100 : ((index + 1) / questions.length) * 100) + "%");
    get("position").textContent = done ? labels.complete : labels.position.replace("{n}", numerals.format(index + 1)).replace("{total}", numerals.format(questions.length));
    if (done) {
      const correct = entries.filter((entry) => entry.correct).length;
      get("score").textContent = numerals.format(correct) + " / " + numerals.format(questions.length);
      const list = get("missed");
      list.replaceChildren();
      entries.forEach((entry, position) => {
        if (entry.correct) return;
        const item = document.createElement("li");
        item.textContent = questions[position].reason;
        list.append(item);
      });
      get("missed-block").hidden = !list.childElementCount;
      return;
    }
    const question = questions[index];
    const entry = entries[index];
    prompt.textContent = question.prompt;
    get("choices").hidden = question.type !== "choice";
    get("fill").hidden = question.type !== "fill";
    if (question.type === "choice") answers.forEach((button, i) => { button.querySelector("bdi").textContent = question.options[i]; });
    field.value = entry.answer;
    next.textContent = index === questions.length - 1 ? labels.finish : labels.next;
    options();
    if (entry.correct !== null) showFeedback(question, entry);
  }
  answers.forEach((button, position) => button.addEventListener("click", () => {
    if (entries[index].correct !== null) return;
    entries[index].answer = questions[index].options[position];
    options();
    save();
  }));
  field.addEventListener("input", () => { entries[index].answer = field.value; save(); });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const entry = entries[index];
    if (!entry || entry.correct !== null) return;
    if (!entry.answer.trim()) {
      feedback.hidden = false;
      feedback.dataset.result = "empty";
      get("outcome").textContent = labels.empty;
      get("key").textContent = "";
      get("reason").textContent = "";
      return;
    }
    const question = questions[index];
    const expected = accepted(question).map(normalize);
    const numeric = expected.every((value) => /^[+-]?\d+(?:\.\d+)?$/.test(value));
    const result = window.any.check({ question: question.prompt, answer: normalize(entry.answer), expected, mode: numeric ? "exact" : "words" });
    entry.correct = result.correct;
    options();
    showFeedback(question, entry);
    next.focus({ preventScroll: true });
    save();
  });
  next.addEventListener("click", () => {
    index += 1;
    render();
    (index === questions.length ? get("score") : prompt).focus({ preventScroll: true });
    save();
  });
  get("restart").addEventListener("click", () => {
    entries = initial();
    index = 0;
    render();
    prompt.focus({ preventScroll: true });
    save();
  });
  render();
}

const style = `
  .recipe[data-scene-kind=course-quiz] { --quiz-mint:#a9e6d6; color:#e7eff4; gap:.68rem; }
  .quiz-run { display:grid; gap:.8rem; }
  .quiz-run p { margin:0; }
  .quiz-run #quiz-position { color:#c6d8e1; font-size:.81rem; font-weight:740; letter-spacing:.01em; }
  .quiz-run #quiz-progress { background:#34414d; height:7px; border-radius:6px; overflow:hidden; }
  .quiz-run #quiz-progress::before { content:""; display:block; width:var(--quiz-progress); height:100%; border-radius:6px; background:#a9e6d6; }
  .quiz-run #quiz-question { font-weight:760; font-size:clamp(1rem,4.5vw,1.26rem); white-space:pre-line; margin-block:.22rem .7rem; line-height:1.46; }
  .quiz-run .quiz-choice-bank { display:grid; grid-template-columns:1fr; gap:.48rem; }
  .quiz-run button,.quiz-run input { min-block-size:44px; border:1px solid var(--disabled-ink); border-radius:10px; color:var(--rail); background:var(--ink); }
  .quiz-run button { font-weight:710; padding:.43rem .68rem; box-shadow:0 3px 0 var(--ink); }
  .quiz-run .quiz-choice-bank button { display:flex; gap:.64rem; align-items:center; width:100%; text-align:start; }
  .quiz-run .quiz-choice-bank span { flex:none; min-inline-size:1.65rem; text-align:center; border-radius:5px; padding:.15rem; color:#cbd9e2; background:#1e2b34; font-size:.75rem; }
  .quiz-run .quiz-choice-bank button[aria-pressed=true],.quiz-run .quiz-choice-bank button[data-key] { border-color:var(--brand-ice); background:var(--body-ink); color:var(--success-fill); }
  .quiz-run .quiz-choice-bank button[aria-pressed=true] span,.quiz-run .quiz-choice-bank button[data-key] span { color:var(--ink); background:var(--brand-ice); }
  .quiz-run .quiz-choice-bank button[aria-pressed=true][aria-disabled=true]:not([data-key]) { border-color:var(--notice-line); background:var(--body-ink); color:var(--notice-fill); }
  .quiz-run .quiz-choice-bank button[aria-pressed=true][aria-disabled=true]:not([data-key]) span { color:var(--ink); background:var(--activity-line); }
  .quiz-run button[aria-disabled=false]:hover,.quiz-run button:not([aria-disabled]):hover { border-color:var(--brand-ice); }
  .quiz-run #quiz-answer { width:100%; padding:.5rem .68rem; text-align:start; }
  .quiz-run #quiz-feedback { display:grid; gap:.34rem; border-inline-start:2px solid var(--notice-line); color:var(--rail); padding:.5rem .68rem; font-size:.9rem; }
  .quiz-run #quiz-feedback[data-result=correct] { border-color:var(--brand-ice); }
  .quiz-run #quiz-outcome { color:#ffdbaf; font-weight:780; }
  .quiz-run #quiz-feedback[data-result=correct] #quiz-outcome { color:var(--brand-ice); }
  .quiz-run #quiz-key:empty,.quiz-run #quiz-reason:empty { display:none; }
  .quiz-run .quiz-run-actions { display:flex; gap:.5rem; flex-wrap:wrap; justify-content:end; min-block-size:45px; }
  .quiz-run button.quiz-primary { background:var(--brand-ice); color:var(--ink); border-color:var(--brand-ice); }
  .quiz-run button:disabled { display:none; }
  .quiz-run #quiz-score { display:block; width:fit-content; font-size:2.1rem; color:#b7e7d9; font-weight:780; margin-bottom:.5rem; }
  .quiz-run #quiz-missed { padding-inline-start:1.2rem; }
  @media (min-width:540px) { .quiz-run .quiz-choice-bank { grid-template-columns:repeat(2,minmax(0,1fr)); } }
  @media (prefers-reduced-motion:no-preference) { .quiz-run #quiz-progress::before { transition:width 240ms ease-out; } }
`;

export function compileCourseQuiz({ questions, lang }) {
  const labels = {
    title: "Course quiz", position: "Question {n} of {total}", check: "Check answer", next: "Next question", finish: "See results", complete: "Quiz complete",
    correct: "That’s right", review: "Review the answer", empty: "Enter an answer first.", choices: "Answer options", fill: "Your short answer", missed: "Worth another look", restart: "Try again",
  };
  const first = questions[0];
  const verify = (target, expected, attribute) => ({ target: "quiz-" + target, expected, attribute });
  const choose = first.type === "choice" ? { action: "click", control: "quiz-choice-" + first.answer,
    verify: [verify("choice-" + first.answer, "true", "aria-pressed")] } :
    { action: "input", control: "quiz-answer", value: first.accepted[0], verify: [verify("answer", first.accepted[0], "value")] };
  const steps = [choose, { action: "click", control: "quiz-check", verify: [verify("feedback", "correct", "data-result")] },
    { action: "click", control: "quiz-next", verify: [questions.length > 1 ? verify("question", questions[1].prompt) : verify("position", labels.complete)] }];
  const options = Array.from({ length: 4 }, (_, index) => `<button type="button" id="quiz-choice-${index}" aria-pressed="false"><span aria-hidden="true">${"ABCD"[index]}</span><bdi></bdi></button>`).join("");
  const data = JSON.stringify({ questions, labels, lang }).replaceAll("<", "\\u003c");
  return { title: labels.title, skill: labels.title, recipe: { kind: "quiz", version: 1 }, interaction: { steps },
    html: `<main class="recipe" data-any-scene data-scene-kind="course-quiz" lang="${lang}" dir="ltr"><style>${style}</style>
<form class="quiz-run" id="quiz-form"><p id="quiz-position" aria-live="polite"></p><div id="quiz-progress" aria-hidden="true"></div>
<div id="quiz-stage"><p id="quiz-question" tabindex="-1" dir="auto">${html(first.prompt)}</p><div class="quiz-choice-bank" id="quiz-choices" role="group" aria-label="${labels.choices}" hidden>${options}</div>
<div id="quiz-fill" hidden><input id="quiz-answer" type="text" aria-labelledby="quiz-question" dir="auto" maxlength="120" placeholder="${labels.fill}" autocomplete="off"></div></div>
<output id="quiz-feedback" aria-live="polite" hidden><span id="quiz-outcome"></span><strong id="quiz-key" dir="auto"></strong><p id="quiz-reason"></p></output>
<div id="quiz-summary" hidden><strong id="quiz-score" tabindex="-1" dir="ltr"></strong><div id="quiz-missed-block"><p>${labels.missed}</p><ul id="quiz-missed"></ul></div>
<button id="quiz-restart" type="button">${labels.restart}</button></div>
<div class="quiz-run-actions"><button type="submit" id="quiz-check" class="quiz-primary">${labels.check}</button><button type="button" id="quiz-next" class="quiz-primary" hidden>${labels.next}</button></div>
</form><script>(${mountQuiz.toString()})(${data});</script></main>`,
  };
}
