import { useId, useState } from "react";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { ChevronDown, ChevronRight, RotateCcw } from "lucide-react";
import { BidiText } from "./BidiText";
import { nextStep, practiceToRevisit, type LessonRow, type PathEvidence } from "./coursePath";
import "./coursePath.css";

export function CoursePathSummary({ title, goal, rows, current, chapterId, completed, summary, evidence, onChoose, label, format }: {
  title: string; goal?: string; rows: LessonRow[]; current?: LessonRow; chapterId?: string;
  completed: number; summary: string; evidence?: PathEvidence; onChoose: (id: string) => void;
  label: (english: string, farsi: string) => string; format: Intl.NumberFormat;
}) {
  const [expanded, setExpanded] = useState(false);
  const scopeId = useId();
  const step = nextStep(rows, current, chapterId);
  const review = practiceToRevisit(rows, evidence);
  const stepText = step?.deferredTitle ? step.chapter?.objective : step?.objective || step?.title;
  const scope = goal && goal !== title && goal !== stepText ? goal.trim() : "";
  const heading = <>
    <strong dir="auto"><BidiText text={title} /></strong>
    {rows.length > 0 && <span className="lesson-picker-progress">{summary}
      {scope && <ChevronDown size={15} aria-hidden="true" />}</span>}
  </>;
  const stepLabel = step === current ? label("Lesson", "درس") : !step?.id ? label("Planned · Lesson", "در برنامه · درس") :
    current && step.number < current.number ? label("Resume lesson", "ادامهٔ درس") : label("Next · Lesson", "بعدی · درس");
  const target = step !== current ? step?.id : undefined;
  const stepContent = step && stepText && <>
    <span><b>{stepLabel} {format.format(step.number)}</b> <bdi><BidiText text={stepText} /></bdi></span>
    {target && <ChevronRight className="course-directional-icon" size={16} aria-hidden="true" />}
  </>;

  return <div className="lesson-path">
    {scope ? <>
      <Dropdown.Item className="lesson-picker-summary" aria-expanded={expanded} aria-controls={scopeId}
        aria-describedby={expanded ? scopeId : undefined} onSelect={event => {
          event.preventDefault();
          setExpanded(value => !value);
        }}>
        {heading}
        <span className="screen-reader-only">{label("Course goal", "هدف دوره")}</span>
      </Dropdown.Item>
      <div id={scopeId} inert={!expanded} className="lesson-path-scope">
        <div><Dropdown.Label className="lesson-path-description" dir="auto"><BidiText text={scope} /></Dropdown.Label></div>
      </div>
    </> : <Dropdown.Label className="lesson-picker-summary">{heading}</Dropdown.Label>}
    {rows.length > 0 && <progress aria-hidden="true" className="resume-steps" value={completed} max={rows.length} />}
    {stepContent && (target
      ? <Dropdown.Item className="lesson-path-step" onSelect={() => onChoose(target)}>{stepContent}</Dropdown.Item>
      : <Dropdown.Label className="lesson-path-step">{stepContent}</Dropdown.Label>)}
    {review && <Dropdown.Item className="lesson-path-review" onSelect={() => onChoose(review.id)}>
      <RotateCcw size={15} aria-hidden="true" />
      <span>{label("Review lesson", "مرور درس")} {format.format(review.number)}
        <span className="lesson-path-reason"> · {review.reason === "recall" ? label("Recall from memory", "از حافظه بگو") :
          review.reason === "coached" ? label("Try without help", "بدون کمک تمرین کن") :
          review.reason === "retry" ? label("Missed last time", "بار قبل درست نبود") :
          review.reason === "hint" ? label("Used a hint", "با راهنمایی") : label("Used the solution", "با دیدن پاسخ")}</span>
        <span className="lesson-path-skill" dir="auto"><BidiText text={review.skill} /></span>
      </span>
      <ChevronRight className="course-directional-icon" size={16} aria-hidden="true" />
    </Dropdown.Item>}
  </div>;
}
