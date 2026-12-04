import { ArrowRight, Check, CheckCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LoaderGrid } from "../../ui/LoaderGrid";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";

const copy = {
  en: {
    building: "Building next lesson", undo: "Mark lesson incomplete", completed: "Completed",
    next: "Continue to next lesson", nextTitle: "Next lesson", course: "Complete course", chapter: "Finish chapter",
    advance: "Complete and continue", mark: "Mark lesson complete",
  },
  fa: {
    building: "در حال ساخت درس بعد", undo: "بازگردانی وضعیت تکمیل درس", completed: "تکمیل شد",
    next: "ادامه به درس بعد", nextTitle: "درس بعد", course: "تکمیل دوره", chapter: "پایان فصل",
    advance: "تکمیل درس و ادامه", mark: "تکمیل درس",
  },
};

export function LessonCompletion({ completed, buildingNext, onChange, onNext, nextLabel, completesCourse, completesChapter,
  onFinishCourse, teachingLanguage = "en" }: {
  completed: boolean; buildingNext: boolean; onChange: (completed: boolean) => Promise<number | undefined>; onNext?: () => void; nextLabel?: string;
  completesCourse?: boolean; completesChapter?: boolean;
  onFinishCourse: (completedCount: number | undefined) => boolean; teachingLanguage?: TeachingLanguage;
}) {
  const labels = copy[teachingLanguage];
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function complete() {
    setPending(true);
    setError("");
    try {
      const count = await onChange(!completed);
      if (mounted.current && !completed && !onFinishCourse(count)) onNext?.();
    } catch (failure) { setError((failure as Error).message); }
    finally { setPending(false); }
  }
  return <div className="lesson-completion" dir={teachingLanguage === "fa" ? "rtl" : undefined}>
    <div className="completion-actions">
      {buildingNext && <span className="completion-building" role="status"><LoaderGrid />{labels.building}</span>}
      {completed ? <>
        <button type="button" className="completion-status" data-control="quiet" aria-label={labels.undo} title={labels.undo}
          disabled={pending} onClick={complete}><CheckCheck size={17} />{labels.completed}</button>
        {onNext && <button className="completion-forward" data-control="primary" aria-label={nextLabel ?? labels.next}
          title={nextLabel ?? labels.nextTitle} onClick={onNext}><ArrowRight className="course-directional-icon" size={17} /></button>}
      </> : <button type="button" className="lesson-completion-button" data-control="primary" disabled={pending} aria-busy={pending} onClick={complete}>
        <Check size={16} />{completesChapter ? labels.chapter : completesCourse ? labels.course : onNext ? labels.advance : labels.mark}
        {(completesChapter || completesCourse || onNext) && <ArrowRight className="course-directional-icon" size={16} />}
      </button>}
    </div>
    {error && <p className="error-text" role="alert">{error}</p>}
  </div>;
}
