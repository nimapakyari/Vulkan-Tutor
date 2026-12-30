import type { LessonSummary, Memory } from "../../types";
import { BidiText } from "../study/BidiText";
import { coursePath, type PlannedStep } from "../study/coursePath";

function ProgressRow({ title, value, total, practice = false }: {
  title: string; value: number; total: number; practice?: boolean;
}) {
  const summary = practice ? `${value} correct in ${total} ${total === 1 ? "attempt" : "attempts"}` : `${value} / ${total}`;
  return <label>
    <span dir="auto"><BidiText text={title} /></span>
    <small>{summary}</small>
    {total > 0 && <progress className="resume-steps" value={value} max={total} />}
  </label>;
}

export function ProgrammingProgress({ lessons, upcoming = [], skills = [] }: {
  lessons: LessonSummary[]; upcoming?: PlannedStep[]; skills?: Memory["skills"];
}) {
  const { rows, chapters, completed } = coursePath(lessons, upcoming);
  return <div className="program-progress-body">
    <strong>{completed} of {rows.length} lessons complete</strong>
    {chapters.map(({ key, chapter, rows, done }) => <ProgressRow key={key} title={chapter?.title ?? "Lessons"}
      total={rows.length} value={done} />)}
    {skills.length > 0 && <section>
      <h3>Recent practice</h3>
      {skills.map(skill => <ProgressRow key={skill.skill} title={skill.skill} value={skill.correct} total={skill.attempts} practice />)}
    </section>}
  </div>;
}
