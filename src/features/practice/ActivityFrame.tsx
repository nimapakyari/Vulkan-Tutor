import { lazy, Suspense } from "react";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";
import type { Attempt, CoachingRequest, CoachingResult, Lesson } from "../../types";
import type { ActivityRepairStatus } from "./Sandbox";
import type { EnglishActivityOutcome } from "../../../shared/subjectModules/english/study";
import { ActivityLoading } from "./ActivityLoading";
const Sandbox = lazy(() => import("./Sandbox").then(({ Sandbox }) => ({ default: Sandbox })));

type FrameProps = {
  lesson: Lesson; index: number; onAttempt: (attempt: Attempt, index: number) => void;
  onSpeak: (text: string, language?: string) => void; onRepair?: (error: string) => void;
  onCoach: (request: CoachingRequest, index: number, signal?: AbortSignal) => Promise<CoachingResult>;
  onState?: (state: unknown) => void;
  onStateChange?: (state: unknown) => void;
  onComplete?: (outcome: EnglishActivityOutcome) => void;
  initialState?: unknown;
  initialStateUpdatedAt?: number;
  inlineReview?: boolean;
  timedLanguagePractice?: boolean;
  motion?: boolean;
  teachingLanguage?: TeachingLanguage;
  repairStatus?: ActivityRepairStatus;
};

export function ActivityFrame({ lesson, index, onAttempt, onSpeak, onRepair, onCoach, onState, onStateChange, onComplete,
  initialState, initialStateUpdatedAt, inlineReview, timedLanguagePractice, motion, repairStatus, teachingLanguage = "en" }: FrameProps) {
  const activity = lesson.activities[index];
  if (!activity) return null;
  return <Suspense fallback={<ActivityLoading label={teachingLanguage === "fa" ? "در حال باز کردن تمرین…" : "Opening activity…"} />}>
    <Sandbox key={activity.id ?? index} activity={activity} activityId={lesson.id + "/" + (activity.id ?? index)} embedded
      learningGoal={lesson.objective || lesson.title} onAnswer={(attempt) => onAttempt(attempt, index)}
      onSpeak={onSpeak} onCoach={(request, signal) => onCoach(request, index, signal)}
      onRepair={onRepair} onState={onState} onStateChange={onStateChange} onComplete={onComplete}
      initialState={initialState} initialStateUpdatedAt={initialStateUpdatedAt}
      inlineReview={inlineReview} timedLanguagePractice={timedLanguagePractice} motion={motion} repairStatus={repairStatus} teachingLanguage={teachingLanguage} />
  </Suspense>;
}
