import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { json, post } from "../../app/apiClient";
import type { EnglishActivityOutcome, EnglishActivityProgress, EnglishStudy, EnglishStudyMutation } from "../../../shared/subjectModules/english/study";

type ActivityUpdate = Extract<EnglishStudyMutation, { activityId: string }>;
type StudyResult = { activity?: EnglishActivityProgress; celebrated?: boolean };

export const englishStudyKey = (courseId?: string, lessonId?: string) => ["english-study", courseId, lessonId];

export function useEnglishStudy(courseId?: string, lessonId?: string) {
  const client = useQueryClient();
  const path = `/api/course/${encodeURIComponent(courseId ?? "")}/english-study`;
  const key = englishStudyKey(courseId, lessonId);
  const pending = useRef(new Map<string, { timer: number; flush: () => void; draft: NonNullable<EnglishActivityProgress["draft"]> }>());
  const requests = useRef(new Map<string, Promise<unknown>>());
  const query = useQuery({ queryKey: key, enabled: Boolean(courseId && lessonId), staleTime: 15_000,
    queryFn: ({ signal }) => json<EnglishStudy>(path + "?lesson=" + encodeURIComponent(lessonId ?? ""), { signal }) });

  useEffect(() => {
    const queued = pending.current;
    const flushAll = () => { for (const { flush } of queued.values()) flush(); };
    window.addEventListener("pagehide", flushAll);
    return () => { window.removeEventListener("pagehide", flushAll); flushAll(); };
  }, [courseId, lessonId]);

  function write(input: EnglishStudyMutation) {
    return json<StudyResult>(path, { ...post(input), keepalive: true });
  }

  function update(input: ActivityUpdate) {
    const { activityId } = input;
    const previous = requests.current.get(activityId);
    const request = Promise.resolve(previous).catch(() => undefined).then(() => write(input));
    requests.current.set(activityId, request);
    void request.finally(() => {
      if (requests.current.get(activityId) === request) requests.current.delete(activityId);
    }).catch(() => {});
    return request;
  }

  function storeDraft(activityId: string, value: NonNullable<EnglishActivityProgress["draft"]>) {
    if (!lessonId) return;
    const queued = pending.current;
    const prior = queued.get(activityId);
    if (prior) window.clearTimeout(prior.timer);
    const current = client.getQueryData<EnglishStudy>(key)?.activities[activityId];
    const status = !current || current.status === "skipped" ? "in-progress" : undefined;
    const flush = () => {
      window.clearTimeout(timer);
      queued.delete(activityId);
      void update({ lessonId, activityId, status, draft: value }).then(() => {
        if (status) void client.invalidateQueries({ queryKey: key });
      }, () => { /* The same draft is also stored by the activity frame on this device. */ });
    };
    const timer = window.setTimeout(flush, 400);
    queued.set(activityId, { timer, flush, draft: value });
  }

  async function setStatus(activityId: string, status: EnglishActivityProgress["status"], outcome?: EnglishActivityOutcome, reset = false) {
    if (!lessonId) return;
    const queued = pending.current.get(activityId);
    if (queued) {
      window.clearTimeout(queued.timer);
      pending.current.delete(activityId);
    }
    const result = await update({ lessonId, activityId, status, outcome, draft: reset ? null : queued?.draft });
    if (result.activity) {
      const progress = result.activity;
      client.setQueryData<EnglishStudy>(key, study => study &&
        ({ ...study, activities: { ...study.activities, [activityId]: progress } }));
    }
    await client.invalidateQueries({ queryKey: key });
  }

  async function celebrate() {
    return lessonId ? Boolean((await write({ lessonId, kind: "celebrate" })).celebrated) : false;
  }

  return { ...query, storeDraft, setStatus, celebrate };
}

export function useEnglishQuizDraft(courseId?: string, lessonId?: string, activityId?: string) {
  const ready = Boolean(courseId && lessonId && activityId);
  const path = `/api/course/${encodeURIComponent(courseId ?? "")}/english-study`;
  const query = useQuery({ queryKey: ["english-quiz-draft", courseId, activityId], enabled: ready, retry: 1,
    queryFn: ({ signal }) => json<{ draft?: unknown; updatedAt?: number }>(path + `/quiz/${encodeURIComponent(activityId ?? "")}?lesson=${encodeURIComponent(lessonId ?? "")}`, { signal }) });
  const pendingWrite = useRef<{ timer: number; flush: () => void }>(null);
  const lastWrite = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    const flush = () => pendingWrite.current?.flush();
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, [courseId, lessonId, activityId]);

  function save(draft: unknown) {
    if (!ready) return;
    if (pendingWrite.current) window.clearTimeout(pendingWrite.current.timer);
    const request = post({ kind: "quiz-draft", lessonId, sessionId: activityId, draft });
    const flush = () => {
      window.clearTimeout(timer);
      pendingWrite.current = null;
      lastWrite.current = lastWrite.current.catch(() => undefined).then(() => json(path, { ...request, keepalive: true }));
      void lastWrite.current.catch(() => { /* The frame has its own local restore point. */ });
    };
    const timer = window.setTimeout(flush, 400);
    pendingWrite.current = { timer, flush };
  }

  return { restoring: ready && query.isPending, saved: query.data, save: ready ? save : undefined };
}
