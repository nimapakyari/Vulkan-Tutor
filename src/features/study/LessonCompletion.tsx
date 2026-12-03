import { ArrowRight, Check, CheckCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LoaderGrid } from "../../ui/LoaderGrid";

export function LessonCompletion({ completed, buildingNext, onChange, onNext }: {
  completed: boolean; buildingNext: boolean; onChange: (completed: boolean) => Promise<void>; onNext?: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function complete() {
    setPending(true);
    setError("");
    try {
      await onChange(!completed);
      if (mounted.current && !completed) onNext?.();
    } catch (failure) { setError((failure as Error).message); }
    finally { setPending(false); }
  }
  return <div className="lesson-completion">
    <div className="completion-actions">
      {buildingNext && <span className="completion-building" role="status"><LoaderGrid />Building next lesson</span>}
      {completed ? <>
        <button type="button" className="completion-status" data-control="quiet" aria-label="Mark lesson incomplete" title="Mark incomplete" disabled={pending} onClick={complete}><CheckCheck size={17} />Completed</button>
        {onNext && <button className="completion-forward" data-control="primary" aria-label="Continue to next lesson" title="Next lesson" onClick={onNext}><ArrowRight size={17} /></button>}
      </> : <button type="button" className="lesson-completion-button" data-control="primary" disabled={pending} aria-busy={pending} onClick={complete}>
        <Check size={16} />{onNext ? "Complete and continue" : "Mark lesson complete"}{onNext && <ArrowRight size={16} />}
      </button>}
    </div>
    {error && <p className="error-text" role="alert">{error}</p>}
  </div>;
}
