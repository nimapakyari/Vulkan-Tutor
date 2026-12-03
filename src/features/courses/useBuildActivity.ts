import { useEffect } from "react";
import { apiRequest, post } from "../../app/apiClient";

export function useBuildActivity(buildId: string | null | undefined, lessonId: string) {
  useEffect(() => {
    if (!buildId || !lessonId) return;
    const attend = () => {
      void apiRequest("/api/course-builds/" + encodeURIComponent(buildId) + "/activity", post({ lessonId })).catch(() => {});
    };
    attend();
    window.addEventListener("online", attend);
    return () => window.removeEventListener("online", attend);
  }, [buildId, lessonId]);
}
