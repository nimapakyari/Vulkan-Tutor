import { useEffect, useRef, useState } from "react";
import { apiRequest, json, post, streamEvents } from "../../app/apiClient";
import { workspaceStorage } from "../../app/workspaceStorage";
import type { CourseOptions } from "../../../shared/contracts/course";
import type { LiveEntry, LiveEvent, LiveRequest, LiveSession, LiveEdit } from "../../../shared/contracts/live";

export const sessions = "/api/live/sessions";
const draftKey = (id: string) => "vulkan/live-draft/" + id;
const path = (s: LiveSession) => sessions + "/" + s.id;
type Changes = Partial<Omit<LiveEdit,"revision">>;
type Call = { id: string; abort: AbortController };


export function useLiveSession(entry: LiveEntry, model: CourseOptions, speech: (text: string | null) => void) {
  const [session, setSession] = useState<LiveSession>();
  const [fresh,setFresh] = useState<string>();
  const pausedRequest = useRef<Pick<LiveRequest,"message"|"mode"|"spoken"|"fromLesson"|"noteId"|"savedItemId"|"activity"> | undefined>(undefined);
  const [reply, setReply] = useState("");
  const [status, setStatus] = useState<"idle"|"saving"|"thinking"|"paused"|"offline"|"conflict">("idle");
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(Boolean(entry.id || entry.goal));
  const [spokenText, setSpokenText] = useState("");
  const [retry, setRetry] = useState<LiveRequest>();
  const call = useRef<Call | null>(null);
  const current = useRef<LiveSession | undefined>(undefined);
  const sync = useRef<Promise<void> | undefined>(undefined);
  const pending = useRef<Changes>({});
  const timer = useRef(0);
  const mounted = useRef(false);
  const initialId = useRef(crypto.randomUUID());

  function replace(value: LiveSession) {
    current.current = value;
    if (mounted.current) setSession(value);
  }
  function fail(reason: unknown) {
    const msg = (reason as Error).message;
    const conflict = /changed|reload|in progress/i.test(msg);
    setStatus(conflict ? "conflict" : navigator.onLine ? "idle" : "offline");
    setError(reason instanceof TypeError ? "Connection lost. Your edits are still here." : msg);
  }
  function cache(s: LiveSession) {
    try {
      if (!Object.keys(pending.current).length) workspaceStorage.removeItem(draftKey(s.id));
      else workspaceStorage.setItem(draftKey(s.id),JSON.stringify({revision:s.revision, changes:pending.current}));
    } catch { setError("Browser storage is full. Keep this tab open until your changes save."); }
  }
  async function flush(): Promise<void> {
    clearTimeout(timer.current);
    if (sync.current) await sync.current;
    const s = current.current;
    if (!s || !Object.keys(pending.current).length) return;
    if (sync.current) return flush();
    const changes = pending.current;
    const { revision, board, draft, scroll, notes, preference } = s;
    if (!call.current) setStatus("saving");
    const write = json<LiveSession>(path(s)+"/checkpoint",{ ...post({
      revision, board, draft, scroll, notes, preference, updatePreference: changes.preference !== undefined,
    },AbortSignal.timeout(10000)),method:"PUT" }).then(saved => {
      if (current.current?.id !== s.id) return;
      const later = Object.fromEntries(Object.entries(pending.current).filter(([key,value]) => changes[key as keyof Changes] !== value));
      pending.current = later;
      replace({...saved,...later});
      cache(saved);
      setStatus(value => value === "saving" ? "idle" : value);
    }).finally(() => { sync.current = undefined; });
    sync.current = write;
    await write;
    if (Object.keys(pending.current).length) return flush();
  }
  function interrupt(pause = true) {
    speech(null);
    const active = call.current;
    call.current = null;
    if (active) {
      active.abort.abort();
      if (current.current) void apiRequest(path(current.current)+"/interrupt", post({id:active.id})).catch(() => {});
    }
    setFresh(undefined);
    setReply("");
    setStatus(pause ? "paused" : "idle");
  }
  function edit(changes: Changes) {
    const s = current.current;
    if (!s) return;
    if (call.current && (changes.board || changes.draft !== undefined || changes.notes)) interrupt();
    if (changes.board || changes.notes) pausedRequest.current = undefined;
    if (changes.board || changes.draft !== undefined || changes.notes) setRetry(undefined);
    pending.current = {...pending.current,...changes};
    const value = {...s,...changes};
    replace(value);
    cache(value);
    clearTimeout(timer.current);
    if (status !== "offline" && status !== "conflict") timer.current = window.setTimeout(() => {
      if (!call.current) void flush().catch(fail);
    },450);
  }
  async function send(message: string, mode: LiveRequest["mode"]="ask", spoken=false, replay?: LiveRequest, context: Pick<LiveRequest,"fromLesson"|"noteId"|"savedItemId"|"activity"> = {}) {
    if (!message.trim() || !current.current || (!replay && (status === "offline" || status === "conflict"))) return;
    interrupt(false);
    const active = {id:replay?.id ?? crypto.randomUUID(),abort:new AbortController()};
    pausedRequest.current = {message,mode,spoken,...context};
    call.current = active;
    setRetry(undefined); setError(""); setStatus("thinking");
    if (spoken) setSpokenText(message);
    let input: LiveRequest | undefined;
    try {
      await flush();
      if (call.current !== active) return;
      const s = current.current;
      const { provider, model: selection, speed, effort } = model;
      input = replay ?? {id:active.id,message,mode,spoken,...context,revision:s.revision,preview:true,
        model:{provider,model:selection,speed,effort}};
      const res = await apiRequest(path(s)+"/turns",post(input,active.abort.signal));
      let seq = 0;
      let complete = "";
      for await (const event of streamEvents<LiveEvent>(res)) {
        if (call.current !== active) return;
        if (event.turnId !== input.id || event.sessionId !== s.id || event.seq <= seq) continue;
        if (event.seq !== ++seq || event.boardRevision !== input.revision) throw new Error("Connection changed. Reload your work.");
        if (event.kind === "error") throw new Error(event.payload);
        if (event.kind === "preview") {
          if (event.payload.startsWith(complete)) setReply(event.payload);
        } else if (event.kind === "phrase") {
          complete = [complete,event.payload].filter(Boolean).join(" ");
          const finalText = complete;
          setReply(text => text.startsWith(finalText) ? text : finalText);
          speech(event.payload);
        } else {
          call.current = null;
          pausedRequest.current = undefined;
          if (event.payload.boardId === input.id) setFresh(input.id);
          replace({...event.payload,...pending.current});
          setReply(""); setStatus("idle");
          if (Object.keys(pending.current).length) void flush().catch(fail);
          return;
        }
      }
      throw new Error("The reply was interrupted. Retry to recover it.");
    } catch (reason) {
      if (call.current !== active) return;
      interrupt(false);
      setRetry(input); fail(reason);
    }
  }
  async function back(count:number|"root"|"code"=1, targetBoardId?:string) {
    interrupt(false);
    pausedRequest.current = undefined;
    try {
      await flush();
      const s = current.current;
      if (s && (targetBoardId || s.depth || s.prompt)) {
        const previous = await json<LiveSession>(path(s)+"/back",post({revision:s.revision,count,targetBoardId}));
        replace({...previous,...pending.current});
      }
    } catch(reason) { fail(reason); }
  }
  async function open(goal: string, mode: LiveRequest["mode"], id?: string, recover = false) {
    if (!goal.trim() && !id) return;
    setWaiting(true); setError("");
    try {
      const s = await json<LiveSession>(id ? sessions+"/"+id : sessions,id ? undefined : post({
        id:initialId.current,goal,courseId:entry.courseId,lessonId:entry.lessonId,board:entry.board,resumeLesson:entry.resumeLesson,
      }));
      if (!mounted.current) return;
      setStatus("idle"); setRetry(undefined); setFresh(undefined); pausedRequest.current = undefined;
      let local;
      try { local = JSON.parse(workspaceStorage.getItem(draftKey(s.id)) ?? "null"); } catch { /* No local draft. */ }
      if (local && !recover) {
        pending.current = local.changes;
        replace({...s,...local.changes});
        setStatus(local.revision === s.revision ? "offline" : "conflict");
        setError("There are unsaved edits on this device.");
      } else {
        pending.current = {};
        cache(s);
        replace(s);
        if (!entry.resumeLesson && !id && (!s.turns.length || (mode === "ask" && goal !== s.goal))) void send(goal,mode);
      }
    } catch(reason) { fail(reason); }
    finally { setWaiting(false); }
  }
  useEffect(() => {
    mounted.current = true;
    const disconnected = () => { interrupt(); setStatus("offline"); setError("Disconnected. Reconnect when you’re ready."); };
    const leave = () => { interrupt(); if (current.current) cache(current.current); };
    window.addEventListener("offline",disconnected);
    window.addEventListener("pagehide",leave);
    // Avoid duplicate starts when React replays an effect in development.
    const start = setTimeout(() => { if (entry.id || entry.goal) void open(entry.goal ?? "",entry.start ?? "practice",entry.id); },0);
    return () => {
      mounted.current = false;
      clearTimeout(start); clearTimeout(timer.current);
      window.removeEventListener("offline",disconnected);
      window.removeEventListener("pagehide",leave);
      leave();
      // A lesson can change while its inline reply is being edited.
      if (current.current && Object.keys(pending.current).length) void flush().catch(() => { /* The cached draft remains recoverable. */ });
    };
  },[]);
  return { session, fresh, status, error, waiting, reply, spokenText, setSpokenText, setError, open, send, edit, interrupt, back, flush, replace,
    async askNote(id:string,mode:"meaning"|"fix") {
      const note = current.current?.notes.find(n=>n.id===id);
      if (note) await send(mode==="fix" ? note.sentence : note.quote,mode,false,undefined,{noteId:id});
    },
    resume() {
      const interrupted = pausedRequest.current;
      if (interrupted) {
        const {message,mode,spoken,...context} = interrupted;
        void send(message,mode,spoken,undefined,context);
      }
      else if (session && !session.prompt) void send(session.goal,entry.start ?? "practice");
      else { setStatus("idle"); if (session?.prompt) speech(session.prompt); }
    },
    async reconnect() {
      if (!session) return open(entry.goal ?? "",entry.start ?? "practice",entry.id);
      setError(""); setStatus("idle");
      if (status === "conflict") {
        try {
          workspaceStorage.setItem(draftKey(session.id)+"/previous", JSON.stringify(current.current));
        } catch { setError("Copy your draft before reloading. Device storage is full.");return; }
        return open("", "ask",session.id,true);
      }
      try {
        await flush();
        if (retry && retry.revision === current.current?.revision) void send(retry.message,retry.mode,retry.spoken,retry);
        else if (!current.current?.prompt) setStatus("paused");
      } catch (reason) { fail(reason); }
    },
    async close(remove = false) {
      interrupt();
      if (session && remove) {
        if (sync.current) await sync.current;
        await json(path(session),{...post({revision:current.current?.revision}),method:"DELETE"});
        pending.current = {};
        cache(session);
        workspaceStorage.removeItem(draftKey(session.id)+"/previous");
      } else if (status !== "conflict" && status !== "offline") await flush();
    },
    getCurrent: () => current.current,
  };
}
