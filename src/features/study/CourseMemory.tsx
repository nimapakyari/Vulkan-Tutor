import { ProposalPanel } from "./ProposalPanel";
import { useState } from "react";
import { X } from "lucide-react";
import type { Memory, PracticeStage } from "../../types";

const stageLabels: Record<PracticeStage, string> = {
  observed: "Getting to know this skill", checking: "Needs a closer look", needs_practice: "Needs practice",
  improving: "Improving", steady: "Ready for a light review",
};
const noteNames = { goal: "Goal", preference: "Preference", difficulty: "Challenge" };
const normalizeSkill = (skill: string) => skill.normalize("NFKC").toLowerCase().replace(/[\s_-]+/g, " ").trim();
const formatSkill = (skill: string) => skill.replace(/[-_]+/g, " ");

export function CourseMemory({ memory, courseId, onEvidence, onForget }: {
  memory: Memory; courseId?: string; onEvidence: (lessonId: string) => void; onForget: (id: number) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const insightSkills = new Set(memory.profile.flatMap((insight) => insight.skill ? [normalizeSkill(insight.skill)] : []));
  const skills = memory.skills.filter((skill) => !insightSkills.has(normalizeSkill(skill.skill)));
  async function forget(id: number) {
    setError("");
    try { await onForget(id); }
    catch { setError("Unable to remove this note. Try again."); }
  }
  if (!memory.notes.length && !memory.skills.length && !memory.profile.length && !memory.evidence?.length) {
    return <p className="dialog-empty">Your tutor learns how to help as you answer exercises and share what you’re working on.</p>;
  }
  return <div className="memory-stack">
    {error && <p role="alert" className="error-text">{error}</p>}
    {memory.profile.length > 0 && <ul className="memory-list">
      {memory.profile.map((insight) => {
        const skill = insight.skill;
        const current = skill ? memory.skills.find((item) => normalizeSkill(item.skill) === normalizeSkill(skill)) : null;
        return <li key={insight.key}>
          {current && <small>{stageLabels[current.stage]}</small>}
          <p dir="auto">{insight.summary}</p>
          <p className="memory-detail" dir="auto">{current?.stage === "steady" && current.lastId > insight.lastEvidence
            ? "Recent answers show that this skill is ready for a light review." : insight.nextStep}</p>
        </li>;
      })}
    </ul>}
    {memory.notes.length > 0 && <ul className="memory-list">
      {memory.notes.map((note) => <li className="memory-row" key={note.id}>
        <div><small>{noteNames[note.kind]}</small><p dir="auto">{note.note}</p>
          {note.evidence && <details className="memory-evidence"><summary>Your words</summary><blockquote dir="auto">{note.evidence}</blockquote></details>}
        </div>
        <button className="icon-button" aria-label="Remove note" onClick={() => void forget(note.id)}><X size={15} /></button>
      </li>)}
    </ul>}
    {skills.length > 0 && <ul className="memory-list">
      {skills.map((skill) => <li className="memory-row" key={skill.skill}>
        <div><p dir="auto">{formatSkill(skill.skill)}</p><small>{stageLabels[skill.stage]}</small></div>
      </li>)}
    </ul>}
    {!!memory.evidence?.length && <details className="memory-evidence">
      <summary>Recent answers</summary>
      <ul className="memory-list">
        {memory.evidence.map((item) => <li key={item.id}>
          <small>{item.correct ? "Correct" : "Needs practice"} · {item.help === "none" ? "Independent" : item.help === "hint" ? "With a hint" : item.help === "solution" ? "After seeing the solution" : "Assistance unrecorded"}</small>
          <p dir="auto">{item.question}</p>
          <blockquote dir="auto">{item.answer}</blockquote>
          {item.misconception && <p className="memory-detail" dir="auto">{formatSkill(item.misconception)}</p>}
          <button className="subtle-button" type="button" onClick={() => onEvidence(item.lessonId)}>Open lesson</button>
        </li>)}
      </ul>
    </details>}
    {courseId && <ProposalPanel courseId={courseId} canSuggest={Boolean(memory.evidence?.some((item) => !item.correct))} />}
  </div>;
}
