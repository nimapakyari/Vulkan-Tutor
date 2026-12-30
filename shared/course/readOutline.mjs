import { courseChaptersSchema, courseSubjects, maxChapterLessons, outlineSchema } from "../contracts/course.ts";
import { normalizePlannedInteraction, planSceneReuse } from "../practice/plannedScene.mjs";
import { readModelJsonObject } from "../model/readJsonObject.mjs";
import { completeCourseChapters, normalizeCourseChapters } from "./chapters.ts";

const lessonTitle = (value) => value.trim().replace(/^\p{Nd}+[.)\-:]\s+/u, "");

// A compact roadmap has no lesson content beyond a possible opening lesson.
// Fix small addition errors locally instead of regenerating the whole plan.
function fitRoadmap(chapters, options) {
  const target = options?.lessonCount;
  if (!Number.isInteger(target) || target <= maxChapterLessons || options.lessonCountMode === "approximate") return;
  const delta = target - chapters.reduce((sum, chapter) => sum + chapter.lessonCount, 0);
  if (!delta || Math.abs(delta) > target / 10) return;
  // At most one unwritten slot per chapter. Keep every chapter and each title.
  const step = Math.sign(delta);
  const candidates = chapters.filter(({ lessonCount }) => step > 0 ? lessonCount < maxChapterLessons : lessonCount > 1)
    .sort((a, b) => step * (a.lessonCount - b.lessonCount));
  if (candidates.length < Math.abs(delta)) return;
  for (const chapter of candidates.slice(0, Math.abs(delta))) chapter.lessonCount += step;
}

export function readPlannedCourse(text, { reportIssue = () => {}, completeChapters = false, positions, checkAvailability, courseOptions } = {}) {
  const marker = /^[ \t]*:::plan\b[ \t]*/m.exec(text);
  const header = readModelJsonObject(marker ? text.slice(marker.index + marker[0].length) : text, 90_000);
  if (!header) { reportIssue("The reply must start with a complete :::plan JSON object."); return null; }
  let raw;
  try { raw = JSON.parse(header); } catch { reportIssue("The :::plan block must contain valid JSON."); return null; }
  if (raw && typeof raw.subject === "string" && !courseSubjects.includes(raw.subject)) delete raw.subject;
  const chapters = courseChaptersSchema.safeParse(normalizeCourseChapters(raw?.chapters));
  if (chapters.success && (raw.lessons === undefined || Array.isArray(raw.lessons))) {
    raw.chapters = chapters.data;
    const provided = raw.lessons ?? [];
    if (completeChapters && !positions && provided.length <= 1) fitRoadmap(raw.chapters, courseOptions);
    const total = raw.chapters.reduce((sum, chapter) => sum + chapter.lessonCount, 0);
    if (provided.length < total && total > maxChapterLessons) {
      raw.lessons = [
        ...provided,
        ...Array.from({ length: total - provided.length }, (_, index) => {
          const title = "Lesson " + (provided.length + index + 1);
          return { title, objective: title, deferred: true, deferredTitle: true };
        }),
      ];
    }
  }
  if (Array.isArray(raw?.lessons)) {
    if (chapters.success) {
      raw.lessons = raw.lessons.map(lesson => typeof lesson === "string" ?
        { title: lesson, objective: lesson, deferred: true } : lesson);
    }
    const originalPositions = positions?.length === raw.lessons.length ? positions : undefined;
    raw.lessons.forEach((lesson, index) => normalizePlannedInteraction(lesson?.scenePlan, originalPositions?.[index] ?? index));
  }
  const parsed = outlineSchema.safeParse(raw);
  if (!parsed.success) {
    reportIssue(parsed.error.issues.slice(0, 3).map(issue => `${issue.path.join(".")}: ${issue.message}`).join("\n"));
    return null;
  }
  const originalPositions = positions?.length === parsed.data.lessons.length ? positions : undefined;
  const environments = new Map();
  const lessons = parsed.data.lessons.map((lesson, index) => {
    const plan = lesson.scenePlan;
    const position = originalPositions?.[index] ?? index;
    for (const scene of plan?.sceneSlots?.map(slot => slot.scene) ?? [plan?.scene]) planSceneReuse(scene, position, environments);
    return { ...lesson, title: lessonTitle(lesson.title),
      ...(lesson.learning && { learning: { ...lesson.learning,
        prerequisites: lesson.learning.prerequisites?.filter(number => number <= position),
        recallFrom: lesson.learning.recallFrom && lesson.learning.recallFrom <= position ? lesson.learning.recallFrom : undefined,
      } }),
    };
  });
  const namedChapters = parsed.data.chapters?.map(chapter => ({ ...chapter, title: lessonTitle(chapter.title) }));
  if (namedChapters?.some(chapter => !chapter.title) || lessons.some((lesson) => !lesson.title) ||
      new Set(lessons.map((lesson) => lesson.title.normalize("NFKC").toLowerCase())).size !== lessons.length) {
    reportIssue("Use a distinct, meaningful title for every lesson.");
    return null;
  }
  const outline = { ...parsed.data, ...(namedChapters && { chapters: namedChapters }), lessons, memory: parsed.data.memory ?? [] };
  const issue = checkAvailability?.(outline);
  if (issue) { reportIssue(issue); return null; }
  return completeChapters ? completeCourseChapters(outline) : outline;
}
