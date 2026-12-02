import { useEffect } from "react";
import { post } from "../../app/apiClient";

const buildPath = (id: string) => "/api/course-builds/" + encodeURIComponent(id);

export function useBuildActivity(buildId: string | null | undefined, lessonId: string, firstBuilds: string) {
  const activityPath = buildId ? buildPath(buildId) : null;

  useEffect(() => {
    if (!activityPath || !lessonId) return;
    const heartbeat = () => {
      if (!document.hidden) void fetch(activityPath + "/activity", post({ lessonId })).catch(() => {});
    };
    heartbeat();
    const interval = window.setInterval(heartbeat, 15_000);
    document.addEventListener("visibilitychange", heartbeat);
    window.addEventListener("pageshow", heartbeat);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", heartbeat);
      window.removeEventListener("pageshow", heartbeat);
    };
  }, [activityPath, lessonId]);

  useEffect(() => {
    if (!activityPath) return;
    const leave = () => {
      void fetch(activityPath + "/leave", { ...post({}), keepalive: true }).catch(() => {});
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [activityPath]);

  useEffect(() => {
    if (!firstBuilds) return;
    const paths = firstBuilds.split(",").map(buildPath);
    const heartbeat = () => {
      if (document.hidden) return;
      for (const path of paths) void fetch(path + "/activity", post({})).catch(() => {});
    };
    const leave = () => {
      for (const path of paths) void fetch(path + "/leave", { ...post({}), keepalive: true }).catch(() => {});
    };
    heartbeat();
    const interval = window.setInterval(heartbeat, 15_000);
    document.addEventListener("visibilitychange", heartbeat);
    window.addEventListener("pageshow", heartbeat);
    window.addEventListener("pagehide", leave);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", heartbeat);
      window.removeEventListener("pageshow", heartbeat);
      window.removeEventListener("pagehide", leave);
    };
  }, [firstBuilds]);
}
