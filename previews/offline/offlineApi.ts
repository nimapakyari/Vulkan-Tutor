import { offlineCourses } from "virtual:vulkan-offline-courses";
import type { CourseView, LessonQuestion, Memory, QuestionEvent } from "../../src/types";
import { releaseDownloads } from "../../src/app/offlinePreview";
import { englishChapterId, englishStudyMutation, type EnglishActivityProgress, type EnglishStudy } from "../../shared/subjectModules/english/study";

const memory: Memory = { notes: [], skills: [], profile: [] };
const complete = new Set<string>();
const turns = new Map<string, LessonQuestion[]>();
const byCourse = new Map(offlineCourses.map((sample) => [sample.course.id, sample]));
const byLesson = new Map(offlineCourses.flatMap(({ lessons }) => lessons.map((lesson) => [lesson.id, lesson] as const)));
const resumes = new Map<string, string>();
const languageActivities = new Map<string, EnglishActivityProgress>();
const celebrated = new Set<string>();
const answer = "You’re trying Vulcan in the offline demo. Live answers are available in the full app. " +
  `[Download Vulkan on GitHub](${releaseDownloads}) to run it with your own provider.`;
const unavailable = () => Response.json({ error: "This action is unavailable in the offline demo." }, { status: 405 });
const missing = () => Response.json({ error: "This demo lesson is unavailable." }, { status: 404 });

type Sample = (typeof offlineCourses)[number];

function courseSummary({ course, lessons }: Sample) {
  const index = lessons.findIndex(({ id }) => id === resumes.get(course.id));
  const resumed = lessons[index < 0 ? 0 : index];
  return { ...course, completedLessonCount: lessons.filter(({ id }) => complete.has(id)).length,
    resumeLessonId: resumed.id, resumeTitle: resumed.title, resumeLessonNumber: Math.max(0, index) + 1 };
}

function readCourse(id: string, requested: string | null): CourseView | null {
  const sample = byCourse.get(id);
  if (!sample) return null;
  const course = courseSummary(sample);
  const lesson = sample.lessons.find((item) => item.id === requested) ??
    sample.lessons.find((item) => item.id === course.resumeLessonId) ?? sample.lessons[0];
  const lessons = sample.lessons.toReversed().map(({ id, courseId, title, question, objective, chapter }) => ({
    id, courseId, title, question, objective, chapter, completed: complete.has(id),
  }));
  return {
    course, memory, build: null, lessons,
    lesson: { ...lesson, completed: complete.has(lesson.id), questions: turns.get(lesson.id) ?? [] },
  };
}

function languageStudy(courseId: string, method: string, url: URL, init?: RequestInit): Response {
  const sample = byCourse.get(courseId);
  if (!sample || sample.course.subjectModule?.id !== "english") return missing();
  const summary = courseSummary(sample);
  const chapters: EnglishStudy["chapters"] = {};
  const totals = { lessonsComplete: summary.completedLessonCount, lessonsTotal: summary.lessonCount, practiceQuestions: 0, quizAttempts: 0, courses: 1 };
  for (const lesson of sample.lessons) {
    const id = englishChapterId(lesson);
    const counts = chapters[id] ??= { lessonsComplete: 0, lessonsTotal: 0, practiceQuestions: 0, quizAttempts: 0, celebrated: celebrated.has(id) };
    counts.lessonsTotal += 1;
    if (complete.has(lesson.id)) counts.lessonsComplete += 1;
  }
  if (method === "GET") {
    const lesson = byLesson.get(url.searchParams.get("lesson") ?? "");
    if (lesson?.courseId !== courseId) return missing();
    const activities: EnglishStudy["activities"] = {};
    for (const { id } of lesson.activities) {
      const progress = id && languageActivities.get(id);
      if (id && progress) activities[id] = progress;
    }
    return Response.json({ language: "en", activities, chapters, totals, memory: [], review: { dueCount: 0, due: [] } } satisfies EnglishStudy);
  }
  if (method !== "POST") return unavailable();
  const parsed = englishStudyMutation.safeParse(JSON.parse(typeof init?.body === "string" ? init.body : "{}"));
  if (!parsed.success) return Response.json({ error: "Choose a valid demo activity update." }, { status: 400 });
  const input = parsed.data;
  const lesson = byLesson.get(input.lessonId);
  if (lesson?.courseId !== courseId) return missing();
  if ("activityId" in input) {
    if (!lesson.activities.some(({ id }) => id === input.activityId)) return missing();
    const previous = languageActivities.get(input.activityId);
    const status = input.status ?? previous?.status ?? "in-progress";
    const activity: EnglishActivityProgress = { status, draft: input.draft === undefined ? previous?.draft : input.draft,
      outcome: status === "complete" ? input.outcome ?? previous?.outcome : undefined, updatedAt: Date.now() };
    languageActivities.set(input.activityId, activity);
    return Response.json({ activity });
  }
  if (input.kind !== "celebrate") return unavailable();
  const chapterId = englishChapterId(lesson);
  const counts = chapters[chapterId];
  const first = counts.lessonsComplete === counts.lessonsTotal && !celebrated.has(chapterId);
  if (first) celebrated.add(chapterId);
  return Response.json({ celebrated: first });
}

export function offlineRequest(path: string, init?: RequestInit): Response {
  init?.signal?.throwIfAborted();
  const url = new URL(path, window.location.origin);
  const method = init?.method ?? "GET";
  const study = /^\/api\/course\/([^/]+)\/english-study$/.exec(url.pathname);
  if (study) return languageStudy(decodeURIComponent(study[1]), method, url, init);
  if (method === "GET") {
    if (url.pathname === "/api/bootstrap") {
      return Response.json({
        courses: offlineCourses.map(courseSummary), view: readCourse(url.searchParams.get("course") ?? "", url.searchParams.get("lesson")),
        voice: false, openai: false,
      });
    }
    if (url.pathname === "/api/subject-modules") {
      return Response.json({ modules: [{ id: "english", capabilities: { focusedStudy: true } }] });
    }
    const match = /^\/api\/course\/([^/]+)$/.exec(url.pathname);
    if (!match) return unavailable();
    const view = readCourse(decodeURIComponent(match[1]), url.searchParams.get("lesson"));
    return view ? Response.json(view) : missing();
  }

  if (method !== "POST") return unavailable();
  const input = JSON.parse(typeof init?.body === "string" ? init.body : "{}");
  const completion = /^\/api\/lesson\/([^/]+)\/completion$/.exec(url.pathname);
  if (completion) {
    const id = decodeURIComponent(completion[1]);
    const lesson = byLesson.get(id);
    if (!lesson) return missing();
    const completed = input.completed === true;
    if (completed) complete.add(id);
    else complete.delete(id);
    return Response.json({ completed, completedLessonCount: courseSummary(byCourse.get(lesson.courseId)!).completedLessonCount });
  }
  if (url.pathname === "/api/resume") {
    const lesson = byLesson.get(input.lessonId);
    if (!lesson || lesson.courseId !== input.courseId) return missing();
    resumes.set(lesson.courseId, lesson.id);
    return Response.json({ ok: true });
  }
  if (url.pathname === "/api/attempt") return Response.json({ memory });
  if (url.pathname === "/api/lesson-question" || url.pathname === "/api/coach") {
    const lesson = byLesson.get(input.lessonId);
    if (!lesson) return missing();
    const question = String(input.exercise?.draft ?? input.answer ?? input.question ?? "");
    const register = url.pathname === "/api/coach" && lesson.activities.some(activity => activity.recipe?.kind === "register-shift");
    const feedback = register ? /\b(next|later)\b/i.test(question)
      ? "You give the listener a specific alternative. If you’re asking a station agent, mention the ticket you already have."
      : "Name the alternative you want. Try asking to take the next train with the ticket you already have."
      : answer;
    const turn = { id: crypto.randomUUID(), created: Date.now(), answer: feedback, question };
    turns.set(input.lessonId, [...(turns.get(input.lessonId) ?? []), turn]);
    if (url.pathname === "/api/coach") {
      return Response.json({ turn, memory, result: { verdict: "unscored", feedback, hint: "" } });
    }
    if (new Headers(init?.headers).get("accept") === "application/x-ndjson") {
      const event: QuestionEvent = { type: "done", turn };
      return new Response(JSON.stringify(event) + "\n", { headers: { "content-type": "application/x-ndjson" } });
    }
    return Response.json({ turn });
  }
  return unavailable();
}
