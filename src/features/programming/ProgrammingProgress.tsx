import type { LessonSummary, Memory } from "../../types";
import { BidiText } from "../study/BidiText";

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

export function ProgrammingProgress({ lessons, skills = [] }: { lessons: LessonSummary[]; skills?: Memory["skills"] }) {
  const chapters = new Map<string | undefined, { title: string; total: number; value: number }>();
  let complete = 0;
  // Lessons arrive newest first. Count once, even for courses with hundreds of lessons.
  for (let i = lessons.length - 1; i >= 0; i--) {
    const { chapter, completed } = lessons[i];
    const item = chapters.get(chapter?.id) ?? { title: chapter?.title ?? "Lessons", total: 0, value: 0 };
    item.total++;
    if (completed) { item.value++; complete++; }
    chapters.set(chapter?.id, item);
  }

  return <div className="program-progress-body">
    <strong>{complete} of {lessons.length} lessons complete</strong>
    {Array.from(chapters, ([id, item]) => <ProgressRow key={id ?? "single"} {...item} />)}
    {skills.length > 0 && <section>
      <h3>Recent practice</h3>
      {skills.map(skill => <ProgressRow key={skill.skill} title={skill.skill} value={skill.correct} total={skill.attempts} practice />)}
    </section>}
  </div>;
}
