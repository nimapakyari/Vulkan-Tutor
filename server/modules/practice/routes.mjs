import { taskEvidence, taskResultSchema } from "../../../shared/practice/taskEvidence.ts";
import { randomUUID } from "node:crypto";
import { readBody, responseSignal, sendJson } from "../../http/transport.mjs";
import { attemptSchema, coachingSchema } from "../../../shared/contracts/study.ts";
import { defaultQuizOptions, maxQuizQuestions } from "../../../shared/contracts/course.ts";
import { courseQuizRequestSchema, englishQuizCount, fullReadingPractice } from "../../../shared/contracts/courseQuiz.ts";
import { buildCoachPrompt, readCoaching } from "./coach.mjs";
import { quizOpenResponse, refreshCourseQuiz } from "./recipeCourseQuiz.mjs";
import { compactStudyContext } from "../../../shared/model/learningContext.mjs";
import { englishQuizPurpose } from "../../../shared/subjectModules/english/study.ts";
import { focusedEnglishStudy, subjectVocabulary } from "../subjects/index.mjs";

const content = (value, max) => typeof value === "string" && value.trim() && value.length <= max;
const ordinal = (value) => typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;

function quizRange(start, end, limit) {
  if (start == null && end == null) return undefined;
  const startLesson = ordinal(start);
  const endLesson = ordinal(end);
  return Number.isSafeInteger(startLesson) && Number.isSafeInteger(endLesson) &&
    startLesson >= 1 && endLesson >= startLesson && endLesson <= limit ?
    Array.from({ length: endLesson - startLesson + 1 }, (_, index) => startLesson + index) : null;
}

function quizSelection(value, limit) {
  const values = typeof value === "string" ? value.split(",").map(ordinal) : value;
  if (!Array.isArray(values) || !values.length || values.length > limit ||
      !values.every(number => Number.isSafeInteger(number) && number >= 1 && number <= limit)) return null;
  return Array.from(new Set(values)).sort((a, b) => a - b);
}

export async function practiceRoutes({ request, response, url, store, registry, preparePractice, coaching, findActivity, shutdownSignal }) {
  const method = request.method;
  const pathname = url.pathname;
  if ((method === "GET" || method === "POST") && /^\/api\/course\/[^/]+\/quiz$/.test(pathname)) {
    const course = store.course(decodeURIComponent(pathname.split("/")[3]));
    if (!course) return sendJson(response, 404, { error: "This course is unavailable." });
    const input = method === "POST" ? await readBody(request) : {
      startLesson: url.searchParams.get("startLesson"), endLesson: url.searchParams.get("endLesson"),
      lessonNumbers: url.searchParams.get("lessonNumbers"), studyPurpose: url.searchParams.get("studyPurpose"),
    };
    const { replace, startLesson, endLesson, lessonNumbers } = input;
    const requested = lessonNumbers == null ? quizRange(startLesson, endLesson, course.lessonCount) : quizSelection(lessonNumbers, course.lessonCount);
    if (requested === null) return sendJson(response, 400, { error: "Choose at least one ready lesson." });
    const purpose = input.studyPurpose == null ? undefined : englishQuizPurpose.safeParse(input.studyPurpose);
    if (purpose && !focusedEnglishStudy(course.subjectModule)) return sendJson(response, 404, { error: "English study is unavailable for this course." });
    if (purpose && (!purpose.success || !requested)) {
      return sendJson(response, 400, { error: "Choose a lesson scope for English practice or a quiz." });
    }
    const view = method === "POST" || purpose ? store.courseView(course.id) : undefined;
    const ordered = view?.lessons.toReversed() ?? [];
    if (purpose && requested.some(number => !ordered[number - 1])) return sendJson(response, 400, { error: "Choose ready lessons for this quiz." });
    const saved = purpose?.success ? store.englishStudy.quiz(course.id, requested.map(number => ordered[number - 1].id), purpose.data) :
      store.quiz(course.id, requested);
    const existing = saved && { ...saved, activity: refreshCourseQuiz(saved.activity) };
    if (method === "GET") return sendJson(response, 200, { quiz: existing });
    const options = courseQuizRequestSchema.parse(input);
    if (purpose?.success) options.englishStudyPurpose = purpose.data;
    const subject = course.subjectModule;
    if (subject?.id === "english" && !options.english) {
      const skill = subject.skills?.find(item => item !== "listening");
      if (!skill && subject.skills?.includes("listening")) return sendJson(response, 409, { error: "Use the Listening exercises inside these lessons." });
      options.english = { skill: skill ?? (subject.track === "ielts-academic" ? "reading" : "mixed"), mode: "guided" };
    }
    const savedSession = existing?.activity.quizSession;
    const session = options.english;
    if (!session && options.questionCount > maxQuizQuestions) {
      return sendJson(response, 400, { error: "Choose a shorter quiz." });
    }
    if (session && (subject?.id !== "english" || options.format === "numeric" ||
        (session.skill === "mixed" ? subject.track === "ielts-academic" : subject.skills?.length && !subject.skills.includes(session.skill)))) {
      return sendJson(response, 400, { error: "Choose an English skill covered by this course." });
    }
    if (session?.fullReading) {
      const count = fullReadingPractice.questions.reduce((total, items) => total + items, 0);
      if (subject.track !== "ielts-academic" || session.mode !== "timed" || session.skill !== "reading" || options.questionCount !== count) {
        return sendJson(response, 400, { error: "Full Academic Reading practice uses 40 questions in 60 minutes." });
      }
      const latest = store.builds.latest(course.id);
      if (registry.selectionFor(latest?.options, latest?.provider).provider === "demo") {
        return sendJson(response, 409, { error: "Full Reading practice requires a connected model. Try shorter Reading practice in Demo." });
      }
    } else if (session?.fullWriting) {
      if (!focusedEnglishStudy(subject) || session.fullReading || subject.track !== "ielts-academic" || session.mode !== "timed" || session.skill !== "writing" || options.questionCount !== 2) {
        return sendJson(response, 400, { error: "Full Academic Writing uses Task 1 and Task 2 in one 60-minute session." });
      }
    } else if (session && (options.questionCount < englishQuizCount.min || options.questionCount > englishQuizCount.max)) {
      return sendJson(response, 400, { error: "Choose 3 to 10 questions for an English practice set." });
    }
    const sameSession = savedSession ? session?.skill === savedSession.skill && session.mode === savedSession.mode &&
      session.fullReading === savedSession.fullReading && session.fullWriting === savedSession.fullWriting && subject?.track === savedSession.track : !session;
    const specified = ["questionCount", "difficulty", "format", "instruction", "english"].some((key) => input[key] !== undefined);
    if (existing && sameSession && replace !== true && (!specified ||
        (existing.questionCount === options.questionCount && existing.difficulty === options.difficulty &&
          (existing.format ?? defaultQuizOptions.format) === options.format && (existing.instruction || "") === (options.instruction || "")))) {
      return sendJson(response, 200, { quiz: existing });
    }
    if (!view?.lesson) return sendJson(response, 409, { error: "Finish a lesson before creating a course quiz." });
    try {
      const scope = requested ?? ordered.map((_, index) => index + 1);
      const selected = scope.map(number => ordered[number - 1]);
      if (selected.some(item => !item)) return sendJson(response, 400, { error: "Choose ready lessons for this quiz." });
      const excerptLength = Math.min(3200, Math.floor(18_000 / selected.length));
      const lessons = selected.map(({ id, title, objective }, index) => ({
        number: scope[index], title, objective, excerpt: store.read(id)?.body.slice(0, excerptLength),
      }));
      const anchor = store.read(selected[0].id);
      const [activity] = await preparePractice(anchor, { signal: responseSignal(response, shutdownSignal),
        quiz: { course, lessons, lessonNumbers: scope, options, lessonIds: selected.map(({ id }) => id) } });
      const savedScope = store.quizForActivity(anchor.id, activity.id)?.lessonNumbers ?? scope;
      return sendJson(response, 200, { quiz: { lessonNumbers: savedScope, startLesson: savedScope[0], endLesson: savedScope.at(-1),
        ...options, activity, lessonId: anchor.id } });
    } catch (error) {
      if (response.destroyed) return true;
      console.error("[Vulkan] quiz:", error.name);
      return sendJson(response, 502, { error: "The quiz couldn’t finish. Try again." });
    }
  }
  if (method === "POST" && pathname === "/api/practice") {
    const { lessonId, request: instructions, provider, sceneIndex, activityId } = await readBody(request);
    const lesson = typeof lessonId === "string" ? store.read(lessonId) : null;
    if (!lesson) return sendJson(response, 404, { error: "This lesson is unavailable." });
    if (instructions !== undefined && (!content(instructions, 1200))) {
      return sendJson(response, 400, { error: "Keep practice instructions under 1,200 characters." });
    }
    if (sceneIndex !== undefined && (!instructions || !Number.isInteger(sceneIndex) || sceneIndex < 0 ||
        !(lesson.scenePlan?.count > 1) || sceneIndex >= lesson.scenePlan.count || lesson.activities.length !== lesson.scenePlan.count)) {
      return sendJson(response, 400, { error: "Choose one ready scene from this lesson." });
    }
    if (activityId !== undefined && (typeof activityId !== "string" || lesson.activities[sceneIndex ?? 0]?.id !== activityId)) {
      return sendJson(response, 409, { error: "This interactive changed. Open the revision dialog again." });
    }
    try {
      return sendJson(response, 200, { activities: await preparePractice(lesson, {
        instructions, provider, sceneIndex, signal: responseSignal(response, shutdownSignal),
      }) });
    } catch (error) {
      if (response.destroyed) return true;
      console.error("[Vulkan] practice:", error.name);
      return sendJson(response, 502, { error: "This practice could not be built. Try again from the same lesson." });
    }
  }
  if (method === "POST" && pathname === "/api/task-attempt") {
    const { lessonId, taskId, result } = taskResultSchema.parse(await readBody(request));
    const lesson = store.read(lessonId);
    const evidence = lesson && taskEvidence(lesson.body, taskId, result);
    if (!evidence) return sendJson(response, 400, { error: "This task has changed. Reopen the lesson and try again." });
    // Client-reported checks are practice observations, not an independent assessment.
    store.attempt(lessonId, lesson.courseId, (lesson.objective || lesson.title).slice(0, 200),
      { ...evidence, help: "unknown", activityId: taskId });
    return sendJson(response, 200, { memory: store.memory(lesson.courseId), courseId: lesson.courseId });
  }
  if (method === "POST" && pathname === "/api/attempt") {
    const { lessonId, activityIndex, activityId, question, answer, expected, correct, help, misconception } =
      attemptSchema.parse(await readBody(request));
    const found = findActivity(lessonId, activityIndex, activityId);
    if (!found || ![question, answer, expected].every((value) => content(value, 500)) || typeof correct !== "boolean") {
      return sendJson(response, 400, { error: "Unable to save this answer." });
    }
    store.attempt(lessonId, found.courseId, found.activity.skill, { question, answer, expected, correct, help, misconception, activityId });
    if (focusedEnglishStudy(store.course?.(found.courseId)?.subjectModule)) {
      store.englishStudy.recordEvidence(store.read(lessonId), found.activity, { question, answer, correct, help, misconception });
    }
    return sendJson(response, 200, { memory: store.memory(found.courseId), courseId: found.courseId });
  }
  if (method === "POST" && pathname === "/api/coach") {
    const { lessonId, activityIndex, activityId, prompt, answer, rubric, writing, provider } = coachingSchema.parse(await readBody(request, 24_000));
    const found = findActivity(lessonId, activityIndex, activityId);
    if (found?.activity.scene) return sendJson(response, 400, { error: "Check the exercise in the scene." });
    const quizTask = found?.activity.quizSession ? quizOpenResponse(found.activity, prompt) : undefined;
    if (!found || (found.activity.quizSession && !quizTask) || (writing && !quizTask &&
        !["language-lab", "writing", "tense-timeline", "voice-shift", "register-shift"].includes(found.activity.recipe?.kind))) {
      return sendJson(response, 400, { error: "Enter a response to check." });
    }
    if (coaching.has(found.courseId) || coaching.size >= 2) {
      return sendJson(response, 429, { error: "Feedback is already in progress. Try again in a moment." });
    }
    const controller = new AbortController();
    coaching.set(found.courseId, controller);
    const timeout = setTimeout(() => controller.abort(), 90_000);
    const signal = responseSignal(response, shutdownSignal, controller.signal);
    try {
      const task1 = writing && found.activity.recipe?.kind === "writing" ? found.activity.recipe.task1 : undefined;
      const exercise = quizTask?.prompt ?? task1?.prompt ?? prompt;
      const latest = store.builds.latest(found.courseId);
      const context = store.context(found.courseId, exercise, lessonId, activityIndex);
      const study = compactStudyContext(context, store.read(lessonId), store.courseOutline(found.courseId), exercise);
      const englishProfile = store.course?.(found.courseId)?.subjectModule;
      if (focusedEnglishStudy(englishProfile)) {
        const learner = subjectVocabulary(englishProfile, store, exercise.slice(0, 1600));
        if (learner.practice?.length) study.earlierEnglishAttempts = learner.practice;
      }
      study.recentDiscussion = store.recentDiscussion(lessonId);
      const selection = registry.selectionFor(latest?.options, writing ? latest?.provider : provider ?? latest?.provider);
      const assessment = quizTask ? { ...quizTask, answer } : task1
        ? { prompt: exercise, answer, rubric: task1.criteria.join("\n"), writing: { ...writing, focus: "task1" }, chart: task1.chart }
        : { prompt, answer, rubric, writing };
      const raw = await registry.generate(selection, "coach", buildCoachPrompt(study, { ...assessment,
        scene: { title: found.activity.title, skill: found.activity.skill } }), () => {},
        { signal, maxOutputTokens: assessment.writing || quizTask?.typedSpeaking ? 1600 : undefined });
      signal.throwIfAborted();
      const result = readCoaching(raw, assessment.writing || quizTask?.typedSpeaking ? answer : undefined);
      const reply = [result.feedback, result.hint, ...(result.edits ?? []).map(({ original, revision, reason }) =>
        [original + " → " + revision, reason].join("\n"))].filter(Boolean).join("\n\n");
      const turn = { id: randomUUID(), question: answer, exercise, answer: reply, created: Date.now() };
      const scored = result.verdict !== "unscored" && findActivity(lessonId, activityIndex, found.activity.id);
      store.saveQuestion(lessonId, turn, [], scored ? {
        skill: found.activity.skill, question: prompt.slice(0, 500), answer: answer.slice(0, 500),
        expected: rubric.slice(0, 500), correct: result.verdict === "met", activityId: found.activity.id,
      } : undefined);
      if (focusedEnglishStudy(englishProfile)) {
        store.englishStudy.recordEvidence(store.read(lessonId), found.activity, { question: exercise, answer, outcome: "reviewed", note: result.hint || result.feedback });
      }
      return sendJson(response, 200, { result, turn, memory: store.memory(found.courseId), courseId: found.courseId });
    } catch (cause) {
      if (!signal.aborted) console.error("[Vulkan] coaching:", cause instanceof Error ? cause.name : "Error");
      if (!response.destroyed) return sendJson(response, 502, { error: "Feedback was unavailable. Try checking your answer again." });
      return true;
    } finally {
      clearTimeout(timeout);
      coaching.delete(found.courseId);
    }
  }
  return false;
}
