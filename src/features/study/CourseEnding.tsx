import { ArrowRight, Check, GitBranch } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";
import type { CourseOutline } from "../../../shared/contracts/course";
import { DashboardField } from "../courses/DashboardField";
import { BidiText } from "./BidiText";

export function CourseEnding({ title, lessons, motion, celebrate, followUps, suggestion, onFollowUp, onFinish, onCourse, onLesson, assessmentAction, chapterTotal, teachingLanguage = "en", finishLabel }: {
  title: string; lessons: number; motion: boolean; celebrate: boolean;
  followUps?: CourseOutline["followUps"]; suggestion?: string; assessmentAction?: ReactNode; chapterTotal?: number; teachingLanguage?: TeachingLanguage; onFollowUp?: (goal?: string) => void; onFinish: () => void;
  finishLabel?: string; onCourse?: () => void; onLesson: () => void;
}) {
  const persian = teachingLanguage === "fa";
  const numbers = new Intl.NumberFormat(teachingLanguage);
  const heading = useRef<HTMLHeadingElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const surface = canvas.current;
    if (!surface || !motion || !celebrate) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches || document.hidden) return;
    let active = true;
    let clear: (() => void) | undefined;
    const stop = () => {
      if (reduced.matches || document.hidden) clear?.();
    };
    void import("canvas-confetti").then(({ default: confetti }) => {
      if (!active || reduced.matches || document.hidden) return;
      const fire = confetti.create(surface, { resize: true, disableForReducedMotion: true });
      clear = fire.reset;
      const options = { particleCount: 27, spread: 54, startVelocity: 23, gravity: .9, ticks: 110, scalar: .82,
        colors: ["#4674b3", "#9ab7eb", "#76c2b9", "#d9ab66", "#b2a1dc"] };
      void fire({ ...options, origin: { x: persian ? .21 : .79, y: .60 }, angle: persian ? 68 : 112 });
      void fire({ ...options, origin: { x: persian ? .14 : .86, y: .66 }, angle: persian ? 110 : 70 });
    }).catch(() => { /* Keep the completion page available if the optional effect fails. */ });
    reduced.addEventListener("change", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      active = false;
      reduced.removeEventListener("change", stop);
      document.removeEventListener("visibilitychange", stop);
      clear?.();
    };
  }, [celebrate, motion, persian]);

  return <section className="chapter-opening course-ending" dir={persian ? "rtl" : "ltr"} lang={teachingLanguage} aria-labelledby="course-ending-title">
    <DashboardField motion={motion} working={false} engaged={celebrate} />
    {motion && celebrate && <canvas className="course-ending-confetti" ref={canvas} aria-hidden="true" />}
    <div className="chapter-opening-copy course-ending-copy">
      <p className="course-ending-status"><Check size={16} aria-hidden="true" />
        {chapterTotal ? (persian ? `${numbers.format(lessons)} از ${numbers.format(chapterTotal)} درس تکمیل شد` :
          `${lessons} of ${chapterTotal} lessons completed`) :
          persian ? `${numbers.format(lessons)} درس تکمیل شد` : `${lessons} ${lessons === 1 ? "lesson" : "lessons"} completed`}
      </p>
      <div className="course-ending-heading">
        <h1 id="course-ending-title" ref={heading} tabIndex={-1}>
          {chapterTotal ? (persian ? "پایان فصل" : "Chapter complete") : persian ? "دوره کامل شد" : "Course complete"}
        </h1>
        <p>{chapterTotal ? <strong><BidiText text={title} /></strong> : persian ?
          <>دورهٔ <strong><BidiText text={title} /></strong> را به پایان رساندی.</> :
          <>You finished <strong><BidiText text={title} /></strong>.</>}</p>
      </div>
      <div className="chapter-actions">
        <button type="button" className="primary-button" onClick={onFinish}>{finishLabel ?? (persian ? "پایان" : "Finish")}
          <ArrowRight className="course-directional-icon" size={17} aria-hidden="true" /></button>
        {onCourse && <button type="button" className="subtle-button" onClick={onCourse}>{persian ? "بازگشت به دوره" : "Back to course"}</button>}
        <button type="button" className="subtle-button" onClick={onLesson}>{persian ? "بازگشت به درس" : "Back to lesson"}</button>
      </div>
      {followUps?.length ? <div className="course-ending-suggestion">
        <h2>{persian ? "پیشنهاد برای ادامه" : "What to learn next"}</h2>
        <ul className="course-followups">
          {followUps.map(({ title, goal }, index) => {
            const label = "follow-up-title-" + index;
            const description = "follow-up-goal-" + index;
            const copy = <span className="course-followup-copy">
              <strong id={label} dir="auto"><BidiText text={title} /></strong>
              <span id={description} dir="auto"><BidiText text={goal} /></span>
            </span>;
            return <li key={title}>{onFollowUp ? <button type="button" className="course-followup"
              aria-labelledby={label} aria-describedby={description} onClick={() => onFollowUp(goal)}>
              {copy}<ArrowRight size={17} aria-hidden="true" />
            </button> : copy}</li>;
          })}
        </ul>
      </div> : suggestion && <div className="course-ending-suggestion">
        <h2>{persian ? "پیشنهاد برای ادامه" : "What to learn next"}</h2>
        <p dir="auto"><BidiText text={suggestion} /></p>
      </div>}
      {(assessmentAction || onFollowUp && !followUps?.length) && <div className="chapter-actions">
        {assessmentAction}
        {onFollowUp && !followUps?.length && <button type="button" className="subtle-button" onClick={() => onFollowUp(suggestion)}>
          <GitBranch size={16} aria-hidden="true" /> {persian ? "ساخت دورهٔ بعدی" : "Plan a follow-up"}
        </button>}
      </div>}
    </div>
  </section>;
}
