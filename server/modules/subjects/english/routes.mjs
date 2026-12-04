import { englishChapterId, englishMemoryUpdate, englishStudyMutation } from "../../../../shared/subjectModules/english/study.ts";
import { profileStudyLanguage } from "../../../../shared/subjectModules/studyLanguage.ts";
import { readBody, sendJson } from "../../../http/transport.mjs";
import { focusedEnglishStudy } from "../index.mjs";
import { englishTimedReadingEvidence } from "./evidence.mjs";

function chapterProgress(view, repository) {
  const { course, lessons, build } = view;
  const chapters = new Map();
  const quiz = new Map(repository.quizResults(course.id).map(result => [result.chapterId, result]));
  const celebrated = new Set(repository.celebrations(course.id));
  for (const lesson of lessons) {
    const id = englishChapterId(lesson);
    const result = quiz.get(id);
    const chapter = chapters.get(id) ?? { lessonsComplete: 0,
      lessonsTotal: lesson.chapter?.count ?? Math.max(course.lessonCount, build?.outline?.lessons.length ?? 0),
      practiceQuestions: result?.practiceQuestions ?? 0, quizAttempts: result?.quizAttempts ?? 0,
      celebrated: celebrated.has(id) };
    if (lesson.completed) chapter.lessonsComplete++;
    chapters.set(id, chapter);
  }
  return chapters;
}

export async function englishStudyRoutes({ request, response, url, store }) {
  const match = url.pathname.match(/^\/api\/course\/([^/]+)\/english-study(?:\/(?<action>evidence|quiz)\/(?<target>[^/]+))?$/);
  if (!match) return false;
  const course = store.course(decodeURIComponent(match[1]));
  if (!focusedEnglishStudy(course?.subjectModule)) return sendJson(response, 404, { error: "Language study is unavailable for this course." });
  const language = profileStudyLanguage(course.subjectModule);
  const repo = store.englishStudy;
  const { action, target } = match.groups;
  function sessionInCourse(lessonId, sessionId) {
    return lessonId && store.read(lessonId)?.courseId === course.id && store.quizForActivity(lessonId, sessionId);
  }
  if (action === "evidence") {
    const id = decodeURIComponent(target);
    if (request.method === "DELETE") return sendJson(response, 200, { removed: repo.forget(id, language) });
    if (request.method === "PATCH") {
      const { note } = englishMemoryUpdate.parse(await readBody(request, 5_000));
      return repo.editNote(id, note, language) ? sendJson(response, 200, { saved: true }) :
        sendJson(response, 404, { error: "This memory entry is unavailable." });
    }
    return false;
  }
  if (request.method === "GET" && action === "quiz") {
    const lessonId = url.searchParams.get("lesson");
    const sessionId = decodeURIComponent(target);
    return sessionInCourse(lessonId, sessionId) ? sendJson(response, 200, repo.quizDraft(course.id, lessonId, sessionId)) :
      sendJson(response, 404, { error: "This quiz session is unavailable." });
  }
  if (action) return false;
  if (request.method === "GET") {
    const lessonId = url.searchParams.get("lesson");
    const view = store.courseView(course.id, lessonId);
    const lesson = view.lesson;
    if (lessonId && lesson?.id !== lessonId) return sendJson(response, 404, { error: "Choose a lesson in this course." });
    const activities = lesson ? repo.activities(lesson.id, new Set(lesson.activities.map(item => item.id))) : {};
    return sendJson(response, 200, {
      language, activities, chapters: Object.fromEntries(chapterProgress(view, repo)), totals: repo.totals(language),
      memory: repo.memory(language), review: repo.review(language),
    });
  }
  if (request.method !== "POST") return false;
  const input = englishStudyMutation.parse(await readBody(request, 64_000));
  const lesson = store.read(input.lessonId);
  if (lesson?.courseId !== course.id) return sendJson(response, 404, { error: "Choose a lesson in this course." });
  if ("kind" in input && input.kind === "quiz-draft") {
    if (!sessionInCourse(lesson.id, input.sessionId)) return sendJson(response, 404, { error: "This quiz session is unavailable." });
    const updatedAt = repo.saveQuizDraft(course.id, lesson.id, input.sessionId, input.draft);
    return sendJson(response, 200, { saved: true, updatedAt });
  }
  if ("activityId" in input) {
    if (!lesson.activities.some(activity => activity.id === input.activityId)) {
      return sendJson(response, 409, { error: "This practice changed. Open the latest version to continue." });
    }
    return sendJson(response, 200, { activity: repo.updateActivity(lesson.id, input.activityId, input) });
  }
  const view = store.courseView(course.id, lesson.id);
  const chapterId = englishChapterId(view.lesson);
  if (input.kind === "quiz") {
    const activity = sessionInCourse(lesson.id, input.sessionId)?.activity;
    if (!activity) return sendJson(response, 409, { error: "Open the saved quiz before recording its result." });
    const timedReading = activity.quizSession?.mode === "timed" && activity.quizSession.skill === "reading";
    const evidence = timedReading && input.answers ? englishTimedReadingEvidence(activity, input.answers) : undefined;
    if (timedReading && input.answers && !evidence) return sendJson(response, 400, { error: "The submitted answers do not match this Reading session." });
    const result = timedReading ? { ...input, questions: evidence?.length ?? 0 } : input;
    const recorded = repo.recordQuizResult(lesson, chapterId, result, evidence);
    return recorded === null ? sendJson(response, 409, { error: "Open the saved quiz before recording its result." }) : sendJson(response, 200, { recorded });
  }
  const chapter = chapterProgress(view, repo).get(chapterId);
  if (!chapter || chapter.lessonsComplete < chapter.lessonsTotal) return sendJson(response, 200, { celebrated: false });
  return sendJson(response, 200, { celebrated: repo.celebrate(course.id, chapterId) });
}
