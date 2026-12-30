import { DictatedField } from "../study/DictatedField";
import { lazy, Suspense, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Highlighter, X } from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import type { LiveBoardData } from "../../../shared/contracts/liveBoard";
import { InteractionCard, InteractionHeader } from "../practice/InteractionCard";
import { DataBoard, DiagramBoard, SequenceBoard } from "./LiveObjects";
import { PhysicsBoard, SceneBoard } from "./LiveSimulation";
import "./liveBoard.css";

const CodeBoard = lazy(() => import("./LiveCodeBoard"));
type Props = {
  board: LiveBoardData;
  onChange: (next: LiveBoardData) => void;
  onAction: (message: string) => void;
  disabled?: boolean;
  paused?: boolean;
  fresh?: boolean;
  onDictation?: (active: boolean) => void;
};

export type BoardProps<T extends LiveBoardData["kind"]> = {
  board: Extract<LiveBoardData, {kind: T}>;
  onChange: Props["onChange"];
  focus?: string;
};

function TextWithMarks({ text, focus, evidence }: {
  text: string; focus?: string; evidence?: [number, number];
}) {
  const start = focus ? text.indexOf(focus) : -1;
  const end = start + (focus?.length ?? 0);
  const cuts = [...new Set([0, text.length, ...evidence ?? [], ...(start < 0 ? [] : [start, end])])].sort((a,b) => a - b);
  return cuts.slice(1).map((right, i) => {
    const left = cuts[i];
    const value = text.slice(left, right);
    const marked = evidence && left >= evidence[0] && right <= evidence[1];
    const pointed = start >= 0 && left >= start && right <= end;
    return marked || pointed
      ? <mark key={left} className={pointed ? "lb-focus" : undefined} data-evidence={marked}>{value}</mark>
      : value;
  });
}

function Passage({ board, onChange, focus }: BoardProps<"reading">) {
  const article = useRef<HTMLParagraphElement>(null);
  const [picked, setPicked] = useState<[number,number]>();
  const sentences = Array.from(board.text.matchAll(/[^.!?\n]+[.!?]*/g)).filter(([text]) => text.trim());
  function capture() {
    const node = article.current;
    const selection = window.getSelection();
    if (!node || !selection?.rangeCount || selection.isCollapsed) return setPicked(undefined);
    const range = selection.getRangeAt(0);
    if (!node.contains(range.commonAncestorContainer)) return setPicked(undefined);
    const before = range.cloneRange();
    before.selectNodeContents(node);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    const value = range.toString();
    setPicked(value.trim() ? [start + value.length - value.trimStart().length, start + value.trimEnd().length] : undefined);
  }
  function mark(evidence?: [number, number]) {
    onChange({ ...board, evidence });
    setPicked(undefined);
    window.getSelection()?.removeAllRanges();
  }
  return <div className="lb-stack">
    <p className="lb-passage" ref={article} onPointerUp={capture} onKeyUp={capture}>
      <TextWithMarks text={board.text} focus={focus} evidence={board.evidence} />
    </p>
    <div className="lb-row lb-evidence">
      {picked ? <button type="button" className="lb-control" onClick={() => mark(picked)}>
        <Highlighter size={16} aria-hidden />Use selection</button>
        : <label className="lb-choice">
          <Highlighter size={15} aria-hidden />{board.evidence ? "Change evidence" : "Select evidence"}
          <select aria-label="Select a sentence as evidence" value="" onChange={event => {
          const sentence = sentences[Number(event.target.value)];
          if (sentence) mark([sentence.index + sentence[0].length - sentence[0].trimStart().length, sentence.index + sentence[0].trimEnd().length]);
        }}>
          <option value="" disabled>{board.evidence ? "Change evidence" : "Select evidence"}</option>
          {sentences.map(([phrase], i) => <option key={i} value={i}>{i+1}. {phrase.trim().slice(0,62)}</option>)}
        </select></label>}
      {board.evidence && <button className="lb-control" type="button" aria-label="Clear mark" title="Clear mark"
        onClick={() => mark()}><X size={15} aria-hidden /></button>}
    </div>
  </div>;
}

function Response({ board, onChange, onAction, disabled, focus, onDictation }: Props & {focus?: string}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const draft = board.draft ?? "";
  const reading = board.kind === "reading";
  const evidence = reading && board.evidence ? board.text.slice(...board.evidence) : "";
  const writing = board.kind === "writing";
  const wordCount = writing ? draft.match(/\S+/g)?.length ?? 0 : 0;
  const focused = focus && draft.includes(focus) ? focus : undefined;
  useLayoutEffect(() => {
    const field = input.current;
    if (!field || !board.selection || field === document.activeElement) return;
    const [anchor, head] = board.selection;
    field.setSelectionRange(Math.min(anchor, head), Math.max(anchor, head), head < anchor ? "backward" : "forward");
  }, [board.selection]);
  function edit(field: HTMLTextAreaElement) {
    const { selectionStart, selectionEnd, selectionDirection, value } = field;
    const selection: [number,number] = selectionDirection === "backward" ? [selectionEnd, selectionStart] : [selectionStart, selectionEnd];
    if (draft !== value || board.selection?.[0] !== selection[0] || board.selection?.[1] !== selection[1]) {
      onChange({ ...board, draft: value, selection });
    }
  }
  const submit = draft.trim() || evidence;
  function send() {
    if (submit && !disabled) onAction([draft.trim(), evidence && "My evidence: “" + evidence.slice(0, 900) + "”"].filter(Boolean).join("\n").slice(0, 12000));
  }
  return <div className="lb-response" data-writing={writing}>
    {focused && <p className="lb-caption">Look at <mark className="lb-focus">{focused}</mark></p>}
    <DictatedField label="Dictate answer" disabled={disabled} onBusyChange={onDictation}>
      <TextareaAutosize className="lb-writing" ref={input} value={draft} aria-label="Your answer" maxLength={10000}
      placeholder={reading ? "Explain your choice…" : "Write your answer…"} minRows={writing ? 3 : 1} maxRows={15}
      aria-keyshortcuts="Control+Enter Meta+Enter"
      onSelect={event => edit(event.currentTarget)} onChange={event => edit(event.currentTarget)}
      onKeyDown={event => {
        if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          send();
        }
      }} />
    </DictatedField>
    <div className="lb-row">
      {wordCount > 0 && <span className="lb-caption">{wordCount} {wordCount === 1 ? "word" : "words"}</span>}
      <CheckBoard disabled={!submit || disabled} onClick={send} />
    </div>
  </div>;
}

export function CheckBoard({ disabled, onClick, label = "Check answer" }: {
  disabled?: boolean; onClick: () => void; label?: string;
}) {
  return <button type="button" className="primary-button lb-submit" disabled={disabled} onClick={onClick}>
    {label}
  </button>;
}

function selectionSummary(board: LiveBoardData) {
  if (board.kind === "sequence" && board.allowNone && board.selected?.length === 0) return "No items.";
  if (board.kind === "sequence") return board.selected?.map(i => String(board.items[i])).join(" → ") || "";
  if (board.kind === "diagram") return board.edges.map(([a,b]) => board.nodes[a] + " → " + board.nodes[b]).join(", ");
  return "";
}

function formatValue(value: string | number | boolean | null, board: LiveBoardData) {
  if (board.kind === "code" && /^(python|py)$/i.test(board.language)) {
    if (value === null) return "None";
    if (typeof value === "boolean") return value ? "True" : "False";
  }
  return JSON.stringify(value);
}

function sameCopy(a: string, b: string) {
  const clean = (s: string) => s.trim().replace(/\s+/g," ").replace(/[.!?]+$/, "");
  return clean(a) === clean(b);
}

export function LiveBoard({ board, onChange, onAction, disabled, paused, fresh, onDictation }: Props) {
  const titleId = useId();
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const step = board.step ?? 0;
  const cue = board.steps?.[step];
  const focus = board.focus || cue?.focus;
  const objectProps = { onChange, focus };
  const summary = selectionSummary(board);
  const writingCopy = board.kind === "writing" ? board.text : undefined;
  const titleOnly = sameCopy(board.prompt, board.title);
  const note = cue && ![board.title, board.prompt, writingCopy].some(copy => copy && sameCopy(copy, cue.note)) && cue.note;
  const stepCount = board.steps?.length ?? 0;
  const changeStep = (i: number) => {
    if (i >= 0 && i < stepCount) onChange({ ...board, step: i, focus: board.steps?.[i].focus });
  };
  const walkthrough = cue && (stepCount > 1 || note || cue.variables) && <div className="lb-stack">
    {(stepCount > 1 || note) && <div className="lb-row lb-cue">
      {stepCount > 1 && <div className="lb-row lb-steps" role="group" aria-label="Walkthrough" onKeyDown={event => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          event.stopPropagation();
          changeStep(step + (event.key === "ArrowLeft" ? -1 : 1));
        }
      }}>
        <button type="button" className="lb-control" aria-disabled={!step} title="Previous step" aria-label="Previous step"
          onClick={() => changeStep(step-1)}><ChevronLeft size={17} /></button>
        <span className="lb-caption" aria-live="polite">{step+1} / {stepCount}</span>
        <button type="button" className="lb-control" aria-disabled={step === stepCount-1}
          title="Next step" aria-label="Next step" onClick={() => changeStep(step+1)}><ChevronRight size={17} /></button>
      </div>}
      {note && <p className="lb-caption" role="status">{note}</p>}
    </div>}
    {cue.variables && <div className="lb-row">
      <span className="lb-caption">{board.kind === "code" && board.draft !== undefined && board.draft !== board.code
        ? "Starter trace" : "Guided trace"}</span>
      <dl className="lb-trace lb-row" key={step}>{cue.variables.map(([key,value]) =>
        <div key={key}><dt>{key}</dt><dd>{formatValue(value,board)}</dd></div>)}</dl>
    </div>}
  </div>;
  return <InteractionCard className="live-board" aria-labelledby={titleId} lang="en" dir="ltr"
    data-paused={paused} data-kind={board.kind}>
    <div className="lb-heading" data-title-only={titleOnly}>
      <InteractionHeader title={board.title} titleId={titleId} heading="h3"
        action={board.kind === "code" && <div ref={setToolbar} />} />
      {!titleOnly && <p className="lb-prompt"><TextWithMarks text={board.prompt} focus={focus} /></p>}
    </div>
    {board.kind === "code" && <Suspense fallback={<p role="status">Opening editor…</p>}>
      <CodeBoard {...objectProps} onDictation={onDictation} board={board} onAction={onAction} disabled={disabled} toolbar={toolbar}
        paused={paused} fresh={fresh}>{walkthrough}</CodeBoard>
    </Suspense>}
    {board.kind === "reading" && <Passage {...objectProps} board={board} />}
    {writingCopy && !sameCopy(writingCopy, board.prompt) && !sameCopy(writingCopy, board.title) &&
      <p className="lb-passage"><TextWithMarks text={writingCopy} focus={focus} /></p>}
    {board.kind === "data" && <DataBoard {...objectProps} board={board} />}
    {board.kind === "sequence" && <SequenceBoard {...objectProps} board={board} />}
    {board.kind === "diagram" && <DiagramBoard {...objectProps} board={board} />}
    {board.kind === "physics" && <PhysicsBoard {...objectProps} board={board} paused={paused || disabled} />}
    {board.kind === "scene" && <SceneBoard {...objectProps} board={board} />}
    {board.kind !== "code" && walkthrough}
    {board.kind === "sequence" || board.kind === "diagram"
      ? <CheckBoard disabled={disabled || !summary} onClick={() => onAction(summary)} />
      : board.kind !== "code" && <Response {...objectProps} onDictation={onDictation} board={board} onAction={onAction} disabled={disabled} />}
  </InteractionCard>;
}
