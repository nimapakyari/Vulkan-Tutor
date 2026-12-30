import { X, MessageCircleQuestion, Bookmark, Ellipsis, Eraser, Highlighter, Sigma, Table2, Underline } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useEffectEvent, useState, type RefObject } from "react";
import type { SaveItemInput } from "../../../shared/contracts/study";
import { inferEnglishNotebookKind, type EnglishNotebookSave } from "../../../shared/contracts/englishNotebook";

import { json, post } from "../../app/apiClient";
import { languageForSelection } from "./speechLanguages";
import { NarrationButton } from "./Narration";
import { markOffsets, markStyles, useReadingMarks } from "./readingMarks";

type BookmarkPosition = { segments: ReturnType<typeof markOffsets>; language: string; resolved: boolean; blockId: string; text: string; left: number; top: number;
  structured?: { label: string; markdown: string }; };

function formula(node: Element) {
  const latex = node.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim();
  return latex ? "\\(" + latex + "\\)" : "";
}

function markdownTable(table: HTMLTableElement) {
  const header = table.tHead?.rows[0];
  if (!header?.cells.length) return "";
  const line = (row: HTMLTableRowElement) => "| " + Array.from(row.cells, cell => {
    const copy = cell.cloneNode(true) as HTMLTableCellElement;
    for (const element of copy.querySelectorAll("button, .katex")) element.replaceWith(formula(element));
    return (copy.textContent ?? "").trim().replace(/\s+/g, " ").replace(/\|/g, "\\|");
  }).join(" | ") + " |";
  return [line(header), "| " + Array.from(header.cells, () => "---").join(" | ") + " |",
    ...Array.from(table.tBodies).flatMap(body => Array.from(body.rows, line))].join("\n");
}

function selectedMarkdown(range: Range, article: HTMLElement) {
  const selection = range.cloneRange();
  for (const boundary of ["start", "end"] as const) {
    const node = boundary === "start" ? range.startContainer : range.endContainer;
    const element = node instanceof Element ? node : node.parentElement;
    const math = element?.closest(".katex");
    if (math && article.contains(math)) {
      if (boundary === "start") selection.setStartBefore(math);
      else selection.setEndAfter(math);
    }
  }
  const copy = selection.cloneContents();
  for (const math of copy.querySelectorAll(".katex")) {
    const tex = formula(math);
    math.replaceWith(tex || math.textContent || "");
  }
  for (const block of copy.querySelectorAll("p,li,pre,h2,h3,tr")) block.after("\n\n");
  return (copy.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
}

function readSelection(article: HTMLElement, studyLanguage?: string): BookmarkPosition | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!article.contains(range.startContainer) || !article.contains(range.endContainer)) return null;
  const origin = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
  const endpoint = range.endContainer instanceof Element ? range.endContainer : range.endContainer.parentElement;
  const section = origin?.closest<HTMLElement>("[data-lesson-section]");
  const text = selectedMarkdown(range, article).slice(0, 8000);
  const bounds = range.getBoundingClientRect();
  if (!section?.dataset.lessonSection || !text || !bounds.width || !bounds.height) return null;

  const pane = article.closest(".lesson-pane")?.getBoundingClientRect();
  const headerBottom = document.querySelector(".top-bar")?.getBoundingClientRect().bottom ?? 0;
  const topLimit = Math.max(pane?.top ?? 0, headerBottom, window.visualViewport?.offsetTop ?? 0);
  const bottomLimit = Math.min(pane?.bottom ?? innerHeight, (window.visualViewport?.offsetTop ?? 0) + (window.visualViewport?.height ?? innerHeight));
  if (bounds.bottom <= topLimit || bounds.top >= bottomLimit) return null;
  const left = Math.min(innerWidth - 76, Math.max(76, bounds.left + bounds.width / 2));
  const above = bounds.top - 58;
  const top = above >= topLimit ? above : Math.min(bottomLimit - 50, bounds.bottom + 8);
  const table = origin?.closest("table");
  const math = origin?.closest(".katex") ?? endpoint?.closest(".katex");
  const selectedFormula = math && range.intersectsNode(math) && formula(math);
  const structured = table && table.contains(endpoint ?? null) ? { label: "Save table", markdown: markdownTable(table) } :
    selectedFormula ? { label: "Save formula", markdown: selectedFormula } : undefined;
  const resolved = languageForSelection(range, studyLanguage);
  return { blockId: section.dataset.lessonSection, text, left, top, segments: markOffsets(article, range),
    resolved: Boolean(resolved), language: resolved || origin?.closest("[lang]")?.getAttribute("lang") || "en",
    structured: structured?.markdown && structured.markdown.length <= 8000 ? structured : undefined };
}

export function SelectionBookmark({ article, lessonId, studyLanguage, onSave, onQuickSave, onExplain, onEnglishSave }: {
  article: RefObject<HTMLElement | null>; lessonId: string; studyLanguage?: string; onSave?: (input: SaveItemInput) => void;
  onExplain?: (text:string)=>void;
  onQuickSave?: (input: SaveItemInput) => void;
  onEnglishSave?: (input: EnglishNotebookSave) => Promise<boolean>;
}) {
  const [position, setPosition] = useState<BookmarkPosition | null>(null);
  const [explain, setExplain] = useState<BookmarkPosition>();
  const marks = useReadingMarks(article, lessonId);
  function saveSelection(selected: BookmarkPosition, quickly = false, english = false) {
    const block = document.getElementById(lessonId + "-" + selected.blockId);
    block?.focus({ preventScroll: true });
    window.getSelection()?.removeAllRanges();
    setPosition(null);
    if (english && onEnglishSave) {
      void onEnglishSave({ lessonId, blockId: selected.blockId, text: selected.text, kind: inferEnglishNotebookKind(selected.text) });
      return;
    }
    const input: SaveItemInput = { lessonId, kind: "quote", category: "note", blockId: selected.blockId,
      heading: block?.querySelector("h2,h3")?.textContent ?? "", excerpt: selected.text };
    if (quickly && onQuickSave) onQuickSave(input);
    else onSave?.(input);
  }
  const save = useEffectEvent(saveSelection);

  useEffect(() => {
    let frame = 0;
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setPosition(article.current ? readSelection(article.current, studyLanguage) : null));
    };
    function shortcut(event: KeyboardEvent) {
      if (!onSave || event.code !== "KeyS" || !event.altKey || !event.shiftKey || !article.current) return;
      const selected = readSelection(article.current, studyLanguage);
      if (!selected) return;
      event.preventDefault();
      save(selected);
    }
    document.addEventListener("selectionchange", sync);
    document.addEventListener("scroll", sync, true);
    window.addEventListener("resize", sync);
    window.visualViewport?.addEventListener("resize", sync);
    document.addEventListener("keydown", shortcut);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("selectionchange", sync);
      document.removeEventListener("scroll", sync, true);
      window.removeEventListener("resize", sync);
      window.visualViewport?.removeEventListener("resize", sync);
      document.removeEventListener("keydown", shortcut);
    };
  }, [article, lessonId, studyLanguage, onSave]);

  if (explain && onExplain) return <SelectionMeaning selection={explain} lessonId={lessonId}
    dismiss={()=>setExplain(undefined)} onExplain={onExplain} onSave={()=>{saveSelection(explain,!!onQuickSave);setExplain(undefined);}}/>;
  if (!position) return marks.failed ? <small role="alert">Marks are available for this session only.</small> : null;
  const notebook = Boolean(onEnglishSave && !position.structured && position.text.length <= 280 &&
    !/\n\s*\n/.test(position.text) && /\p{L}/u.test(position.text));
  const inset = Math.min(innerWidth / 2, position.structured ? 209 : 190);
  function mark(style?: typeof markStyles[number]) {
    if (!position) return;
    marks.apply(position.segments, style);
    window.getSelection()?.removeAllRanges();
    setPosition(null);
  }

  return createPortal(<div className="selection-bookmark glass-surface" role="group" aria-label="Save selected text"
    data-english-notebook={notebook || undefined}
    lang="en" dir="ltr" style={{ left: Math.min(innerWidth - inset, Math.max(inset, position.left)), top: position.top }}
    onPointerDown={(event) => event.preventDefault()}>
    {onSave && marks.available && position.segments.length > 0 && <>
      {markStyles.map(style => {
        const label = style === "underline" ? "Underline" : "Highlight in " + style;
        return <button type="button" className="icon-button" key={style} aria-label={label} title={label}
          data-mark-style={style} onClick={() => mark(style)}>
          {style === "underline" ? <Underline size={17} /> : <Highlighter size={16} />}
        </button>;
      })}
      <button type="button" className="icon-button" title="Erase marks" aria-label="Erase marks"
        onClick={() => mark()}><Eraser size={17} /></button>
    </>}
    {onExplain && <button type="button" className="icon-button" aria-label="Explain selection" title="Explain selection"
      onClick={()=>{setExplain(position); window.getSelection()?.removeAllRanges();setPosition(null);}}><MessageCircleQuestion size={17}/></button>}
    <NarrationButton label="Read selection" className="icon-button"
      content={() => [{ text: position.text, language: position.language, resolved: position.resolved }]} />
    {onQuickSave && !notebook && <button type="button" className="icon-button" title="Quick save selection" aria-label="Quick save selection"
      onClick={() => saveSelection(position, true)}><Bookmark size={17} /></button>}
    {notebook && <button type="button" className="icon-button" aria-label="Save to notebook" title="Save to notebook"
      onClick={() => saveSelection(position, false, true)}><Bookmark size={17} aria-hidden="true" /></button>}
    {onSave && position.structured && <button type="button" className="icon-button" title={position.structured.label} aria-label={position.structured.label} onClick={() => {
      if (position.structured) saveSelection({ ...position, text: position.structured.markdown }, Boolean(onQuickSave));
    }}>{position.structured.label === "Save table" ? <Table2 size={17} /> : <Sigma size={17} />}</button>}
    {onSave && <button className="icon-button" type="button" aria-label="Save selection"
      aria-haspopup="dialog" aria-keyshortcuts="Alt+Shift+S" title="Save with options"
      onClick={() => saveSelection(position)}><Ellipsis size={19} /></button>}
  </div>, document.body);
}

function SelectionMeaning({selection,lessonId,dismiss,onExplain,onSave}:{
  selection:BookmarkPosition;lessonId:string;dismiss:()=>void;onExplain:(text:string)=>void;onSave:()=>void;
}) {
  const [answer,setAnswer] = useState("");
  const [failed,setFailed] = useState(false);
  useEffect(()=>{
    const cancel=new AbortController();
    const start=setTimeout(()=>{
      const question="In one short English sentence, explain this selection in context. Use plain text. "+JSON.stringify(selection.text.slice(0,1550));
      void json<{turn:{answer:string}}>("/api/lesson-question",post({lessonId,question},cancel.signal))
        .then(result=>setAnswer(result.turn.answer)).catch(()=>{if (!cancel.signal.aborted) setFailed(true);});
    },0);
    const escape=(e:KeyboardEvent)=>{ if(e.key==="Escape") dismiss(); };
    const outside=(e:Event)=>{ if(e.target instanceof Element && !e.target.closest(".selection-meaning")) dismiss(); };
    document.addEventListener("keydown",escape);
    document.addEventListener("pointerdown",outside);
    return ()=>{
      cancel.abort();
      clearTimeout(start);
      document.removeEventListener("keydown",escape);
      document.removeEventListener("pointerdown",outside);
    };
  },[lessonId,selection]);
  return createPortal(<aside className="selection-meaning" aria-label="Meaning in context" lang="en" dir="ltr"
    style={{left:Math.max(12,Math.min(selection.left-170,innerWidth-352)),top:Math.max(8,Math.min(selection.top,innerHeight-235))}}>
    <strong>{selection.text}</strong>
    <p role="status">{answer || (failed ? "Couldn’t explain this selection." : "Reading the surrounding text…")}</p>
    <div>
      <button type="button" onClick={()=>{dismiss();onExplain(selection.text);}}>Discuss live</button>
      <NarrationButton label="Read selection" className="icon-button" content={()=>[{text:selection.text,language:selection.language,resolved:selection.resolved}]}/>
      <button className="icon-button" type="button" aria-label="Save selection" onClick={onSave}><Bookmark size={17}/></button>
      <button className="icon-button" type="button" aria-label="Close explanation" onClick={dismiss}><X size={17}/></button>
    </div>
  </aside>,document.body);
}
