import { latestPractice } from "./learningPath.mjs";
import { excerpt } from "../../../shared/model/learningContext.mjs";
export { compactCourseContext, compactStudyContext, sourceContext, sourceGuidance } from "../../../shared/model/learningContext.mjs";

export function predecessorContext(store, courseId) {
  const course = courseId && store.course(courseId);
  if (!course) return undefined;
  const view = store.courseView(course.id);
  const current = course.latestLessonId && store.read(course.latestLessonId);
  return {
    title: course.title, goal: excerpt(course.goal, 400),
    recentPractice: latestPractice(view.memory.evidence),
    path: view.lessons.toReversed().slice(-16).map(({ title, objective, completed }) => ({ title, objective: excerpt(objective, 145), completed })),
    latestLesson: current && { title: current.title, objective: current.objective, excerpt: excerpt(current.body, 600) },
    lastStudied: view.lesson?.id !== current?.id && view.lesson ? view.lesson.title : undefined,
  };
}
