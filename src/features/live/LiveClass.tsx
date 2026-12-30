import { useLatestAction } from "./lessonActivity";
import { LiveNotebook, stages } from "./LiveNotebook";
import { useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { parseLiveCommand } from "../../../shared/contracts/liveCommands";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { AlignLeft, ChevronDown, PanelsTopLeft, Target, Ellipsis, CornerUpLeft, ArrowLeft, ArrowRight, ArrowUp, Bookmark, BookOpen, Map as CourseMapIcon, Check, CircleHelp, GitBranch, Lightbulb, ListTree, Mic, Pause, Play, RotateCcw, Trash2, Volume2, VolumeX, X } from "lucide-react";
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
  request?: { lessonId:string; text:string } | { lessonId:string; boardId:string } | { lessonId:string; savedItemId:string; heading:string };
  advance:()=>void;
  consumed:()=>void;
  onMap:()=>void;
  onVoice:()=>void;
};
type Props = {
  dock?: LessonDock; entry: LiveEntry; options: CourseOptions; courses: Course[]; onClose?: () => void;
  onPrepare:(course:string,build:string,lesson:string)=>Promise<void>;
  onPlan?: (goal: string,id: string) => Promise<string | undefined>; onCourse?: (id:string,lessonId?:string,map?:boolean) => void;
};
function Tool({label,children,run,active,disabled}: {
  label:string; children: ReactNode; run:()=>void; active?:boolean; disabled?:boolean;
}) {
  return <button type="button" className="lv-tool" aria-label={label} aria-pressed={active} title={label} disabled={disabled} onClick={run}>{children}</button>;
}

export default function LiveClass({dock,entry,options,onClose,onPlan,onPrepare,onCourse,courses}: Props) {
  const [goal,setGoal] = useState("");
  const [audio,setAudio] = useState(false);
  const [book,setBook] = useState(false);
  const [attached,setAttached] = useState<{id:string;heading:string}>();
  const [expanded,setExpanded] = useState(!dock);
  const [lessonReply,setLessonReply] = useState(false);
  const [deleting,setDeleting] = useState(false);
  const replayed = useRef<LessonDock["request"]>(undefined);
  const composer = useRef<HTMLTextAreaElement>(null);
  const [building,setBuilding] = useState(false);
  const [preparing,setPreparing] = useState(false);
  const [closed,setClosed] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [quote,setQuote] = useState("");
  const [width,setWidth] = useState(39);
  const [language,setLanguage] = useState(!!entry.languagePractice || /ielts|english|speaking|pronunciation|language/i.test(entry.goal ?? ""));
  const goalField = useRef<HTMLTextAreaElement>(null);
  const setConversation = useContext(ConversationAudio);
  const grid = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const talk = useRef<(text:string|null)=>void>(()=>{});
  const studio = useLiveSession(entry,options,text => talk.current(text));
  const {session:s,reply,edit,status,error} = studio;
  const latest = useLatestAction();
  const cue = !attached && !expanded && latest;
  const needsClue = cue && /incorrect$|failed$|error$/.test(cue.action);
  const askLabel = needsClue ? "Ask about the last attempt…" :
    cue && /· correct$/.test(cue.action) ? "Ask why it works or try a variation…" :
    cue ? "Ask about this step…" : dock ? "Ask about this lesson or request an example…" : "Ask about this step…";
  const send: typeof studio.send = (text,mode="ask",spoken) => {
    const fromLesson = !!dock && (!expanded || lessonReply);
    if (dock) setLessonReply(fromLesson && !["example","practice","aside","advance","review"].includes(mode));
    setExpanded(true);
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
    studio.setSpokenText("");
    if ("boardId" in request) {
      setLessonReply(false);
      void studio.back(1,request.boardId);
    } else {
      setLessonReply(true);
      void studio.send(request.text,"ask",false,undefined,{fromLesson:true});
    }
  },[s?.lessonId,dock?.request]);
  const inLesson = !!dock && !expanded && !book;
  const showBoard = !!s?.board && expanded && !lessonReply;
  const linked = courses.find(course=>course.id===s?.courseId);
  const courseReady = linked && !courseLocked(linked);
  const last = s?.turns.findLast(t=>t.boardId===s.boardId);
  const disconnected = status === "offline" || status === "conflict";
  const busy = status === "thinking";
  const paused = status === "paused";
  const voice = useLiveVoice({
    active: !closed && !disconnected && !book && !dictating && !deleting,
    onSpeechStart: wasSpeaking => { if (busy || wasSpeaking) studio.interrupt(); },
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
    languagePractice: !s || language,
  });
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
  },[s?.id,s?.boardId,book,expanded]);
  function returnToLesson() {
    if (busy) studio.interrupt(false);
    voice.interrupt();
    setBook(false);
    setExpanded(false);
    studio.setSpokenText("");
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
  async function prepareStep() {
    if (!linked?.buildId || !linked.latestLessonId || preparing) return;
    setPreparing(true);
    try {
      await studio.flush();
      await onPrepare(linked.id,linked.buildId,linked.latestLessonId);
    } catch (reason) { studio.setError((reason as Error).message); }
    finally { setPreparing(false); }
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
    setQuote(""); setBook(true);
  }
  function selection() {
    const range = window.getSelection();
    setQuote(range?.anchorNode && grid.current?.contains(range.anchorNode) ? range.toString().trim().slice(0,800) : "");
  }
  const canPrepare = !!linked?.buildLive && linked.buildState==="waiting" && linked.latestLessonId && (!s?.lessonId || s.lessonId===linked.latestLessonId);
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
      if (!expanded || /\bnext lesson\b/i.test(message)) requestAnimationFrame(dock.advance);
      return;
    }
    if (intent==="replay" && s.prompt && audio && voice.canSpeak) {
      if (!spoken) edit({draft:""});
      studio.setSpokenText("");
      studio.interrupt(false);
      voice.speak(s.prompt);
      return;
    }
    if (intent && ["pause","resume","plan","return-course","return-root","back"].includes(intent)) {
      if (!spoken) edit({draft:""});
      studio.setSpokenText("");
      if (intent==="pause") return studio.interrupt();
      if (intent==="resume") return studio.resume();
      if (intent==="plan") {
        if (dock) { returnToLesson(); return dock.onMap(); }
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
    if (/ielts|english|speaking|pronunciation|language/i.test(topic)) setLanguage(true);
    const mode = parseLiveCommand(topic)?.kind === "ask" ? "ask" : "practice";
    void studio.open(topic, mode);
  }
  const more = s && !book && !deleting && (
    <Menu.Root modal={false}>
              <Menu.Trigger type="button" className="lv-tool" aria-label="More teaching tools" title="More teaching tools"><Ellipsis/></Menu.Trigger>
              <Menu.Content align="end" sideOffset={4} className="lv-actions" onEscapeKeyDown={event=>event.stopPropagation()}>
                {inLesson && <Menu.Item disabled={busy || disconnected} onSelect={()=>void send("Show this another way.","example")}><GitBranch/>New example</Menu.Item>}
                <Menu.Item disabled={busy || disconnected} onSelect={()=>void send("Say it more simply.","shorter")}><AlignLeft/>Simplify</Menu.Item>
                <Menu.Item disabled={busy || disconnected} onSelect={()=>void send("Explain the prerequisite first.","aside")}><CircleHelp/>Step back</Menu.Item>
                {s.depth>0 && <Menu.Item disabled={disconnected} onSelect={()=>{ setExpanded(true); setLessonReply(false); void studio.back("root"); }}><CornerUpLeft/>Original exercise</Menu.Item>}
                <Menu.CheckboxItem checked={language} onCheckedChange={setLanguage}><Mic/>Longer speaking pauses{language && <Check/>}</Menu.CheckboxItem>
                {!dock && <Menu.Item disabled={busy || disconnected} onSelect={()=>setDeleting(true)}><Trash2/>Delete session…</Menu.Item>}
                {canPrepare && <Menu.Item disabled={busy || disconnected || preparing} onSelect={()=>void prepareStep()}><ArrowRight/>Prepare next lesson</Menu.Item>}
              </Menu.Content>
            </Menu.Root>
  );
  const controls = <div className="lv-row lv-controls">
    <LivePresence voice={voice} busy={busy || studio.waiting} audible={audio && voice.canSpeak}/>
    {!book && !dock && linked && <Tool label="Course map" run={()=>void close(false,true,undefined,true)} disabled={!courseReady}><CourseMapIcon/></Tool>}
    {s && !book && !dock && (s.courseId ?
      <Tool label={entry.lessonId ? "Back to course" : "Open course"} run={()=>void close(false,true)} disabled={!courseReady}><ListTree/></Tool> :
      <Tool label="Make this a course" run={()=>void plan()} disabled={building || busy || disconnected}><ListTree/></Tool>)}
    {s && !book && <Tool label="Session notebook" run={() => { if (busy) studio.interrupt(); setBook(true); }}><BookOpen /></Tool>}
    {voice.canSpeak && <Tool label={audio ? "Mute teacher" : "Hear teacher"} active={audio} run={() => {
      if (audio) voice.interrupt();
      else { dock?.onVoice(); void voice.prepare(); if (expanded && s?.prompt && !busy) voice.speak(s.prompt); }
      setAudio(!audio);
    }}>{audio ? <Volume2/> : <VolumeX/>}</Tool>}
    {more}
  </div>;
  const microphone = voice.canListen && <Tool active={voice.listening} label={voice.listening ? "Turn off microphone" : "Use English microphone"}
    disabled={disconnected || voice.requesting} run={()=>{ if (!voice.listening) dock?.onVoice(); voice.toggleMic(); }}><Mic/></Tool>;
  const problem = (error || voice.error || s?.warning) && <div className="lv-notice" role="alert">
    <span>{error || voice.error || s?.warning}</span>
    {error && <button type="button" onClick={() => void studio.reconnect()}>{status==="conflict" ? "Reload saved version" : "Try again"}</button>}
  </div>;
  const content = !s ? <div className="lv-entry">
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
    </div> : book ? <LiveNotebook studio={studio} session={s} history={dock?.history} onClose={()=>{ setBook(false); setLessonReply(false); setExpanded(true); }} problem={problem}/> :
    <div className="lv-grid" data-board={showBoard} ref={grid} onPointerUp={selection} onKeyUp={selection}
      style={{"--teacher-width":width+"%"} as CSSProperties}>
      <section className="lv-teacher" aria-label="Tutor">
        {expanded && <div className="lv-text">
          {dock && <button className="lv-fold" type="button" onClick={returnToLesson}><ChevronDown size={16}/>Back to lesson</button>}
          {s.courseId && !courseReady && <p className="lv-stage" role="status">{linked?.buildState==="failed" ? "Course needs attention" : "Preparing course…"}</p>}
          {building && <p className="lv-stage" role="status">Planning your course…</p>}
          {!dock && !s.board && <p className="lv-goal" title={s.goal}>{s.goal}</p>}
          {last?.stage && !busy && last.answer===s.prompt && <p className="lv-stage" data-stage={last.stage}>
            {last.stage==="retry" ? <RotateCcw/> : <Check/>} {stages[last.stage]}</p>}
          <div className="lv-speech" aria-live="polite" aria-atomic="true" aria-busy={busy}>
            {busy && !s.prompt && !reply ? <span className="lv-dots" aria-hidden><i/><i/><i/></span> :
              <TeacherWords key={s.boardId} text={reply || s.prompt || (paused ? "Ready when you are." : error ? "" : "Ask about this step.")}/>}
          </div>
          {(reply || s.prompt) && <div className="lv-ways" role="group" aria-label="Teaching tools">
            {showBoard && s.depth>0 && <Tool label="Previous board" disabled={disconnected} run={()=>void studio.back()}><ArrowLeft/></Tool>}
            <Tool disabled={busy || disconnected} run={()=>void send("Show this another way.","example")} label="New example"><GitBranch/></Tool>
            {showBoard && <Tool disabled={busy || disconnected} run={()=>void send("Give me one clue.","hint")} label="Hint"><Lightbulb/></Tool>}

          </div>}
        </div>}
        <div className="lv-dock">
          {expanded && quote && <div className="lv-ways" onPointerDown={e=>e.preventDefault()}>
            <button disabled={busy || disconnected} onClick={()=>{ void send("What does this mean here? “"+quote+"”");setQuote(""); }}>Explain selection</button>
            {voice.canSpeak && <Tool label="Pronounce" run={()=>voice.speak(quote)}><Volume2/></Tool>}
            <Tool label="Save selection" run={saveQuote} disabled={s.notes.length>=200}><Bookmark/></Tool>
          </div>}
          {attached && !showBoard && <div className="lv-source">
            <Bookmark size={15}/><span dir="auto" title={attached.heading}>{attached.heading}</span>
            <Tool label="Remove saved context" run={()=>{setAttached(undefined);composer.current?.focus();}}><X/></Tool>
          </div>}
          {studio.spokenText && <button className="lv-transcript" onClick={()=>{edit({draft:studio.spokenText});studio.setSpokenText("");}}>Edit transcript · {studio.spokenText}</button>}
          {problem}
          <form className="lv-compose" onSubmit={e=>{
            e.preventDefault();
            if (busy || !s.draft.trim()) return;
            if (voice.capturing || voice.transcribing) voice.toggleMic();
            respond(s.draft,false);
          }}>
            {dock && <div className="lv-inline-tools">
              {inLesson && s.prompt && <Tool label="Reopen live reply" run={()=>{ setLessonReply(false); setExpanded(true); }}><PanelsTopLeft/></Tool>}
              {controls}
            </div>}
            <TextareaAutosize ref={composer} minRows={1} maxRows={5} maxLength={8000} aria-label="Ask Vulkan" placeholder={voice.listening ? "Speak or type…" : askLabel}
              value={s.draft} onChange={e=>edit({draft:e.target.value})} onKeyDown={e=>{
                if(e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing){ e.preventDefault();e.currentTarget.form?.requestSubmit(); }
              }}/>
            <div className="lv-row">{microphone}
              {!reply && busy && s.prompt && <span className="lv-dots" aria-hidden><i/><i/><i/></span>}
              {voice.capturing ? <button type="button" className="lv-main" onClick={voice.finishTurn}>Done</button> :
                busy || voice.speaking || voice.waitingForSpeech ? <Tool label="Pause reply" run={()=>studio.interrupt()}><Pause/></Tool> :
                s.draft.trim() ? <button className="lv-main" aria-label="Send question" type="submit" disabled={disconnected}><ArrowUp/></button> :
                inLesson && needsClue ? <Tool label="Hint for this attempt" disabled={disconnected || voice.transcribing}
                  run={()=>void send("Give me a clue for my last attempt.","hint")}><Lightbulb className="lv-clue"/></Tool> :
                inLesson ? <Tool label="Practise this lesson" disabled={disconnected || voice.transcribing} run={()=>void send("Let’s practise this lesson.","practice")}><Target/></Tool> :
                <button type="button" className={showBoard && !paused && (!last?.stage || last.stage==="retry") ? "lv-link" : "lv-main"} disabled={disconnected || voice.transcribing} onClick={()=>{
                  if (paused) { studio.resume(); return; }
                  void send(showBoard ? "Give me the next task." : "Let’s practise this.",showBoard ? "advance" : "practice");
                }}>{paused ? <><Play/>Resume</> : showBoard ? <>Next <ArrowRight/></> : <>Let’s practise <ArrowRight/></>}</button>}
            </div>
          </form>
        </div>
      </section>
      {showBoard && s.board && <>
        <div className="lv-split" role="separator" aria-label="Tutor width" aria-controls="live-work" tabIndex={0}
          aria-orientation="vertical" aria-valuemin={30} aria-valuemax={65} aria-valuenow={width}
          onKeyDown={e=>{
            const value = ({ArrowLeft:width-3,ArrowRight:width+3,Home:30,End:65,Enter:width===30 ? 39 : 30} as Record<string,number>)[e.key];
            if(value!==undefined){e.preventDefault();split(value);}
          }} onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={e=>{
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const bounds=grid.current!.getBoundingClientRect();
            split((e.clientX-bounds.left)*100/bounds.width);
          }} />
        <section className="lv-work" id="live-work" ref={stage} aria-label="Your work" onScroll={e=>{
          if (Math.abs(e.currentTarget.scrollTop-s.scroll)>1 && !busy) edit({scroll:e.currentTarget.scrollTop});
        }}>
          <LiveBoard onDictation={setDictating} fresh={!!s.boardId && studio.fresh===s.boardId} key={s.boardId ?? s.id} board={s.board} onChange={board=>edit({board})} paused={paused || disconnected}
            disabled={busy || disconnected} onAction={message=>void send(message,"answer")}/>
        </section>
      </>}
    </div>;
  const back = <Tool label="Back to session" run={()=>setBook(false)}><ArrowLeft/></Tool>;
  if (dock) return <section className="live-class lv-inline" aria-label="Live teacher" lang="en"
    data-view={book ? "notes" : !expanded ? "dock" : showBoard ? "board" : "reply"}
    onKeyDown={event=>{
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (book) setBook(false);
      else if (expanded) returnToLesson();
    }}>
    {book && <div className="lv-note-heading">{back}Study notes</div>}
    {content}
  </section>;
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
