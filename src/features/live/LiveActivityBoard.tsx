import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Lightbulb } from "lucide-react";
import type { CourseOptions } from "../../../shared/contracts/course";
import type { LiveBoardData } from "../../../shared/contracts/liveBoard";
import type { Activity, CoachingResult } from "../../types";
import { json, post } from "../../app/apiClient";
import { workspaceStorage } from "../../app/workspaceStorage";
import { ActivityLoading } from "../practice/ActivityLoading";
import { ActivityReset, InteractionCard, InteractionHeader } from "../practice/InteractionCard";
import { Sandbox, type HeaderHint } from "../practice/Sandbox";
import { NarrationPlayer } from "../study/Narration";
import { sessions } from "./useLiveSession";

type Board = Extract<LiveBoardData, {kind:"activity"}>;
type Props = {
  sessionId?: string; boardId?: string; board: Board; model?: CourseOptions;
  onChange: (next: LiveBoardData) => void; disabled?: boolean;
};

export default function LiveActivityBoard({sessionId, boardId = sessionId, board, model, onChange, disabled}: Props) {
  const voice = useContext(NarrationPlayer);
  const [activity,setActivity] = useState<Activity>();
  const [error,setError] = useState("");
  const [retry,setRetry] = useState(0);
  const [replay,setReplay] = useState(0);
  const [hint,setHint] = useState<HeaderHint>();
  const [slot,setSlot] = useState<HTMLSpanElement | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const current = useRef(board);
  const url = sessions + "/" + sessionId + "/activity?boardId=" + encodeURIComponent(boardId ?? "");
  const id = "live/" + sessionId + "/" + boardId;
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    json<Activity>(url,{signal:controller.signal}).then(value => {
      if (!controller.signal.aborted) setActivity(value);
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof TypeError ? "Couldn’t load the activity." : reason.message);
    });
    return () => controller.abort();
  },[url,retry]);
  useLayoutEffect(() => { current.current = board; },[board]);
  // One response can emit save, learner action and verdict in the same frame.
  // Merge against the latest checkpoint without remounting the running exercise.
  function patch(changes: Partial<Board>) {
    if (disabled) return;
    const next = {...current.current,...changes};
    if (JSON.stringify(next) === JSON.stringify(current.current)) return;
    current.current = next;
    onChange(next);
  }
  function restart() {
    try {
      workspaceStorage.removeItem("any-activity/"+id);
      workspaceStorage.removeItem("any-activity/"+id+"/updated");
    } catch { /* Remount even when storage is disabled. */ }
    patch({snapshot:undefined,verdict:undefined,action:undefined,attempt:undefined});
    setHint(undefined);
    setReplay(count => count + 1);
    stage.current?.focus({preventScroll:true});
  }
  if (error) return <div className="lb-row">
    <p role="alert">{error}</p>
    <button className="lb-control" type="button" onClick={()=>setRetry(count=>count+1)}>Try again</button>
  </div>;
  if (!activity) return <ActivityLoading label="Opening activity…" />;
  return <InteractionCard className="live-board" data-kind="activity" label={board.title} lang="en" dir="ltr">
    <InteractionHeader title={board.title} action={<>
      <span className="activity-dictation-slot" ref={setSlot} />
      {hint && <button className="activity-hint" type="button" disabled={disabled}
        onClick={hint.activate} aria-expanded={hint.expanded}><Lightbulb size={16} aria-hidden />Hint</button>}
      <ActivityReset onReset={restart} disabled={disabled} />
    </>} />
    <div className="activity-answer-stage" ref={stage} tabIndex={-1} inert={disabled}>
      <Sandbox key={replay} embedded activity={activity} activityId={id} onHint={setHint} dictationSlot={slot}
        initialState={board.snapshot} restarting={replay>0}
        onStateChange={snapshot => patch({snapshot:snapshot as Board["snapshot"]})}
        onLearnerAction={action => patch({action:action?.trim().slice(0,240) || undefined})}
        onAnswer={({question,answer,correct}) => patch({attempt:{question,answer},verdict:correct ? "correct" : "incorrect"})}
        onComplete={outcome => patch({verdict:outcome==="correct" || outcome==="incorrect" ? outcome : "unscored"})}
        onLocalVerdict={correct => patch({verdict:correct ? "correct" : "incorrect"})}
        onLocalReset={() => patch({attempt:undefined,action:undefined,verdict:undefined})}
        onSpeak={(text,language)=>voice?.speak(text,language)}
        onCoach={(request,signal)=>json<CoachingResult>(url,post({...request,model},signal))} />
    </div>
  </InteractionCard>;
}
