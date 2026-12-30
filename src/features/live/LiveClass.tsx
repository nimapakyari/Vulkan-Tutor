import { DictatedField } from "../study/DictatedField";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { parseLiveCommand } from "../../../shared/contracts/liveCommands";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { AlignLeft, Ellipsis, CornerUpLeft, ArrowLeft, ArrowRight, ArrowUp, AudioLines, Bookmark, BookOpen, Check, CircleHelp, GitBranch, Lightbulb, ListTree, Mic, MicOff, Pause, Play, RotateCcw, Trash2, Volume2, VolumeX, X } from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import type { Course } from "../../types";
import { courseLocked } from "../courses/buildRequests";
import { Dialog } from "../../ui/Dialog";
import { json, post } from "../../app/apiClient";
import type { CourseOptions } from "../../../shared/contracts/course";
import type { LiveEntry, LiveSession, LiveTurn } from "../../../shared/contracts/live";
import { useLiveSession, sessions } from "./useLiveSession";
import { useLiveVoice } from "./useLiveVoice";
import { LiveBoard } from "./LiveBoard";
import "./live.css";

const stages = { retry:"Try again", assisted:"With help", independent:"Independent", reviewed:"Reviewed later" };
type Studio = ReturnType<typeof useLiveSession>;
type Props = {
  entry: LiveEntry; options: CourseOptions; courses: Course[]; onClose: () => void;
  onPrepare:(course:string,build:string,lesson:string)=>Promise<void>;
  onPlan: (goal: string,id: string) => Promise<string | undefined>; onCourse: (id:string,lessonId?:string) => void;
};
function Tool({label,children,run,active,disabled}: {
  label:string; children: ReactNode; run:()=>void; active?:boolean; disabled?:boolean;
}) {
  return <button type="button" className="lv-tool" aria-label={label} aria-pressed={active} title={label} disabled={disabled} onClick={run}>{children}</button>;
}

export default function LiveClass({entry,options,onClose,onPlan,onPrepare,onCourse,courses}: Props) {
  const [goal,setGoal] = useState("");
  const [audio,setAudio] = useState(false);
  const [book,setBook] = useState(false);
  const [building,setBuilding] = useState(false);
  const [preparing,setPreparing] = useState(false);
  const [closed,setClosed] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [quote,setQuote] = useState("");
  const [width,setWidth] = useState(39);
  const [language,setLanguage] = useState(!!entry.languagePractice);
  const grid = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const talk = useRef<(text:string|null)=>void>(()=>{});
  const studio = useLiveSession(entry,options,text => talk.current(text));
  const {session:s,reply,send,edit,status,error} = studio;
  const linked = courses.find(course=>course.id===s?.courseId);
  const courseReady = linked && !courseLocked(linked);
  const last = s?.turns.findLast(t=>t.boardId===s.boardId);
  const disconnected = status === "offline" || status === "conflict";
  const busy = status === "thinking";
  const paused = status === "paused";
  const voice = useLiveVoice({
    active: !closed && !disconnected && !book && !dictating,
    onSpeechStart: wasSpeaking => { if (busy || wasSpeaking) studio.interrupt(); },
    onTranscript: text => {
      if (s) respond(text,true);
      else setGoal(previous => [previous.trimEnd(), text].filter(Boolean).join(" ").slice(0,3500));
    },
    languagePractice: language || /ielts|english|speaking|pronunciation|language/i.test(s?.goal ?? ""),
  });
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
  },[s?.id,s?.boardId,book]);
  function split(value:number) { setWidth(Math.max(30,Math.min(65,Math.round(value)))); }
  async function close(remove=false,enter=false) {
    voice.stop();
    try {
      await studio.close(remove);
      setClosed(true);
      if (enter && s?.courseId) onCourse(s.courseId,s.lessonId);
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
    if (building || !s || s.courseId) return;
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
        if (!s.courseId) return void plan();
        if (courseReady) return void close(false,true);
        return;
      }
      if (intent==="return-course" && courseReady) return void close(false,true);
      if (intent==="back") return void studio.back(/\bcode\b/i.test(message) ? "code" : command?.count ?? 1);
      return void studio.back("root");
    }
    const mode = intent==="ask" || intent==="hint" || intent==="practice" || intent==="example" || intent==="advance" || intent==="shorter" || intent==="aside" || intent==="answer"
      ? intent : spoken && s.board && !message.includes("?") ? "answer" : "ask";
    void send(message,mode,spoken);
  }
  const controls = <div className="lv-row">
    {s && !book && (s.courseId ?
      <Tool label={entry.lessonId ? "Back to course" : "Open course"} run={()=>void close(false,true)} disabled={!courseReady}><ListTree/></Tool> :
      <Tool label="Make this a course" run={()=>void plan()} disabled={building || busy || disconnected}><ListTree/></Tool>)}
    {s && <Tool label="Session notebook" active={book} run={() => { if (!book && busy) studio.interrupt(); setBook(!book); }}><BookOpen /></Tool>}
    {voice.canSpeak && <Tool label={audio ? "Mute teacher" : "Hear teacher"} active={audio} run={() => {
      if (audio) voice.interrupt();
      else { void voice.prepare(); if (s?.prompt && !busy) voice.speak(s.prompt); }
      setAudio(!audio);
    }}>{audio ? <Volume2/> : <VolumeX/>}</Tool>}
  </div>;
  const microphone = voice.canListen && <Tool active={voice.listening} label={voice.listening ? "Turn off microphone" : "Use English microphone"}
    disabled={disconnected || voice.requesting} run={voice.toggleMic}>{voice.listening ? <Mic/> : <MicOff/>}</Tool>;
  const problem = (error || voice.error || s?.warning) && <div className="lv-notice" role="alert">
    <span>{error || voice.error || s?.warning}</span>
    {error && <button type="button" onClick={() => void studio.reconnect()}>{status==="conflict" ? "Reload saved version" : "Try again"}</button>}
  </div>;
  const meta = disconnected ? "Paused" : voice.capturing ? "Listening…" : voice.transcribing ? "Transcribing…" :
    voice.speaking ? "Speaking" : paused ? "Paused" : busy ? "Thinking…" : status === "saving" ? "Saving…" : voice.listening ? "Mic on" : "";
  return <Dialog className={"live-class"+(!s ? " lv-start" : "")} lang="en" open={!closed} onAfterClose={onClose}
    title={<span className="lv-title" title={s?.goal}><img src="/vulkan-mark.png" width="29" height="29" alt="" />Live session</span>}
    closeLabel="Close live session" onClose={() => void close()} headerActions={controls}>
    {!s ? <div className="lv-entry">
      {studio.waiting ? <p role="status">Opening your session…</p> : <>
        <label htmlFor="live-goal">What do you want to work on?</label>
        <TextareaAutosize id="live-goal" minRows={3} maxRows={7} maxLength={3500} data-initial-focus value={goal}
          onKeyDown={e=>{
            if(e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing && goal.trim()){
              e.preventDefault();
              void studio.open(goal,"ask");
            }
          }}
          onChange={e=>setGoal(e.target.value)} placeholder="I keep losing zero when I filter a Python list." />
        <div className="lv-row">{microphone}<span role="status">{meta}</span>
          <button className="lv-link" disabled={!goal.trim()} onClick={()=>void studio.open(goal,"ask")}>Just ask</button>
          <button className="lv-main" disabled={!goal.trim()} onClick={()=>void studio.open(goal,"practice")}>Start practice <ArrowRight/></button>
        </div>
      </>}
      {problem}
    </div> : book ? <Notebook studio={studio} session={s} onClose={()=>setBook(false)} remove={()=>void close(true)}
      language={language} onLanguage={setLanguage} problem={problem} /> :
    <div className="lv-grid" data-board={!!s.board} ref={grid} onPointerUp={selection} onKeyUp={selection}
      style={{"--teacher-width":width+"%"} as CSSProperties}>
      <section className="lv-teacher" aria-label="Tutor">
        <div className="lv-text">
          {s.courseId && !courseReady && <p className="lv-stage" role="status">{linked?.buildState==="failed" ? "Course needs attention" : "Preparing course…"}</p>}
          {building && <p className="lv-stage" role="status">Planning your course…</p>}
          {!s.board && <p className="lv-goal" title={s.goal}>{s.goal}</p>}
          {last?.stage && !busy && last.answer===s.prompt && <p className="lv-stage" data-stage={last.stage}>
            {last.stage==="retry" ? <RotateCcw/> : <Check/>} {stages[last.stage]}</p>}
          <div className="lv-speech" key={s.boardId} aria-live="polite" aria-atomic="true">
            {reply || (busy && !s.prompt ? <span className="lv-pulse"><AudioLines/>Finding a starting point…</span> :
              s.prompt || "Ask a question or start a practice task.")}
          </div>
          <div className="lv-ways" role="group" aria-label="Teaching tools">
            {s.depth>0 && <Tool label="Previous board" disabled={disconnected} run={()=>void studio.back()}><ArrowLeft/></Tool>}
            <Tool disabled={busy || disconnected} run={()=>void send("Show this another way.","example")} label="New example"><GitBranch/></Tool>
            {s.board && <Tool disabled={busy || disconnected} run={()=>void send("Give me one clue.","hint")} label="Hint"><Lightbulb/></Tool>}
            <Menu.Root modal={false}>
              <Menu.Trigger type="button" className="lv-tool" aria-label="More teaching tools" title="More teaching tools"><Ellipsis/></Menu.Trigger>
              <Menu.Content align="start" sideOffset={4} className="lv-actions" onEscapeKeyDown={event=>event.stopPropagation()}>
                <Menu.Item disabled={busy || disconnected} onSelect={()=>void send("Say it more simply.","shorter")}><AlignLeft/>Simplify</Menu.Item>
                <Menu.Item disabled={busy || disconnected} onSelect={()=>void send("Explain the prerequisite first.","aside")}><CircleHelp/>Step back</Menu.Item>
                {s.depth>0 && <Menu.Item disabled={disconnected} onSelect={()=>void studio.back("root")}><CornerUpLeft/>Original exercise</Menu.Item>}
                {canPrepare && <Menu.Item disabled={busy || disconnected || preparing} onSelect={()=>void prepareStep()}><ArrowRight/>Prepare next lesson</Menu.Item>}
              </Menu.Content>
            </Menu.Root>
          </div>
        </div>
        <div className="lv-dock">
          {quote && <div className="lv-ways" onPointerDown={e=>e.preventDefault()}>
            <button disabled={busy || disconnected} onClick={()=>{ void send("What does this mean here? “"+quote+"”");setQuote(""); }}>Explain selection</button>
            {voice.canSpeak && <Tool label="Pronounce" run={()=>voice.speak(quote)}><Volume2/></Tool>}
            <Tool label="Save selection" run={saveQuote} disabled={s.notes.length>=200}><Bookmark/></Tool>
          </div>}
          {studio.spokenText && <button className="lv-transcript" onClick={()=>{edit({draft:studio.spokenText});studio.setSpokenText("");}}>Edit transcript · {studio.spokenText}</button>}
          {problem}
          <form className="lv-compose" onSubmit={e=>{
            e.preventDefault();
            if (busy || !s.draft.trim()) return;
            if (voice.capturing || voice.transcribing) voice.toggleMic();
            respond(s.draft,false);
          }}>
            <TextareaAutosize minRows={1} maxRows={5} maxLength={8000} aria-label="Ask Vulkan" placeholder="Ask about this step…"
              value={s.draft} onChange={e=>edit({draft:e.target.value})} onKeyDown={e=>{
                if(e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing){ e.preventDefault();e.currentTarget.form?.requestSubmit(); }
              }}/>
            <div className="lv-row">{microphone}
              <span className="lv-status" role="status" title={meta}>{meta}</span>
              {voice.capturing ? <button type="button" className="lv-main" onClick={voice.finishTurn}>Done</button> :
                busy || voice.speaking ? <button type="button" className="lv-stop" onClick={()=>studio.interrupt()}><Pause/>Wait</button> :
                s.draft.trim() ? <button className="lv-main" aria-label="Send question" type="submit" disabled={disconnected}><ArrowUp/></button> :
                <button type="button" className={s.board && !paused && (!last?.stage || last.stage==="retry") ? "lv-link" : "lv-main"} disabled={disconnected || voice.transcribing} onClick={()=>{
                  if (paused) { studio.resume(); return; }
                  void send(s.board ? "Give me the next task." : "Let’s practise this.",s.board ? "advance" : "practice");
                }}>{paused ? <><Play/>Resume</> : s.board ? <>Next <ArrowRight/></> : <>Let’s practise <ArrowRight/></>}</button>}
            </div>
          </form>
        </div>
      </section>
      {s.board && <>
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
    </div>}
  </Dialog>;
}

function Notebook({studio,session:s,onClose,remove,language,onLanguage,problem}:{
  studio:Studio; session:LiveSession; onClose:()=>void; remove:()=>void; language:boolean; onLanguage:(value:boolean)=>void; problem:ReactNode;
}) {
  const [confirm,setConfirm] = useState(false);
  const evidence = (t:LiveTurn) => t.stage && <div className="lv-evidence" key={t.id}><strong>{t.skill?.replace(/[-_]/g," ")}</strong> · {stages[t.stage]}
    {t.sample && <blockquote>{t.sample}</blockquote>}
    <button className="lv-link" onClick={()=>{onClose();void studio.send("Test this on a new example: "+t.skill,"review");}}>Practise again <ArrowRight/></button>
  </div>;
  return <article className="lv-notebook">
    <button className="lv-link" onClick={onClose}><ArrowLeft/>Back to your work</button>
    <h3>{s.board?.title || s.goal}</h3>
    {s.board && s.goal!==s.board.title && <p>{s.goal}</p>}
    {s.points.length>0 && <ul>{s.points.map(p=><li key={p}>{p}</li>)}</ul>}
    {s.mistake && <p><strong>Watch for</strong> · {s.mistake}</p>}
    {s.next && <p><strong>Next</strong> · {s.next}</p>}
    <h4>Practice evidence</h4>
    {s.skills.length ? s.skills.map(evidence) : <p>Not assessed yet. Submit a task to get feedback.</p>}
    <h4>Saved selections</h4>
    {!s.notes.length && <p>Select a phrase on the board or in a reply to save it here.</p>}
    {s.notes.map(note=><div key={note.id} className="lv-note">
      <div className="lv-row"><strong>{note.quote}</strong><Tool label="Remove selection" run={()=>studio.edit({notes:s.notes.filter(n=>n.id!==note.id)})}><X/></Tool></div>
      <small>{note.source}</small>
      {note.meaning ? <p>{note.meaning}</p> :
        <button className="lv-link" disabled={studio.status==="thinking"} onClick={()=>void studio.askNote(note.id,"meaning")}>Meaning in context</button>}
      <DictatedField label="Dictate your sentence">
        <TextareaAutosize aria-label="Your sentence" placeholder="Use it in a sentence" maxLength={1200} value={note.sentence}
          onChange={e=>studio.edit({notes:s.notes.map(n=>n.id===note.id ? {...n,sentence:e.target.value,correction:undefined}:n)})}/>
      </DictatedField>
      {note.correction ? <p>{note.correction}</p> : <button className="lv-link" disabled={!note.sentence.trim() || studio.status==="thinking"}
        onClick={()=>void studio.askNote(note.id,"fix")}>Check sentence</button>}
    </div>)}
    <details><summary>Recent conversation</summary>{s.turns.map(t=><div key={t.id}><strong>{t.message}</strong><p>{t.answer}</p></div>)}</details>
    <DictatedField label="Dictate teaching preference">
      <label>Teaching preference across sessions<TextareaAutosize maxLength={400} value={s.preference}
        onChange={e=>studio.edit({preference:e.target.value})} placeholder="For example, show me one small input first."/></label>
    </DictatedField>
    <label><input type="checkbox" checked={language} onChange={e=>onLanguage(e.target.checked)}/> Allow longer speaking pauses</label>
    {problem}
    {confirm ? <div className="lv-row"><button className="lv-link" onClick={()=>setConfirm(false)}>Keep session</button>
      <button className="lv-link" onClick={remove}>Delete session and notes</button></div> :
      <button className="lv-link" onClick={()=>setConfirm(true)}><Trash2/>Forget session</button>}
  </article>;
}
