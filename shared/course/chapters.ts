import { maxChapterLessons, maxCourseChapters } from "./length.ts";

type CanonicalChapter = { title: string; objective: string; lessonCount: number };
type EndpointChapter = { title: string; objective?: string; through: number };
export type CourseChapter = CanonicalChapter | EndpointChapter;
export type CourseChapterRange = { title?: string; start: number; through: number };

export function normalizeCourseChapters(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  let previous = 0;
  return value.map(chapter => {
    if (!chapter || typeof chapter !== "object") return chapter;
    const { through, lessonCount, title, objective } = chapter;
    if (Number.isInteger(lessonCount)) {
      previous += lessonCount;
      return chapter;
    }
    if (!Number.isInteger(through)) return chapter;
    const converted = { title, objective: objective ?? title, lessonCount: through - previous };
    previous = through;
    return converted;
  });
}

export function courseChapterRanges(chapters: CourseChapter[] | undefined, count: number): CourseChapterRange[] {
  if (!chapters?.length) return count ? [{ start: 0, through: count }] : [];
  let start = 0;
  return chapters.map(chapter => {
    const through = "through" in chapter ? chapter.through : start + chapter.lessonCount;
    const range = { title: chapter.title, start, through };
    start = through;
    return range;
  });
}

export function courseChapterIssue(chapters: CourseChapter[], count: number) {
  const ranges = courseChapterRanges(chapters, count);
  if (ranges.some(({ start, through }) => through <= start || through > count)) {
    return "Chapter endpoints must increase and stay within the lesson list.";
  }
  const titles = chapters.map(({ title }) => title.normalize("NFKC").replace(/\s+/gu, " ").toLowerCase());
  if (new Set(titles).size !== titles.length) return "Give each chapter a distinct title.";
  if (ranges.at(-1)?.through !== count) return "The last chapter endpoint must equal the total lesson count.";
}

type PlannedLesson = { title: string; objective?: string; learning?: { phase: string } };

// Only used when the planner omitted chapter boundaries. Prefer closing after
// an independent attempt to cutting in the middle of the worked example.
function chapterEnd(lessons: PlannedLesson[], start: number, remaining: number, groups: number) {
  if (remaining === 1) return lessons.length;
  const first = Math.max(start + 2, lessons.length - (remaining - 1) * maxChapterLessons);
  const last = Math.min(start + maxChapterLessons, lessons.length - (remaining - 1) * 2);
  const evenSplit = Math.floor((groups - remaining + 1) * lessons.length / groups);
  const ideal = Math.max(first, Math.min(last, evenSplit));
  let best = ideal;
  let bestScore = 0;
  for (let end = Math.max(first, ideal - 2); end <= Math.min(last, ideal + 2); end++) {
    const transfer = lessons[end - 1].learning?.phase === "transfer";
    const newSkill = lessons[end].learning?.phase === "model";
    const score = (transfer ? 4 : 0) + (newSkill ? 3 : 0) - Math.abs(end - ideal);
    if (score > bestScore) { best = end; bestScore = score; }
  }
  return best;
}

export function completeCourseChapters<T extends { title: string; goal?: string; lessons: PlannedLesson[]; chapters?: CanonicalChapter[] }>(
  outline: T,
): T & { chapters: CanonicalChapter[] } {
  if (outline.chapters?.length) return { ...outline, chapters: outline.chapters };
  const count = outline.lessons.length;
  const groups = Math.min(maxCourseChapters, Math.ceil(count / Math.min(5, maxChapterLessons)));
  let end = 0;
  const chapters = Array.from({ length: groups }, (_, index) => {
    const start = end;
    end = chapterEnd(outline.lessons, start, groups - index, groups);
    const title = outline.lessons[start].title.slice(0, 76).replace(/[\uD800-\uDBFF]$/u, "");
    const outcome = groups === 1 ? outline.goal ?? outline.title : outline.lessons[end - 1].objective ?? title;
    return {
      title: groups === 1 ? outline.title : `${index + 1}. ${title}`,
      objective: outcome.slice(0, 250).replace(/[\uD800-\uDBFF]$/u, ""),
      lessonCount: end - start,
    };
  });
  return { ...outline, chapters };
}
