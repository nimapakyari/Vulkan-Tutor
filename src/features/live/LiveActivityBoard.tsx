import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { supportsEnglishActivityCompletion } from "../../../shared/subjectModules/english/study";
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

type Board = Extract<LiveBoardData, {kind:"activity"|"published"}>;
type Props = {
  publishedActivity?: Activity;
  sessionId?: string; boardId?: string; board: Board; model?: CourseOptions;
  onChange: (next: LiveBoardData) => void; disabled?: boolean; guided?:boolean;
  onAction:(message:string)=>void; courseAction?: React.ReactNode;
};

export default function LiveActivityBoard({sessionId, boardId = sessionId, board, publishedActivity, model, onChange, disabled, guided, courseAction, onAction}: Props) {
  const voice = useContext(NarrationPlayer);
  const [activity,setActivity] = useState<Activity>();
  const [error,setError] = useState("");
  const [retry,setRetry] = useState(0);
  const [replay,setReplay] = useState(0);
  const [hint,setHint] = useState<HeaderHint>();
  const stage = useRef<HTMLDivElement>(null);
  const current = useRef(board);
  const url = sessions + "/" + sessionId + "/activity?boardId=" + encodeURIComponent(boardId ?? "");
  const id = "live/" + sessionId + "/" + boardId;
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    async function load() {
      if (board.kind === "published" && publishedActivity?.validation?.state === "verified" && globalThis.crypto?.subtle) {
        const bytes = new TextEncoder().encode(publishedActivity.html);
        const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
        const version = Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
        if (version === board.version) return publishedActivity;
      }
      return json<Activity>(url,{signal:controller.signal});
    }
    load().then(value => {
      if (!controller.signal.aborted) setActivity(value);
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof TypeError ? "Couldn’t load the activity." : reason.message);
    });
    return () => controller.abort();
  },[url,retry,publishedActivity,board.kind,board.kind === "published" ? board.version : undefined]);
  useLayoutEffect(() => { current.current = board; },[board]);
  // One response can emit save, learner action and verdict in the same frame.
  // Merge against the latest checkpoint without remounting the running exercise.
  function patch(changes: Partial<Pick<Board,"snapshot"|"completed"|"helped"|"verdict"|"action"|"attempt">>) {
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
    patch({snapshot:undefined,completed:false,verdict:undefined,action:undefined,attempt:undefined});
    setHint(undefined);
    setReplay(count => count + 1);
    stage.current?.focus({preventScroll:true});
  }
  if (error) return <div className="lb-row">
    <p role="alert">{error}</p>
    <button className="lb-control" type="button" onClick={()=>setRetry(count=>count+1)}>Try again</button>
  </div>;
  if (!activity) return <ActivityLoading label="Opening activity…" />;
  const draft = board.snapshot && typeof board.snapshot === "object" && "draft" in board.snapshot ? board.snapshot.draft : undefined;
  return <InteractionCard className="live-board" data-kind="activity" label={board.title} lang="en" dir="ltr">
    <InteractionHeader title={board.title} action={<>
      {hint && <button className="activity-hint" type="button" disabled={disabled}
        onClick={()=>{ patch({helped:true}); hint.activate(); }} aria-expanded={hint.expanded}><Lightbulb size={16} aria-hidden />Hint</button>}
      <ActivityReset onReset={restart} disabled={disabled} />
    </>} />
    <div className="activity-answer-stage" ref={stage} tabIndex={-1} inert={disabled}>
      <Sandbox key={replay} embedded inlineReview={guided && supportsEnglishActivityCompletion(activity)} externalWritingReview={guided && activity.recipe?.kind==="writing"} activity={activity} activityId={id} onHint={setHint}
        initialState={board.snapshot} restarting={replay>0}
        onStateChange={snapshot => patch({snapshot:snapshot as Board["snapshot"],
          ...(activity.recipe?.kind==="writing" && snapshot && typeof snapshot==="object" && "shown" in snapshot && snapshot.shown===true ? {helped:true} : {})})}
        onLearnerAction={action => patch({action:action?.trim().slice(0,240) || undefined, ...(/hint|sample|reveal/i.test(action || "") && {helped:true})})}
        onAnswer={({question,answer,correct,help}) => patch({attempt:{question:question.slice(0,500),answer:answer.slice(0,500)},verdict:correct ? "correct" : "incorrect", ...((!correct || (help && help!=="none")) && {helped:true}), ...(!supportsEnglishActivityCompletion(activity) && {completed:correct})})}
        onComplete={outcome => patch({completed:true, verdict:outcome==="correct" || outcome==="incorrect" ? outcome : "unscored"})}
        onLocalVerdict={correct => patch({completed:correct,...(!correct && {helped:true}),verdict:correct ? "correct" : "incorrect"})}
        onLocalReset={() => patch({attempt:undefined,completed:false,action:undefined,verdict:undefined})}
        onSpeak={(text,language)=>voice?.speak(text,language)}
        onCoach={(request,signal)=>json<CoachingResult>(url,post({...request,model},signal))} />
    </div>
    {guided && activity.recipe?.kind === "writing" && (courseAction || <button type="button" className="primary-button"
      disabled={disabled || typeof draft!=="string" || !draft.trim()} onClick={()=>onAction("Review my writing against this task.")}>Check my writing</button>)}
  </InteractionCard>;
}
