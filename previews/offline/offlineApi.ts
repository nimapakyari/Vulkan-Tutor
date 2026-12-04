import { offlineCourses } from "virtual:vulkan-offline-courses";
import type { CourseView, LessonQuestion, Memory, QuestionEvent } from "../../src/types";
import { sourceRepository } from "../../src/app/offlinePreview";

const memory: Memory = { notes: [], skills: [], profile: [] };
const complete = new Set<string>();
const turns = new Map<string, LessonQuestion[]>();
const byCourse = new Map(offlineCourses.map((sample) => [sample.course.id, sample]));
const byLesson = new Map(offlineCourses.flatMap(({ lessons }) => lessons.map((lesson) => [lesson.id, lesson] as const)));
const resumes = new Map<string, string>();
const answer = "You’re trying Vulcan in the offline demo. Live answers are available in the full app. " +
  `[Download Vulkan on GitHub](${sourceRepository}) to run it with your own provider.`;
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
  const lessons = sample.lessons.toReversed().map(({ id, courseId, title, question, objective }) => ({
    id, courseId, title, question, objective, completed: complete.has(id),
  }));
  return {
    course, memory, build: null, lessons,
    lesson: { ...lesson, completed: complete.has(lesson.id), questions: turns.get(lesson.id) ?? [] },
  };
}

export function offlineRequest(path: string, init?: RequestInit): Response {
  init?.signal?.throwIfAborted();
  const url = new URL(path, window.location.origin);
  const method = init?.method ?? "GET";
  if (method === "GET") {
    if (url.pathname === "/api/bootstrap") {
      return Response.json({
        courses: offlineCourses.map(courseSummary), view: readCourse(url.searchParams.get("course") ?? "", url.searchParams.get("lesson")),
        voice: false, openai: false,
      });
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
    if (!byLesson.has(input.lessonId)) return missing();
    const turn = {
      id: crypto.randomUUID(), created: Date.now(), answer,
      question: String(input.exercise?.draft ?? input.answer ?? input.question ?? ""),
    };
    turns.set(input.lessonId, [...(turns.get(input.lessonId) ?? []), turn]);
    if (url.pathname === "/api/coach") {
      return Response.json({ turn, memory, result: { verdict: "unscored", feedback: answer, hint: "" } });
    }
    if (new Headers(init?.headers).get("accept") === "application/x-ndjson") {
      const event: QuestionEvent = { type: "done", turn };
      return new Response(JSON.stringify(event) + "\n", { headers: { "content-type": "application/x-ndjson" } });
    }
    return Response.json({ turn });
  }
  return unavailable();
}
