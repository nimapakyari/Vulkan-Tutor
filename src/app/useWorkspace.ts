import type { TaskResult } from "../../shared/practice/taskEvidence";
import { workspaceStorage } from "./workspaceStorage";
import { useLessonConversation } from "../features/study/useLessonConversation";
import { useLessonPractice } from "../features/practice/useLessonPractice";
import { useQueryClient } from "@tanstack/react-query";
import type { CourseOptions, CourseOutline } from "../../shared/contracts/course";
import { useGenerationFeed } from "../features/courses/useGenerationFeed";
import { useBuildActivity } from "../features/courses/useBuildActivity";
import { apiRequest, json, post } from "./apiClient";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Attempt, Bootstrap, CoachingRequest, CoachingResult, Course, CourseBuild, CourseView, Lesson, LessonQuestion, Memory } from "../types";
import { activeBuild, courseLocked, pendingBuildRequests, rememberBuildRequest, requestCourseId, withPendingBuilds, type BuildRequest } from "../features/courses/buildRequests";

export const newCourseKey = ":new";
const emptyMemory: Memory = { notes: [], skills: [], profile: [] };

type Slot = {
  data: CourseView | null;
  lesson: Lesson | null;
  draft: string;
  build: CourseBuild | null;
  loading: boolean;
  activity: number;
  error: string;
  retry: string;
  retryChapterId?: string;
  retryOptions?: CourseOptions;
};

const emptySlot: Slot = { data: null, lesson: null, draft: "", build: null, loading: false, activity: 0, error: "", retry: "" };
const courseFromUrl = () => new URL(window.location.href).searchParams.get("course") || null;

export function useWorkspace() {
  const queryClient = useQueryClient();
  const [slots, setSlots] = useState<Record<string, Slot>>({});
  const [selectedKey, setSelectedKey] = useState(() => courseFromUrl() ?? newCourseKey);
  const selected = useRef(selectedKey);
  const [studying, setStudying] = useState(() => selectedKey !== newCourseKey);
  const page = useRef(studying);
  const [courses, setCourses] = useState<Course[]>([]);
  const [initializing, setInitializing] = useState(true);
  const [libraryError, setLibraryError] = useState("");
  const [bootstrapAttempt, setBootstrapAttempt] = useState(0);
  const [localVoice, setLocalVoice] = useState(false);
  const [outbox, setOutbox] = useState(pendingBuildRequests);
  const sending = useRef(new Set<string>());
  const feedRevision = useRef(0);
  const viewRequests = useRef(new Map<string, number>());
  const deletedCourses = useRef(new Set<string>());
  const listedCourses = withPendingBuilds(courses, outbox);
  const currentCourse = listedCourses.find((course) => course.id === selectedKey);
  const savedSlot = slots[selectedKey] ?? emptySlot;
  const busy = activeBuild(currentCourse?.buildState);
  const waiting = currentCourse?.buildState === "waiting";
  const build = savedSlot.build?.id === currentCourse?.buildId ? savedSlot.build : null;
  const preview: Lesson | null = busy && !savedSlot.lesson && build?.previewTitle && build.previewBody ? {
    id: build.id, courseId: selectedKey, title: build.previewTitle, body: build.previewBody, question: build.question,
    objective: "", activities: [], questions: [],
  } : null;
  const slot = { ...savedSlot, build, lesson: savedSlot.lesson ?? preview, busy, waiting,
    status: currentCourse?.buildMessage ?? "" };
  const lessonId = savedSlot.lesson?.id ?? "";
  const activeStudyBuild = studying && (busy || waiting) && currentCourse?.buildSettled != null && !currentCourse.buildChapterMode &&
    !currentCourse.buildLive && !currentCourse.buildFinishing ? currentCourse.buildId : null;
  useBuildActivity(activeStudyBuild, lessonId);

  function patch(key: string, change: Partial<Slot> | ((current: Slot) => Partial<Slot>)) {
    setSlots((previous) => {
      if (deletedCourses.current.has(key)) return previous;
      const current = previous[key] ?? emptySlot;
      return { ...previous, [key]: { ...current, ...(typeof change === "function" ? change(current) : change) } };
    });
  }

  function rememberLesson(key: string, lessonId?: string) {
    if (lessonId) workspaceStorage.setItem("any-lesson/" + key, lessonId);
  }

  function choose(key: string) {
    selected.current = key;
    setSelectedKey(key);
    if (page.current && courseFromUrl() !== key) navigate(key, true);
  }

  function navigate(key: string | null, replace = false) {
    const url = new URL(window.location.href);
    if (url.searchParams.get("course") !== key) url.searchParams.delete("lesson");
    if (key) url.searchParams.set("course", key);
    else url.searchParams.delete("course");
    if (url.href !== window.location.href) {
      if (replace) window.history.replaceState(null, "", url);
      else window.history.pushState(null, "", url);
    }
    page.current = Boolean(key);
    setStudying(page.current);
  }

  useEffect(() => {
    let mounted = true;
    const preferred = courseFromUrl();
    const savedLesson = preferred ? new URLSearchParams(location.search).get("lesson") ?? workspaceStorage.getItem("any-lesson/" + preferred) : null;
    const pendingCreation = pendingBuildRequests().some((request) => !request.courseId && requestCourseId(request) === preferred);
    const revision = feedRevision.current;
    const params = new URLSearchParams();
    if (preferred && preferred !== newCourseKey) params.set("course", preferred);
    if (savedLesson) params.set("lesson", savedLesson);
    json<Bootstrap>("/api/bootstrap?thread=course&" + params).then((state) => {
      if (!mounted) return;
      if (revision === feedRevision.current) setCourses(state.courses);
      setLibraryError("");
      setLocalVoice(state.voice);
      if (state.view && preferred && preferred !== newCourseKey && courseFromUrl() === preferred) {
        const view = state.view;
        if (pendingCreation || courseLocked(view.course)) {
          navigate(null, true);
          return;
        }
        patch(view.course.id, { data: view, lesson: view.lesson, build: view.build });
        if (view.course.id === preferred || !state.courses.some((item) => item.id === preferred)) {
          choose(view.course.id);
          navigate(view.course.id, true);
          rememberLesson(view.course.id, view.lesson?.id);
        }
      } else if (preferred && preferred !== newCourseKey && courseFromUrl() === preferred) {
        navigate(null, true);
      }
    }).catch((error) => {
      if (mounted) {
        setLibraryError(error.message);
        patch(selected.current, { error: error.message });
      }
    }).finally(() => { if (mounted) setInitializing(false); });
    return () => { mounted = false; };
  }, [bootstrapAttempt]);

  const restorePage = useEffectEvent(() => {
    const key = courseFromUrl();
    if (key && (deletedCourses.current.has(key) || courseLocked(listedCourses.find((course) => course.id === key)))) {
      navigate(null, true);
      return;
    }
    page.current = Boolean(key);
    setStudying(page.current);
    if (key) void openCourse(key, new URLSearchParams(location.search).get("lesson") ?? undefined, true);
  });

  useEffect(() => {
    const handle = () => restorePage();
    window.addEventListener("popstate", handle);
    return () => window.removeEventListener("popstate", handle);
  }, []);

  function enterCourse(id: string) {
    if (courseLocked(listedCourses.find((course) => course.id === id))) return;
    navigate(id);
    return openCourse(id, undefined, true);
  }

  async function openCourse(id: string, lessonId?: string, entering = false) {
    if (deletedCourses.current.has(id)) return;
    choose(id);
    const current = slots[id];
    if (id === newCourseKey || outbox.some((request) => requestCourseId(request) === id && !request.courseId)) return;
    const summary = courses.find((item) => item.id === id);
    if (!entering && !lessonId && current?.data && current.data.course.latestLessonId === summary?.latestLessonId &&
      current.data.course.buildId === summary?.buildId) return;
    await loadCourse(id, lessonId, true, entering);
  }

  async function loadCourse(id: string, lessonId?: string, interactive = false, entering = false) {
    const version = (viewRequests.current.get(id) ?? 0) + 1;
    viewRequests.current.set(id, version);
    if (interactive) patch(id, { loading: true, error: "" });
    const requested = lessonId ?? workspaceStorage.getItem("any-lesson/" + id);
    try {
      const view = await queryClient.fetchQuery({
        queryKey: ["course-view", id, requested ?? null],
        queryFn: ({ signal }) => json<CourseView>("/api/course/" + encodeURIComponent(id) +
          "?thread=course" + (requested ? "&lesson=" + encodeURIComponent(requested) : ""), { signal }),
        staleTime: 0,
      });
      if (viewRequests.current.get(id) !== version || deletedCourses.current.has(id)) return;
      if (entering && courseLocked(view.course)) {
        setCourses((previous) => previous.map((item) => item.id === id ? view.course : item));
        patch(id, { loading: false });
        if (courseFromUrl() === id) navigate(null, true);
        return;
      }
      patch(id, current => {
        let lesson = view.lesson;
        if (lesson && current.lesson?.id === lesson.id) {
          // A build refresh may have started before an exercise review finished.
          const serverIds = new Set(lesson.questions.map(turn => turn.id));
          const newer = current.lesson.questions.filter(turn => !serverIds.has(turn.id));
          if (newer.length) lesson = { ...lesson, questions: [...lesson.questions, ...newer].sort((a, b) => a.created - b.created) };
        }
        return { data: { ...view, lesson }, build: view.build, lesson, loading: false,
          activity: current.lesson?.id === lesson?.id ? current.activity : 0 };
      });
      if (selected.current === id && page.current) {
        rememberLesson(id, view.lesson?.id);
        if (view.lesson && lessonId && interactive) {
          const resume = view.lesson;
          const url = new URL(location.href);
          if (url.searchParams.has("lesson") && url.searchParams.get("lesson") !== resume.id) {
            url.searchParams.set("lesson", resume.id);
            window.history.replaceState(null, "", url);
          }
          setCourses((previous) => previous.map((item) => item.id === id ? {
            ...item, resumeLessonId: resume.id, resumeTitle: resume.title,
            resumeLessonNumber: view.lessons.length - view.lessons.findIndex((item) => item.id === resume.id),
          } : item));
          void json("/api/resume", post({ courseId: id, lessonId: resume.id })).catch(() => {});
        }
      }
    } catch (error) {
      if (interactive && viewRequests.current.get(id) === version) patch(id, { error: (error as Error).message, loading: false });
    }
  }

  function removePending(request: BuildRequest) {
    rememberBuildRequest(request, true);
    setOutbox((previous) => previous.filter((entry) => entry.requestId !== request.requestId));
  }

  async function sendBuild(request: BuildRequest) {
    const id = requestCourseId(request);
    if (sending.current.has(id) || deletedCourses.current.has(id)) return;
    const state = request.courseId ? courses.find((course) => course.id === id)?.buildState : null;
    if (state === "waiting" || activeBuild(state)) return;
    sending.current.add(id);
    try {
      const response = await apiRequest("/api/learn", { ...post(request, AbortSignal.timeout(12_000)), keepalive: !request.outline });
      if (response.status >= 500) return;
      const result = await response.json();
      if (deletedCourses.current.has(id)) {
        removePending(request);
        return;
      }
      if (response.ok && result.course && result.build) {
        const { course, build } = result as { course: Course; build: CourseBuild };
        feedRevision.current++;
        setCourses((previous) => [course, ...previous.filter((item) => item.id !== course.id)]);
        if (course.buildId === build.id) patch(course.id, { build });
        removePending(request);
      } else if (response.status >= 400 && response.status < 500) {
        if (request.courseId && response.status === 409) return;
        removePending(request);
        const error = result.error || "Unable to save this request. Try again.";
        if (request.courseId || selected.current === id) patch(id, { error, retry: request.question,
          retryChapterId: request.targetChapterId, retryOptions: request.options, draft: request.question });
        return error as string;
      }
    } catch {
      // The same ID is replayed after reconnecting or reloading.
    } finally {
      sending.current.delete(id);
    }
  }

  function createCourse(text: string, options: CourseOptions, outline: CourseOutline | undefined, requestId: string, parentCourseId?: string) {
    const request: BuildRequest = { requestId, question: text.trim(), created: Date.now(), options, outline, parentCourseId };
    return enqueueBuild(request);
  }

  function enqueueBuild(request: BuildRequest) {
    rememberBuildRequest(request, false);
    setOutbox((previous) => [...previous, request]);
    return sendBuild(request);
  }

  function ask(text: string, options?: CourseOptions, targetChapterId?: string) {
    const question = text.trim();
    const key = selected.current;
    const existing = courses.find((course) => course.id === key);
    const current = slots[key] ?? emptySlot;
    if (!question || sending.current.has(key) || outbox.some((request) => requestCourseId(request) === key)) return;
    const request: BuildRequest = {
      requestId: crypto.randomUUID(), courseId: existing?.id, question, created: Date.now(),
      previousId: current.lesson?.id, previousActivity: current.activity, options, targetChapterId,
    };
    const id = requestCourseId(request);
    if (!existing) {
      patch(key, { draft: "", error: "", retry: "" });
      choose(id);
    }
    patch(id, { draft: "", loading: false, error: "", retry: "" });
    void enqueueBuild(request);
  }

  const hasBuilds = listedCourses.some((course) => activeBuild(course.buildState)) || outbox.length > 0;
  useGenerationFeed({ active: hasBuilds, initializing, studying, selectedKey, pendingRequests: outbox.length,
    async refresh(updatedLessons) {
      for (const request of outbox) void sendBuild(request);
      try {
        const revision = feedRevision.current;
        const id = selected.current;
        const viewVersion = viewRequests.current.get(id);
        const query = page.current && id !== newCourseKey ? "?course=" + encodeURIComponent(id) : "";
        const result = await json<{ courses: Course[]; build: CourseBuild | null }>("/api/course-builds" + query);
        if (revision !== feedRevision.current) return;
        setCourses(result.courses.filter((course) => !deletedCourses.current.has(course.id)));
        if (query && page.current && selected.current === id && !deletedCourses.current.has(id)) {
          const summary = result.courses.find((course) => course.id === id);
          const current = slots[id];
          patch(id, { build: result.build });
          const storedView = current?.data;
          if (summary?.latestLessonId && !current?.loading && viewVersion === viewRequests.current.get(id) &&
              (summary.latestLessonId !== storedView?.course.latestLessonId || summary.buildId !== storedView?.course.buildId ||
                (summary.buildKind === "revision" && summary.updated !== storedView?.course.updated) ||
                result.build?.practiceReady !== storedView?.build?.practiceReady ||
                summary.completedLessonCount !== storedView?.course.completedLessonCount ||
                (current?.lesson?.id && updatedLessons.has(current.lesson.id)))) {
            await loadCourse(id, current?.lesson?.id);
          }
        }
      } catch { /* Keep the last known status until the browser reconnects. */ }
    },
  });

  async function buildAction(action: "retry" | "stop" | "finish", id = selected.current) {
    const item = listedCourses.find((course) => course.id === id);
    const job = item?.buildId;
    if (!job) return;
    try {
      const path = "/api/course-builds/" + encodeURIComponent(job);
      const wakeFirst = action === "retry" && item?.buildState === "waiting" && (!item.lessonCount || item.buildSettled === 0);
      if (wakeFirst) {
        const response = await fetch(path + "/activity", post({}));
        if (!response.ok) throw new Error("This course could not resume. Try again.");
      }
      const result = await json<{ courses: Course[]; build: CourseBuild | null }>(wakeFirst ?
        "/api/course-builds?course=" + encodeURIComponent(id) : path + "/" + action, wakeFirst ? undefined : post({}));
      feedRevision.current++;
      setCourses(result.courses);
      patch(id, { build: result.build, error: "", retry: "" });
    } catch (error) {
      patch(id, { error: (error as Error).message });
      return (error as Error).message;
    }
  }

  async function startChapter(id: string, job: string, start: number, instruction: string) {
    const result = await json<{ courses: Course[]; build: CourseBuild }>("/api/course-builds/" + encodeURIComponent(job) + "/chapter",
      post({ start, instruction }));
    feedRevision.current++;
    setCourses(result.courses.filter((course) => !deletedCourses.current.has(course.id)));
    patch(id, { build: result.build, error: "", retry: "" });
  }

  function updateLesson(lesson: Pick<Lesson, "id" | "courseId">, update: (current: Lesson) => Lesson, activity?: number) {
    patch(lesson.courseId, (value) => {
      if (value.lesson?.id !== lesson.id) return {};
      const next = update(value.lesson);
      return {
        lesson: next,
        data: value.data ? { ...value.data, lesson: next } : null,
        activity: activity ?? value.activity,
      };
    });
  }

  function addTurn(lesson: Pick<Lesson, "id" | "courseId">, turn: LessonQuestion) {
    void queryClient.invalidateQueries({ queryKey: ["course-view", lesson.courseId], refetchType: "none" });
    patch(lesson.courseId, value => {
      const current = value.lesson;
      if (!current || current.questions.some(item => item.id === turn.id)) return {};
      const sourceTitle = value.data?.lessons.find(item => item.id === lesson.id)?.title;
      const next = { ...current, questions: [...current.questions, { ...turn, sourceTitle, sourceLessonId:lesson.id }] };
      return { lesson: next, data: value.data ? { ...value.data, lesson: next } : null };
    });
  }

  async function setLessonCompleted(lesson: Lesson, completed: boolean) {
    const result = await json<{ completed: boolean; completedLessonCount?: number }>(
      "/api/lesson/" + encodeURIComponent(lesson.id) + "/completion", post({ completed }));
    feedRevision.current++;
    void queryClient.invalidateQueries({ queryKey: ["course-view", lesson.courseId], refetchType: "none" });
    const count = (course: Course) => result.completedLessonCount ?? (course.completedLessonCount ?? 0) +
      (Number(result.completed) - Number(Boolean(lesson.completed)));
    const updateCourse = (course: Course) => ({ ...course, completedLessonCount: count(course) });
    setCourses((previous) => previous.map((course) => course.id === lesson.courseId ? updateCourse(course) : course));
    patch(lesson.courseId, (value) => {
      const currentLesson = value.lesson?.id === lesson.id ? { ...value.lesson, completed: result.completed } : value.lesson;
      return {
        lesson: currentLesson,
        data: value.data ? {
          ...value.data,
          course: updateCourse(value.data.course),
          lesson: currentLesson,
          lessons: value.data.lessons.map((step) => step.id === lesson.id ? { ...step, completed: result.completed } : step),
        } : null,
      };
    });
    return result.completedLessonCount;
  }

  function applyMemory(courseId: string, memory: Memory) {
    patch(courseId, (value) => ({ data: value.data ? { ...value.data, memory } : null }));
  }

  async function recordTask(lesson: Pick<Lesson, "id" | "courseId">, taskId: string, result: TaskResult) {
    try {
      const saved = await json<{ memory: Memory }>("/api/task-attempt", post({ lessonId: lesson.id, taskId, result }));
      applyMemory(lesson.courseId, saved.memory);
    } catch {
      if (selected.current === lesson.courseId) patch(lesson.courseId, { error: "Unable to save this practice result." });
    }
  }

  async function record(lesson: Pick<Lesson, "id" | "courseId" | "activities">, index: number, attempt: Attempt) {
    try {
      const result = await json<{ memory: Memory }>("/api/attempt", post({ lessonId: lesson.id, activityIndex: index,
        activityId: lesson.activities[index]?.id, ...attempt }));
      applyMemory(lesson.courseId, result.memory);
    } catch {
      if (selected.current === lesson.courseId) patch(lesson.courseId, { error: "Unable to save this answer." });
    }
  }

  async function coach(lesson: Pick<Lesson, "id" | "courseId" | "activities">, index: number, request: CoachingRequest, signal?: AbortSignal) {
    const data = await json<{ result: CoachingResult; turn: LessonQuestion; memory: Memory }>("/api/coach", post({
      lessonId: lesson.id, activityIndex: index, activityId: lesson.activities[index]?.id, ...request,
    }, signal));
    applyMemory(lesson.courseId, data.memory);
    addTurn(lesson, data.turn);
    return data.result;
  }



  async function deleteCourse(id: string) {
    const result = await json<{ courses: Course[] }>("/api/course/" + encodeURIComponent(id), { method: "DELETE" });
    deletedCourses.current.add(id);
    feedRevision.current++;
    for (const pending of outbox) if (requestCourseId(pending) === id) removePending(pending);
    viewRequests.current.delete(id);
    workspaceStorage.removeItem("any-lesson/" + id);
    setCourses((previous) => previous.filter((course) => course.id !== id));
    setSlots((previous) => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
    if (selected.current !== id) return false;
    void openCourse(result.courses[0]?.id ?? newCourseKey);
    return true;
  }

  const conversation = useLessonConversation(savedSlot.lesson?.courseId ?? "", addTurn, applyMemory);
  async function reviewTask(lesson: Lesson, prompt: string, draft: string, output: string) {
    return conversation.review(lesson.courseId, draft, async () => {
      const { turn } = await json<{ turn: LessonQuestion }>("/api/lesson-question", post({
        lessonId: lesson.id, question: "Review my answer", exercise: { intent: "review", prompt, draft, output },
      }));
      addTurn(lesson, turn);
      return turn.answer;
    });
  }
  const practice = useLessonPractice(savedSlot.lesson, studying, updateLesson);

  return {
    ...conversation, ...practice, reviewTask, addTurn, courses: listedCourses, selectedKey, slot, studying, localVoice, initializing, libraryError, createCourse, ask, openCourse, enterCourse,
    retryLibrary: () => {
      if (initializing) return;
      setInitializing(true);
      setBootstrapAttempt(previous => previous + 1);
    },
    queuedExtension: outbox.some((request) => request.courseId === selectedKey),
    openLibrary: () => navigate(null), record, recordTask, coach, deleteCourse, setLessonCompleted,
    applyLibraryBuild: (course: Course) => {
      feedRevision.current++;
      setCourses((previous) => previous.map((item) => item.id === course.id ? course : item));
    },
    memory: slot.data?.memory ?? emptyMemory,
    retryBuild: (id?: string) => buildAction("retry", id),
    async continueLive(id: string, job: string, lessonId: string) {
      const result = await apiRequest("/api/course-builds/"+encodeURIComponent(job)+"/activity",post({ lessonId, intent:"continue" }));
      if (!result.ok) throw new Error("Couldn’t prepare the next step. Try again.");
      const state = await json<{courses:Course[]; build:CourseBuild}>("/api/course-builds?course="+encodeURIComponent(id));
      feedRevision.current++;
      setCourses(state.courses.filter(course=>!deletedCourses.current.has(course.id)));
      patch(id,{build:state.build,error:""});
      if (id === currentCourse?.id && state.build.ready > (currentCourse.buildReady ?? 0)) await loadCourse(id,lessonId);
    },
    finishBuild: () => buildAction("finish"),
    startChapter,
    updateDraft: (draft: string) => patch(selectedKey, { draft }),
    clearError: () => patch(selectedKey, { error: "", retry: "" }),
    stop: (id?: string) => buildAction("stop", id),
  };
}
