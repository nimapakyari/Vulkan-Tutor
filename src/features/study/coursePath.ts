import type { LessonChapter } from "../../../shared/practice/courseChapters";
import type { EnglishReviewItem } from "../../../shared/subjectModules/english/study";
import type { EvidenceRecord } from "../../../shared/contracts/study";
import type { LessonSummary } from "../../types";

export type PlannedStep = { title: string; objective?: string; chapter?: LessonChapter; deferredTitle?: boolean };
export type LessonRow = PlannedStep & { number: number; id?: string; completed?: boolean; status?: string };
export type PathEvidence = EvidenceRecord[] | EnglishReviewItem[];
type Chapter = { key: string; chapter?: LessonChapter; rows: LessonRow[]; done: number };

// The API returns saved lessons newest first. An extension can add a lesson to
// a middle chapter. Count its planned steps at the end of that chapter.
export function coursePath(lessons: LessonSummary[], upcoming: PlannedStep[], nextBuildStatus?: string) {
  const chapters: Chapter[] = [];
  const byChapter = new Map<string, Chapter>();
  function add(row: LessonRow, target?: Chapter) {
    let group = target ?? chapters.at(-1);
    if (!group || group.chapter?.id !== row.chapter?.id) {
      group = { key: row.chapter?.id ?? "lessons-" + chapters.length, chapter: row.chapter, rows: [], done: 0 };
      chapters.push(group);
      if (row.chapter) byChapter.set(row.chapter.id, group);
    }
    group.rows.push(row);
    if (row.completed) group.done++;
  }
  for (let i = lessons.length - 1; i >= 0; i--) {
    const { id, title, objective, chapter, completed } = lessons[i];
    add({ id, title, objective, chapter, completed, number: 0 });
  }
  upcoming.forEach(({ title, objective, chapter, deferredTitle }, index) => {
    add({ title, objective, chapter, deferredTitle, number: 0, status: index === 0 ? nextBuildStatus : undefined },
      chapter && byChapter.get(chapter.id));
  });
  const rows = chapters.flatMap(group => group.rows);
  rows.forEach((row, i) => { row.number = i + 1; });
  return { rows, chapters, completed: chapters.reduce((sum, group) => sum + group.done, 0) };
}

export function nextStep(rows: LessonRow[], current?: LessonRow, chapterId?: string) {
  if (chapterId) return rows.find(row => row.chapter?.id === chapterId && !row.completed);
  if (current && !current.completed) return current;
  return rows.find(row => row.number > (current?.number ?? 0) && !row.completed) ??
    rows.find(row => !row.completed);
}

// The language notebook supplies its own scheduled reviews. Other courses
// send attempts newest first. A later success supersedes a prior miss.
export function practiceToRevisit(rows: LessonRow[], attempts: PathEvidence = []) {
  if (!attempts.length) return;
  const byId = new Map(rows.map(row => [row.id, row]));
  const seen = new Set<string>();
  for (const attempt of attempts) {
    const row = byId.get(attempt.lessonId);
    if (!row?.id) continue;
    const { skill, help } = attempt;
    if ("reason" in attempt) {
      if (row.completed) return { id: row.id, number: row.number, skill, reason: attempt.reason };
      continue;
    }
    const key = skill.normalize("NFKC").toLowerCase().replace(/[-_\s]+/gu, " ").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (!row.completed || (attempt.correct && help !== "hint" && help !== "solution")) continue;
    return { id: row.id, number: row.number, skill, reason: attempt.correct ? help : "retry" };
  }
}
