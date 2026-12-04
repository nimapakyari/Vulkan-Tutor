import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, ListChecks, RotateCcw } from "lucide-react";
import type { ArrayAssessment, ArrayAssessmentAnswer, ArrayAssessmentQuestion, ArrayAssessmentUpdate } from "../../../shared/contracts/programmingAssessment";
import { json, post } from "../../app/apiClient";
import { Dialog, openFromButton } from "../../ui/Dialog";
import { ActivityLoading } from "../practice/ActivityLoading";

const text = {
  en: {
    title: "Array chapter assessment", loading: "Opening the assessment…", retry: "Reload saved assessment",
    intro: "Work through five new array problems. Your answers are saved between questions.",
    back: "Previous", next: "Next question", submit: "See results", done: "Done", save: "Save and close",
    array: "Array values and indices", index: "Index", answer: "Number of elements or comparisons",
    order: "Selection order", clear: "Clear selection", item: "Question", of: "of", correct: "Correct", review: "Review",
    outcome: "Assessment results", saving: "Saving…", earned: "correct",
  },
  fa: {
    title: "ارزیابی فصل آرایه", loading: "در حال باز کردن ارزیابی…", retry: "بارگیری دوبارهٔ ارزیابی ذخیره‌شده",
    intro: "پنج مسئلهٔ تازهٔ آرایه را حل کن. پاسخ‌ها بین سؤال‌ها ذخیره می‌شوند.",
    back: "قبلی", next: "سؤال بعدی", submit: "دیدن نتیجه", done: "تمام", save: "ذخیره و بستن",
    array: "مقدارها و اندیس‌های آرایه", index: "اندیس", answer: "تعداد عنصر یا مقایسه",
    order: "ترتیب انتخاب", clear: "پاک کردن انتخاب", item: "سؤال", of: "از", correct: "درست", review: "نیاز به مرور",
    outcome: "نتیجهٔ ارزیابی", saving: "در حال ذخیره…", earned: "پاسخ درست",
  },
};

type Labels = typeof text.en;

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
        const picked = shape === "cell" ? answer === index : order.includes(index);
        const cell = <><span className="assessment-cell-index">{index}</span><strong>{value}</strong></>;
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
      <button className="secondary-button" type="button" disabled={!order.length} onClick={() => onAnswer(null)}>
        <RotateCcw size={15} aria-hidden="true" />{labels.clear}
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

export function ArrayChapterAssessment({ courseId, chapterId, language, open, onClose }: {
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
  const [draft, setDraft] = useState<(ArrayAssessmentAnswer | null)[]>();
  const save = useMutation({
    mutationFn: (update: ArrayAssessmentUpdate) => json<ArrayAssessment>(path, post(update)),
    onSuccess: data => { client.setQueryData(assessmentKey, data); setDraft(undefined); },
  });

  const numbers = new Intl.NumberFormat(assessmentLocale);
  const session = assessment.data?.session;
  const answers = draft ?? session?.answers;
  const position = session?.position ?? 0;
  const questions = assessment.data?.questions ?? [];
  const question = questions[position];
  const result = session?.result;
  const ready = answers?.[position] != null;
  const error = save.error ?? assessment.error;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (open && question) heading.current?.focus({ preventScroll: true });
  }, [open, question?.id, Boolean(result)]);

  function saveQuestion(next: number, submit = false, close = false) {
    if (!session || !answers || !assessment.data || save.isPending) return;
    save.mutate({ version: assessment.data.version, revision: session.revision, position: next, answers, submit }, {
      onSuccess: () => { if (close) onClose(); },
    });
  }

  function dismiss() {
    if (save.isPending) return;
    if (draft && !result && !error) {
      saveQuestion(position, false, true);
      return;
    }
    setDraft(undefined);
    save.reset();
    onClose();
  }

  function changeAnswer(answer: ArrayAssessmentAnswer | null) {
    if (!answers) return;
    setDraft(answers.map((value, index) => index === position ? answer : value));
  }

  function reload() {
    setDraft(undefined);
    save.reset();
    void assessment.refetch();
  }

  const footer = <div className="dialog-actions assessment-actions" dir={direction}>
    {result || !question ?
      <button type="button" className="secondary-button" onClick={dismiss}>{labels.done}</button> :
      <>
        <button type="button" className="secondary-button" disabled={save.isPending} onClick={dismiss}>{labels.save}</button>
        {position > 0 && <button type="button" className="secondary-button" disabled={save.isPending} onClick={() => saveQuestion(position - 1)}>
          <ArrowLeft size={16} aria-hidden="true" />{labels.back}
        </button>}
        <button type="button" className="primary-button" disabled={!ready || save.isPending} onClick={() => {
          const final = position === questions.length - 1;
          saveQuestion(final ? position : position + 1, final);
        }}>{save.isPending ? labels.saving : position === questions.length - 1 ? labels.submit : labels.next}
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </>}
  </div>;

  return <Dialog title={labels.title} open={open} onClose={dismiss} busy={save.isPending}
    lang={assessmentLocale} className="programming-assessment" footer={footer}>
    <div className="assessment-body" dir={direction}>
      {question && result ? <>
        <div className="assessment-score">
          <h3 ref={heading} tabIndex={-1}>{labels.outcome}</h3>
          <strong>{numbers.format(result.filter(item => item.correct).length)} {labels.of} {numbers.format(result.length)} {labels.earned}</strong>
        </div>
        <ol className="assessment-results">
          {questions.map(({ id, skill }, index) => <li key={id}>
            <strong>{skill}</strong>
            <span data-correct={result[index].correct}>
              {result[index].correct && <Check size={15} aria-hidden="true" />}
              {result[index].correct ? labels.correct : labels.review}
            </span>
            <p>{result[index].explanation}</p>
          </li>)}
        </ol>
      </> : question && answers ? <>
        <div className="assessment-progress">
          <span>{labels.item} {numbers.format(position + 1)} {labels.of} {numbers.format(questions.length)}</span>
          <progress value={position + 1} max={questions.length}
            aria-label={labels.item + " " + numbers.format(position + 1) + " " + labels.of + " " + numbers.format(questions.length)} />
        </div>
        {position === 0 && <p className="assessment-intro">{labels.intro}</p>}
        <h3 ref={heading} tabIndex={-1} className="assessment-prompt">{question.prompt}</h3>
        <fieldset className="assessment-question-area" aria-label={question.skill} disabled={save.isPending}>
          <ArrayQuestion key={question.id} question={question} answer={answers[position]} onAnswer={changeAnswer} labels={labels} />
        </fieldset>
      </> : assessment.isPending ? <ActivityLoading label={labels.loading} /> : null}
      {error && <div className="assessment-error" role="alert">
        <p>{error.message}</p><button className="secondary-button" type="button" onClick={reload}>{labels.retry}</button>
      </div>}
    </div>
  </Dialog>;
}
