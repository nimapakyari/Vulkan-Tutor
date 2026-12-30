import { Check, ExternalLink, LockKeyhole, Play } from "lucide-react";
import { Dialog } from "../../ui/Dialog";
import { courseChapters } from "../../../shared/practice/courseChapters";
import type { CourseOutline } from "../../../shared/contracts/course";
import type { LessonSummary } from "../../types";

export function CourseMap({outline,lessons,lessonId,onSelect,onClose}:{
  outline:CourseOutline;lessons:LessonSummary[];lessonId?:string;onSelect:(id:string)=>void;onClose:()=>void;
}) {
  const ready=lessons.toReversed();
  const chapters=courseChapters(outline);
  return <Dialog open title={outline.title} className="lv-roadmap" onClose={onClose}>
    <p>{outline.goal}</p>
    {chapters.map(({start,end,title,objective,number})=>{
      const chapter=outline.chapters?.[number-1];
      const steps=outline.lessons.slice(start,end);
      const minutes=steps.reduce((sum,step)=>sum+(step.minutes || 5),0);
      const estimated=steps.some(step=>!step.minutes);
      const complete=ready.slice(start,end).filter(step=>step.completed).length;
      const active=ready.slice(start,end).some(lesson=>lesson.id===lessonId);
      return <section key={start}>
        <small>Chapter {number} · {steps.length} {steps.length===1?"step":"steps"} · {estimated ? "Estimate" : "About"} {minutes} min · {complete} completed</small>
        <h3>{title}</h3>
        <p>{objective}</p>
        {!complete && <small>No steps completed yet</small>}
        {chapter?.project && <p><strong>Project</strong> · {chapter.project}</p>}
        {chapter?.checkpoint && chapter.checkpoint!==objective && <p><strong>Ready when</strong> · {chapter.checkpoint}</p>}
        <details open={active}>
          <summary>Steps and skills</summary>
          {steps.map((step,i)=>{
            const lesson=ready[start+i];
            const current=lesson?.id===lessonId && !!lesson;
            return <button key={i} type="button" disabled={!lesson} aria-current={current?"step":undefined}
              onClick={()=>{if (lesson) onSelect(lesson.id);}}>
              {lesson?.completed ? <Check aria-label="Completed"/> : lesson ? <Play aria-label="Available"/> : <LockKeyhole aria-label="Planned"/>}
              <span>{lesson?.title || step.title}<small>{step.learning?.skill || (lesson?.objective ?? step.objective)}</small></span>
            </button>;
          })}
        </details>
        {!!chapter?.sources?.length && <ul>{chapter.sources.map(({index,reason})=>{
          const ref=outline.references?.[index];
          const date=ref?.discovery?.updated || ref?.discovery?.published || ref?.discovery?.pushed;
          return ref && <li key={index}><a href={ref.url} target="_blank" rel="noreferrer">{ref.title} <ExternalLink size={14}/></a>
            <small>{reason}{date && " · "+date}</small></li>;
        })}</ul>}
      </section>;
    })}
    {outline.references?.length && !outline.chapters?.some(c=>c.sources?.length) ?
      <ul>{outline.references.map(ref=><li key={ref.url}><a href={ref.url} target="_blank" rel="noreferrer">{ref.title}</a></li>)}</ul> : null}
    {!!outline.research?.unavailable?.length && <p>Couldn’t verify {outline.research.unavailable.join(", ")}.</p>}
  </Dialog>;
}
