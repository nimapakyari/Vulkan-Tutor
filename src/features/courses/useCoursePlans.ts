import { workspaceStorage } from "../../app/workspaceStorage";
import { useRef, useState } from "react";
import { coursePlanRequestSchema, type CourseOptions, type CourseOutline } from "../../../shared/contracts/course";
import { json, post } from "../../app/apiClient";

export type PlanRefinement = { instruction: string; lessonIndices?: number[] };
export type CoursePlanDraft = {
  id: string;
  question: string;
  parentCourseId?: string;
  options: CourseOptions;
  outline?: CourseOutline;
  pending: "plan" | "revision" | "build" | null;
  error?: string;
  updated: number;
};

const prefix = "vulkan-course-plan/";

export const revisionDraftKey = (id: string) => "vulkan-course-revision/" + id;

export function discardCourseRevisionDraft(id: string) {
  try {
    const root = revisionDraftKey(id);
    for (const key of workspaceStorage.keys()) if (key === root || key.startsWith(root + "/")) workspaceStorage.removeItem(key);
  } catch { /* Storage may be disabled. */ }
}

function storedPlans(): CoursePlanDraft[] {
  try {
    return workspaceStorage.keys().filter((key) => key.startsWith(prefix)).flatMap((key) => {
      try {
        const value = JSON.parse(workspaceStorage.getItem(key) ?? "null") as Partial<CoursePlanDraft> | null;
        const plan = coursePlanRequestSchema.safeParse(value);
        const id = key.slice(prefix.length);
        if (!plan.success || !value || typeof value.updated !== "number" || !Number.isFinite(value.updated) || value.id !== id) return [];
        return [{ id, question: plan.data.question, parentCourseId: plan.data.parentCourseId, options: plan.data.options ?? {}, outline: plan.data.outline,
          updated: value.updated, pending: null, error: value.pending && !plan.data.outline
            ? "Planning was interrupted. Preview the plan to try again." : typeof value.error === "string" ? value.error : undefined }];
      } catch { return []; }
    });
  } catch { return []; }
}

export function coursePlanTitle(draft: CoursePlanDraft) {
  const topic = draft.question.replace(/\s+/g, " ");
  return draft.outline?.title ?? (topic.length > 74 ? topic.slice(0, 73).trimEnd() + "…" : topic);
}

export function useCoursePlans(createCourse: (question: string, options: CourseOptions, outline: CourseOutline | undefined, id: string, parentCourseId?: string) => Promise<string | undefined>) {
  const [drafts, setDrafts] = useState(storedPlans);
  const current = useRef(drafts);
  const requests = useRef(new Map<string, AbortController>());

  function update(id: string, draft?: CoursePlanDraft) {
    const rest = current.current.filter((entry) => entry.id !== id);
    current.current = draft ? [draft, ...rest] : rest;
    setDrafts(current.current);
    try {
      if (draft) workspaceStorage.setItem(prefix + id, JSON.stringify(draft));
      else workspaceStorage.removeItem(prefix + id);
    } catch { /* The plan remains available in this tab. */ }
  }

  async function preview(id: string, question: string, options: CourseOptions, refinement?: PlanRefinement, parentCourseId?: string) {
    const existing = current.current.find((entry) => entry.id === id);
    if (!question.trim() || existing?.pending || (refinement && !existing?.outline)) return false;
    const controller = new AbortController();
    const draft: CoursePlanDraft = { id, question: question.trim(), options, parentCourseId: refinement ? existing?.parentCourseId : parentCourseId, outline: refinement ? existing?.outline : undefined,
      pending: refinement ? "revision" : "plan", updated: Date.now() };
    requests.current.set(id, controller);
    update(id, draft);
    try {
      const { outline } = await json<{ outline: CourseOutline }>("/api/course-plans", post({
        question: draft.question, options: draft.options, outline: draft.outline, refinement, parentCourseId: draft.parentCourseId,
      }, controller.signal));
      if (controller.signal.aborted) return false;
      update(id, { ...draft, outline, pending: null });
      return true;
    } catch (failure) {
      if (!controller.signal.aborted) update(id, { ...draft, pending: null, error: (failure as Error).message });
      return false;
    } finally {
      requests.current.delete(id);
    }
  }

  async function build(draft: CoursePlanDraft) {
    const { id } = draft;
    if (current.current.find((entry) => entry.id === id)?.pending) return false;
    update(id, { ...draft, pending: "build", error: undefined });
    let failure: string | undefined;
    try { failure = await createCourse(draft.question, { ...draft.options, buildAll: draft.options.buildAll ?? false }, draft.outline, draft.id, draft.parentCourseId); }
    catch { failure = "This course could not be queued. Try again."; }
    if (failure) update(id, { ...draft, pending: null, error: failure });
    else update(id);
    return !failure;
  }

  function discard(id: string) {
    requests.current.get(id)?.abort();
    update(id);
  }

  function approve(id: string) {
    const draft = current.current.find((entry) => entry.id === id);
    return draft?.outline ? build(draft) : Promise.resolve(false);
  }

  function buildDirect(id: string, goal: string, options: CourseOptions, parentCourseId?: string) {
    return build({ id, question: goal.trim(), options, parentCourseId, pending: null, updated: Date.now() });
  }

  return { drafts, preview, approve, buildDirect, discard };
}
