import { ActivityLoading } from "../practice/ActivityLoading";
import { LessonMarkdown } from "../study/Markdown";
import { DictatedField } from "../study/DictatedField";
import { lazy, Suspense, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Highlighter, PencilLine, X } from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import type { CourseOptions } from "../../../shared/contracts/course";
import type { LiveBoardData } from "../../../shared/contracts/liveBoard";
import { InteractionCard } from "../practice/InteractionCard";
import { boardAttempt, boardCopy, directAction } from "./liveBoardWork";
import { DataBoard, DiagramBoard, SequenceBoard } from "./LiveObjects";
import { PhysicsBoard, SceneBoard } from "./LiveSimulation";
import "./liveBoard.css";

const CodeBoard = lazy(() => import("./LiveCodeBoard"));
const LiveActivityBoard = lazy(() => import("./LiveActivityBoard"));
type Props = {
  publishedActivity?: import("../../types").Activity;
  sessionId?: string;
  boardId?: string;
  model?: CourseOptions;
  board: LiveBoardData;
  onChange: (next: LiveBoardData) => void;
  onAction: (message: string) => void;
  courseAction?: ReactNode;
  guided?:boolean;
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
  const sentences = useMemo(() => {
    const parts = Intl.Segmenter ? Array.from(new Intl.Segmenter("en", {granularity:"sentence"}).segment(board.text)) :
      Array.from(board.text.matchAll(/[^.!?\n]+[.!?]*/g), match => ({segment:match[0],index:match.index}));
    return parts.filter(({segment}) => segment.trim());
  }, [board.text]);
  function capture() {
    const node = article.current;
    const selection = window.getSelection();
    if (!node || !selection?.rangeCount || selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    if (!node.contains(range.commonAncestorContainer)) return;
    const before = range.cloneRange();
    before.selectNodeContents(node);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length;
    const value = range.toString();
    if (value.trim()) onChange({ ...board, evidence:[start + value.length - value.trimStart().length, start + value.trimEnd().length] });
  }
  function mark(evidence?: [number, number]) {
    onChange({ ...board, evidence });
    window.getSelection()?.removeAllRanges();
  }
  return <div className="lb-stack">
    <p className="lb-passage" ref={article} onPointerUp={capture} onKeyUp={capture}>
      <TextWithMarks text={board.text} focus={focus} evidence={board.evidence} />
    </p>
    <div className="lb-row lb-evidence">
      <label className="lb-choice">
          <Highlighter size={15} aria-hidden />{board.evidence ? "Change selection" : "Select by sentence"}<ChevronDown size={14} aria-hidden />
          <select aria-label="Select a sentence as evidence" value="" onChange={event => {
            const sentence = sentences[Number(event.target.value)];
            if (sentence) mark([sentence.index + sentence.segment.length - sentence.segment.trimStart().length, sentence.index + sentence.segment.trimEnd().length]);
        }}>
          <option value="" disabled>Choose a sentence</option>
          {sentences.map(({segment}, i) => <option key={i} value={i}>{i+1}. {segment.trim().slice(0,80)}</option>)}
        </select></label>
      {board.evidence && <button className="lb-control" type="button" aria-label="Clear mark" title="Clear mark"
        onClick={() => mark()}><X size={15} aria-hidden /></button>}
    </div>
  </div>;
}

function Response({ board, onChange, onAction, disabled, focus, onDictation, editedTable }: Props & {focus?: string; editedTable: boolean}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const draft = board.draft ?? "";
  const [expanded, setExpanded] = useState(Boolean(draft));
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
  const { message } = boardAttempt(board, editedTable);
  const optional = Boolean(directAction(board));
  const placeholder = optional ? "Add a note (optional)…" :
    board.kind === "reading" && board.evidence ? "Explain your choice…" :
    board.kind === "reading" ? "Write your answer…" :
    board.kind === "data" ? "What do the values show?" :
    board.kind === "physics" || board.kind === "scene" ? "What did you notice?" : "Write your answer…";
  function send() {
    if (message && !disabled) onAction(message);
  }
  if (optional && !expanded && !draft) return <div className="lb-row">
    <button type="button" className="lb-control lb-note" onClick={() => {
      setExpanded(true);
      requestAnimationFrame(() => input.current?.focus());
    }}><PencilLine size={14} aria-hidden />Add explanation</button>
  </div>;
  return <div className="lb-response" data-writing={writing}>
    {focused && <p className="lb-caption">Look at <mark className="lb-focus">{focused}</mark></p>}
    <DictatedField label="Dictate answer" disabled={disabled} onBusyChange={onDictation}>
      <TextareaAutosize className="lb-writing" ref={input} value={draft} aria-label="Your answer" maxLength={10000}
      placeholder={placeholder} minRows={writing ? 3 : 1} maxRows={15}
      aria-keyshortcuts="Control+Enter Meta+Enter"
      onSelect={event => edit(event.currentTarget)} onChange={event => edit(event.currentTarget)}
      onKeyDown={event => {
        if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          send();
        }
      }} />
    </DictatedField>
    {wordCount > 0 && <span className="lb-caption">{wordCount} {wordCount === 1 ? "word" : "words"}</span>}
  </div>;
}

export function CheckBoard({ disabled, onClick, label = "Check answer" }: {
  disabled?: boolean; onClick: () => void; label?: string;
}) {
  return <button type="button" className="primary-button lb-submit" disabled={disabled} onClick={onClick}>
    {label}
  </button>;
}

function formatValue(value: string | number | boolean | null, board: LiveBoardData) {
  if (board.kind === "code" && /^(python|py)$/i.test(board.language)) {
    if (value === null) return "None";
    if (typeof value === "boolean") return value ? "True" : "False";
  }
  return JSON.stringify(value);
}

export function LiveBoard(props: Props) {
  if (props.board.kind === "activity" || props.board.kind === "published") return <Suspense fallback={<ActivityLoading label="Opening activity…"/>}>
    <LiveActivityBoard {...props} key={props.boardId ?? props.sessionId} board={props.board} />
  </Suspense>;
  return <NativeBoard {...props} />;
}

function NativeBoard({ board, onChange, onAction, disabled, paused, fresh, onDictation, guided, courseAction }: Props) {
  const titleId = useId();
  const [following, setFollowing] = useState(() => board.step !== undefined);
  const editedTable = board.kind === "data" && !!board.original && board.rows.some(([,value],i) => value !== board.original?.[i]);
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const step = board.step ?? 0;
  const cue = board.steps?.[step];
  const focus = board.focus || (following ? cue?.focus : undefined);
  const objectProps = { onChange, focus };
  const { title, prompt, reference, steps } = boardCopy(board);
  const summary = board.kind === "code" ? null : boardAttempt(board, editedTable);
  const note = steps?.[step];
  const stepCount = board.steps?.length ?? 0;
  const changeStep = (i: number) => {
    if (i >= 0 && i < stepCount) onChange({ ...board, step: i, focus: board.steps?.[i].focus });
  };
  const walkthrough = cue && (stepCount > 1 || note || cue.variables) && <details className="lb-guide" open={following}
    onToggle={event => setFollowing(event.currentTarget.open)}>
    <summary className="lb-caption">{cue.variables ? "Trace the example" : stepCount > 1 ? "Show steps" : "Show tip"}</summary>
    <div className="lb-stack">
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
    </div>
  </details>;
  return <InteractionCard className="live-board" aria-labelledby={titleId} lang="en" dir="ltr"
    data-paused={paused} data-kind={board.kind}>
    <header className="lb-heading">
      {title && <span className="lb-context">{title}</span>}
      <h3 className="lb-prompt" id={titleId}><TextWithMarks text={prompt} focus={focus} /></h3>
      {summary ? !guided && <CheckBoard label={summary.label} disabled={disabled || !summary.message} onClick={() => onAction(summary.message)} /> :
        <div className="lb-tools" ref={setToolbar} />}
    </header>
    {board.kind === "code" && <Suspense fallback={<ActivityLoading label="Opening editor…"/>}>
      <CodeBoard {...objectProps} onDictation={onDictation} board={board} onAction={onAction} disabled={disabled} toolbar={toolbar}
        courseAction={courseAction} paused={paused} fresh={fresh}>{walkthrough}</CodeBoard>
    </Suspense>}
    {board.kind === "reading" && <Passage {...objectProps} board={board} />}
    {reference && <p className="lb-passage lb-reference"><TextWithMarks text={reference} focus={focus} /></p>}
    {board.kind === "data" && <DataBoard {...objectProps} board={board} />}
    {board.kind === "sequence" && board.reference && <LessonMarkdown body={board.reference} direction="ltr"/>}
    {board.kind === "sequence" && <SequenceBoard {...objectProps} board={board} />}
    {board.kind === "diagram" && <DiagramBoard {...objectProps} board={board} />}
    {board.kind === "physics" && <PhysicsBoard {...objectProps} board={board} paused={paused || disabled} />}
    {board.kind === "scene" && <SceneBoard {...objectProps} board={board} />}
    {board.kind !== "code" && walkthrough}
    {board.kind !== "sequence" && board.kind !== "diagram" && board.kind !== "code" &&
      <Response {...objectProps} editedTable={editedTable} onDictation={onDictation} board={board} onAction={onAction} disabled={disabled} />}
    {guided && summary && (courseAction || <CheckBoard label={summary.label} disabled={disabled || !summary.message} onClick={()=>onAction(summary.message)}/>)}
  </InteractionCard>;
}
