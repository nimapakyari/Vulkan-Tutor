import { lazy, Suspense } from "react";
import type { Attempt, CoachingRequest, CoachingResult, Lesson } from "../../types";
import type { ActivityRepairStatus } from "./Sandbox";
const Sandbox = lazy(() => import("./Sandbox").then(({ Sandbox }) => ({ default: Sandbox })));

type FrameProps = {
  lesson: Lesson; index: number; onAttempt: (attempt: Attempt, index: number) => void;
  onSpeak: (text: string, language?: string) => void; onRepair?: (error: string) => void;
  onCoach: (request: CoachingRequest, index: number, signal?: AbortSignal) => Promise<CoachingResult>;
  onState?: (state: unknown) => void;
  repairStatus?: ActivityRepairStatus;
};

export function ActivityFrame({ lesson, index, onAttempt, onSpeak, onRepair, onCoach, onState, repairStatus }: FrameProps) {
  const activity = lesson.activities[index];
  if (!activity) return null;
  return <Suspense fallback={<div className="activity-mount" aria-busy="true">
    <div className="activity-opening" role="status">Opening activity</div>
  </div>}>
    <Sandbox key={activity.id ?? index} activity={activity} activityId={lesson.id + "/" + (activity.id ?? index)} embedded
      learningGoal={lesson.objective || lesson.title} onAnswer={(attempt) => onAttempt(attempt, index)}
      onSpeak={onSpeak} onCoach={(request, signal) => onCoach(request, index, signal)}
      onRepair={onRepair} onState={onState} repairStatus={repairStatus} />
  </Suspense>;
}
