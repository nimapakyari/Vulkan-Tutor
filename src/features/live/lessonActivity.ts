import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";
import type { LiveRequest } from "../../../shared/contracts/live";

export type LessonAction = NonNullable<LiveRequest["activity"]>;

// One ephemeral cue per open lesson. Only the composer subscribes. There
// are no API calls, persisted drafts or lesson rerenders on each gesture.
export function createLessonActivity() {
  const subscribers = new Set<()=>void>();
  let current: {key:string; value:LessonAction} | undefined;
  return {
    read:()=>current?.value,
    subscribe(fn:()=>void) {
      subscribers.add(fn);
      return ()=>{ subscribers.delete(fn); };
    },
    record(key:string, title:string, action:string | null) {
      if (!action) {
        if (current?.key !== key) return;
        current = undefined;
      } else {
        if (current?.key === key && current.value.action === action) return;
        current = {key, value:{title:title.trim().slice(0,160) || "Practice", action:action.slice(0,240)}};
      }
      for (const fn of subscribers) fn();
    }
  };
}

export const LessonActivity = createContext<ReturnType<typeof createLessonActivity> | null>(null);

export function useLessonActivity(key: string, title: string) {
  const channel = useContext(LessonActivity);
  const record = useCallback((action: string | null) => channel?.record(key,title,action), [channel,key,title]);
  useEffect(() => () => record(null), [record]);
  return channel ? record : undefined;
}

const noActivity = createLessonActivity();
export function useLatestAction() {
  const channel = useContext(LessonActivity) ?? noActivity;
  return useSyncExternalStore(channel.subscribe,channel.read);
}
