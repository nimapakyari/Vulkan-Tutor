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

export function completeCourseChapters<T extends { title: string; goal?: string; lessons: { title: string }[]; chapters?: CanonicalChapter[] }>(
  outline: T,
): T & { chapters: CanonicalChapter[] } {
  if (outline.chapters?.length) return { ...outline, chapters: outline.chapters };
  const count = outline.lessons.length;
  const groups = Math.min(maxCourseChapters, Math.ceil(count / Math.min(5, maxChapterLessons)));
  const chapters = Array.from({ length: groups }, (_, index) => {
    const start = Math.floor(index * count / groups);
    const end = Math.floor((index + 1) * count / groups);
    const title = outline.lessons[start].title.slice(0, 76).replace(/[\uD800-\uDBFF]$/u, "");
    return {
      title: groups === 1 ? outline.title : `${index + 1}. ${title}`,
      objective: groups === 1 ? (outline.goal ?? outline.title).slice(0, 250) : title,
      lessonCount: end - start,
    };
  });
  return { ...outline, chapters };
}
