import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import type { Lesson } from "../../types";
import { workspaceStorage } from "../../app/workspaceStorage";

type Update = (id: string, passed?: boolean) => void;
export const UpdateCheck = createContext<Update | undefined>(undefined);
export const PendingChecks = createContext<string[]>([]);

export function wasSolved(id: string) {
  try { return workspaceStorage.getItem("activity-solved/" + id) === "true"; }
  catch { return false; }
}

// The lesson owns the whole set, including activities on currently unmounted tabs.
export function LessonChecks({ lesson, children }: { lesson?: Lesson; children: ReactNode }) {
  const [results, setResults] = useState(new Map<string, boolean>());
  const update = useCallback<Update>((id, passed) => setResults(previous => {
    if (previous.get(id) === passed) return previous;
    const next = new Map(previous);
    if (passed === undefined) next.delete(id);
    else next.set(id, passed);
    return next;
  }), []);
  const required = useMemo(() => lesson?.activities.flatMap((activity, index) => {
    if (activity.recipe?.version !== 1 || activity.validation?.state === "fallback" || activity.validation?.keyCheck === "scene-build-incomplete" ||
      !/<button\b[^>]*\bdata-practice-check\b/i.test(activity.html)) return [];
    const key = lesson.id + "/" + (activity.id ?? index);
    return [{ key, target: lesson.id + "-activity-" + index, solved: wasSolved(key) }];
  }) ?? [], [lesson?.id, lesson?.activities]);
  const remaining = required.flatMap(({key, target, solved}) => (results.get(key) ?? solved) ? [] : [target]);
  for (const [id, passed] of results) if (id.startsWith("task-") && !id.includes("/") && !passed) remaining.push(id);
  return <UpdateCheck value={update}><PendingChecks value={remaining}>{children}</PendingChecks></UpdateCheck>;
}

export function useTaskCheck(id: string, required: boolean, passed: boolean) {
  const update = useContext(UpdateCheck);
  useLayoutEffect(() => {
    if (!update || !required) return;
    update(id, passed);
    return () => update(id);
  }, [update, id, required, passed]);
}
