import { DictatedField } from "./DictatedField";
import { ArrowRight, ChevronUp, Pencil } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { LessonChapter } from "../../../shared/practice/courseChapters";
import { DashboardField } from "../courses/DashboardField";
import { BidiText } from "./BidiText";

export function ChapterOpening({ chapter, total, motion, onStart, onBuild, building = false, failure, onBack }: {
  chapter: LessonChapter; total: number; motion: boolean; onStart?: () => void;
  onBuild?: (instruction: string) => Promise<void>; building?: boolean; failure?: string; onBack?: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const disclosure = useRef<HTMLButtonElement>(null);
  const instructionsId = useId();
  const [customizing, setCustomizing] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { if (customizing) field.current?.focus({ preventScroll: true }); }, [customizing]);
  const busy = building || submitting;
  return <section className="chapter-opening" aria-label="Chapter overview">
    <DashboardField motion={motion} working={busy} engaged={customizing} />
    <div className="chapter-opening-copy">
      <h1 ref={heading} tabIndex={-1} dir="auto"><BidiText text={chapter.title} /></h1>
      <p dir="auto"><BidiText text={chapter.objective} /></p>
      {onBuild ? <form className="chapter-build-form" onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        setSubmitting(true);
        setError("");
        try { await onBuild(instruction); }
        catch (reason) { setError((reason as Error).message); }
        finally { setSubmitting(false); }
      }}>
        <div className="chapter-instructions" id={instructionsId} hidden={!customizing}>
          <DictatedField label="Dictate chapter instructions" disabled={busy || !customizing}>
            <label className="prompt-field"><span>Instructions <small className="field-optional">Optional</small></span>
              <textarea ref={field} rows={2} placeholder="What would you like to change or practise more?" dir="auto"
                maxLength={1800} value={instruction} disabled={busy} onChange={event => setInstruction(event.target.value)}
                onKeyDown={event => {
                  if (event.key === "Escape" && !event.nativeEvent.isComposing && !busy) {
                    event.preventDefault();
                    setCustomizing(false);
                    disclosure.current?.focus({ preventScroll: true });
                  }
                }} />
            </label>
          </DictatedField>
        </div>
        <div className="chapter-actions">
          <button type="submit" className="primary-button" disabled={busy}>
            {busy ? "Building…" : total > 1 ? "Build chapter" : "Build lessons"} <ArrowRight size={17} aria-hidden="true" />
          </button>
          <button ref={disclosure} type="button" className="subtle-button" disabled={busy} aria-controls={instructionsId}
            aria-expanded={customizing} onClick={() => setCustomizing(open => !open)}>
            {customizing ? <><ChevronUp size={15} aria-hidden="true" />Hide instructions</> :
              <><Pencil size={15} aria-hidden="true" />Add instructions</>}
          </button>
          {onBack && <button type="button" className="subtle-button" onClick={onBack}>Back to lesson</button>}
        </div>
        {busy && <p className="chapter-build-status" role="status">Preparing the first lesson</p>}
        {(error || failure) && <p className="error-text" role="alert">{error || failure}</p>}
      </form> : <button type="button" className="primary-button" onClick={onStart}>{total > 1 ? "Start chapter" : "Start course"} <ArrowRight size={17} aria-hidden="true" /></button>}
    </div>
  </section>;
}
