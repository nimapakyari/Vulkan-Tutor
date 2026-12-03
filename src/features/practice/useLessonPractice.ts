import { useEffect, useRef, useState } from "react";
import { json, post } from "../../app/apiClient";
import type { Activity, Lesson } from "../../types";

const emptyPractice = { busy: false, error: "", request: undefined as string | undefined, inlineIndex: undefined as number | undefined };

export function useLessonPractice(lesson: Lesson | null, studying: boolean,
  updateLesson: (lesson: Lesson, update: (current: Lesson) => Lesson, activity: number) => void) {
  const practicing = useRef(new Map<string, AbortController>());
  const [practiceJobs, setPracticeJobs] = useState<Record<string, typeof emptyPractice>>({});
  async function buildPractice(lesson: Lesson, request?: string, sceneIndex?: number,
    { showInline = false, activityIndex = sceneIndex ?? 0 } = {}) {
    if (practicing.current.has(lesson.id)) return;
    const controller = new AbortController();
    practicing.current.set(lesson.id, controller);
    const inlineIndex = showInline ? activityIndex : undefined;
    setPracticeJobs((previous) => ({ ...previous, [lesson.id]: { busy: true, error: "", request, inlineIndex } }));
    try {
      const { activities } = await json<{ activities: Activity[] }>("/api/practice",
        post({ lessonId: lesson.id, request, sceneIndex }, controller.signal));
      updateLesson(lesson, (current) => ({ ...current, activities }), sceneIndex ?? 0);
      const failed = inlineIndex !== undefined && activities[inlineIndex]?.validation?.keyCheck === "scene-build-incomplete";
      setPracticeJobs((previous) => ({ ...previous, [lesson.id]: failed ?
        { busy: false, error: "Couldn’t build this visual. Try again.", request, inlineIndex } : emptyPractice }));
    } catch (error) {
      setPracticeJobs((previous) => ({ ...previous, [lesson.id]: controller.signal.aborted ? emptyPractice :
        { busy: false, error: (error as Error).message, request, inlineIndex } }));
    } finally {
      practicing.current.delete(lesson.id);
    }
  }

  const lessonId = lesson?.id;
  useEffect(() => {
    if (!studying || !lessonId) return;
    const jobs = practicing.current;
    return () => { jobs.get(lessonId)?.abort(); };
  }, [studying, lessonId]);
  const practice = (lessonId && practiceJobs[lessonId]) || emptyPractice;

  return { buildPractice, practice };
}
