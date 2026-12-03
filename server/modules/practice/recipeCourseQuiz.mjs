import { courseQuizSetSchema } from "../../../shared/contracts/courseQuiz.ts";
import { html } from "./recipeVisuals.mjs";
import { resolveQuizCalculations } from "./quizCalculations.mjs";

const draftLimit = 480;

function mountQuiz({ questions, labels, lang, draftLimit }) {
  const get = (id) => document.getElementById("quiz-" + id);
  const form = get("form");
  const answers = [...get("choices").querySelectorAll("button")];
  const field = get("answer");
  const draft = get("draft");
  const ask = get("ask");
  const coachFeedback = get("coach-feedback");
  const pairList = get("pairs");
  const sequence = get("sequence");
  const prompt = get("question");
  const feedback = get("feedback");
  const next = get("next");
  const check = get("check");
  const bar = get("progress");
  const wrap = get("stage");
  const numerals = new Intl.NumberFormat(lang);
  const saved = window.any.initialState;
  const gradable = questions.filter(({ type }) => type !== "explain").length;
  const accepted = (question) => {
    if (question.type === "choice") return question.options[question.answer];
    if (question.type === "fill") return question.accepted[0];
    if (question.type === "numeric") {
      const value = question.decimals === undefined ? String(question.answer) : question.answer.toFixed(question.decimals);
      return value + (question.unit ? " " + question.unit : "");
    }
    if (question.type === "match") return question.pairs.map(([left, right]) => left + " → " + right).join(" · ");
    const key = question.type === "order" ? question.answer : question.answers;
    return key.map(position => question.options[position]).join(question.type === "order" ? " → " : " · ");
  };
  const normalize = (text) => text.normalize("NFKC").replace(/’/g, "'");
  const initial = () => questions.map(() => ({ answer: "", picks: [], pairs: [], correct: null, reviewed: false }));
  let entries = questions.map((question, position) => {
    const value = saved?.entries?.[position];
    const answer = typeof value?.answer === "string" ? value.answer.slice(0, question.type === "explain" ? draftLimit : 120) : "";
    const count = question.options?.length ?? 0;
    const picks = Array.isArray(value?.picks) ? [...new Set(value.picks.filter(index => Number.isInteger(index) && index >= 0 && index < count))] : [];
    const pairs = (question.pairs ?? []).map((_, index) => {
      const match = value?.pairs?.[index];
      return Number.isInteger(match) && match >= 0 && match < question.pairs.length ? match : null;
    });
    return { answer: question.type === "choice" && !question.options.includes(answer) ? "" : answer,
      picks, pairs, correct: question.type !== "explain" && typeof value?.correct === "boolean" ? value.correct : null,
      reviewed: question.type === "explain" && value?.reviewed === true && Boolean(answer.trim()) };
  });
  let index = Number.isInteger(saved?.index) && saved.index >= 0 && saved.index <= questions.length ? saved.index : 0;
  let reviewInFlight = false;

  function save() { window.any.saveState({ index, entries }); }
  function syncAnswers() {
    const question = questions[index];
    const { answer, picks, correct, reviewed } = entries[index];
    answers.forEach((button, position) => {
      const value = question.options?.[position];
      button.hidden = value === undefined;
      if (value === undefined) return;
      button.querySelector("bdi").textContent = value;
      button.setAttribute("aria-pressed", String(question.type === "choice" ? value === answer : picks.includes(position)));
      button.setAttribute("aria-disabled", String(correct !== null));
      button.toggleAttribute("data-key", correct !== null && (question.answer === position || question.answers?.includes(position)));
    });
    sequence.hidden = question.type !== "order";
    if (question.type === "order") sequence.textContent = picks.length ?
      picks.map(position => question.options[position]).join(" → ") : "Choose the first step.";
    field.readOnly = correct !== null;
    check.disabled = correct !== null || reviewed;
  }

  function renderPairs(question, entry) {
    pairList.hidden = question.type !== "match";
    pairList.replaceChildren();
    if (pairList.hidden) return;
    const right = question.pairs.map(([, label], id) => ({ label, id }));
    // The dropdown order always differs from the authored pair order.
    right.push(right.shift());
    question.pairs.forEach(([left], position) => {
      const row = document.createElement("label");
      const name = document.createElement("bdi");
      name.textContent = left;
      const select = document.createElement("select");
      select.id = "quiz-pair-" + position;
      select.append(new Option("Choose a match", ""), ...right.map(({ id, label }) => new Option(label, String(id))));
      select.value = entry.pairs[position] == null ? "" : String(entry.pairs[position]);
      select.disabled = entry.correct !== null;
      select.addEventListener("change", () => { entry.pairs[position] = select.value === "" ? null : Number(select.value); save(); });
      row.append(name, select);
      pairList.append(row);
    });
  }
  function showFeedback(question, entry) {
    const explanation = question.type === "explain";
    feedback.dataset.result = explanation ? "reviewed" : entry.correct ? "correct" : "review";
    get("outcome").textContent = explanation ? "Compare your reasoning" : entry.correct ? labels.correct : labels.review;
    get("key").textContent = explanation ? question.criteria : entry.correct ? "" : accepted(question);
    get("reason").textContent = question.reason;
    feedback.hidden = false;
    next.hidden = false;
    ask.hidden = !explanation;
  }
  function render() {
    const done = index === questions.length;
    wrap.hidden = done;
    get("summary").hidden = !done;
    feedback.hidden = true;
    next.hidden = true;
    ask.hidden = true;
    ask.disabled = reviewInFlight;
    coachFeedback.textContent = "";
    check.hidden = done;
    bar.style.setProperty("--quiz-progress", (done ? 100 : ((index + 1) / questions.length) * 100) + "%");
    get("position").textContent = done ? labels.complete : labels.position.replace("{n}", numerals.format(index + 1)).replace("{total}", numerals.format(questions.length));
    if (done) {
      const correct = entries.filter((entry) => entry.correct).length;
      const reviewed = entries.filter((entry) => entry.reviewed).length;
      const responseSummary = numerals.format(reviewed) + (reviewed === 1 ? " response reviewed" : " responses reviewed");
      get("score").textContent = gradable ? numerals.format(correct) + " / " + numerals.format(gradable) : responseSummary;
      get("reviewed").textContent = gradable && reviewed ? responseSummary : "";
      const list = get("missed");
      list.replaceChildren();
      entries.forEach((entry, position) => {
        if (entry.correct !== false) return;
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
    get("instruction").textContent = ({
      multiple: "Select every answer that applies.",
      order: "Choose the steps in order. Select a step again to remove it.",
      match: "Choose one match for each item.",
    })[question.type] ?? "";
    get("choices").hidden = !question.options;
    const numeric = question.type === "numeric";
    const short = question.type === "fill" || numeric;
    const explain = question.type === "explain";
    get("fill").hidden = !short;
    get("explain").hidden = !explain;
    field.removeAttribute("aria-labelledby");
    draft.removeAttribute("aria-labelledby");
    if (short) field.setAttribute("aria-labelledby", prompt.id);
    if (explain) draft.setAttribute("aria-labelledby", prompt.id);
    const unit = numeric && question.unit ? question.unit : "";
    get("unit").textContent = unit;
    field.inputMode = numeric ? "decimal" : "text";
    field.placeholder = numeric ? "Enter a number" : labels.fill;
    field.removeAttribute("aria-invalid");
    field.value = entry.answer;
    draft.value = entry.answer;
    check.textContent = question.type === "explain" ? "Review response" : labels.check;
    next.textContent = index === questions.length - 1 ? labels.finish : labels.next;
    syncAnswers();
    renderPairs(question, entry);
    if (entry.correct !== null || entry.reviewed) showFeedback(question, entry);
  }
  answers.forEach((button, position) => button.addEventListener("click", () => {
    const entry = entries[index];
    const question = questions[index];
    if (!entry || entry.correct !== null || !question.options?.[position]) return;
    if (question.type === "choice") entry.answer = question.options[position];
    else entry.picks = entry.picks.includes(position) ? entry.picks.filter(value => value !== position) : [...entry.picks, position];
    syncAnswers();
    save();
  }));
  field.addEventListener("input", () => {
    entries[index].answer = field.value;
    field.removeAttribute("aria-invalid");
    save();
  });
  draft.addEventListener("input", () => {
    entries[index].answer = draft.value;
    draft.removeAttribute("aria-invalid");
    coachFeedback.textContent = "";
    save();
  });
  ask.addEventListener("click", async () => {
    const question = questions[index];
    const entry = entries[index];
    const answer = entry.answer.trim();
    if (question.type !== "explain" || !entry.reviewed || !answer || reviewInFlight) return;
    reviewInFlight = true;
    ask.disabled = true;
    coachFeedback.textContent = "Reading your response…";
    const isCurrent = () => entries[index] === entry && entry.answer.trim() === answer;
    try {
      const result = await window.any.coach({ prompt: question.prompt, answer, rubric: question.criteria });
      if (isCurrent()) coachFeedback.textContent = [result.feedback, result.hint].filter(Boolean).join(" ");
    } catch (error) {
      if (isCurrent()) coachFeedback.textContent = error.message || "Feedback was unavailable. Try again.";
    } finally {
      reviewInFlight = false;
      ask.disabled = false;
    }
  });
  function invalid(message, control) {
    feedback.hidden = false;
    feedback.dataset.result = "empty";
    get("outcome").textContent = message;
    get("key").textContent = "";
    get("reason").textContent = "";
    if (control) {
      control.setAttribute("aria-invalid", "true");
      control.focus({ preventScroll: true });
    }
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const entry = entries[index];
    if (!entry || entry.correct !== null || entry.reviewed) return;
    const question = questions[index];
    const missing = question.type === "order" ? entry.picks.length !== question.options.length :
      question.type === "multiple" ? !entry.picks.length :
      question.type === "match" ? entry.pairs.filter(value => value != null).length !== question.pairs.length : !entry.answer.trim();
    if (missing) {
      invalid(labels.empty[question.type], question.type === "explain" ? draft :
        question.type === "fill" || question.type === "numeric" ? field : null);
      return;
    }
    if (question.type === "explain") {
      entry.reviewed = true;
      draft.removeAttribute("aria-invalid");
    } else if (question.type === "numeric") {
      const text = normalize(entry.answer.trim()).replace(/^−/, "-");
      const format = /^[+-]?(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
      const value = format.test(text) ? Number(text.replaceAll(",", "")) : NaN;
      if (!Number.isFinite(value)) {
        invalid("Enter a number, such as 12.5.", field);
        return;
      }
      const tolerance = question.tolerance ?? 0;
      const epsilon = Number.EPSILON * Math.max(Math.abs(value), Math.abs(question.answer));
      const exactInteger = Number.isInteger(value) && Number.isInteger(question.answer);
      const roundoff = tolerance ? Math.min(tolerance * 1e-8, epsilon) :
        question.decimals === undefined && !exactInteger ? epsilon * 4 : 0;
      const difference = Math.abs(value - question.answer);
      entry.correct = difference <= tolerance || difference - tolerance <= roundoff;
      window.any.answer({ question: question.prompt, answer: entry.answer.trim() + (question.unit ? " " + question.unit : ""),
        expected: accepted(question), correct: entry.correct });
    } else if (question.type === "fill" || question.type === "choice") {
      const expected = (question.accepted ?? [accepted(question)]).map(normalize);
      const numeric = expected.every((value) => /^[+-]?\d+(?:\.\d+)?$/.test(value));
      entry.correct = window.any.check({ question: question.prompt, answer: normalize(entry.answer), expected, mode: numeric ? "exact" : "words" }).correct;
    } else {
      const correct = question.type === "order" ? question.answer.every((value, i) => entry.picks[i] === value) :
        question.type === "multiple" ? question.answers.length === entry.picks.length && question.answers.every(value => entry.picks.includes(value)) :
        entry.pairs.every((value, i) => value === i);
      const answer = question.type === "match" ? entry.pairs.map((value, i) => question.pairs[i][0] + " → " + question.pairs[value][1]).join(" · ") :
        entry.picks.map(value => question.options[value]).join(question.type === "order" ? " → " : " · ");
      entry.correct = correct;
      window.any.answer({ question: question.prompt, answer: answer.slice(0, 500), expected: accepted(question).slice(0, 500), correct });
    }
    syncAnswers();
    pairList.querySelectorAll("select").forEach(select => { select.disabled = true; });
    showFeedback(question, entry);
    (question.type === "explain" ? feedback : next).focus({ preventScroll: true });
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
  .recipe[data-scene-kind=course-quiz] { color:var(--ink); }
  .quiz-run { display:grid; gap:var(--space-3); min-inline-size:0; }
  .quiz-run p { margin:0; }
  .quiz-run :is(#quiz-position,#quiz-instruction) { color:var(--muted); font-size:.83rem; }
  .quiz-run #quiz-progress { background:var(--disabled-fill); block-size:5px; border-radius:var(--radius-pill); overflow:hidden; }
  .quiz-run #quiz-progress::before { content:""; display:block; inline-size:var(--quiz-progress); block-size:100%; background:var(--primary); }
  .quiz-run #quiz-stage { display:grid; gap:var(--space-2); min-inline-size:0; }
  .quiz-run #quiz-question { font-weight:750; font-size:clamp(1rem,4vw,1.15rem); white-space:pre-line; line-height:1.46; }
  .quiz-run .quiz-choice-bank, .quiz-run #quiz-pairs { display:grid; grid-template-columns:minmax(0,1fr); gap:var(--space-2); }
  .quiz-run #quiz-pairs label { display:grid; gap:var(--space-1); min-inline-size:0; }
  .quiz-run #quiz-pairs select { inline-size:100%; }
  .quiz-run :is(button,input,select,textarea) {
    min-block-size:var(--control-size); min-inline-size:0; max-inline-size:100%;
    padding:var(--space-2) var(--space-3); border:1px solid var(--soft-line); border-radius:var(--radius-control);
    color:var(--ink); background:var(--paper);
  }
  .quiz-run button { font-weight:710; }
  .quiz-run .quiz-choice-bank button { display:flex; gap:var(--space-2); align-items:center; text-align:start; overflow-wrap:anywhere; }
  .quiz-run .quiz-choice-bank span {
    flex:none; min-inline-size:1.65rem; text-align:center; border-radius:var(--radius-small); padding:var(--space-1);
    color:var(--muted); background:var(--disabled-fill); font-size:.75rem;
  }
  .quiz-run .quiz-choice-bank button[aria-pressed=true] { border-color:var(--accent-line); background:var(--accent); color:var(--on-accent); }
  .quiz-run .quiz-choice-bank button[data-key] { border-color:var(--success-line); background:var(--success-fill); color:var(--success-ink); }
  .quiz-run .quiz-choice-bank button[aria-pressed=true][aria-disabled=true]:not([data-key]) { border-color:var(--notice-line); }
  .quiz-run button:not(:disabled):not([aria-disabled=true]):hover { border-color:var(--focus); }
  .quiz-run #quiz-fill { display:flex; align-items:center; gap:var(--space-2); }
  .quiz-run #quiz-answer { inline-size:min(100%,27ch); }
  .quiz-run #quiz-unit { color:var(--muted); font-size:.875rem; overflow-wrap:anywhere; }
  .quiz-run #quiz-draft { display:block; inline-size:min(100%,56ch); min-block-size:6rem; resize:vertical; }
  .quiz-run :is(#quiz-unit,#quiz-reviewed):empty { display:none; }
  .quiz-run #quiz-coach-feedback { color:var(--ink); font-size:.9rem; }
  .quiz-run #quiz-sequence { padding:var(--space-2) var(--space-3); color:var(--on-accent); background:var(--accent); border-radius:var(--radius-control); }
  .quiz-run #quiz-feedback { display:grid; gap:var(--space-1); background:var(--notice-fill); color:var(--notice-ink);
    border-radius:var(--radius-control); padding:var(--space-3); font-size:.9rem; }
  .quiz-run #quiz-feedback[data-result=correct] { background:var(--success-fill); color:var(--success-ink); }
  .quiz-run #quiz-feedback[data-result=reviewed] { background:var(--disabled-fill); color:var(--ink); }
  .quiz-run #quiz-outcome { font-weight:760; }
  .quiz-run :is(#quiz-key,#quiz-reason,#quiz-instruction):empty { display:none; }
  .quiz-run .quiz-run-actions { display:flex; gap:var(--space-3); flex-wrap:wrap; min-block-size:var(--control-size); }
  .quiz-run button.quiz-primary { background:var(--accent); color:var(--on-accent); border-color:var(--accent-line); }
  .quiz-run button.quiz-primary:disabled { display:none; }
  .quiz-run #quiz-score { display:block; width:fit-content; font-size:2rem; color:var(--success-ink); font-weight:780; margin-block-end:var(--space-2); }
  .quiz-run #quiz-missed { padding-inline-start:var(--space-5); }
  @media (min-width:540px) {
    .quiz-run .quiz-choice-bank { grid-template-columns:repeat(2,minmax(0,1fr)); }
    .quiz-run #quiz-pairs label { grid-template-columns:minmax(0,1fr) minmax(0,1fr); align-items:center; }
  }
`;

export function compileCourseQuiz({ questions: authored, lang }) {
  const questions = resolveQuizCalculations(authored);
  const labels = {
    title: "Course quiz", position: "Question {n} of {total}", check: "Check answer", next: "Next question", finish: "See results", complete: "Quiz complete",
    correct: "That’s right", review: "Review the answer", choices: "Answer options", fill: "Your short answer", missed: "Worth another look", restart: "Try again",
    empty: { fill: "Enter an answer first.", choice: "Choose an answer.", multiple: "Choose at least one answer.",
      order: "Place every step in the sequence.", match: "Match every item first.", numeric: "Enter a number.",
      explain: "Write your reasoning first." },
  };
  const first = questions[0];
  const verify = (target, expected, attribute) => ({ target: "quiz-" + target, expected, attribute });
  const input = first.type === "explain" ? ["draft", first.reason] : first.type === "numeric" ? ["answer", String(first.answer)] :
    first.type === "fill" ? ["answer", first.accepted[0]] : null;
  const choose = input ?
    [{ action: "input", control: "quiz-" + input[0], value: input[1], verify: [verify(input[0], input[1], "value")] }] :
    first.type === "match" ? first.pairs.map((_, index) =>
      ({ action: "select", control: "quiz-pair-" + index, value: String(index), verify: [verify("pair-" + index, String(index), "value")] })) :
    (first.type === "choice" ? [first.answer] : first.type === "order" ? first.answer : first.answers).map(index =>
      ({ action: "click", control: "quiz-choice-" + index, verify: [verify("choice-" + index, "true", "aria-pressed")] }));
  const result = first.type === "explain" ? "reviewed" : "correct";
  const steps = [...choose, { action: "click", control: "quiz-check", verify: [verify("feedback", result, "data-result")] },
    { action: "click", control: "quiz-next", verify: [questions.length > 1 ? verify("question", questions[1].prompt) : verify("position", labels.complete)] }];
  const options = Array.from({ length: 5 }, (_, index) => `<button type="button" id="quiz-choice-${index}" aria-pressed="false"><span aria-hidden="true">${"ABCDE"[index]}</span><bdi></bdi></button>`).join("");
  const data = JSON.stringify({ questions, labels, lang, draftLimit }).replaceAll("<", "\\u003c");
  return { title: labels.title, skill: labels.title, recipe: { kind: "quiz", version: 1 }, interaction: { steps },
    html: `<main class="recipe" data-any-scene data-scene-kind="course-quiz" data-vulkan-quiz="3" lang="${lang}" dir="ltr"><style>${style}</style>
<form class="quiz-run" id="quiz-form"><p id="quiz-position" aria-live="polite"></p><div id="quiz-progress" aria-hidden="true"></div>
<div id="quiz-stage"><p id="quiz-question" tabindex="-1" dir="auto">${html(first.prompt)}</p><p id="quiz-instruction"></p>
<div class="quiz-choice-bank" id="quiz-choices" role="group" aria-label="${labels.choices}" hidden>${options}</div>
<p id="quiz-sequence" role="status" hidden></p><div id="quiz-pairs" hidden role="group" aria-label="Match pairs"></div>
<div id="quiz-fill" hidden><input id="quiz-answer" type="text" aria-describedby="quiz-unit"
  dir="auto" maxlength="120" placeholder="${labels.fill}" autocomplete="off"><span id="quiz-unit"></span></div>
<div id="quiz-explain" hidden><textarea id="quiz-draft" dir="auto" rows="3" maxlength="${draftLimit}" placeholder="Explain how you reached your answer."></textarea></div></div>
<output id="quiz-feedback" tabindex="-1" aria-live="polite" hidden><span id="quiz-outcome"></span><strong id="quiz-key" dir="auto"></strong><p id="quiz-reason"></p><p id="quiz-coach-feedback"></p></output>
<div id="quiz-summary" hidden><strong id="quiz-score" tabindex="-1" dir="ltr"></strong><p id="quiz-reviewed"></p><div id="quiz-missed-block"><p>${labels.missed}</p><ul id="quiz-missed"></ul></div>
<button id="quiz-restart" type="button">${labels.restart}</button></div>
<div class="quiz-run-actions"><button type="submit" id="quiz-check" class="quiz-primary">${labels.check}</button><button type="button" id="quiz-next" class="quiz-primary" hidden>${labels.next}</button><button type="button" id="quiz-ask" hidden>Ask Vulcan for feedback</button></div>
</form><script>(${mountQuiz.toString()})(${data});</script></main>`,
  };
}

export function refreshCourseQuiz(activity) {
  const source = activity?.html;
  if (typeof source !== "string" || !source.includes('data-scene-kind="course-quiz"') || source.includes('data-vulkan-quiz="3"')) return activity;
  const payload = /\n\}\)\((\{[^\n]*\})\);<\/script>\s*<\/main>\s*$/.exec(source)?.[1];
  if (!payload) return activity;
  try {
    const parsed = courseQuizSetSchema.safeParse(JSON.parse(payload));
    return parsed.success ? { ...activity, ...compileCourseQuiz(parsed.data) } : activity;
  } catch { return activity; }
}
