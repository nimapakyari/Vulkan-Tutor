import { useLessonActivity } from "../live/lessonActivity";
import { UpdateCheck, wasSolved } from "../study/LessonChecks";
import { type ReactNode, createContext, lazy, Suspense, useContext, useLayoutEffect, useRef, useState } from "react";
import { ActivityReset, InteractionActionIcon, InteractionActions } from "./InteractionCard";
import { workspaceStorage } from "../../app/workspaceStorage";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";
import type { Attempt, CoachingRequest, CoachingResult, Lesson } from "../../types";
import { Lightbulb } from "lucide-react";
import type { ActivityRepairStatus, HeaderHint } from "./Sandbox";
import { supportsEnglishActivityCompletion, type EnglishActivityOutcome } from "../../../shared/subjectModules/english/study";
import { ActivityLoading } from "./ActivityLoading";
const Sandbox = lazy(() => import("./Sandbox").then(({ Sandbox }) => ({ default: Sandbox })));
export const ActivityNext = createContext<(() => void) | undefined>(undefined);

type FrameProps = {
  renderHeader: (reset: ReactNode) => ReactNode;
  lesson: Lesson; index: number; onAttempt: (attempt: Attempt, index: number) => void;
  onSpeak: (text: string, language?: string) => void; onRepair?: (error: string) => void;
  onCoach: (request: CoachingRequest, index: number, signal?: AbortSignal) => Promise<CoachingResult>;
  onState?: (state: unknown) => void;
  onStateChange?: (state: unknown) => void;
  onComplete?: (outcome: EnglishActivityOutcome) => void;
  onAdvance?: () => void;
  onRestart?: () => void;
  completedCorrectly?: boolean;
  initialState?: unknown;
  initialStateUpdatedAt?: number;
  inlineReview?: boolean;
  timedLanguagePractice?: boolean;
  motion?: boolean;
  teachingLanguage?: TeachingLanguage;
  repairStatus?: ActivityRepairStatus;
};

export function ActivityFrame({ renderHeader, lesson, index, onAttempt, onSpeak, onRepair, onCoach, onState, onStateChange, onComplete,
  onAdvance, onRestart, completedCorrectly, initialState, initialStateUpdatedAt, inlineReview, timedLanguagePractice, motion,
  repairStatus, teachingLanguage = "en" }: FrameProps) {
  const activity = lesson.activities[index];
  const sequenceNext = useContext(ActivityNext);
  const advance = onAdvance ?? sequenceNext;
  const activityId = lesson.id + "/" + (activity?.id ?? index);
  const record = useLessonActivity(activityId,activity?.title || lesson.title);
  const update = useContext(UpdateCheck);
  const solvedKey = "activity-solved/" + activityId;
  const [solved, setSolved] = useState(() => completedCorrectly ?? wasSolved(activityId));
  const [hint, setHint] = useState<HeaderHint>();
  const [dictationSlot, setDictationSlot] = useState<HTMLSpanElement | null>(null);
  const [replays, setReplays] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const focusNext = useRef(false);
  const hasNext = Boolean(advance && (solved || !replays && completedCorrectly));
  useLayoutEffect(() => {
    if (hasNext && focusNext.current) { focusNext.current = false; next.current?.focus({ preventScroll: true }); }
  }, [hasNext]);
  const persian = teachingLanguage === "fa";
  function markSolved() {
    update?.(activityId, true);
    focusNext.current = true;
    setSolved(true);
    if (!inlineReview) { try { workspaceStorage.setItem(solvedKey, "true"); } catch { /* Session only. */ } }
  }
  function clearSolved() {
    update?.(activityId, false);
    focusNext.current = false;
    setSolved(false);
    try { workspaceStorage.removeItem(solvedKey); } catch { /* Session only. */ }
  }
  function restart() {
    record?.(null);
    clearSolved();
    try {
      for (const suffix of ["", "/reading"]) {
        const key = "any-activity/" + activityId + suffix;
        workspaceStorage.removeItem(key);
        workspaceStorage.removeItem(key + "/updated");
      }
    } catch { /* Remount with in-memory state when storage is disabled. */ }
    setReplays(count => count + 1);
    onRestart?.();
    requestAnimationFrame(() => stage.current?.focus({ preventScroll: true }));
  }
  if (!activity) return null;
  return <>
    {renderHeader(<>
      <span className="activity-dictation-slot" ref={setDictationSlot} />
      {hint && !hasNext && <button type="button" className="activity-hint" aria-expanded={hint.expanded}
        title={persian ? "راهنما" : "Hint"} onClick={hint.activate}>
        <Lightbulb size={16} aria-hidden="true" />{persian ? "راهنما" : "Hint"}
      </button>}
      <ActivityReset persian={persian} onReset={restart} />
    </>)}
    <div className="activity-answer-stage" data-activity-solved={hasNext || undefined} inert={hasNext} ref={stage} tabIndex={-1}>
      <Suspense fallback={<ActivityLoading label={persian ? "در حال باز کردن تمرین…" : "Opening activity…"} />}>
      <Sandbox onLearnerAction={record} onHint={setHint} dictationSlot={dictationSlot} key={`${activityId}/${replays}`} activity={activity} activityId={activityId} embedded restarting={replays > 0} sequenceSolved={hasNext}
        learningGoal={lesson.objective || lesson.title} onAnswer={(attempt) => {
          onAttempt(attempt, index);
          if (!supportsEnglishActivityCompletion(activity) && attempt.correct === true) markSolved();
        }}
        onSpeak={onSpeak} onCoach={(request, signal) => onCoach(request, index, signal)}
        onLocalReset={update && !inlineReview ? clearSolved : undefined}
        onLocalVerdict={correct => { if (correct) markSolved(); }}
        onRepair={onRepair} onState={onState} onStateChange={onStateChange} onComplete={outcome => {
          onComplete?.(outcome);
          if (outcome === "correct") markSolved();
        }}
        initialState={replays ? undefined : initialState} initialStateUpdatedAt={replays ? undefined : initialStateUpdatedAt}
        inlineReview={inlineReview} timedLanguagePractice={timedLanguagePractice} motion={motion} repairStatus={repairStatus} teachingLanguage={teachingLanguage} />
      </Suspense>
    </div>
    {hasNext && <InteractionActions className="activity-sequence-footer">
      <span className="screen-reader-only" role="status">{persian ? "پاسخ درست است" : "Correct answer"}</span>
      <button type="button" className="primary-button" onClick={advance} ref={next}>{persian ? "تمرین بعد" : "Next activity"}
        <InteractionActionIcon name="next" /></button>
    </InteractionActions>}
  </>;
}
