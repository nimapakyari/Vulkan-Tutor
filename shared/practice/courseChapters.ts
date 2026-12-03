import { maxChapterLessons, type CourseOutline } from "../contracts/course.ts";
import { courseChapterRanges } from "../course/chapters.ts";

export function withSingleChapter(outline: CourseOutline): CourseOutline {
  if (outline.chapters?.length || outline.lessons.length > maxChapterLessons) return outline;
  return { ...outline, chapters: [{ title: outline.title, objective: outline.goal.slice(0, 320), lessonCount: outline.lessons.length }] };
}

export function courseChapters(outline: CourseOutline) {
  const chapters = outline.chapters ?? [{ title: outline.title, objective: outline.goal, lessonCount: outline.lessons.length }];
  return courseChapterRanges(chapters, outline.lessons.length).map(({ start, through }, index) => {
    const chapter = chapters[index];
    return { title: chapter.title, objective: chapter.objective ?? outline.lessons[start]?.objective ?? outline.goal,
      lessonCount: through - start, number: index + 1, start, end: through };
  });
}

export function lessonChapter(outline: CourseOutline, buildId: string, index: number) {
  if (!outline.chapters?.length) return;
  const chapter = courseChapters(outline).find(({ start, end }) => index >= start && index < end);
  if (!chapter) return;
  return { id: buildId + ":" + chapter.number, title: chapter.title, objective: chapter.objective,
    count: chapter.lessonCount, position: index - chapter.start + 1 };
}

export type LessonChapter = NonNullable<ReturnType<typeof lessonChapter>>;
