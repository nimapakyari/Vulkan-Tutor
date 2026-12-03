import { offlinePreview } from "../../app/offlinePreview";
import { useEffect, useEffectEvent, useRef } from "react";
import { generationEventSchema } from "../../../shared/contracts/course";

export function useGenerationFeed({ active, initializing, studying, selectedKey, pendingRequests, refresh }: {
  active: boolean; initializing: boolean; studying: boolean; selectedKey: string; pendingRequests: number;
  refresh: (updatedLessons: ReadonlySet<string>) => Promise<void>;
}) {
  const refreshing = useRef(false);
  const refreshPending = useRef(false);
  const connected = useRef(false);
  const lessonUpdates = useRef(new Set<string>());

  const update = useEffectEvent(async () => {
    if (document.hidden || initializing) return;
    if (refreshing.current) { refreshPending.current = true; return; }
    refreshing.current = true;
    const updatedLessons = lessonUpdates.current;
    lessonUpdates.current = new Set();
    try { await refresh(updatedLessons); }
    finally {
      refreshing.current = false;
      if (refreshPending.current) {
        refreshPending.current = false;
        queueMicrotask(() => { void update(); });
      }
    }
  });

  useEffect(() => {
    if (offlinePreview) return;
    const recover = () => { void update(); };
    const interval = window.setInterval(() => {
      if (!connected.current || pendingRequests) recover();
    }, active ? 1250 : 8000);
    document.addEventListener("visibilitychange", recover);
    window.addEventListener("online", recover);
    recover();
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", recover);
      window.removeEventListener("online", recover);
    };
  }, [active, initializing, studying, selectedKey, pendingRequests]);

  useEffect(() => {
    if (offlinePreview || initializing || typeof EventSource === "undefined") return;
    const events = new EventSource("/api/generation/events");
    const ready = () => { connected.current = true; void update(); };
    const message = (event: MessageEvent<string>) => {
      try {
        const parsed = generationEventSchema.safeParse(JSON.parse(event.data));
        if (!parsed.success) return;
        if (parsed.data.kind === "lesson.ready" && parsed.data.lessonId) lessonUpdates.current.add(parsed.data.lessonId);
        void update();
      } catch { /* Reconnection refreshes the current state. */ }
    };
    events.addEventListener("ready", ready);
    events.addEventListener("generation", message);
    events.onerror = () => { connected.current = false; void update(); };
    return () => { connected.current = false; events.close(); };
  }, [initializing]);
}
