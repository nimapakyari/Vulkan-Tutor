import { lazy, Suspense, useContext, useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import type { LessonCodeCase, LessonTask } from "../../../shared/practice/lessonTasks";
import { json, post } from "../../app/apiClient";
import { LessonMarkdown } from "./Markdown";
import { readingDirection } from "./bidi";
import { runLessonCode } from "./runLessonCode";
import { OutputMuted } from "../../ui/WorkspaceSound";

const CodeEditor = lazy(() => import("./CodeEditor"));

type Turn = { question: string; answer: string };
type Work = { draft: string; turns: Turn[] };
type CaseResult = Pick<LessonCodeCase, "name" | "expected"> & { actual: string; passed: boolean };
function readWork(key: string, starter: string, previousKey?: string): Work {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? (previousKey && localStorage.getItem(previousKey)) ?? "null");
    if (typeof saved?.draft === "string" && Array.isArray(saved.turns)) return saved;
  } catch { /* A new attempt also works when storage is unavailable. */ }
  return { draft: starter, turns: [] };
}

function VoiceAttempt() {
  const muted = useContext(OutputMuted);
  const recorder = useRef<MediaRecorder | null>(null);
  const mounted = useRef(false);
  const [recording, setRecording] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { mounted.current = true; return () => {
    mounted.current = false;
    if (recorder.current?.state === "recording") recorder.current.stop();
    recorder.current?.stream.getTracks().forEach(track => track.stop());
  }; }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  async function toggle() {
    if (recording) { recorder.current?.stop(); return; }
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) { stream.getTracks().forEach(track => track.stop()); return; }
      let next: MediaRecorder;
      try { next = new MediaRecorder(stream); }
      catch (reason) { stream.getTracks().forEach(track => track.stop()); throw reason; }
      recorder.current = next;
      const chunks: Blob[] = [];
      next.ondataavailable = e => chunks.push(e.data);
      next.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        if (!mounted.current) return;
        setUrl(URL.createObjectURL(new Blob(chunks, { type: next.mimeType })));
        setRecording(false);
      };
      next.start();
      setRecording(true);
    } catch { setError("Microphone unavailable. You can type what you said."); }
  }
  return <div className="task-record"><button type="button" onClick={toggle}>{recording ? ("Stop recording") : ("Record my answer")}</button>
    {url && <audio controls muted={muted} src={url} aria-label="Your recording"
      onVolumeChange={(event) => { if (muted && !event.currentTarget.muted) event.currentTarget.muted = true; }} />}
    {error && <span role="alert">{error}</span>}</div>;
}

export function LessonTaskPanel({ task, lessonId, slot, previousSlot }: { task: LessonTask; lessonId: string; slot: string; previousSlot?: string }) {
  const key = "lesson-work/" + lessonId + "/" + slot;
  const [work, setWork] = useState(() => readWork(key, task.starter, previousSlot && "lesson-work/" + lessonId + "/" + previousSlot));
  const [helpOpen, setHelpOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [running, setRunning] = useState<"code" | "cases" | null>(null);
  const [output, setOutput] = useState("");
  const [caseResults, setCaseResults] = useState<CaseResult[]>([]);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState(false);
  const request = useRef<AbortController | null>(null);
  const execution = useRef<AbortController | null>(null);
  useEffect(() => () => { request.current?.abort(); execution.current?.abort(); }, []);
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(work)); setStorageError(false); } catch { setStorageError(true); }
  }, [key, work]);
  const runnable = task.kind === "python" || task.kind === "javascript";
  const code = runnable || task.kind === "code";
  const codeLanguage = task.kind === "code" ? task.language ?? "" : task.kind;
  const speaking = task.kind === "speak";
  const review = "Review my answer";
  async function ask(message: string, intent: "ask" | "review" = "ask") {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true); setError("");
    try {
      const { turn } = await json<{ turn: Turn }>("/api/lesson-question", post({
        lessonId, question: message, exercise: { intent, prompt: task.prompt, draft: work.draft,
          output: output || caseResults.map(({ name, expected, actual }) => name + " · expected " + expected + " · got " + actual).join("\n"),
          history: work.turns.slice(-3).map(turn => ({ question: turn.question, answer: turn.answer.slice(0, 2400) })) },
      }, controller.signal));
      setWork(previous => ({ ...previous, turns: [...previous.turns, turn].slice(-20) }));
      setQuestion("");
    } catch (reason) { if (!controller.signal.aborted) setError((reason as Error).message); }
    finally { request.current = null; setBusy(false); }
  }
  async function run(mode: "code" | "cases") {
    if (!runnable || execution.current) return;
    const controller = new AbortController();
    execution.current = controller;
    setRunning(mode); setOutput(""); setCaseResults([]); setError("");
    try {
      const language = task.kind as "python" | "javascript";
      if (mode === "cases" && task.cases) {
        const results: CaseResult[] = [];
        for (const { name, check, expected } of task.cases) {
          const printed = await runLessonCode(language, work.draft + "\n\n" + check, controller.signal);
          const actual = printed.trim().split(/\r?\n/).at(-1)?.trim().slice(0, 220) || "";
          results.push({ name, expected, actual, passed: actual === expected });
        }
        if (!controller.signal.aborted) setCaseResults(results);
      } else {
        const value = await runLessonCode(language, work.draft, controller.signal);
        if (!controller.signal.aborted) setOutput(value.trimEnd() || ("Finished without printed output."));
      }
    } catch (reason) { if (!controller.signal.aborted) setError((reason as Error).message); }
    finally { if (execution.current === controller) { execution.current = null; setRunning(null); } }
  }
  const label = code ? ("Your code") : speaking ? ("Your transcript for feedback") :
    ("Your answer");
  function changeDraft(draft: string) {
    setWork((previous) => ({ ...previous, draft }));
    execution.current?.abort();
    execution.current = null;
    setRunning(null);
    setOutput("");
    setCaseResults([]);
  }
  const textarea = <label>{label}<textarea dir={code ? "ltr" : "auto"} rows={code ? 5 : 2} maxLength={20000} value={work.draft}
    spellCheck={!code} onChange={(event) => changeDraft(event.target.value)} /></label>;
  return <div className="lesson-task" dir="ltr" data-task-kind={task.kind}>
    <LessonMarkdown body={task.prompt} direction="ltr" />
    {speaking && <VoiceAttempt />}
    {code ? <Suspense fallback={textarea}><CodeEditor label={label} language={codeLanguage} value={work.draft} onChange={changeDraft} /></Suspense> : textarea}
    <div className="lesson-task-actions">
      {runnable && <button type="button" className={task.cases ? undefined : "task-primary"} disabled={Boolean(running) || !work.draft.trim()} onClick={() => void run("code")}>
        {running === "code" ? ("Running…") : ("Run code")}</button>}
      {task.cases && <button type="button" className="task-primary" disabled={Boolean(running) || !work.draft.trim()} onClick={() => void run("cases")}>
        {running === "cases" ? ("Testing…") : ("Run test cases")}</button>}
      <button type="button" className={runnable ? "task-review" : "task-primary task-review"} disabled={!work.draft.trim() || busy}
        onClick={() => ask(review, "review")}><Sparkles size={16} aria-hidden="true" />{review}</button>
      <button className="task-help-toggle" type="button" aria-expanded={helpOpen} onClick={() => setHelpOpen(!helpOpen)}>
        {"Ask the tutor"}</button>
    </div>
    {output && <div className="task-output" role="status"><span>Output</span><pre dir="auto">{output}</pre></div>}
    {caseResults.length > 0 && <div className="task-output task-case-results" role="status"><strong>
      {`${caseResults.filter(({ passed }) => passed).length} of ${caseResults.length} cases passed`}</strong>
      <ul>{caseResults.map(({ name, actual, expected, passed }) => <li key={name}>
        <bdi>{name}</bdi><span data-passed={passed}>{passed ? ("Passed") : ("Needs work")}</span>
        {!passed && <span className="task-case-values">{"Expected"} <code dir="auto">{expected}</code>
          {"Got"} <code dir="auto">{actual || ("No output")}</code></span>}
      </li>)}</ul>
    </div>}
    {work.turns.map((turn, i) => <details className="task-turn" key={i} open={i === work.turns.length - 1}>
      <summary>{turn.question}</summary><LessonMarkdown body={turn.answer} direction={readingDirection(turn.answer)} /></details>)}
    {helpOpen && <div className="task-help">
      <form onSubmit={event => { event.preventDefault(); if (question.trim()) void ask(question.trim()); }}>
        <label>Ask about this exercise or course<textarea rows={2} maxLength={3500} value={question} dir="auto" onChange={e => setQuestion(e.target.value)} /></label>
        <button type="submit" disabled={!question.trim() || busy}>Send question</button>
      </form></div>}
    {busy && <p role="status">The tutor is responding…</p>}
    {error && <p role="alert">{error}</p>}
    {storageError && <p role="status">Your browser could not save this draft.</p>}
  </div>;
}
