import { ArrowRight, Check, CheckCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LoaderGrid } from "../../ui/LoaderGrid";

export function LessonCompletion({ completed, buildingNext, onChange, onNext, nextLabel, completesCourse, onFinishCourse }: {
  completed: boolean; buildingNext: boolean; onChange: (completed: boolean) => Promise<number | undefined>; onNext?: () => void; nextLabel?: string;
  completesCourse?: boolean; onFinishCourse: (completedCount: number | undefined) => boolean;
}) {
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
  return <div className="lesson-completion">
    <div className="completion-actions">
      {buildingNext && <span className="completion-building" role="status"><LoaderGrid />Building next lesson</span>}
      {completed ? <>
        <button type="button" className="completion-status" data-control="quiet" aria-label="Mark lesson incomplete" title="Mark incomplete" disabled={pending} onClick={complete}><CheckCheck size={17} />Completed</button>
        {onNext && <button className="completion-forward" data-control="primary" aria-label={nextLabel ?? "Continue to next lesson"} title={nextLabel ?? "Next lesson"} onClick={onNext}><ArrowRight size={17} /></button>}
      </> : <button type="button" className="lesson-completion-button" data-control="primary" disabled={pending} aria-busy={pending} onClick={complete}>
        <Check size={16} />{completesCourse ? "Complete course" : onNext ? "Complete and continue" : "Mark lesson complete"}
        {(completesCourse || onNext) && <ArrowRight size={16} />}
      </button>}
    </div>
    {error && <p className="error-text" role="alert">{error}</p>}
  </div>;
}
