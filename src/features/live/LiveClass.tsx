import { workspaceStorage } from "../../app/workspaceStorage";
import { createPortal } from "react-dom";
import { LiveSources } from "./LiveSources";
import { readNarration } from "../study/Narration";
import { useLatestAction } from "./lessonActivity";
import { LiveNotebook, stages } from "./LiveNotebook";
import { useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { parseLiveCommand } from "../../../shared/contracts/liveCommands";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { ListChecks, Target, ChevronDown, Ellipsis, ArrowLeft, ArrowRight, ArrowUp, Bookmark, BookOpen, Map as CourseMapIcon, Check, GitBranch, Lightbulb, ListTree, Mic, Pause, Play, RotateCcw, Trash2, Volume2, VolumeX, X } from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import type { Course } from "../../types";
import { courseLocked } from "../courses/buildRequests";
import { Dialog } from "../../ui/Dialog";
import { json, post } from "../../app/apiClient";
import type { CourseOptions } from "../../../shared/contracts/course";
import type { LiveEntry, LiveSession } from "../../../shared/contracts/live";
import { useLiveSession, sessions } from "./useLiveSession";
import { useLiveVoice } from "./useLiveVoice";
import { ConversationAudio } from "../../ui/WorkspaceSound";
import { LivePresence, TeacherWords } from "./LivePresence";
import { LiveBoard } from "./LiveBoard";
import "./live.css";
import "./lessonStudio.css";

type LessonDock = {
  history?:ReactNode;
  stepTarget: HTMLDivElement | null;
  exerciseTarget: HTMLDivElement | null;
  notes: HTMLDivElement | null;
  openNotes: ()=>void;
  closeNotes: ()=>void;
  audio:boolean;
  speakerReady:(ready:boolean)=>void;
  reading:boolean;
  covered:boolean;
  quiz?:()=>void;
  request?: { lessonId:string; text:string } | { lessonId:string; boardId:string } | { lessonId:string; savedItemId:string; heading:string };
  advance:()=>void;
  consumed:()=>void;
  onMap:()=>void;
  onVoice:()=>void;
};
type Props = {
  dock?: LessonDock; entry: LiveEntry; options: CourseOptions; courses: Course[]; onClose?: () => void;
  onPlan?: (goal: string,id: string) => Promise<string | undefined>; onCourse?: (id:string,lessonId?:string,map?:boolean) => void;
};
function Tool({label,children,run,active,disabled}: {
  label:string; children: ReactNode; run:()=>void; active?:boolean; disabled?:boolean;
}) {
  return <button type="button" className="lv-tool" aria-label={label} aria-pressed={active} title={label} disabled={disabled} onClick={run}>{children}</button>;
}

export default function LiveClass({dock,entry,options,onClose,onPlan,onCourse,courses}: Props) {
  const [goal,setGoal] = useState("");
  const [freeAudio,setFreeAudio] = useState(false);
  const audio = dock?.audio ?? freeAudio;
  const [book,setBook] = useState(false);
  const [attached,setAttached] = useState<{id:string;heading:string}>();
  const [expanded,setExpanded] = useState<boolean | undefined>(() =>
    entry.lessonId && workspaceStorage.getItem("live/origin/"+entry.lessonId)==="lesson" ? false : undefined);
  const [lessonReply,setLessonReply] = useState(false);
  const [deleting,setDeleting] = useState(false);
  const replayed = useRef<LessonDock["request"]>(undefined);
  const composer = useRef<HTMLTextAreaElement>(null);
  const [building,setBuilding] = useState(false);
  const [closed,setClosed] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [quote,setQuote] = useState("");
  const [width,setWidth] = useState(39);
  const goalField = useRef<HTMLTextAreaElement>(null);
  const setConversation = useContext(ConversationAudio);
  const grid = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const talk = useRef<(text:string|null)=>void>(()=>{});
  const studio = useLiveSession(entry,options,text => talk.current(text));
  const {session:s,reply,edit,status,error} = studio;
  const latest = useLatestAction();
  const previousCue = useRef(latest);
  useEffect(()=>{
    if (!dock || !entry.lessonId || expanded === undefined) return;
    const key = "live/origin/"+entry.lessonId;
    if (expanded) workspaceStorage.removeItem(key);
    else workspaceStorage.setItem(key,"lesson");
  },[expanded,entry.lessonId,!!dock]);
  const turnVisible = !dock || (expanded ?? Boolean(s?.prompt || s?.board));
  // A fresh action in the planned exercise shifts the next question back to it.
  useEffect(() => {
    if (latest && latest !== previousCue.current && !studio.waiting && status !== "thinking") {
      setLessonReply(true);
      setAttached(undefined);
    }
    previousCue.current = latest;
  }, [latest,status,studio.waiting]);
  const cue = !attached && !turnVisible && latest;
  const needsClue = cue && /incorrect$|failed$|error$/.test(cue.action);
  const askLabel = needsClue ? "Ask about the last attempt…" :
    cue && /· correct$/.test(cue.action) ? "Ask why it works or try a variation…" :
    cue ? "Ask about this step…" : "Ask Vulkan…";
  const send: typeof studio.send = (text,mode="ask",spoken) => {
    const fromLesson = !!dock && mode !== "answer" && (!turnVisible || lessonReply || !s?.board);
    if (dock && fromLesson) setLessonReply(true);
    setExpanded(true);
    if (dock) dock.onVoice();
    return studio.send(text,mode,spoken,undefined,{fromLesson,savedItemId:fromLesson ? attached?.id : undefined,activity:fromLesson && !attached ? latest : undefined});
  };
  useEffect(() => {
    const request = dock?.request;
    if (!dock || !request || request.lessonId !== s?.lessonId || replayed.current === request) return;
    replayed.current = request;
    dock.consumed();
    setBook(false);
    if ("savedItemId" in request) {
      setAttached({id:request.savedItemId,heading:request.heading});
      setExpanded(false);
      if (!studio.getCurrent()?.draft.trim()) edit({draft:"Help me review this."});
      requestAnimationFrame(()=>composer.current?.focus({preventScroll:true}));
      return;
    }
    setAttached(undefined);
    setExpanded(true);
    if ("boardId" in request) {
      setLessonReply(false);
      void studio.back(1,request.boardId);
    } else {
      setLessonReply(true);
      void studio.send(request.text,"ask",false,undefined,{fromLesson:true});
    }
  },[s?.lessonId,dock?.request]);
  const inLesson = !!dock && !turnVisible && !book;
  const showBoard = !!s?.board && turnVisible && !lessonReply;
  const linked = courses.find(course=>course.id===s?.courseId);
  const courseReady = linked && !courseLocked(linked);
  const last = s?.turns.findLast(t=>t.boardId===s.boardId);
  const disconnected = status === "offline" || status === "conflict";
  const busy = status === "thinking";
  const paused = status === "paused";
  const voice = useLiveVoice({
    active: !dock?.covered && !closed && !disconnected && !book && !dictating && !deleting,
    onSpeechStart: () => { if (busy) studio.interrupt(); },
    onTranscript: text => {
      if (s) respond(text,true);
      else {
        const field = goalField.current;
        if (!field) return;
        const before = field.value.slice(0,field.selectionStart);
        const after = field.value.slice(field.selectionEnd);
        const insert = (/\S$/.test(before) ? " " : "") + text + (/^\w/.test(after) ? " " : "");
        const fragment = insert.slice(0,3500 - before.length - after.length);
        setGoal(before + fragment + after);
        const cursor = before.length + fragment.length;
        requestAnimationFrame(() => field.setSelectionRange(cursor,cursor));
      }
    },
    languagePractice: true,
  });
  useEffect(() => {
    dock?.speakerReady(voice.canSpeak);
  },[dock?.speakerReady,voice.canSpeak]);
  useLayoutEffect(() => {
    if (s?.boardId && s.boardId===studio.fresh) setLessonReply(false);
  },[s?.boardId,studio.fresh]);
  const readOnce = useRef(false);
  useEffect(() => {
    if (!audio || dock?.reading) {
      voice.interrupt();
      readOnce.current = !!dock?.reading;
      return;
    }
    const pane = dock?.stepTarget?.closest(".lesson-pane");
    if (!pane || !voice.canSpeak || readOnce.current || !s?.id) return;
    if (busy || voice.listening || dock?.request || document.hidden) { readOnce.current=true; return; }
    if (turnVisible) {
      readOnce.current=true;
      if (s.prompt) voice.speak(s.prompt);
      return;
    }
    // Read only the published narrative, never prompts, input fields or solutions.
    const read = () => {
      const blocks = readNarration(pane.querySelector(".lesson-reading"));
      if (!blocks.length) return false;
      readOnce.current = true;
      for (const {text,language} of blocks) {
        if (/^en\b/i.test(language)) voice.speak(/[.!?…]$/.test(text) ? text : text+".");
      }
      return true;
    };
    if (read()) return;
    const observer = new MutationObserver(()=>{ if(read()) observer.disconnect(); });
    observer.observe(pane,{childList:true,subtree:true,attributes:true,attributeFilter:["data-narration-text"]});
    const timer = setTimeout(()=>observer.disconnect(),5000);
    return ()=>{ observer.disconnect(); clearTimeout(timer); };
  },[audio,dock?.reading,dock?.stepTarget,voice.canSpeak,voice.speak,s?.id,busy,voice.listening]);
  const voiceActive = voice.listening || voice.speaking || voice.waitingForSpeech;
  useEffect(() => {
    setConversation(voiceActive);
    return () => setConversation(false);
  },[setConversation,voiceActive]);
  useLayoutEffect(() => {
    talk.current = text => { if (text === null) voice.interrupt(); else if (audio) voice.speak(text); };
  });
  useEffect(() => {
    const stop = () => { voice.stop(); };
    window.addEventListener("pagehide",stop);
    window.addEventListener("offline",stop);
    return () => { window.removeEventListener("pagehide",stop); window.removeEventListener("offline",stop); };
  },[voice.stop]);
  useLayoutEffect(() => {
    if (s && stage.current) stage.current.scrollTop = s.scroll;
    setQuote("");
    const current = stage.current?.querySelector<HTMLElement>(".lv-exercises [aria-current=true]");
    if (current && current.parentElement) current.parentElement.scrollLeft = current.offsetLeft - current.parentElement.offsetLeft;
  },[s?.id,s?.boardId,book,turnVisible]);
  // Follow the active reply inside the reading track, leaving the lab still.
  const turnId = s?.turns.at(-1)?.id;
  const speechLine = useRef<HTMLDivElement>(null);
  const painted = useRef(0);
  useLayoutEffect(()=>{
    const line = speechLine.current;
    if (!line || !busy) { painted.current=0; return; }
    const start = painted.current;
    painted.current=line.children.length;
    if (document.documentElement.dataset.workspaceMotion==="reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Stagger just the new batch, never replay the sentence on each token.
    for(let i=start;i<line.children.length;i++) {
      line.children[i].animate([{opacity:.12,filter:"blur(1.5px)"},{opacity:1,filter:"blur(0px)"}],
        {duration:230,delay:Math.min(135,(i-start)*19),fill:"backwards",easing:"cubic-bezier(.2,.7,.25,1)"});
    }
  },[busy,reply]);
  useLayoutEffect(() => {
    const target = dock?.stepTarget;
    if (!expanded || !turnVisible || !target || dock?.notes) return;
    const frame = requestAnimationFrame(() => {
      const current = target.querySelector(".lv-speech");
      const reduced = document.documentElement.dataset.workspaceMotion==="reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches;
      current?.scrollIntoView({block:"nearest",behavior:reduced ? "instant" : "smooth"});
    });
    return ()=>cancelAnimationFrame(frame);
  },[expanded,turnVisible,turnId,busy,dock?.stepTarget,dock?.notes]);
  function returnToLesson() {
    if (busy) studio.interrupt(false);
    voice.interrupt();
    setBook(false);
    setExpanded(false);
    requestAnimationFrame(() => composer.current?.focus({ preventScroll:true }));
  }
  function split(value:number) { setWidth(Math.max(30,Math.min(65,Math.round(value)))); }
  async function close(remove=false,enter=false,lessonId?:string,map=false) {
    voice.stop();
    try {
      await studio.close(remove);
      setClosed(true);
      if (enter && s?.courseId) onCourse?.(s.courseId,lessonId ?? s.lessonId,map);
    } catch (reason) { studio.setError((reason as Error).message); }
  }
  async function plan() {
    if (!onPlan || building || !s || s.courseId) return;
    if (busy) studio.interrupt(false);
    setBuilding(true);
    try {
      const problem = await onPlan(s.goal,s.id);
      if (problem) throw new Error(problem);
      await studio.flush();
      const now = studio.getCurrent();
      const data = await json<LiveSession>(sessions+"/"+s.id+"/course",post({revision:now?.revision}));
      studio.replace(data);
    } catch (reason) { studio.setError((reason as Error).message); }
    finally { setBuilding(false); }
  }
  function saveQuote() {
    if (!s || !quote) return;
    if (busy) studio.interrupt();
    edit({ notes: [{ id:crypto.randomUUID(),quote,source:(s.board?.title ?? s.goal).slice(0,400),sentence:"" },...s.notes] });
    setQuote(""); if (dock) dock.openNotes(); else setBook(true);
  }
  function selection() {
    const range = window.getSelection();
    setQuote(range?.anchorNode && grid.current?.contains(range.anchorNode) ? range.toString().trim().slice(0,800) : "");
  }
  function respond(raw:string,spoken:boolean) {
    if (!s || disconnected) return;
    const message = raw.trim();
    const command = parseLiveCommand(message);
    const intent = paused && command?.kind === "advance" && /^continue[.!]?$/i.test(message) ? "resume" : command?.kind;
    // Continue returns from a detour first. An explicit next lesson uses
    // the same guarded progression as the visible button, never a free pass.
    if (dock && intent === "advance" && !/\bnext (?:exercise|task|question|challenge|one)\b/i.test(message)) {
      if (!spoken) edit({draft:""});
      returnToLesson();
      if (!turnVisible || (last?.stage && last.stage !== "retry") || /\bnext lesson\b/i.test(message)) requestAnimationFrame(dock.advance);
      return;
    }
    if (dock?.quiz && /^(?:please )?(?:give me |start |take |open )?(?:a |the )?(?:short |lesson )?quiz(?: me)?[.!]?$/i.test(message)) {
      if (!spoken) edit({draft:""});
      voice.interrupt();
      dock.quiz();
      return;
    }
    if (intent==="replay" && s.prompt && audio && voice.canSpeak) {
      if (!spoken) edit({draft:""});
      studio.interrupt(false);
      voice.speak(s.prompt);
      return;
    }
    if (intent && ["pause","resume","plan","return-course","return-root","back"].includes(intent)) {
      if (!spoken) edit({draft:""});
      if (intent==="pause") return studio.interrupt();
      if (intent==="resume") return studio.resume();
      if (intent==="plan") {
        if (dock) return dock.onMap();
        if (!s.courseId) return void plan();
        if (courseReady) return void close(false,true);
        return;
      }
      if (intent==="return-course" && dock) return returnToLesson();
      if (intent==="return-course" && courseReady) return void close(false,true);
      if (dock && !s.depth && intent==="back") return returnToLesson();
      setLessonReply(false);
      setExpanded(true);
      if (intent==="back") return void studio.back(/\bcode\b/i.test(message) ? "code" : command?.count ?? 1);
      return void studio.back("root");
    }
    const mode = intent==="ask" || intent==="hint" || intent==="practice" || intent==="example" || intent==="advance" || intent==="shorter" || intent==="aside" || intent==="answer"
      ? intent : spoken && showBoard && !message.includes("?") ? "answer" : "ask";
    void send(message,mode,spoken);
  }
  function begin() {
    const topic = goal.trim();
    if (!topic || studio.waiting || voice.requesting || voice.transcribing || voice.capturing) return;
    if (audio) voice.prepare();
    const mode = parseLiveCommand(topic)?.kind === "ask" ? "ask" : "practice";
    void studio.open(topic, mode);
  }
  const more = s && !book && !deleting && (
    <Menu.Root modal={false}>
              <Menu.Trigger type="button" className="lv-tool lv-tools-trigger" aria-label="More teaching tools" title="Practice, quiz or new example">{dock ? <><span>Tools</span><ChevronDown/></> : <Ellipsis/>}</Menu.Trigger>
              <Menu.Content align={dock ? "start":"end"} sideOffset={4} className="lv-actions" onEscapeKeyDown={event=>event.stopPropagation()}>
                <Menu.Item disabled={busy || disconnected} onSelect={()=>void send("Let’s practise this lesson.","practice")} aria-label="Practice"><Target/><span>Practice<small>Try a fresh task</small></span></Menu.Item>
                <Menu.Item disabled={busy || disconnected || (!!dock && !dock.quiz)} onSelect={()=>{
                  if (dock) { voice.stop(); dock.quiz?.(); }
                  else void send("Give me a short quiz on this topic with several questions, one at a time.","practice");
                }} aria-label="Quiz"><ListChecks/><span>Quiz<small>Check what you know</small></span></Menu.Item>
                {(dock || !turnVisible || !s.prompt) && <Menu.Item disabled={busy || disconnected} onSelect={()=>void send("Show this another way.","example")} aria-label="New example"><GitBranch/><span>New example<small>See it another way</small></span></Menu.Item>}
                {!dock && <Menu.Item disabled={busy || disconnected} onSelect={()=>setDeleting(true)}><Trash2/>Delete session…</Menu.Item>}
              </Menu.Content>
            </Menu.Root>
  );
  const controls = <div className="lv-row lv-controls">
    {!voice.listening && (busy || voice.speaking || voice.waitingForSpeech) && <LivePresence voice={voice} busy={busy || studio.waiting} audible={audio && voice.canSpeak}/>}
    {!book && !dock && linked && <Tool label="Course map" run={()=>void close(false,true,undefined,true)} disabled={!courseReady}><CourseMapIcon/></Tool>}
    {s && !book && !dock && (s.courseId ?
      <Tool label={entry.lessonId ? "Back to course" : "Open course"} run={()=>void close(false,true)} disabled={!courseReady}><ListTree/></Tool> :
      <Tool label="Make this a course" run={()=>void plan()} disabled={building || busy || disconnected}><ListTree/></Tool>)}
    {s && !book && !dock && <Tool label="Session notebook" run={() => { if (busy) studio.interrupt(); setBook(true); }}><BookOpen /></Tool>}
    {!dock && voice.canSpeak && <Tool label={audio ? "Mute teacher" : "Hear teacher"} active={audio} run={() => {
      if (audio) voice.interrupt();
      else { void voice.prepare(); if (turnVisible && s?.prompt && !busy) voice.speak(s.prompt); }
      setFreeAudio(!audio);
    }}>{audio ? <Volume2/> : <VolumeX/>}</Tool>}
    {more}
  </div>;
  const microphone = voice.canListen && (voice.listening || voice.requesting
    ? <Tool label="Cancel microphone" run={voice.muteMic}><X/></Tool>
    : <Tool label="Use English microphone" disabled={disconnected} run={()=>{ dock?.onVoice(); voice.toggleMic(); }}><Mic/></Tool>);
  const problem = (error || voice.error || s?.warning) && <div className="lv-notice" role="alert">
    <span>{error || voice.error || s?.warning}</span>
    {error && <button type="button" onClick={() => void studio.reconnect()}>{status==="conflict" ? "Reload saved version" : "Try again"}</button>}
  </div>;
  const entryView = !s ? <div className="lv-entry">
      {dock && error ? null : dock || (studio.waiting && (entry.goal || entry.id)) ? <span className="lv-dots" aria-hidden><i/><i/><i/></span> :
        <form className="lv-compose" onSubmit={event => {event.preventDefault();begin();}}>
          <TextareaAutosize id="live-goal" ref={goalField} aria-label="What do you want to work on?" minRows={2} maxRows={7}
            maxLength={3500} data-initial-focus value={goal} readOnly={studio.waiting}
            onKeyDown={event=>{
              if(event.key==="Enter" && !event.shiftKey && !event.nativeEvent.isComposing){
                event.preventDefault();
                begin();
              }
            }}
            onChange={event=>setGoal(event.target.value)} placeholder={voice.listening ? "Tell me what you want to learn…" : "Ask a question or tell me what you want to learn…"}/>
          <div className="lv-row">
            {microphone}
            {voice.capturing ? <button type="button" className="lv-main" onClick={voice.finishTurn}>Done</button> :
              <button type="submit" className="lv-main" disabled={studio.waiting || !goal.trim() || voice.requesting || voice.transcribing}>Start <ArrowRight/></button>}
          </div>
        </form>}
      {problem}
    </div> : null;
  const input = s && <div className="lv-dock">
          {turnVisible && quote && <div className="lv-ways" onPointerDown={e=>e.preventDefault()}>
            <button disabled={busy || disconnected} onClick={()=>{ void send("What does this mean here? “"+quote+"”");setQuote(""); }}>Explain selection</button>
            {voice.canSpeak && <Tool label="Pronounce" run={()=>voice.speak(quote)}><Volume2/></Tool>}
            <Tool label="Save selection" run={saveQuote} disabled={s.notes.length>=200}><Bookmark/></Tool>
          </div>}
          {attached && !showBoard && <div className="lv-source">
            <Bookmark size={15}/><span dir="auto" title={attached.heading}>{attached.heading}</span>
            <Tool label="Remove saved context" run={()=>{setAttached(undefined);composer.current?.focus();}}><X/></Tool>
          </div>}
          {problem}
          <form className="lv-compose" onSubmit={e=>{
            e.preventDefault();
            if (busy || !s.draft.trim()) return;
            if (voice.capturing || voice.transcribing) voice.toggleMic();
            respond(s.draft,false);
          }}>
            {dock && <div className="lv-inline-tools">
              {controls}
            </div>}
            <TextareaAutosize ref={composer} minRows={1} maxRows={5} maxLength={8000} aria-label="Ask Vulkan" placeholder={voice.transcribing ? "Transcribing…" : voice.listening ? "Listening…" : askLabel}
              value={s.draft} onChange={e=>edit({draft:e.target.value})} onKeyDown={e=>{
                if(e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing){ e.preventDefault();e.currentTarget.form?.requestSubmit(); }
              }}/>
            <div className="lv-row">{voice.listening && <LivePresence voice={voice} busy={false} audible={false}/>}{microphone}
              {voice.capturing ? <button type="button" className="lv-main" onClick={voice.finishTurn}>Done</button> :
                busy || voice.speaking || voice.waitingForSpeech ? <Tool label="Pause reply" run={()=>busy ? studio.interrupt() : voice.interrupt()}><Pause/></Tool> :
                s.draft.trim() ? <button className="lv-main" aria-label="Send question" type="submit" disabled={disconnected}><ArrowUp/></button> :
                inLesson && needsClue ? <Tool label="Hint for this attempt" disabled={disconnected || voice.transcribing}
                  run={()=>void send("Give me a clue for my last attempt.","hint")}><Lightbulb className="lv-clue"/></Tool> :
                dock ? null :
                <button type="button" className={showBoard && !paused && (!last?.stage || last.stage==="retry") ? "lv-link" : "lv-main"} disabled={disconnected || voice.transcribing} onClick={()=>{
                  if (paused) { studio.resume(); return; }
                  void send(showBoard ? "Give me the next task." : "Let’s practise this.",showBoard ? "advance" : "practice");
                }}>{paused ? <><Play/>Resume</> : showBoard ? <>Next <ArrowRight/></> : <>Let’s practise <ArrowRight/></>}</button>}
            </div>
          </form>
        </div>;
  const placeBoard = (node: ReactNode) => dock?.exerciseTarget
    ? createPortal(<div className="lesson-exchange live-class">{node}</div>,dock.exerciseTarget)
    : node;
  const work = s && (turnVisible || !dock) && <div className="lv-grid" data-board={showBoard} ref={grid} onPointerUp={selection} onKeyUp={selection}
      style={{"--teacher-width":width+"%"} as CSSProperties}>
      <section className="lv-teacher" aria-label="Tutor">
        {turnVisible && <div className="lv-text">
          {dock && s.turns.filter((turn,i,all)=>turn.answer && (busy || turn.answer!==s.prompt) && all.findLastIndex(t=>t.answer===turn.answer)===i).map(turn=>
            <div className="lv-earlier" key={turn.id}><TeacherWords text={turn.answer}/></div>)}
          {s.courseId && !courseReady && <p className="lv-stage" role="status">{linked?.buildState==="failed" ? "Course needs attention" : "Preparing course…"}</p>}
          {building && <p className="lv-stage" role="status">Planning your course…</p>}
          {!dock && !s.board && <p className="lv-goal" title={s.goal}>{s.goal}</p>}
          {last?.stage && !busy && last.answer===s.prompt && <p className="lv-stage" data-stage={last.stage}>
            {last.stage==="retry" ? <RotateCcw/> : <Check/>} {stages[last.stage]}</p>}
          <div ref={speechLine} className="lv-speech" aria-live="polite" aria-atomic="true" aria-busy={busy}>
            {busy && !reply ? <span className="lv-dots" aria-hidden><i/><i/><i/></span> :
              <TeacherWords key={s.boardId} text={reply || s.prompt || (paused ? "Ready when you are." : error ? "" : "Ask about this step.")}/>}
          </div>
          {!busy && <LiveSources key={last?.id} items={s.sources} courseId={s.courseId}/>}
          {(reply || s.prompt) && <div className="lv-ways" role="group" aria-label="Teaching tools">
            {showBoard && (!dock || !s.exercises || s.exercises.length<2) && s.depth>0 && <Tool label="Previous board" disabled={disconnected} run={()=>void studio.back()}><ArrowLeft/></Tool>}
            {!dock && <Tool disabled={busy || disconnected} run={()=>void send("Show this another way.","example")} label="New example"><GitBranch/></Tool>}
            {showBoard && <Tool disabled={busy || disconnected} run={()=>void send("Give me one clue.","hint")} label="Hint"><Lightbulb/></Tool>}

          </div>}
        </div>}
        {!dock && input}
      </section>
      {showBoard && s.board && placeBoard(<>
        {!dock && <div className="lv-split" role="separator" aria-label="Tutor width" aria-controls="live-work" tabIndex={0}
          aria-orientation="vertical" aria-valuemin={30} aria-valuemax={65} aria-valuenow={width}
          onKeyDown={e=>{
            const value = ({ArrowLeft:width-3,ArrowRight:width+3,Home:30,End:65,Enter:width===30 ? 39 : 30} as Record<string,number>)[e.key];
            if(value!==undefined){e.preventDefault();split(value);}
          }} onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={e=>{
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const bounds=grid.current!.getBoundingClientRect();
            split((e.clientX-bounds.left)*100/bounds.width);
          }} />}
        <section className="lv-work" id="live-work" ref={stage} aria-label="Your work" onScroll={e=>{
          if (Math.abs(e.currentTarget.scrollTop-s.scroll)>1 && !busy) edit({scroll:e.currentTarget.scrollTop});
        }}>
          {dock && <button type="button" className="lv-origin" onClick={returnToLesson}>
            <ArrowLeft size={15}/>Lesson exercise
          </button>}
          {s.exercises && s.exercises.length>1 && <nav className="lv-exercises" aria-label="Recent exercises">
            {s.exercises.map(({id,title},index)=><button type="button" key={id}
              title={title} aria-label={"Exercise "+(index+1)+": "+title} aria-current={s.boardId===id}
              disabled={busy || disconnected} onClick={()=>{ if(id!==s.boardId) void studio.back(1,id); }}>
              {index+1} · {title}
            </button>)}
          </nav>}
          <LiveBoard sessionId={s.id} boardId={s.boardId} model={options} onDictation={setDictating} fresh={!!s.boardId && studio.fresh===s.boardId} key={s.boardId ?? s.id} board={s.board} onChange={board=>edit({board})} paused={paused || disconnected}
            disabled={busy || disconnected} onAction={message=>void send(message,"answer")}/>
        </section>
      </>)}
    </div>;
  const notes = s && <LiveNotebook studio={studio} session={s} history={dock?.history}
    onClose={()=>{ dock?.closeNotes(); setBook(false); setLessonReply(false); setExpanded(true); }} problem={problem}/>;
  const content = !s ? entryView : book ? notes : work;
  const back = <Tool label="Back to session" run={()=>setBook(false)}><ArrowLeft/></Tool>;
  if (dock) return <>
    {dock.notes && createPortal(s ? notes : entryView,dock.notes)}
    {dock.stepTarget && work && createPortal(<>
      <section className="live-class lesson-exchange" lang="en" aria-label="Live exchange">{work}</section>
    </>,dock.stepTarget)}
    <section className="live-class lv-inline" aria-label="Live teacher" lang="en"
      data-view={!turnVisible ? "dock" : showBoard ? "board" : "reply"}>
      {s ? input : entryView}
    </section>
  </>;
  return <Dialog className={"live-class " + (deleting ? "lv-start" : book ? "lv-notes" : !s ? "lv-start" :
      !s.board ? "lv-talk" : ["sequence","writing"].includes(s.board.kind) ? "lv-brief" : "lv-lab")} lang="en" open={!closed} onAfterClose={onClose}
    title={book ? <span className="lv-title">{back}Study notes</span> : <span className="lv-title" title={s?.goal}><img src="/vulkan-mark.png" width="29" height="29" alt="" />Live session</span>}
    closeLabel="Close live session" onClose={() => deleting ? setDeleting(false) : book ? setBook(false) : void close()} headerActions={!book && !deleting && controls}>
    {deleting ? <div className="lv-delete">
      <p>Delete this session, its work and its notes? Your course will stay.</p>
      {problem}
      <div className="lv-row">
        <button type="button" className="secondary-button" onClick={()=>setDeleting(false)}>Cancel</button>
        <button type="button" className="primary-button" onClick={()=>void close(true)}>Delete session</button>
      </div>
    </div> : <>
      {content}
    </>}
  </Dialog>;
}
