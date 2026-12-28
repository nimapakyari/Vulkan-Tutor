import { ArrowLeft, ArrowRight, Pencil } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { preferenceLabels, withPreferences, type IntakeQuestion } from "../../../shared/course/learningPreferences";

type Props = {
  questions: IntakeQuestion[];
  goal: string;
  onReturn: (revised?: string) => void;
};

export function CourseIntake({ questions, goal, onReturn }: Props) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>(() => questions.map(() => ""));
  const [editing, setEditing] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const questionId = useId();
  const item = questions[step];
  const reviewing = !item;
  const revised = withPreferences(goal, answers);
  const canApply = revised.length <= 3500 && answers.some(Boolean);

  useLayoutEffect(() => {
    const body = heading.current?.closest(".dialog-body");
    if (body) body.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  function next(skip: boolean) {
    if (skip) setAnswers(previous => previous.map((value, i) => i === step ? "" : value));
    setStep(editing ? questions.length : step + 1);
    setEditing(false);
  }

  return <section className="course-intake">
    <div key={step} className="intake-step ui-panel-arrive">
      <h3 id={questionId} ref={heading} tabIndex={-1}>
        {!reviewing && <small>{step + 1} / {questions.length} · {preferenceLabels[step]}</small>}
        <bdi>{reviewing ? "Review your answers" : item.question}</bdi>
      </h3>
      {reviewing ? <>
        {answers.map((answer, index) => <button type="button" className="intake-review" key={index}
          onClick={() => { setStep(index); setEditing(true); }}>
          <span><small>{preferenceLabels[index]}</small><bdi>{answer || "Skipped"}</bdi></span>
          <Pencil size={15} aria-hidden="true" />
        </button>)}
        {revised.length > 3500 && <p role="alert" className="error-text">Your prompt is {revised.length - 3500} characters over the limit. Skip an answer or shorten your prompt.</p>}
      </> : <div role="radiogroup" aria-labelledby={questionId} className="intake-choices">
        {item.choices.map(choice => <label key={choice}>
          <input type="radio" name={questionId} checked={answers[step] === choice}
            onChange={() => setAnswers(previous => previous.map((value, i) => i === step ? choice : value))} />
          <bdi>{choice}</bdi>
        </label>)}
      </div>}
    </div>
    <div className="intake-actions">
      <button type="button" className="intake-back" onClick={() => {
        if (!step && !editing) onReturn();
        else { setStep(editing ? questions.length : step - 1); setEditing(false); }
      }}><ArrowLeft size={16} aria-hidden="true" />Back</button>
      {reviewing ? <>
        <button type="button" className="intake-skip" onClick={() => onReturn()}>Discard</button>
        <button type="button" className="primary-button" disabled={!canApply} onClick={() => onReturn(revised)} aria-label="Apply to prompt">Apply</button>
      </> : <>
        <button type="button" className="intake-skip" onClick={() => next(true)}>Skip</button>
        <button type="button" className="primary-button" disabled={!answers[step]} onClick={() => next(false)}>
          {editing || step === questions.length - 1 ? "Review" : "Next"} <ArrowRight size={16} aria-hidden="true" />
        </button>
      </>}
    </div>
  </section>;
}
