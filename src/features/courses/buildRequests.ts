import { workspaceStorage } from "../../app/workspaceStorage";
import type { CourseOptions, CourseOutline } from "../../../shared/contracts/course";
import type { BuildState, Course } from "../../types";

export type BuildRequest = {
  requestId: string;
  courseId?: string;
  parentCourseId?: string;
  question: string;
  previousId?: string;
  previousActivity?: number;
  targetChapterId?: string;
  created: number;
  options?: CourseOptions;
  outline?: CourseOutline;
};

const prefix = "any-course-request/";
export const activeBuild = (state: BuildState | null | undefined) => state === "queued" || state === "building";
export const pausedBuild = (state: BuildState | null | undefined) => state === "failed" || state === "stopped";
export const courseReadyToFinish = (course?: Course | null) => Boolean(course?.lessonCount &&
  (!course.buildState || course.buildState === "complete") &&
  (course.buildKind === "revision" || !course.buildTotal || course.lessonCount >= course.buildTotal));
export const waitingForOpeningChapter = (course?: Course | null) => Boolean(course?.buildOpeningTotal &&
  (course.buildSettled ?? 0) < course.buildOpeningTotal && course.buildState !== "complete");
export const courseLocked = (course?: Course | null) => waitingForOpeningChapter(course) || Boolean(course && !course.buildChapterMode && (
  (!course.lessonCount && (activeBuild(course.buildState) || pausedBuild(course.buildState) || course.buildState === "waiting")) ||
  ((activeBuild(course.buildState) || course.buildState === "waiting") && course.buildSettled === 0)
));
export const requestCourseId = (request: BuildRequest) => request.courseId ?? request.requestId;

export function pendingBuildRequests(): BuildRequest[] {
  try {
    return workspaceStorage.keys().filter((key) => key.startsWith(prefix)).flatMap((key) => {
      try {
        const request = JSON.parse(workspaceStorage.getItem(key) ?? "null") as BuildRequest | null;
        return request?.requestId && typeof request.question === "string" ? [request] : [];
      } catch { return []; }
    });
  } catch { return []; }
}

export function rememberBuildRequest(request: BuildRequest, saved: boolean) {
  try {
    const key = prefix + request.requestId;
    if (saved) workspaceStorage.removeItem(key);
    else workspaceStorage.setItem(key, JSON.stringify(request));
  } catch { /* The server can still save the request when browser storage is unavailable. */ }
}

export function withPendingBuilds(courses: Course[], pending: BuildRequest[]): Course[] {
  const merged = new Map(courses.map((course) => [course.id, course]));
  for (const request of pending) {
    const id = requestCourseId(request);
    const known = merged.get(id);
    if (activeBuild(known?.buildState) || known?.buildState === "waiting" || known?.buildId === request.requestId) continue;
    const brief = request.question.replace(/\s+/g, " ").trim();
    const placeholder = {
      id, title: request.outline?.title ?? (brief.length > 74 ? brief.slice(0, 73).trimEnd() + "…" : brief), updated: request.created,
      parentCourseId: request.parentCourseId, subject: request.outline?.subject,
      subjectModule: request.outline?.subjectModule ?? request.options?.subjectModule,
      lessonCount: 0, latestLessonId: null, nextStep: null, goal: "", resumeLessonId: null, resumeTitle: null, resumeLessonNumber: 0,
    };
    merged.set(id, { ...(known ?? placeholder), buildId: request.requestId, buildState: "queued", buildMessage: "Saving your request" });
  }
  return [...merged.values()].sort((a, b) => b.updated - a.updated);
}
