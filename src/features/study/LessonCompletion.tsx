import { ArrowRight, Check, CheckCheck } from "lucide-react";
import { useContext, useId, useLayoutEffect, useRef, useState } from "react";
import { LoaderGrid } from "../../ui/LoaderGrid";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";
import { showAnswerSpark } from "../../../shared/practice/answerFeedback";
import { PendingChecks } from "./LessonChecks";
import "./lessonCompletion.css";

type Props = {
  completed: boolean;
  count: number;
  done: number;
  motion: boolean;
  teachingLanguage: TeachingLanguage;
  buildingNext?: boolean;
  disabled?: boolean;
  label: string;
  remaining?: number;
  onConfirm?: (visible: boolean) => void;
  onPractice?: () => void;
  onUndo?: () => Promise<unknown>;
  onAdvance: (skip: boolean, active: () => boolean) => Promise<void>;
};

export function LessonCompletion({ completed, count, done, motion, teachingLanguage, buildingNext, disabled, label,
  remaining, onConfirm, onPractice, onUndo, onAdvance }: Props) {
  const checks = useContext(PendingChecks);
  const left = (remaining ?? 0) + checks.length;
  const fa = teachingLanguage === "fa";
  const progressId = useId();
  const next = useRef<HTMLButtonElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const previous = useRef(left);
  const working = useRef(false);
  const mounted = useRef(true);
  const [confirm, setConfirm] = useState(false);
  const [pulse, setPulse] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  function prompt(value: boolean) {
    setConfirm(value);
    onConfirm?.(value);
  }
  useLayoutEffect(() => {
    if (confirm) keep.current?.focus({ preventScroll: true });
  }, [confirm]);
  useLayoutEffect(() => {
    const justSolved = previous.current > 0 && !left;
    previous.current = left;
    if (left) setPulse(false);
    if (!justSolved || completed || pending) return;
    if (confirm) {
      prompt(false);
      if (keep.current?.parentElement?.contains(document.activeElement)) requestAnimationFrame(() => next.current?.focus({ preventScroll: true }));
    }
    if (document.hidden || !motion || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setPulse(true);
    showAnswerSpark(next.current ?? undefined, 1.5);
  }, [left, completed, pending, confirm, motion]);

  function resume(returnToButton = false) {
    prompt(false);
    if (!returnToButton && remaining && onPractice) return onPractice();
    const id = checks[0];
    if (!returnToButton && id && !document.getElementById(id)) {
      next.current?.closest("article")?.querySelector<HTMLButtonElement>(`[data-practice-target="${CSS.escape(id)}"]`)?.click();
    }
    requestAnimationFrame(() => {
      if (!mounted.current) return;
      const target = !returnToButton && id ? document.getElementById(id) : null;
      const details = target?.closest("details");
      if (details) details.open = true;
      (target ?? next.current)?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "nearest" });
    });
  }
  async function act(intent: "continue" | "skip" | "undo") {
    if (working.current) return;
    setError("");
    if (intent === "continue" && !completed && left) return prompt(true);
    working.current = true;
    setPending(true);
    try {
      if (intent === "undo") await onUndo?.();
      else await onAdvance(intent === "skip" && !completed && left > 0, () => mounted.current);
      if (mounted.current) {
        prompt(false);
        if (intent !== "continue") next.current?.focus({ preventScroll: true });
      }
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message :
        fa ? "پیشرفت ذخیره نشد. دوباره تلاش کن." : "Progress couldn’t be saved. Try again.");
    } finally {
      working.current = false;
      if (mounted.current) setPending(false);
    }
  }

  return <div className="lesson-completion" dir={fa ? "rtl" : "ltr"} data-motion={motion ? "on" : "off"}>
    {error && <p className="error-text" role="alert">{error}</p>}
    {buildingNext && <span className="completion-building" role="status"><LoaderGrid />
      {fa ? "در حال آماده‌سازی درس بعد" : "Preparing the next lesson"}</span>}
    <div className="completion-actions">
      {completed && onUndo && <button type="button" className="completion-status" data-control="quiet"
        aria-label={fa ? "بازگردانی وضعیت تکمیل درس" : "Mark lesson incomplete"} title={fa ? "بازگردانی وضعیت تکمیل درس" : "Mark lesson incomplete"}
        disabled={pending} onClick={() => void act("undo")}><CheckCheck size={17} />{fa ? "تکمیل شد" : "Completed"}</button>}
      <div className="completion-switch">
        <button type="button" ref={next} data-lesson-advance="" className="lesson-completion-button" data-ready-pulse={pulse || undefined}
          inert={confirm} aria-hidden={confirm || undefined} onAnimationEnd={event => {
            if (event.target === event.currentTarget && !event.nativeEvent.pseudoElement) setPulse(false);
          }} disabled={pending || disabled} aria-label={label} aria-describedby={progressId}
          aria-busy={pending || undefined} onClick={() => void act("continue")}>
          <i className="completion-fill" aria-hidden="true" style={{ transform: "scaleX(" + Math.min(1, done / Math.max(1, count)) + ")" }} />
          <span>{label}</span>
          {count > 1 && <span className="completion-count" dir="ltr" aria-hidden="true">{done} / {count}</span>}
          <span className="screen-reader-only" id={progressId}>{fa ? `${done} از ${count} درس کامل شد` : `${done} of ${count} lessons complete`}</span>
          {pending ? <LoaderGrid /> : disabled ? <Check size={18} /> : <ArrowRight size={18} aria-hidden="true" />}
        </button>
        <div className="completion-skip" role="group" aria-label={fa ? "تمرین‌های ناتمام" : "Unfinished activities"}
          inert={!confirm} aria-hidden={!confirm || undefined} onKeyDown={event => {
            if (event.key === "Escape" && !pending) { event.stopPropagation(); resume(true); }
          }}>
          <p>{fa ? "تمرین این درس را هنوز کامل نکرده‌ای." : "You haven’t finished this lesson’s practice yet."}</p>
          <button type="button" className="completion-keep" ref={keep} disabled={pending} onClick={() => resume()}>{fa ? "ادامهٔ تمرین" : "Keep practicing"}</button>
          <button type="button" className="subtle-button" disabled={pending} onClick={() => void act("skip")}>{fa ? "رد کردن" : "Skip"}</button>
        </div>
      </div>
    </div>
  </div>;
}
