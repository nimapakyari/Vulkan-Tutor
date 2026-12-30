import { Compartment, EditorSelection, StateEffect } from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";
import { useQuery } from "@tanstack/react-query";
import { Play, Square } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import CodeEditor from "../study/CodeEditor";
import { runLessonCode } from "../study/runLessonCode";
import { CheckBoard, type BoardProps } from "./LiveBoard";
import { containerCodeLanguage, type CodeRuntimeAvailability } from "../../../shared/contracts/codeRuntime";
import { json } from "../../app/apiClient";

type Props = BoardProps<"code"> & {
  onDictation?: (active: boolean) => void;
  courseAction?:ReactNode;
  toolbar: HTMLDivElement | null;
  onAction: (message: string) => void;
  disabled?: boolean;
  fresh?: boolean;
  paused?: boolean;
  children?: ReactNode;
};

function markText(focus?: string) {
  return EditorView.decorations.compute(["doc"], state => {
    const start = focus ? state.doc.toString().indexOf(focus) : -1;
    return start < 0 || !focus ? Decoration.none : Decoration.set([
      Decoration.mark({ class: "lb-focus" }).range(start, start + focus.length),
    ]);
  });
}

function diff(before: string, after: string) {
  const a = before.split("\n"), b = after.split("\n");
  let start = 0, end = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  while (end < Math.min(a.length, b.length) - start && a[a.length-end-1] === b[b.length-end-1]) end++;
  return [
    ...a.slice(0, start).map(line => "  " + line),
    ...a.slice(start, a.length-end).map(line => "- " + line),
    ...b.slice(start, b.length-end).map(line => "+ " + line),
    ...a.slice(a.length-end).map(line => "  " + line),
  ].join("\n");
}

const statusText = {
  ok: "Output", "output-limit": "Output limit reached", timeout: "Time limit reached",
  "compile-error": "Compile error", "runtime-error": "Run failed",
};

// Reveal the actual editor lines, never insert a partial program or mutate undo history.
function showWriting(element: HTMLElement) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches || document.documentElement.dataset.workspaceMotion === "reduced" || !element.animate) return;
  const lines = [...element.querySelectorAll<HTMLElement>(".cm-line")];
  const total = lines.reduce((sum, line) => sum + (line.textContent?.length ?? 0), 0);
  const period = Math.min(42, 1550 / Math.max(1, total));
  const animations: Animation[] = [];
  const origin = element.getBoundingClientRect();
  const pen = document.createElement("i");
  pen.className = "lb-pen";
  pen.setAttribute("aria-hidden","true");
  element.appendChild(pen);
  let delay = 0;
  for (const line of lines) {
    const characters = line.textContent?.length ?? 0;
    if (!characters) continue;
    const range = document.createRange();
    range.selectNodeContents(line);
    const ink = range.getBoundingClientRect();
    const extent = Math.max(0, line.getBoundingClientRect().right - ink.right);
    const duration = period * characters;
    animations.push(line.animate([
      { clipPath:"inset(0 100% 0 0)" },
      { clipPath:"inset(0 " + extent + "px 0 0)" },
    ], { delay, duration, easing:"steps(" + Math.min(characters, 45) + ")", fill:"backwards" }));
    if (ink.height < 30 && ink.width > 0) {
      const cursor = (x:number) => "translate(" + (x-origin.left) + "px," + (ink.top-origin.top) + "px)";
      animations.push(pen.animate([{ transform:cursor(ink.left),opacity:1 },{ transform:cursor(ink.right),opacity:1 }],
        { delay,duration,easing:"steps("+Math.min(characters,45)+")" }));
    }
    delay += duration;
  }
  function finish() {
    for (const animation of animations) animation.cancel();
    pen.remove();
    reduced.removeEventListener("change", finish);
    element.removeEventListener("focusin", finish);
    element.removeEventListener("pointerdown", finish);
  }
  void Promise.allSettled(animations.map(a=>a.finished)).then(finish);
  reduced.addEventListener("change", finish);
  element.addEventListener("focusin", finish);
  element.addEventListener("pointerdown", finish);
  return finish;
}

export default function LiveCodeBoard({ board, onChange, onAction, disabled, toolbar, courseAction, onDictation, focus, fresh, paused, children }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const current = useRef({ board, onChange });
  const active = useRef<AbortController | null>(null);
  const editor = useRef<EditorView | null>(null);
  const [pointer] = useState(() => new Compartment());
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [present] = useState(() => fresh && !paused && board.draft === undefined && !board.selection && !board.run);
  const finishWriting = useRef<(() => void) | undefined>(undefined);
  const source = board.draft ?? board.code;
  const language = board.language.toLowerCase();
  const compiler = containerCodeLanguage(language);
  const capabilities = useQuery({ queryKey:["code-runtimes"],
    queryFn:({signal}) => json<CodeRuntimeAvailability>("/api/code-runtimes", {signal}),
    enabled:!!compiler, staleTime:10_000, retry:false });
  const runtime = language === "js" ? "javascript" : language === "py" ? "python" : language === "sqlite" ? "sql" : language;
  const runnable = runtime === "javascript" || runtime === "python" || runtime === "sql" ? runtime :
    compiler && capabilities.data?.runtimes[compiler]?.available ? compiler : undefined;

  useLayoutEffect(() => { current.current = { board, onChange }; });
  useEffect(() => {
    const node = host.current?.querySelector<HTMLElement>(".cm-content");
    const view = node && EditorView.findFromDOM(node);
    if (!view) return;
    editor.current = view;
    const offsets = current.current.board.selection;
    // Attach to the shared editor. Save the document and selection together, never as competing updates.
    view.dispatch({
      effects: StateEffect.appendConfig.of([pointer.of([]), EditorView.updateListener.of(update => {
        if (!update.docChanged && !update.selectionSet) return;
        const { board, onChange } = current.current;
        const value = update.state.doc.toString();
        const { anchor, head } = update.state.selection.main;
        const changed = value !== (board.draft ?? board.code);
        if (!changed && (update.docChanged || !update.view.hasFocus ||
          (board.selection?.[0] === anchor && board.selection[1] === head))) return;
        if (changed) {
          active.current?.abort();
          active.current = null;
          setRunning(false);
          setError("");
        }
        onChange({ ...board, selection: [anchor, head], ...(changed && { draft: value, run: undefined, results:undefined }) });
      })]),
      ...(offsets && { selection: EditorSelection.single(...offsets), scrollIntoView: true }),
    });
    return () => {
      active.current?.abort();
      active.current = null;
      editor.current = null;
    };
  }, [pointer]);
  useEffect(() => {
    editor.current?.dispatch({ effects: pointer.reconfigure(markText(focus)) });
  }, [focus, pointer]);
  useEffect(() => {
    if (!present || !host.current) return;
    finishWriting.current = showWriting(host.current);
    return () => finishWriting.current?.();
  }, [present]);
  useEffect(() => {
    if (paused || board.draft !== undefined || board.step !== undefined) finishWriting.current?.();
  }, [paused, board.draft, board.step]);

  function stop() {
    active.current?.abort();
    active.current = null;
    setRunning(false);
  }
  async function run() {
    if (!runnable || !source.trim() || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setError("");
    setRunning(true);
    try {
      const result = await runLessonCode(runnable, source, controller.signal);
      const latest = current.current;
      if (active.current !== controller || (latest.board.draft ?? latest.board.code) !== source) return;
      const out = [result.stdout, result.stderr].filter(Boolean).join("\n").trimEnd();
      latest.onChange({ ...latest.board, run: { status: result.status,
        output: out.length > 2000 ? out.slice(0, 1950) + "\n… output truncated" : out } });
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Couldn’t load the runtime. Try again.");
    } finally {
      if (active.current === controller) stop();
    }
  }

  async function checkCases() {
    if (!runnable || !board.cases || active.current) return;
    const controller=new AbortController();
    active.current=controller;
    setRunning(true); setError("");
    try {
      const results=[];
      for (const test of board.cases) {
        const run=await runLessonCode(runnable,source,controller.signal,test.check);
        if (active.current!==controller) return;
        if (run.status==="timeout" || run.status==="output-limit") throw new Error("The test could not finish. Edit or retry.");
        const actual=(run.stderr || run.stdout).trim();
        results.push({passed:run.status==="ok" && actual===test.expected.trim(), actual:actual.slice(0,350)});
      }
      current.current.onChange({...current.current.board,results});
      onAction("Check the results of my lesson tests.");
    } catch(reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Tests unavailable. Try again.");
    } finally { if (active.current===controller) stop(); }
  }
  return <div className="lb-stack lb-typing" ref={host}>
    <CodeEditor toolbar={toolbar} onDictation={onDictation} label="Your code" value={source} language={board.language} starter={board.code}
      onChange={draft => {
        // Fall back to the editor API if its view has not attached yet.
        if (!editor.current) onChange({ ...board, draft, run:undefined, results:undefined, selection:undefined });
      }}
      onExecute={runnable ? run : undefined} />
    {!runnable && <p className="lb-caption">{compiler && capabilities.isPending ? "Checking compiler…" :
      board.cases ? "The local compiler is unavailable. Your code is saved. Restore the runtime to run the tests." : "Local execution is unavailable. Edit your " + board.language + " code for review."}</p>}
    <div className="lb-row lb-run-actions">
      {runnable && <button type="button" className="lb-control lb-play" disabled={!running && !source.trim()}
        onClick={running ? stop : run} title={running ? "Stop run" : "Run code (⌘/Ctrl + Enter)"}>
        {running ? <><Square size={14} aria-hidden />Stop</> : <><Play size={15} aria-hidden />Run</>}
      </button>}
      {courseAction || <CheckBoard disabled={!source.trim() || running || disabled || Boolean(board.cases && !runnable)} label={board.cases ? "Run lesson tests" : "Review my code"}
        onClick={board.cases ? checkCases : () => onAction(board.run ? "Check my code and explain the latest run." : "Review my code for this task.")} />}
    </div>
    <div role="status" className="lb-output">
      {running ? "Running…" : error ? <span className="lb-error">{error}</span> : board.run &&
        <><strong className={board.run.status === "ok" ? "" : "lb-error"}>{statusText[board.run.status]}</strong>
        <pre>{board.run.output || (board.run.status === "ok" ? "No printed output." : "Check the code and run it again.")}</pre></>}
    </div>
    {board.results && board.cases && <ul className="lb-test-results">{board.results.map((r,i)=><li key={i}>
      {board.cases?.[i].name} · {r.passed ? "Passed" : "Got "+(r.actual || "no output")+" (expected "+board.cases?.[i].expected+")"}</li>)}</ul>}
    {board.suggestion && board.suggestion !== source && <div className="lb-stack">
      <strong>Suggested changes</strong>
      <pre className="lb-diff">{diff(source, board.suggestion)}</pre>
      <div className="lb-row">
        <button type="button" className="lb-control" onClick={() => onChange({ ...board, suggestion: undefined })}>Keep mine</button>
        <button type="button" className="lb-control" onClick={() => {
          stop();
          onChange({ ...board, draft: board.suggestion, results:undefined, run: undefined, selection: [0,0], suggestion: undefined });
          editor.current?.focus();
        }}>Apply changes</button>
      </div>
    </div>}
    {children}
  </div>;
}
