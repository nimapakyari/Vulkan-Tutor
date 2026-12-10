import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, ChevronDown, ListChecks, RotateCcw } from "lucide-react";
import { arrayAssessmentAnswerSchema, arrayAssessmentSize, type ArrayAssessment, type ArrayAssessmentAnswer,
  type ArrayAssessmentQuestion, type ArrayAssessmentUpdate } from "../../../shared/contracts/programmingAssessment";
import { json, post } from "../../app/apiClient";
import { workspaceStorage } from "../../app/workspaceStorage";
import { Dialog, openFromButton } from "../../ui/Dialog";
import { ActivityLoading } from "../practice/ActivityLoading";

const text = {
  en: {
    title: "Array chapter assessment", loading: "Opening the assessment…", retry: "Retry save", reload: "Reload assessment",
    intro: "Work through five new array problems. Your answers are saved between questions.",
    back: "Previous", next: "Next question", submit: "See results", done: "Done", save: "Save and close",
    array: "Array values and indices", index: "Index", answer: "Number of elements or comparisons",
    order: "Selection order", clear: "Clear selection", item: "Question", of: "of", correct: "Correct", review: "Review",
    outcome: "Assessment results", saving: "Saving…", earned: "correct",
    submitted: "Your answer", expected: "Expected", reviewLesson: "Review lesson",
  },
  fa: {
    title: "ارزیابی فصل آرایه", loading: "در حال باز کردن ارزیابی…", retry: "تلاش دوباره برای ذخیره", reload: "بارگیری دوبارهٔ ارزیابی",
    intro: "پنج مسئلهٔ تازهٔ آرایه را حل کن. پاسخ‌ها بین سؤال‌ها ذخیره می‌شوند.",
    back: "قبلی", next: "سؤال بعدی", submit: "دیدن نتیجه", done: "تمام", save: "ذخیره و بستن",
    array: "مقدارها و اندیس‌های آرایه", index: "اندیس", answer: "تعداد عنصر یا مقایسه",
    order: "ترتیب انتخاب", clear: "پاک کردن انتخاب", item: "سؤال", of: "از", correct: "درست", review: "نیاز به مرور",
    outcome: "نتیجهٔ ارزیابی", saving: "در حال ذخیره…", earned: "پاسخ درست",
    submitted: "پاسخ تو", expected: "پاسخ مورد انتظار", reviewLesson: "مرور درس",
  },
};

type Labels = typeof text.en;
type AssessmentEdits = Record<number, ArrayAssessmentAnswer | null>;

function readEdits(key: string): AssessmentEdits {
  try {
    const saved: unknown = JSON.parse(workspaceStorage.getItem(key) ?? "null");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      const entries = Object.entries(saved).flatMap(([position, entry]) => {
        const answer = arrayAssessmentAnswerSchema.nullable().safeParse(entry);
        return /^[0-9]$/.test(position) && Number(position) < arrayAssessmentSize && answer.success ? [[position, answer.data]] : [];
      });
      return Object.fromEntries(entries);
    }
  } catch { /* The server session can still be opened. */ }
  return {};
}

export function ArrayAssessmentAction({ language, onOpen }: { language: "en" | "fa"; onOpen: () => void }) {
  return <button className="secondary-button programming-assessment-action" type="button" onClick={event => openFromButton(event, onOpen)} lang={language} dir="auto">
    <ListChecks size={17} aria-hidden="true" />
    {language === "fa" ? "ارزیابی اختیاری فصل" : "Optional chapter assessment"}
  </button>;
}

function ArrayQuestion({ question, answer, onAnswer, labels }: {
  question: ArrayAssessmentQuestion; answer: ArrayAssessmentAnswer | null;
  onAnswer: (answer: ArrayAssessmentAnswer | null) => void; labels: Labels;
}) {
  const shape = question.kind;
  const order = Array.isArray(answer) ? answer : [];
  const selectable = shape === "cell" || shape === "order";
  return <>
    {question.values && <ol className="assessment-cells" aria-label={labels.array} dir="ltr">
      {question.values.map((value, index) => {
        const pickPosition = order.indexOf(index) + 1;
        const picked = shape === "cell" ? answer === index : pickPosition > 0;
        const cell = <><span className="assessment-cell-index">{index}</span><strong>{value}</strong>
          {pickPosition > 0 && <span className="assessment-cell-order" aria-hidden="true">{pickPosition}</span>}</>;
        return <li key={index}>{selectable ? <button type="button" aria-pressed={picked}
          aria-label={labels.index + " " + index + ": " + value}
          onClick={() => {
            if (shape === "cell") { onAnswer(index); return; }
            const next = picked ? order.filter(item => item !== index) : [...order, index];
            onAnswer(next.length ? next : null);
          }}>{cell}</button> : cell}</li>;
      })}
    </ol>}
    {shape === "order" && <div className="assessment-order">
      <p aria-live="polite">{labels.order} <bdi dir="ltr">{order.length ? order.join(" → ") : "—"}</bdi></p>
      <button className="secondary-button assessment-clear" type="button" disabled={!order.length} onClick={() => onAnswer(null)}
        aria-label={labels.clear} title={labels.clear}>
        <RotateCcw size={16} aria-hidden="true" />
      </button>
    </div>}
    {shape === "choice" && <fieldset className="assessment-options" aria-label={question.skill}>
      {question.options.map(({ id, label }) => <label key={id}>
        <input type="radio" name={question.id} checked={answer === id} onChange={() => onAnswer(id)} />
        <code dir="ltr">{label}</code>
      </label>)}
    </fieldset>}
    {shape === "number" && <label className="assessment-number">
      <span>{labels.answer}</span>
      <input inputMode="numeric" pattern="[0-9۰-۹٠-٩]*" maxLength={3} dir="ltr"
        value={typeof answer === "number" ? answer.toString() : ""}
        onChange={event => {
          const digits = event.currentTarget.value.normalize("NFKC").replace(/[۰-۹٠-٩]/gu, digit => String(digit.charCodeAt(0) & 15));
          if (/^\d{0,3}$/.test(digits) && Number(digits) <= 100) onAnswer(digits ? Number(digits) : null);
        }} />
    </label>}
  </>;
}

function answerText(question: ArrayAssessmentQuestion, answer: ArrayAssessmentAnswer | null | undefined) {
  if (Array.isArray(answer)) return answer.join(" → ");
  if (question.kind === "choice") return question.options.find(option => option.id === answer)?.label ?? "—";
  return answer == null ? "—" : String(answer);
}

export function ArrayChapterAssessment({ courseId, chapterId, language, open, onClose, onReviewLesson }: {
  onReviewLesson?: (position: number) => void;
  courseId: string; chapterId: string; language: "en" | "fa"; open: boolean; onClose: () => void;
}) {
  const client = useQueryClient();
  const assessmentKey = ["array-chapter-assessment", courseId, chapterId];
  const path = "/api/course/" + encodeURIComponent(courseId) + "/programming-assessment/" + encodeURIComponent(chapterId);
  const assessment = useQuery({
    queryKey: assessmentKey, enabled: open, staleTime: 0,
    queryFn: ({ signal }) => json<ArrayAssessment>(path, { signal }),
  });
  const assessmentLocale = assessment.data?.language ?? language;
  const labels = text[assessmentLocale];
  const direction = assessmentLocale === "fa" ? "rtl" : "ltr";
  const draftKey = "assessment-draft/" + courseId + "/" + chapterId;
  const [edits, setEdits] = useState(() => readEdits(draftKey));
  const [pendingSave, setPendingSave] = useState<{ next: number; submit: boolean; close: boolean }>();
  const [recovering, setRecovering] = useState(false);
  function persistEdits(next: AssessmentEdits) {
    setEdits(next);
    try {
      if (Object.keys(next).length) workspaceStorage.setItem(draftKey, JSON.stringify(next));
      else workspaceStorage.removeItem(draftKey);
    } catch { /* Keep the draft in this tab. */ }
  }
  const save = useMutation({
    mutationFn: (update: ArrayAssessmentUpdate) => json<ArrayAssessment>(path, post(update)),
    onSuccess: data => { client.setQueryData(assessmentKey, data); persistEdits({}); setPendingSave(undefined); },
  });

  const numbers = new Intl.NumberFormat(assessmentLocale);
  const session = assessment.data?.session;
  const hasDraft = Object.keys(edits).length > 0;
  const answers = session?.answers.map((answer, index) => !session.result && Object.hasOwn(edits, index) ? edits[index] : answer);
  const position = session?.position ?? 0;
  const questions = assessment.data?.questions ?? [];
  const question = questions[position];
  const result = session?.result;
  const firstReview = result?.findIndex(item => !item.correct);
  const ready = answers?.[position] != null;
  const error = save.error ?? assessment.error;
  const busy = save.isPending || recovering;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!open || !question || !heading.current) return;
    const body = heading.current.closest(".dialog-body");
    if (body) body.scrollTop = 0;
    heading.current.focus({ preventScroll: true });
  }, [open, question?.id, Boolean(result)]);

  function saveQuestion(next: number, submit = false, close = false) {
    if (!session || !answers || !assessment.data || busy) return;
    setPendingSave({ next, submit, close });
    save.mutate({ version: assessment.data.version, revision: session.revision, position: next, answers, submit }, {
      onSuccess: () => { if (close) onClose(); },
    });
  }

  function dismiss() {
    if (busy) return;
    if (hasDraft && !result && !error) {
      saveQuestion(position, false, true);
      return;
    }
    save.reset();
    onClose();
  }

  function changeAnswer(answer: ArrayAssessmentAnswer | null) {
    if (!answers) return;
    persistEdits({ ...edits, [position]: answer });
  }

  async function reload() {
    if (busy) return;
    setRecovering(true);
    try {
      const refreshed = await assessment.refetch();
      if (refreshed.isError || !refreshed.data) return;
      const current = refreshed.data;
      if (!pendingSave || current.session.result) {
        if (current.session.result) persistEdits({});
        save.reset();
        setPendingSave(undefined);
        return;
      }
      const merged = current.session.answers.map((answer, index) => Object.hasOwn(edits, index) ? edits[index] : answer);
      const { next, submit, close } = pendingSave;
      save.mutate({ version: current.version, revision: current.session.revision, position: next, answers: merged, submit }, {
        onSuccess: () => { if (close) onClose(); },
      });
    } finally {
      setRecovering(false);
    }
  }

  const footer = <div className="dialog-actions assessment-actions" dir={direction}>
    {result || !question ?
      <button type="button" className="secondary-button" disabled={busy} onClick={dismiss}>{labels.done}</button> :
      <>
        {position > 0 && <button type="button" className="secondary-button assessment-previous" disabled={busy}
          aria-label={labels.back} title={labels.back} onClick={() => saveQuestion(position - 1)}>
          <ArrowLeft size={18} aria-hidden="true" />
        </button>}
        <button type="button" className="primary-button" disabled={!ready || busy} onClick={() => {
          const final = position === questions.length - 1;
          saveQuestion(final ? position : position + 1, final);
        }}>{save.isPending ? labels.saving : position === questions.length - 1 ? labels.submit : labels.next}
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </>}
  </div>;

  return <Dialog title={labels.title} open={open} onClose={dismiss} busy={busy}
    lang={assessmentLocale} closeLabel={question && !result ? labels.save : undefined}
    className="programming-assessment" footer={footer}>
    <div className="assessment-body ui-panel-arrive" key={result ? "results" : question?.id ?? "opening"} dir={direction}>
      {question && result ? <>
        <div className="assessment-score">
          <h3 ref={heading} tabIndex={-1}>{labels.outcome}</h3>
          <strong>{numbers.format(result.filter(item => item.correct).length)} {labels.of} {numbers.format(result.length)} {labels.earned}</strong>
        </div>
        <ol className="assessment-results">
          {questions.map((item, index) => {
            const verdict = result[index];
            const lessonPosition = item.lessonPosition;
            return <li key={item.id}>
              <details open={index === firstReview ? true : undefined}>
                <summary>
                  <strong>{item.skill}</strong>
                  <span className="assessment-verdict" data-correct={verdict.correct}>
                    {verdict.correct && <Check size={15} aria-hidden="true" />}
                    {verdict.correct ? labels.correct : labels.review}
                  </span>
                  <ChevronDown size={16} aria-hidden="true" />
                </summary>
                <div className="assessment-explanation">
                  {!verdict.correct && verdict.expected !== undefined && <dl className="assessment-answer-pair">
                    <div><dt>{labels.submitted}</dt><dd><bdi dir="ltr">{answerText(item, session?.answers[index])}</bdi></dd></div>
                    <div><dt>{labels.expected}</dt><dd><bdi dir="ltr">{answerText(item, verdict.expected)}</bdi></dd></div>
                  </dl>}
                  <p>{verdict.explanation}</p>
                  {!verdict.correct && lessonPosition && onReviewLesson && <button type="button" className="subtle-button"
                    onClick={() => onReviewLesson(lessonPosition)}>{labels.reviewLesson}</button>}
                </div>
              </details>
            </li>;
          })}
        </ol>
      </> : question && answers ? <>
        <div className="assessment-progress">
          <span>{labels.item} {numbers.format(position + 1)} {labels.of} {numbers.format(questions.length)}</span>
          <progress value={position + 1} max={questions.length}
            aria-label={labels.item + " " + numbers.format(position + 1) + " " + labels.of + " " + numbers.format(questions.length)} />
        </div>
        {position === 0 && <p className="assessment-intro">{labels.intro}</p>}
        <h3 ref={heading} tabIndex={-1} className="assessment-prompt">{question.prompt}</h3>
        <fieldset className="assessment-question-area" aria-label={question.skill} disabled={busy}>
          <ArrayQuestion key={question.id} question={question} answer={answers[position]} onAnswer={changeAnswer} labels={labels} />
        </fieldset>
      </> : assessment.isPending ? <ActivityLoading label={labels.loading} /> : null}
      {error && <div className="assessment-error">
        <p role="alert">{error.message}</p><button className="secondary-button" type="button" aria-disabled={busy || assessment.isFetching || undefined}
          onClick={() => { if (!assessment.isFetching) void reload(); }}>
          {recovering ? labels.loading : pendingSave ? labels.retry : labels.reload}
        </button>
      </div>}
    </div>
  </Dialog>;
}
