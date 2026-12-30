import { ArrowRight, CircleCheck, GitBranch, House, Layers3 } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef } from "react";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";
import type { CourseOutline } from "../../../shared/contracts/course";
import { DashboardField } from "../courses/DashboardField";
import { LoaderGrid } from "../../ui/LoaderGrid";
import { BidiText } from "./BidiText";
import { ChapterAssessmentAction } from "./ChapterAssessmentAction";

export function StudyEnding({ title, lessons, motion, celebrate, followUps, suggestion, onFollowUp, advance, onHome,
  onAssignment, buildingNext, chapterTotal, teachingLanguage = "en" }: {
  title: string; lessons: number; motion: boolean; celebrate: boolean;
  followUps?: CourseOutline["followUps"]; suggestion?: string; chapterTotal?: number;
  teachingLanguage?: TeachingLanguage; onFollowUp?: (goal?: string) => void;
  advance?: { label: string; run: () => void }; onHome: () => void; onAssignment?: () => void; buildingNext?: boolean;
}) {
  const id = useId();
  const fa = teachingLanguage === "fa";
  const chapter = chapterTotal !== undefined;
  const complete = !chapter || lessons === chapterTotal;
  const label = (en: string, persian: string) => fa ? persian : en;
  const format = (count: number) => count.toLocaleString(teachingLanguage);
  const heading = useRef<HTMLHeadingElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const target = heading.current;
    const pane = target?.closest(".lesson-pane");
    if (pane) pane.scrollTop = 0;
    target?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const surface = canvas.current;
    if (!surface || !motion || !celebrate || !complete) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches || document.hidden) return;
    let active = true;
    let reset: (() => void) | undefined;
    void import("canvas-confetti").then(({ default: confetti }) => {
      if (!active || reduced.matches || document.hidden) return;
      const fire = confetti.create(surface, { resize: true, disableForReducedMotion: true });
      reset = fire.reset;
      void fire({ particleCount: 34, spread: 72, startVelocity: 22, gravity: .95, ticks: 105, scalar: .9,
        colors: ["#4674b3", "#9ab7eb", "#76c2b9", "#d9ab66", "#b2a1dc"],
        origin: { x: fa ? .36 : .64, y: .6 } });
    }).catch(() => {});
    const stop = () => { if (reduced.matches || document.hidden) reset?.(); };
    reduced.addEventListener("change", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      active = false;
      reduced.removeEventListener("change", stop);
      document.removeEventListener("visibilitychange", stop);
      reset?.();
    };
  }, [celebrate, complete, fa, motion]);

  return <section className="study-ending" dir={fa ? "rtl" : "ltr"} lang={teachingLanguage} aria-labelledby={id}
    data-complete={complete || undefined} data-arrive={motion || undefined}>
    <DashboardField motion={motion} working={false} engaged={celebrate && complete} />
    {motion && celebrate && complete && <canvas className="study-ending-confetti" ref={canvas} aria-hidden="true" />}
    <div className="study-ending-content">
      <div className="study-ending-progress">
        <span className="study-ending-mark" aria-hidden="true">{complete ? <CircleCheck size={21} /> : <Layers3 size={21} />}</span>
        <span>{chapter
          ? label(format(lessons) + " of " + format(chapterTotal) + " lessons completed", format(lessons) + " از " + format(chapterTotal) + " درس تکمیل شد")
          : label(format(lessons) + (lessons === 1 ? " lesson completed" : " lessons completed"), format(lessons) + " درس تکمیل شد")}</span>
      </div>
      <div className="study-ending-summary">
        <h1 id={id} ref={heading} tabIndex={-1}>
          {chapter ? complete ? label("Chapter complete", "فصل کامل شد") :
            label("You’ve reached the end of the chapter", "به پایان فصل رسیدی") : label("Course complete", "دوره کامل شد")}
        </h1>
        <p dir="auto"><BidiText text={title} /></p>
      </div>
      <div className="study-ending-actions">
        {advance ? <button type="button" className="primary-button" onClick={advance.run}>
          {advance.label}<ArrowRight className="course-directional-icon" size={17} aria-hidden="true" />
        </button> : buildingNext && <span className="study-ending-building" role="status">
          <LoaderGrid />{label("Preparing the next chapter", "در حال آماده‌سازی فصل بعد")}
        </span>}
        {chapter && onAssignment && <ChapterAssessmentAction language={teachingLanguage} onOpen={onAssignment} />}
        <button type="button" className={advance || buildingNext || onAssignment ? "subtle-button" : "primary-button"} onClick={onHome}>
          <House size={16} aria-hidden="true" />{label("Back to home", "بازگشت به خانه")}
        </button>
      </div>
      {(followUps?.length || suggestion || onFollowUp) ? <div className="study-ending-followups">
        <h2>{label("What to learn next", "پیشنهاد برای ادامه")}</h2>
        {followUps?.length ? <ul>{followUps.map(({ title: topic, goal }, index) => {
          const headingId = id + "-topic-" + index;
          const detailId = headingId + "-detail";
          const heading = <strong id={headingId} dir="auto"><BidiText text={topic} /></strong>;
          return <li key={index}>
            {onFollowUp ? <button type="button" aria-labelledby={headingId} aria-describedby={detailId} onClick={() => onFollowUp(goal)}>
              {heading}<ArrowRight className="course-directional-icon" size={16} aria-hidden="true" />
            </button> : heading}
            <p id={detailId} dir="auto"><BidiText text={goal} /></p>
          </li>;
        })}</ul> : <>
          {suggestion && <p dir="auto"><BidiText text={suggestion} /></p>}
          {onFollowUp && <button type="button" className="subtle-button" onClick={() => onFollowUp(suggestion)}>
            <GitBranch size={16} aria-hidden="true" />{label("Plan a follow-up", "ساخت دورهٔ بعدی")}
          </button>}
        </>}
      </div> : null}
    </div>
  </section>;
}
