import { courseQuizSetSchema, fullReadingPractice, withinReadingLimit } from "../../../shared/contracts/courseQuiz.ts";
import { profileStudyLanguage, studyLanguageName } from "../../../shared/subjectModules/studyLanguage.ts";
import { chartVisual, html, recipeDirection } from "./recipeVisuals.mjs";
import { resolveQuizCalculations } from "./quizCalculations.mjs";

const draftLimit = 480;
const extendedDraftLimit = 5000;

function mountQuiz({ questions, labels, lang, draftLimit, extendedDraftLimit, session, fullSeconds }, fitsReadingLimit) {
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
  const back = get("back");
  const skip = get("skip");
  const wrap = get("stage");
  const numerals = new Intl.NumberFormat(lang);
  const saved = window.any.initialState;
  const start = get("start");
  const timer = get("timer");
  const notice = get("timer-notice");
  const stage = get("body");
  let stepAnimation;
  const passages = [...get("passages").querySelectorAll("[data-passage]")];
  const taskChart = get("task-chart");
  const draftingLimit = question => question.response ? extendedDraftLimit : draftLimit;
  const openResponse = question => question.response?.kind;
  const isTimed = session?.mode === "timed";
  const editableReading = isTimed && session.skill === "reading";
  const fullWriting = isTimed && session.fullWriting === true;
  const deferredResults = isTimed && (session.skill === "reading" || session.skill === "mixed");
  const clocks = Array.isArray(saved?.clocks) ? saved.clocks.slice(0, questions.length + 1).map(time =>
    Number.isSafeInteger(time) && time > 0 && time <= Date.now() ? time : null) : [];
  let locked = false;
  let timeEnded = false;
  const evidenceParagraphs = passages.flatMap(passage => [...passage.querySelectorAll("[data-passage-paragraph]")]);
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
  const initial = () => questions.map(() => ({ answer: "", picks: [], pairs: [], correct: null, reviewed: false, recorded: false }));
  let entries = questions.map((question, position) => {
    const value = saved?.entries?.[position];
    const answer = typeof value?.answer === "string" ? value.answer.slice(0, question.type === "explain" ? draftingLimit(question) : 120) : "";
    const count = question.options?.length ?? 0;
    const picks = Array.isArray(value?.picks) ? [...new Set(value.picks.filter(index => Number.isInteger(index) && index >= 0 && index < count))] : [];
    const pairs = (question.pairs ?? []).map((_, index) => {
      const match = value?.pairs?.[index];
      return Number.isInteger(match) && match >= 0 && match < question.pairs.length ? match : null;
    });
    const finished = saved?.index === questions.length;
    return { answer: question.type === "choice" && !question.options.includes(answer) ? "" : answer,
      picks, pairs, correct: (!editableReading || finished) && question.type !== "explain" && typeof value?.correct === "boolean" ? value.correct : null,
      recorded: value?.recorded === true || (editableReading && typeof value?.correct === "boolean"),
      reviewed: question.type === "explain" && value?.reviewed === true && Boolean(answer.trim()) };
  });
  let index = Number.isInteger(saved?.index) && saved.index >= 0 && saved.index <= questions.length ? saved.index : 0;
  let reviewInFlight = false;

  function save() {
    const summary = index === questions.length ? { correct: entries.filter(entry => entry.correct).length, total: gradable,
      attempted: entries.filter(entry => entry.correct !== null || entry.reviewed).length } : undefined;
    const savedEntries = entries.map((entry, position) => !fullWriting && position < index && questions[position].response ?
      { ...entry, answer: entry.answer.slice(0, 320) } : entry);
    window.any.saveState({ index, entries: savedEntries, clocks, summary });
  }
  function timing(question) {
    if (!isTimed || !question) return;
    if (fullWriting) return { slot: 0, seconds: 3600, label: "Time left" };
    if (deferredResults) return { slot: 0,
      seconds: session.fullReading ? fullSeconds : questions.length * (session.skill === "reading" ? 90 : 60), label: "Time left" };
    const kind = openResponse(question);
    if (kind === "typed-speaking") return question.response.part === 2 ?
      { slot: index + 1, seconds: 60, label: "Preparation", prep: true } : undefined;
    return { slot: index + 1, seconds: (kind === "task1" ? 20 : kind === "task2" ? 40 : 5) * 60, label: "Time left" };
  }
  function updateClock() {
    const rule = timing(questions[index]);
    const priorLock = locked;
    const priorEnd = timeEnded;
    const finished = entries[index]?.correct !== null || entries[index]?.reviewed;
    const elapsed = rule && clocks[rule.slot] ? Math.floor((Date.now() - clocks[rule.slot]) / 1000) : 0;
    const remaining = rule ? Math.max(0, rule.seconds - elapsed) : 0;
    timeEnded = Boolean(rule && clocks[rule.slot] && remaining === 0 && !rule.prep && (deferredResults || fullWriting || !finished));
    locked = Boolean(rule && !finished && (timeEnded || (!rule.prep && !clocks[rule.slot])));
    timer.hidden = !rule || (finished && !deferredResults && !fullWriting) || !clocks[rule.slot];
    start.hidden = !rule || Boolean(clocks[rule.slot]) || finished;
    start.textContent = rule?.prep ? "Start one-minute preparation" : "Start timer";
    const status = timeEnded ? "Time is up." : rule?.prep && clocks[rule.slot] && remaining === 0 ?
      "Preparation complete. Type your response when ready." : "";
    if (notice.textContent !== status) notice.textContent = status;
    if (!timer.hidden) {
      timer.textContent = rule.label + " · " + Math.floor(remaining / 60) + ":" + String(remaining % 60).padStart(2, "0");
      timer.dataset.status = "active";
    } else delete timer.dataset.status;
    if ((priorLock !== locked || priorEnd !== timeEnded) && entries[index]) {
      syncAnswers();
      if (timeEnded) {
        next.textContent = deferredResults || fullWriting ? "Finish timed practice" : index === questions.length - 1 ? labels.finish : labels.next;
        next.hidden = false;
      }
      updateNavigation();
    }
  }
  function updateNavigation() {
    const running = Boolean((editableReading || fullWriting) && clocks[0] && !timeEnded && index < questions.length);
    back.hidden = !running || index <= 0;
    skip.hidden = !running || entries[index].recorded || entries[index].reviewed;
    skip.textContent = index === questions.length - 1 ? "Finish with unanswered questions" : "Skip question";
  }
  start.addEventListener("click", () => {
    const rule = timing(questions[index]);
    if (!rule || clocks[rule.slot]) return;
    clocks[rule.slot] = Date.now();
    updateClock();
    if (!rule.prep) prompt.focus({ preventScroll: true });
    save();
  });
  function readingInstruction(question) {
    const reading = question.reading;
    if (!reading) return "";
    if (reading.kind === "facts") return "Use evidence from the passage to decide whether the statement is true, false or not given.";
    if (reading.kind === "claims") return "Decide whether the statement agrees with the writer’s position.";
    if (reading.kind === "matching-headings") return "Match the heading to the main idea. Use each heading once in this passage.";
    if (reading.kind === "matching-information") return "Find the paragraph containing this detail. You may use a paragraph more than once.";
    if (reading.kind !== "completion") return "Choose one answer based on the passage.";
    return "Use no more than " + numerals.format(reading.words) + (reading.words === 1 ? " word" : " words") +
      (reading.number ? " and/or a number" : "") + " from the passage.";
  }
  function showMaterials(question) {
    const activePassage = question?.reading && (question.reading.passage ?? 1);
    for (const [position, passage] of passages.entries()) passage.hidden = activePassage !== position + 1;
    stage.toggleAttribute("data-has-passage", Boolean(activePassage));
    get("passages").hidden = !activePassage;
    for (const paragraph of evidenceParagraphs) {
      paragraph.removeAttribute("data-quiz-evidence");
      paragraph.toggleAttribute("data-quiz-target", question?.reading?.kind === "matching-headings" &&
        paragraph.dataset.passageParagraph === question.reading.paragraph && !paragraph.closest("[data-passage]")?.hidden);
    }
    taskChart.hidden = openResponse(question ?? {}) !== "task1";
    const template = !taskChart.hidden && get("chart-" + index);
    taskChart.replaceChildren(...(template ? [template.content.cloneNode(true)] : []));
    const cues = get("cues");
    cues.replaceChildren();
    for (const point of question?.response?.cues ?? []) {
      const item = document.createElement("li");
      item.textContent = point;
      cues.append(item);
    }
    cues.hidden = !cues.childElementCount;
  }
  function syncAnswers() {
    const question = questions[index];
    const { answer, picks, correct, reviewed } = entries[index];
    const headings = question.reading?.kind === "matching-headings";
    const information = question.reading?.kind === "matching-information";
    answers.forEach((button, position) => {
      const value = question.options?.[position];
      button.hidden = value === undefined;
      if (value === undefined) return;
      button.querySelector("span").textContent = headings ? ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix"][position] :
        information ? value : String.fromCharCode(65 + position);
      button.querySelector("bdi").textContent = information ? "Paragraph " + value : value;
      button.setAttribute("aria-pressed", String(question.type === "choice" ? value === answer : picks.includes(position)));
      button.setAttribute("aria-disabled", String(correct !== null || locked));
      button.toggleAttribute("data-key", !deferredResults && correct !== null && (question.answer === position || question.answers?.includes(position)));
    });
    sequence.hidden = question.type !== "order";
    if (question.type === "order") sequence.textContent = picks.length ?
      picks.map(position => question.options[position]).join(" → ") : (lang === "fa" ? "گام اول را انتخاب کن." : "Choose the first step.");
    field.readOnly = correct !== null || locked;
    draft.readOnly = locked;
    check.disabled = correct !== null || reviewed || locked;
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
      select.append(new Option(lang === "fa" ? "جفت را انتخاب کن" : "Choose a match", ""), ...right.map(({ id, label }) => new Option(label, String(id))));
      select.value = entry.pairs[position] == null ? "" : String(entry.pairs[position]);
      select.disabled = entry.correct !== null || locked;
      select.addEventListener("change", () => { entry.pairs[position] = select.value === "" ? null : Number(select.value); save(); });
      row.append(name, select);
      pairList.append(row);
    });
  }
  function showFeedback(question, entry) {
    const explanation = question.type === "explain";
    const withheld = deferredResults && !explanation;
    feedback.dataset.result = withheld ? "reviewed" : explanation ? "reviewed" : entry.correct ? "correct" : "review";
    get("outcome").textContent = withheld ? "Answer saved" : explanation ?
      (question.response ? "Review your response" : "Compare your reasoning") : entry.correct ? labels.correct : labels.review;
    get("key").textContent = withheld ? "" : explanation ? question.criteria : entry.correct ? "" : accepted(question);
    get("reason").textContent = withheld ? "" : question.reason;
    const evidence = get("evidence");
    evidence.textContent = !withheld && question.reading ?
      "Paragraph " + question.reading.paragraph + " · “" + question.reading.quote + "”" : "";
    evidence.hidden = !evidence.textContent;
    for (const paragraph of evidenceParagraphs) paragraph.toggleAttribute("data-quiz-evidence", !evidence.hidden &&
      paragraph.dataset.passageParagraph === question.reading?.paragraph && !paragraph.closest("[data-passage]")?.hidden);
    feedback.hidden = false;
    next.hidden = false;
    ask.hidden = !explanation || fullWriting;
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
    showMaterials(questions[index]);
    updateClock();
    updateNavigation();
    bar.style.setProperty("--quiz-progress", (done ? 100 : ((index + 1) / questions.length) * 100) + "%");
    get("position").textContent = done ? labels.complete : labels.position.replace("{n}", numerals.format(index + 1)).replace("{total}", numerals.format(questions.length));
    if (done) {
      const correct = entries.filter((entry) => entry.correct).length;
      const reviewed = entries.filter((entry) => entry.reviewed).length;
      const responseSummary = numerals.format(reviewed) + (fullWriting ? " of 2 drafts submitted" : reviewed === 1 ? " response reviewed" : " responses reviewed");
      const unanswered = questions.filter((question, index) => question.type !== "explain" && entries[index].correct === null).length;
      get("score").textContent = gradable ? numerals.format(correct) + " / " + numerals.format(gradable) : responseSummary;
      get("reviewed").textContent = [gradable && reviewed ? responseSummary : "",
        unanswered ? numerals.format(unanswered) + " unanswered" : ""].filter(Boolean).join(" · ");
      const list = get("missed");
      list.replaceChildren();
      entries.forEach((entry, position) => {
        if (entry.correct !== false) return;
        const item = document.createElement("li");
        const question = questions[position];
        item.textContent = [question.prompt, question.reason, question.reading &&
          (question.reading.passage ? "Passage " + question.reading.passage + " · " : "") +
          "Paragraph " + question.reading.paragraph + " · “" + question.reading.quote + "”"].filter(Boolean).join(" ");
        list.append(item);
      });
      get("missed-block").hidden = !list.childElementCount;
      if (fullWriting) renderWritingReview();
      return;
    }
    const question = questions[index];
    const entry = entries[index];
    prompt.textContent = question.prompt;
    const guidedTask = {
      task1: "Academic Writing Task 1 · at least 150 words",
      task2: "Academic Writing Task 2 · at least 250 words",
      writing: "Write a response for the given audience.",
      "typed-speaking": "Typed speaking practice · Part " + (question.response?.part ?? ""),
    }[openResponse(question)];
    get("instruction").textContent = readingInstruction(question) || guidedTask || (({
      multiple: "Select every answer that applies.",
      order: "Choose the steps in order. Select a step again to remove it.",
      match: "Choose one match for each item.",
    })[question.type] ?? "");
    get("choices").hidden = !question.options;
    get("choices").dataset.readingFamily = question.reading?.kind ?? "";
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
    field.placeholder = numeric ? (lang === "fa" ? "یک عدد وارد کن" : "Enter a number") : labels.fill;
    field.removeAttribute("aria-invalid");
    field.value = entry.answer;
    draft.value = entry.answer;
    draft.maxLength = draftingLimit(question);
    wrap.toggleAttribute("data-quiz-extended", Boolean(question.response));
    draft.placeholder = question.response ? "Write your response" : lang === "fa" ? "بگو چطور به پاسخ رسیدی." : "Explain how you reached your answer.";
    get("length").hidden = !["task1", "task2"].includes(openResponse(question));
    updateLength();
    check.textContent = fullWriting ? "Record draft" : question.type === "explain" ? "Review response" : deferredResults ? "Record answer" : labels.check;
    next.textContent = index === questions.length - 1 ? labels.finish : labels.next;
    syncAnswers();
    renderPairs(question, entry);
    if (entry.correct !== null || (entry.reviewed && !fullWriting)) showFeedback(question, entry);
    if ((editableReading || fullWriting) && entry.recorded) showRecorded();
    if (timeEnded) {
      next.hidden = false;
      if (deferredResults || fullWriting) next.textContent = "Finish timed practice";
    }
  }
  function moveFocusToStep() {
    const done = index === questions.length;
    const target = done ? get("score") : prompt;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
    stepAnimation?.cancel();
    if (window.any.motion?.matches) return;
    stepAnimation = (done ? get("summary") : wrap).animate(
      [{ opacity: .7, translate: "0 5px" }, { opacity: 1, translate: "none" }],
      { duration: 180, easing: "cubic-bezier(.23,1,.32,1)" },
    );
  }
  window.any.motion?.addEventListener("change", () => {
    if (window.any.motion.matches) stepAnimation?.cancel();
  });
  function renderWritingReview() {
    const root = get("writing-review");
    root.replaceChildren();
    for (const [position, entry] of entries.entries()) {
      const answer = entry.answer.trim();
      if (!answer) continue;
      const question = questions[position];
      const task = "Task " + (position + 1);
      const block = document.createElement("section");
      const heading = document.createElement("h3");
      heading.textContent = task;
      const draftCopy = document.createElement("p");
      draftCopy.textContent = answer;
      const response = document.createElement("p");
      response.setAttribute("role", "status");
      const review = document.createElement("button");
      review.type = "button";
      review.dataset.aiReview = "";
      review.textContent = "Review " + task;
      review.addEventListener("click", async () => {
        if (reviewInFlight) return;
        reviewInFlight = true;
        review.disabled = true;
        response.textContent = "Reviewing this draft…";
        try {
          const result = await window.any.coach({ prompt: question.prompt, answer, rubric: question.criteria });
          response.textContent = [result.feedback, result.hint, ...(result.edits ?? []).map(edit =>
            edit.original + " → " + edit.revision + ". " + edit.reason)].filter(Boolean).join("\n\n");
        } catch {
          response.textContent = "Feedback is unavailable. Try again.";
          review.disabled = false;
        } finally { reviewInFlight = false; }
      });
      block.append(heading, draftCopy, review, response);
      root.append(block);
    }
  }
  function showRecorded() {
    feedback.dataset.result = "reviewed";
    get("outcome").textContent = fullWriting ? "Draft saved" : "Answer saved";
    for (const id of ["key", "reason", "evidence"]) get(id).textContent = "";
    get("evidence").hidden = true;
    ask.hidden = true;
    feedback.hidden = false;
    next.hidden = false;
  }
  function reopenRecorded(entry) {
    if ((!editableReading && !fullWriting) || !entry.recorded) return;
    entry.recorded = false;
    feedback.hidden = true;
    next.hidden = true;
    updateNavigation();
  }
  answers.forEach((button, position) => button.addEventListener("click", () => {
    const entry = entries[index];
    const question = questions[index];
    if (!entry || locked || entry.correct !== null || !question.options?.[position]) return;
    reopenRecorded(entry);
    if (question.type === "choice") entry.answer = question.options[position];
    else entry.picks = entry.picks.includes(position) ? entry.picks.filter(value => value !== position) : [...entry.picks, position];
    syncAnswers();
    save();
  }));
  field.addEventListener("input", () => {
    reopenRecorded(entries[index]);
    entries[index].answer = field.value;
    field.removeAttribute("aria-invalid");
    save();
  });
  function updateLength() {
    const count = draft.value.trim().split(/\s+/u).filter(Boolean).length;
    get("length").textContent = numerals.format(count) + (count === 1 ? " word" : " words");
  }
  draft.addEventListener("input", () => {
    reopenRecorded(entries[index]);
    entries[index].answer = draft.value;
    draft.removeAttribute("aria-invalid");
    coachFeedback.textContent = "";
    updateLength();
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
      if (isCurrent()) coachFeedback.textContent = [result.feedback, result.hint,
        ...(result.edits ?? []).map(edit => [edit.original + " → " + edit.revision, edit.reason].join("\n"))].filter(Boolean).join("\n\n");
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
    if (!entry || locked || entry.correct !== null || entry.reviewed) return;
    const question = questions[index];
    const missing = question.type === "order" ? entry.picks.length !== question.options.length :
      question.type === "multiple" ? !entry.picks.length :
      question.type === "match" ? entry.pairs.filter(value => value != null).length !== question.pairs.length : !entry.answer.trim();
    if (missing) {
      invalid(labels.empty[question.type], question.type === "explain" ? draft :
        question.type === "fill" || question.type === "numeric" ? field : null);
      return;
    }
    if (editableReading || fullWriting) {
      entry.recorded = true;
      showRecorded();
      next.focus({ preventScroll: true });
      updateNavigation();
      save();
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
        invalid(lang === "fa" ? "یک عدد وارد کن، مثل ۱۲٫۵." : "Enter a number, such as 12.5.", field);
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
      if (question.reading) {
        const exact = text => normalize(text).trim().toLowerCase().replace(/\s+/gu, " ");
        entry.correct = (question.type !== "fill" || fitsReadingLimit(entry.answer, question.reading)) &&
          expected.some(value => exact(value) === exact(entry.answer));
        window.any.answer({ question: question.prompt, answer: entry.answer.trim(), expected: accepted(question), correct: entry.correct });
      } else {
        entry.correct = window.any.check({ question: question.prompt, answer: normalize(entry.answer), expected, mode: numeric ? "exact" : "words" }).correct;
      }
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
    updateNavigation();
    save();
  });
  function goTo(position) {
    if (position === questions.length && editableReading) {
      const exact = text => normalize(text).trim().toLowerCase().replace(/\s+/gu, " ");
      entries.forEach((entry, i) => {
        if (!entry.answer.trim()) return;
        const question = questions[i];
        entry.correct = (question.type !== "fill" || fitsReadingLimit(entry.answer, question.reading)) &&
          (question.accepted ?? [accepted(question)]).some(value => exact(value) === exact(entry.answer));
      });
    }
    if (position === questions.length && fullWriting) {
      for (const entry of entries) entry.reviewed = Boolean(entry.answer.trim());
    }
    index = position;
    render();
    moveFocusToStep();
    save();
  }
  next.addEventListener("click", () => goTo(timeEnded && (deferredResults || fullWriting) ? questions.length : index + 1));
  back.addEventListener("click", () => { if (!back.hidden) goTo(index - 1); });
  skip.addEventListener("click", () => { if (!skip.hidden) goTo(index + 1); });
  get("restart").addEventListener("click", () => {
    entries = initial();
    clocks.length = 0;
    index = 0;
    render();
    moveFocusToStep();
    save();
  });
  render();
  if (isTimed) {
    const ticking = setInterval(updateClock, 1000);
    addEventListener("pagehide", () => clearInterval(ticking), { once: true });
  }
}

const style = `
  .recipe[data-scene-kind=course-quiz] { color:var(--ink); }
  .quiz-run { display:grid; gap:var(--space-3); min-inline-size:0; }
  .quiz-run p { margin:0; }
  .quiz-run :is(#quiz-position,#quiz-instruction) { color:var(--muted); font-size:.83rem; }
  .quiz-run #quiz-progress { background:var(--disabled-fill); block-size:5px; border-radius:var(--radius-pill); overflow:hidden; }
  .quiz-run #quiz-progress::before { content:""; display:block; inline-size:var(--quiz-progress); block-size:100%; background:var(--primary); }
  .quiz-run #quiz-progress::before { transition:inline-size var(--disclosure-duration) var(--ease-out); }
  .quiz-run #quiz-body { display:grid; min-inline-size:0; gap:var(--space-4); }
  .quiz-run .quiz-passage { min-inline-size:0; margin:0; padding:var(--space-4); border:1px solid var(--soft-line);
    border-radius:var(--radius-control); background:var(--paper); line-height:1.55; overflow-wrap:anywhere;
    max-block-size:19rem; overflow:auto; overscroll-behavior:contain; }
  .quiz-run .quiz-passage-title { margin:0 0 var(--space-3); font-size:1.02rem; font-weight:800; }
  .quiz-run .quiz-passage p + p { margin-block-start:var(--space-3); }
  .quiz-run .quiz-passage-summary { font-size:.8rem; color:var(--muted); font-weight:730; }
  .quiz-run .quiz-passage [data-quiz-evidence] { background:var(--accent); color:var(--on-accent); }
  .quiz-run .quiz-top { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:var(--space-2); }
  .quiz-run .quiz-timing { display:flex; align-items:center; gap:var(--space-2); min-inline-size:0; }
  .quiz-run :is(#quiz-timer,#quiz-length,#quiz-timer-notice) { color:var(--muted); font-size:.81rem; font-variant-numeric:tabular-nums; }
  .quiz-run :is(#quiz-length,#quiz-timer-notice):empty { display:none; }
  .quiz-run #quiz-evidence { margin-block-start:var(--space-2); font-style:normal; overflow-wrap:anywhere; }
  .quiz-run #quiz-chart { min-inline-size:0; padding:var(--space-3); background:var(--paper); border:1px solid var(--soft-line); border-radius:var(--radius-control); }
  .quiz-run #quiz-task-chart { --lab-active:var(--primary); --lab-compare:var(--success-ink); --lab-third:var(--canvas-blue); min-inline-size:0; }
  .quiz-run #quiz-task-chart svg { display:block; inline-size:100%; block-size:auto; }
  .quiz-run #quiz-task-chart .scene-grid { stroke:var(--soft-line); fill:none; }
  .quiz-run #quiz-task-chart .chart-zero { stroke:var(--muted); fill:none; }
  .quiz-run #quiz-task-chart .scene-axis { fill:var(--muted); }
  .quiz-run #quiz-task-chart .scene-path { fill:none; stroke:var(--lab-active); stroke-width:2; }
  .quiz-run #quiz-task-chart .scene-fill { fill:var(--lab-active); }
  .quiz-run #quiz-task-chart .scene-path.scene-compare { stroke:var(--lab-compare); }
  .quiz-run #quiz-task-chart .scene-fill.scene-compare { fill:var(--lab-compare); }
  .quiz-run #quiz-task-chart .scene-path.scene-third { stroke:var(--lab-third); }
  .quiz-run #quiz-task-chart .scene-fill.scene-third { fill:var(--lab-third); }
  .quiz-run #quiz-task-chart rect.scene-third { fill:url(#chart-dots); }
  .quiz-run #quiz-task-chart .chart-key.chart-key-dots { background:radial-gradient(var(--paper) 1px,currentColor 1px) 0 0/5px 5px; }
  .quiz-run #quiz-task-chart .chart-stripe { stroke:var(--paper); }
  .quiz-run #quiz-task-chart :is(.chart-key,.chart-key-striped) { display:inline-block; inline-size:.85em; block-size:.7em; background:currentColor; }
  .quiz-run #quiz-task-chart .chart-key-striped { background:repeating-linear-gradient(45deg,currentColor 0 2px,transparent 2px 4px); }
  .quiz-run #quiz-task-chart .chart-data { overflow:auto; max-inline-size:100%; }
  .quiz-run #quiz-task-chart table { border-collapse:collapse; }
  .quiz-run #quiz-task-chart :is(th,td) { padding:var(--space-1); text-align:start; border-bottom:1px solid var(--soft-line); }
  .quiz-run #quiz-cues { margin:0; padding-inline-start:var(--space-5); overflow-wrap:anywhere; }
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
  .quiz-run #quiz-body .quiz-choice-bank[data-reading-family=matching-headings] { grid-template-columns:minmax(0,1fr); }
  .quiz-run #quiz-body .quiz-choice-bank[data-reading-family=matching-information] { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .quiz-run .quiz-passage [data-quiz-target] strong { color:var(--primary); background:var(--accent); border-radius:var(--radius-small); padding-inline:var(--space-1); }
  .quiz-run .quiz-choice-bank button[aria-pressed=true] { border-color:var(--accent-line); background:var(--accent); color:var(--on-accent); }
  .quiz-run .quiz-choice-bank button[data-key] { border-color:var(--success-line); background:var(--success-fill); color:var(--success-ink); }
  .quiz-run .quiz-choice-bank button[aria-pressed=true][aria-disabled=true]:not([data-key]) { border-color:var(--notice-line); }
  .quiz-run button:not(:disabled):not([aria-disabled=true]):hover { border-color:var(--focus); }
  .quiz-run #quiz-fill { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2); }
  .quiz-run #quiz-answer { inline-size:min(100%,27ch); }
  .quiz-run #quiz-unit { color:var(--muted); font-size:.875rem; overflow-wrap:anywhere; }
  .quiz-run #quiz-draft { display:block; inline-size:min(100%,56ch); min-block-size:6rem; resize:vertical; }
  .quiz-run :is(#quiz-unit,#quiz-reviewed):empty { display:none; }
  .quiz-run #quiz-coach-feedback { color:var(--ink); font-size:.9rem; white-space:pre-line; }
  .quiz-run #quiz-sequence { padding:var(--space-2) var(--space-3); color:var(--on-accent); background:var(--accent); border-radius:var(--radius-control); }
  .quiz-run #quiz-feedback { display:grid; gap:var(--space-1); background:var(--notice-fill); color:var(--notice-ink);
    border-radius:var(--radius-control); padding:var(--space-3); font-size:.9rem; }
  .quiz-run #quiz-feedback[data-result=correct] { background:var(--success-fill); color:var(--success-ink); }
  .quiz-run #quiz-feedback[data-result=reviewed] { background:var(--disabled-fill); color:var(--ink); }
  .quiz-run #quiz-outcome { font-weight:760; }
  .quiz-run :is(#quiz-key,#quiz-reason,#quiz-instruction,#quiz-coach-feedback):empty { display:none; }
  .quiz-run .quiz-run-actions { display:flex; gap:var(--space-3); flex-wrap:wrap; min-block-size:var(--control-size); }
  .quiz-run button.quiz-primary { background:var(--accent); color:var(--on-accent); border-color:var(--accent-line); }
  .quiz-run button.quiz-primary:disabled { display:none; }
  .quiz-run #quiz-score { display:block; width:fit-content; font-size:2rem; color:var(--success-ink); font-weight:780; margin-block-end:var(--space-2); }
  .quiz-run #quiz-missed { padding-inline-start:var(--space-5); }
  .quiz-run [data-quiz-extended] #quiz-draft { inline-size:100%; min-block-size:9rem; }
  @media (min-width:720px) {
    .quiz-run #quiz-body[data-has-passage] { grid-template-columns:minmax(0,1.08fr) minmax(0,1fr); align-items:start; }
    .quiz-run #quiz-passages { position:sticky; inset-block-start:0; min-inline-size:0; }
    .quiz-run .quiz-passage { max-block-size:min(26rem, 55vh); overflow:auto; overscroll-behavior:contain; }
    .quiz-run #quiz-body[data-has-passage] .quiz-choice-bank { grid-template-columns:minmax(0,1fr); }
  }
  @media (min-width:540px) {
    .quiz-run .quiz-choice-bank { grid-template-columns:repeat(2,minmax(0,1fr)); }
    .quiz-run #quiz-pairs label { grid-template-columns:minmax(0,1fr) minmax(0,1fr); align-items:center; }
  }
`;

export function compileCourseQuiz({ questions: authored, lang, passage, passages, session }) {
  const questions = resolveQuizCalculations(authored);
  const track = session?.track === "ielts-academic" ? "IELTS" : studyLanguageName(profileStudyLanguage(session));
  const title = session?.fullReading ? "Full Academic Reading practice" : session ? {
    reading: track + " reading practice", writing: track + " writing practice", speaking: "Typed speaking practice", mixed: track + " practice",
  }[session.skill] : lang === "fa" ? "آزمون دوره" : "Course quiz";
  const labels = lang === "fa" ? {
    title, position: "سؤال {n} از {total}", check: "بررسی پاسخ", next: "سؤال بعدی", finish: "دیدن نتیجه", complete: "آزمون تمام شد",
    correct: "درست است", review: "پاسخ را مرور کن", choices: "گزینه‌های پاسخ", fill: "پاسخ کوتاه تو", missed: "مواردی برای مرور", restart: "تلاش دوباره",
    empty: { fill: "اول پاسخ را بنویس.", choice: "یک گزینه را انتخاب کن.", multiple: "دست‌کم یک گزینه را انتخاب کن.",
      order: "همهٔ گام‌ها را به ترتیب بچین.", match: "برای هر مورد یک جفت انتخاب کن.", numeric: "یک عدد وارد کن.",
      explain: "اول استدلالت را بنویس." },
  } : {
    title, position: "Question {n} of {total}", check: "Check answer", next: "Next question", finish: "See results", complete: "Quiz complete",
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
  const timedSet = session?.mode === "timed" && ["reading", "mixed"].includes(session.skill);
  const timedStart = session?.mode === "timed" && (timedSet || session.skill === "writing");
  const result = first.type === "explain" || timedSet ? "reviewed" : "correct";
  const start = timedStart ? [{ action: "click", control: "quiz-start", verify: [verify("timer", "active", "data-status")] }] : [];
  const steps = [...start, ...choose, { action: "click", control: "quiz-check", verify: [verify("feedback", result, "data-result")] },
    { action: "click", control: "quiz-next", verify: [questions.length > 1 ? verify("question", questions[1].prompt) : verify("position", labels.complete)] }];
  const choiceCount = Math.max(5, ...questions.map(question => question.options?.length ?? 0));
  const options = Array.from({ length: choiceCount }, (_, index) => `<button type="button" id="quiz-choice-${index}" aria-pressed="false" hidden><span aria-hidden="true"></span><bdi></bdi></button>`).join("");
  const data = JSON.stringify({ questions, labels, lang, draftLimit, extendedDraftLimit, session, fullSeconds: fullReadingPractice.seconds }).replaceAll("<", "\\u003c");
  const passageLanguage = profileStudyLanguage(session);
  const readingHtml = (passages ?? (passage ? [passage] : [])).map((text, index) => {
    const label = `quiz-passage-title-${index}`;
    return `<article class="quiz-passage" data-passage aria-labelledby="${label}" tabindex="0" lang="${passageLanguage}" dir="${recipeDirection(passageLanguage)}" hidden>
      ${passages ? `<p class="quiz-passage-summary">Passage ${index + 1} of 3</p>` : ""}
      <p class="quiz-passage-title" id="${label}">${html(text.title)}</p>
      ${text.paragraphs.map(({ id, text }) => `<p data-passage-paragraph="${id}"><strong>${id}.</strong> ${html(text)}</p>`).join("")}</article>`;
  }).join("");
  const charts = authored.map((question, index) => question.response?.kind === "task1" ?
    `<template id="quiz-chart-${index}"><figure id="quiz-chart">${chartVisual(question.response.chart, false, { tableLabel: "Read data table", locale: lang }).graphic}</figure></template>` : "").join("");
  const quizRubrics = session ? authored.filter(question => question.type === "explain")
    .map(({ prompt, criteria, response }) => ({ prompt, criteria, response })) : undefined;
  return { title: labels.title, skill: labels.title, recipe: { kind: "quiz", version: 1 }, interaction: { steps }, ...(session && { quizSession: session, quizRubrics }),
    html: `<main class="recipe" data-any-scene data-scene-kind="course-quiz" data-vulkan-quiz="5" lang="${lang}" dir="${recipeDirection(lang)}"><style>${style}</style>
<form class="quiz-run" id="quiz-form"><div class="quiz-top"><p id="quiz-position" aria-live="polite"></p>
<div class="quiz-timing"><span id="quiz-timer" role="timer" hidden></span><button type="button" id="quiz-start" hidden>Start timer</button></div></div>
<div id="quiz-progress" aria-hidden="true"></div><p id="quiz-timer-notice" role="status"></p>
<div id="quiz-body"><div id="quiz-passages" hidden>${readingHtml}</div>
<div id="quiz-stage"><p id="quiz-instruction"></p><p id="quiz-question" tabindex="-1" dir="auto">${html(first.prompt)}</p>
<div id="quiz-task-chart" hidden></div>${charts}<ul id="quiz-cues" hidden></ul>
<div class="quiz-choice-bank" id="quiz-choices" role="group" aria-label="${labels.choices}" hidden>${options}</div>
<p id="quiz-sequence" role="status" hidden></p><div id="quiz-pairs" hidden role="group" aria-label="${lang === "fa" ? "جفت‌کردن موارد" : "Match pairs"}"></div>
<div id="quiz-fill" hidden><input id="quiz-answer" type="text" aria-describedby="quiz-unit"
  dir="auto" maxlength="120" placeholder="${labels.fill}" autocomplete="off"><span id="quiz-unit"></span></div>
<div id="quiz-explain" hidden><textarea id="quiz-draft" dir="auto" rows="3" maxlength="${draftLimit}" placeholder="Explain how you reached your answer."></textarea><p id="quiz-length" hidden></p></div></div></div>
<output id="quiz-feedback" tabindex="-1" aria-live="polite" hidden><span id="quiz-outcome"></span><strong id="quiz-key" dir="auto"></strong><p id="quiz-reason"></p><p id="quiz-evidence" hidden></p><p id="quiz-coach-feedback"></p></output>
<div id="quiz-summary" hidden><strong id="quiz-score" tabindex="-1" dir="ltr"></strong><p id="quiz-reviewed"></p><div id="quiz-missed-block"><p>${labels.missed}</p><ul id="quiz-missed"></ul></div><div id="quiz-writing-review"></div>
<button id="quiz-restart" type="button">${labels.restart}</button></div>
<div class="quiz-run-actions"><button type="button" id="quiz-back" hidden>${lang === "fa" ? "سؤال قبل" : "Previous question"}</button><button type="submit" id="quiz-check" class="quiz-primary">${labels.check}</button><button type="button" id="quiz-next" class="quiz-primary" hidden>${labels.next}</button><button type="button" id="quiz-skip" hidden>${lang === "fa" ? "رد کردن سؤال" : "Skip question"}</button><button type="button" id="quiz-ask" hidden>${lang === "fa" ? "درخواست بازخورد از ولکان" : "Ask Vulcan for feedback"}</button></div>
</form><script>(${mountQuiz.toString()})(${data},${fitsReadingLimitSource()});</script></main>`,
  };
}

function fitsReadingLimitSource() { return withinReadingLimit.toString(); }

export function quizOpenResponse(activity, prompt) {
  const question = activity.quizRubrics?.find(item => item.prompt === prompt);
  if (!question) return;
  if (question.response?.kind === "typed-speaking") return { prompt, rubric: question.criteria, typedSpeaking: question.response };
  const focus = ["task1", "task2"].includes(question.response?.kind) ? question.response.kind : "short";
  return { prompt, rubric: question.criteria, writing: { focus, language: "en", draftLanguage: profileStudyLanguage(activity.quizSession) },
    ...(question.response?.chart && { chart: question.response.chart }) };
}

export function refreshCourseQuiz(activity) {
  const source = activity?.html;
  if (typeof source !== "string" || !source.includes('data-scene-kind="course-quiz"') || /data-vulkan-quiz="[35]"/.test(source)) return activity;
  if (source.includes('data-vulkan-quiz="4"')) {
    if (activity.quizSession?.skill !== "reading" || activity.quizSession.mode !== "timed") return activity;
    const script = source.lastIndexOf("</form><script>");
    const data = /\n\}\)\((\{[^\n]*\}),function withinReadingLimit[\s\S]*?\);<\/script>\s*<\/main>\s*$/.exec(source)?.[1];
    if (!data || script < 0) return activity;
    return { ...activity, html: source.slice(0, script).replace('data-vulkan-quiz="4"', 'data-vulkan-quiz="5"') +
      `</form><script>(${mountQuiz.toString()})(${data},${fitsReadingLimitSource()});</script></main>` };
  }
  const payload = /\n\}\)\((\{[^\n]*\})\);<\/script>\s*<\/main>\s*$/.exec(source)?.[1];
  if (!payload) return activity;
  try {
    const parsed = courseQuizSetSchema.safeParse(JSON.parse(payload));
    return parsed.success ? { ...activity, ...compileCourseQuiz(parsed.data) } : activity;
  } catch { return activity; }
}
