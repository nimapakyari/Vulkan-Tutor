import { createPortal } from "react-dom";
import { markStyles, readLessonMarks } from "../study/readingMarks";
import "./notebookHeader.css";
import { DictationButton } from "../study/Dictation";
import { DictatedField } from "../study/DictatedField";
import { lazy, Suspense, useId, useMemo, useLayoutEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, Bookmark, FileText, MessageCircle, Pencil, Search, Trash2, X, Zap } from "lucide-react";
import { json, post } from "../../app/apiClient";
import { BidiText } from "../study/BidiText";
import type { Activity, LessonSummary } from "../../types";
import { readingDirection } from "../study/bidi";
import type { SaveItemInput, SavedItem } from "../../../shared/contracts/study";
import type { EnglishNotebookSource } from "../../../shared/contracts/englishNotebook";
import { EnglishNotebook } from "./EnglishNotebook";

const Sandbox = lazy(() => import("../practice/Sandbox").then((module) => ({ default: module.Sandbox })));
const SavedMarkdown = lazy(() => import("../study/Markdown").then(({ LessonMarkdown }) => ({ default: LessonMarkdown })));
const path = (courseId: string) => "/api/course/" + encodeURIComponent(courseId) + "/saved";
export const savedItemsKey = (courseId: string) => ["saved", courseId];
export const readSavedItems = (courseId: string, signal: AbortSignal) => json<{ items: SavedItem[]; englishNotebook?: boolean }>(path(courseId), { signal });
export const saveCourseItem = (courseId: string, input: SaveItemInput) => json<{ item: SavedItem }>(path(courseId), post(input));
const categories = ["note", "practice"] as const;
const icons = { note: FileText, practice: Zap };
const labels = {
    categories: { note: "Key notes", practice: "Practice" },
    note: "Note", optional: "Optional", addNote: "Add a note", save: "Save", saving: "Saving…",
    all: "All", search: "Search saved items", clear: "Clear search", loading: "Loading saved items…",
    empty: "Select a useful line in your lesson to keep it here.", noMatch: "No saved items match.", back: "Back to saved",
    opening: "Opening saved practice…", go: "Go to lesson", open: "Open practice", edit: "Edit saved item", remove: "Remove saved item",
    cancel: "Cancel", changes: "Save changes",
  };
type Language = "en";
type Category = typeof categories[number];
type Fields = { note: string };

function SaveFields({ note, onSave, onCancel, pending, error }: {
  note?: string; onSave: (fields: Fields) => void; pending: boolean; error?: Error | null;
  onCancel?: () => void;
}) {
  const editing = Boolean(onCancel);
  const [noteOpen, setNoteOpen] = useState(Boolean(note) || editing);
  const noteField = useRef<HTMLTextAreaElement>(null);
  const focusNote = useRef(editing);
  useLayoutEffect(() => {
    if (noteOpen && focusNote.current) {
      noteField.current?.focus({ preventScroll: true });
      focusNote.current = false;
    }
  }, [noteOpen]);
  return <form className="study-form notebook-save-form" onKeyDown={event => {
    if (event.key === "Escape" && onCancel && !pending && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }
  }} onSubmit={(event) => {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    onSave({ note: String(fields.get("note") ?? "").trim() });
  }}>
    {noteOpen && <DictatedField label="Dictate saved note">
      <label className="notebook-note-input"><span>{labels.note} <small className="field-optional">{labels.optional}</small></span>
        <textarea ref={noteField} name="note" dir="auto" maxLength={4000} defaultValue={note} rows={2} /></label>
    </DictatedField>}
    {error && <p className="error-text" role="alert">{error.message}</p>}
    <div className="dialog-actions notebook-save-actions">
      {!noteOpen && <button type="button" className="subtle-button" onClick={() => {
        focusNote.current = true;
        setNoteOpen(true);
      }}><Pencil size={15} aria-hidden="true" />{labels.addNote}</button>}
      {onCancel && <button type="button" className="subtle-button" disabled={pending} onClick={onCancel}>{labels.cancel}</button>}
      <button type="submit" className="primary-button" disabled={pending}>{pending ? labels.saving : editing ? labels.changes : labels.save}</button>
    </div>
  </form>;
}

export function SaveForm({ courseId, input, onSaved, lang = "en" }: {
  courseId: string; input: SaveItemInput; onSaved: () => void; lang?: Language;
}) {
  const query = useQueryClient();
  const save = useMutation({
    mutationFn: (fields: Fields) => saveCourseItem(courseId, { ...input, ...fields, category: input.kind === "practice" ? "practice" : "note" }),
    onSuccess: () => { void query.invalidateQueries({ queryKey: savedItemsKey(courseId) }); onSaved(); },
  });
  return <div lang={lang} dir="ltr">
    <div className="notebook-save-preview">
      <span className="notebook-preview-icon" aria-hidden="true"><Bookmark size={19} /></span>
      <SavedExcerpt text={input.excerpt || input.heading || ""} />
    </div>
    <SaveFields onSave={(fields) => save.mutate(fields)} pending={save.isPending} error={save.error} />
  </div>;
}

function SavedExcerpt({ text }: { text: string }) {
  const formatted = /\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]|\$\$|\n\s*\|\s*:?-{3,}/.test(text);
  const plain = <p dir="auto"><BidiText text={text} /></p>;
  return <div className="notebook-excerpt lesson-copy">{formatted ? <Suspense fallback={plain}>
    <SavedMarkdown body={text} direction={readingDirection(text)} />
  </Suspense> : plain}</div>;
}

function groupItems<Key, T>(items: T[], keyFor: (item: T) => Key) {
  const groups = new Map<Key, T[]>();
  for (const item of items) {
    const key = keyFor(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

export function SavedPanel({ searchSlot, courseId, lessons, onOpenLesson, onOpenEnglishSource, onAsk, language, lang = "en" }: {
  searchSlot: HTMLDivElement | null;
  courseId: string; lessons: LessonSummary[]; onOpenLesson: (item: Pick<SavedItem, "courseId" | "lessonId" | "blockId">, excerpt:string) => void;
  onOpenEnglishSource?: (source: EnglishNotebookSource, excerpt:string) => void;
  language?: string;
  onAsk: (item: SavedItem) => void; lang?: Language;
}) {
  const query = useQueryClient();
  const rowPrefix = useId();
  const search = useRef<HTMLInputElement>(null);
  const archiveBack = useRef<HTMLButtonElement>(null);
  const restore = useRef<string | null>(null);
  const [filter, setFilter] = useState<Category | "all" | "notebook">(language ? "notebook" : "all");
  const [term, setTerm] = useState("");
  const [searching,setSearching] = useState(false);
  const [color,setColor] = useState<typeof markStyles[number]>();
  const marks = useMemo(() => lessons.flatMap(lesson => readLessonMarks(lesson.id).map(mark => ({
    ...mark, kind:"highlight" as const, lessonId:lesson.id, lessonTitle:lesson.title, courseId, blockId:mark.section,
    id:JSON.stringify([lesson.id,mark.section,mark.style,mark.start,mark.end])
  }))), [courseId, lessons]);
  const [editing, setEditing] = useState<string>();
  const [archivedId, setArchivedId] = useState<string>();
  const entries = useQuery({
    queryKey: savedItemsKey(courseId), queryFn: ({ signal }) => readSavedItems(courseId, signal),
  });
  const archive = useQuery({
    queryKey: ["saved-activity", courseId, archivedId],
    queryFn: ({ signal }) => json<{item: SavedItem; activity: Activity | null}>(path(courseId) + "/" + archivedId, { signal }),
    enabled: Boolean(archivedId),
  });
  const change = useMutation({
    mutationFn: ({ id, fields }: { id: string; fields?: Fields }) => json(path(courseId) + "/" + id,
      fields ? { ...post(fields), method: "PATCH" } : { method: "DELETE" }),
    onSuccess: (_, { id, fields }) => {
      if (fields) {
        restore.current = rowPrefix + id + "-edit";
        setEditing(undefined);
      } else search.current?.focus({ preventScroll: true });
      void query.invalidateQueries({ queryKey: savedItemsKey(courseId) });
    },
  });
  useLayoutEffect(() => {
    if (archivedId) archiveBack.current?.focus({ preventScroll: true });
    else if (!editing && restore.current) {
      const target = document.getElementById(restore.current) ?? search.current;
      target?.focus({ preventScroll: true });
      restore.current = null;
    }
  }, [archivedId, editing]);
  const normalized = term.trim().normalize("NFKC").toLocaleLowerCase();
  const ordered = lessons.toReversed();
  const lessonById = new Map(ordered.map((lesson, index) => [lesson.id, { ...lesson, number: index + 1 }]));
  const showChapters = new Set(lessons.flatMap(({ chapter }) => chapter ? [chapter.id] : [])).size > 1;
  const marked = marks.filter(mark => (filter === "all" || (filter === "note" && (!color || color === mark.style))) &&
    (!normalized || [mark.quote,mark.lessonTitle,lessonById.get(mark.lessonId)?.chapter?.title ?? ""].some(text =>
      text.normalize("NFKC").toLocaleLowerCase().includes(normalized))));
  const visible = [...marked, ...(filter === "note" && color ? [] : entries.data?.items.filter((item) => (filter === "all" || (item.kind === "practice" ? "practice" : "note") === filter) &&
    (!normalized || [item.heading, item.excerpt, item.note, item.lessonTitle, lessonById.get(item.lessonId)?.chapter?.title ?? ""].some((part) =>
      part.normalize("NFKC").toLocaleLowerCase().includes(normalized)))) ?? [])];
  const grouped = groupItems(visible.toSorted((a, b) => (lessonById.get(a.lessonId)?.number ?? Number.MAX_SAFE_INTEGER) -
    (lessonById.get(b.lessonId)?.number ?? Number.MAX_SAFE_INTEGER)), item => showChapters ? lessonById.get(item.lessonId)?.chapter?.id : undefined);
  if (archivedId) return <div className="study-list">
    <button ref={archiveBack} type="button" className="subtle-button notebook-back" onClick={() => {
      restore.current = rowPrefix + archivedId + "-open";
      setArchivedId(undefined);
    }}><ArrowLeft size={16} aria-hidden="true" />{labels.back}</button>
    {archive.isPending && <p role="status">{labels.opening}</p>}
    {archive.error && <p role="alert" className="error-text">{archive.error.message}</p>}
    {archive.data?.activity && <Suspense fallback={<p role="status">{labels.opening}</p>}>
      <Sandbox activity={archive.data.activity} activityId={"archive/" + archivedId}
        onAnswer={() => {}} onSpeak={() => {}}
        onCoach={async () => { throw new Error("Open the lesson to ask your tutor for feedback."); }}
        onRepair={() => {}} />
    </Suspense>}
  </div>;
  return <div className="notebook" data-language-notebook={language || undefined} lang={lang} dir="ltr">
    <div className="notebook-tools">
      {searchSlot && createPortal(searching ?
        <div className="library-search notebook-search" role="search">
          <input ref={search} type="search" dir="auto" autoFocus aria-label={labels.search}
            placeholder="Search…" value={term} onChange={event => setTerm(event.target.value)} onKeyDown={event => {
              if (event.key === "Escape" && !event.nativeEvent.isComposing) {
                event.preventDefault(); event.stopPropagation(); setTerm(""); setSearching(false);
              }
            }} />
          <DictationButton target={search} label="Dictate search" />
          <button type="button" className="icon-button" aria-label={labels.clear} onClick={() => {
            if (term) { setTerm(""); search.current?.focus(); } else setSearching(false);
          }}><X size={15} /></button>
        </div> : <button className="icon-button" type="button" title={labels.search} aria-label={labels.search}
          onClick={()=>setSearching(true)}><Search size={17}/></button>, searchSlot)}
      <div className="notebook-filter" role="group" aria-label="Saved items filter">
        {language ? <button type="button" aria-pressed={filter === "notebook"} onClick={() => setFilter("notebook")}>Vocabulary</button> :
          <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>{labels.all}</button>}
        {categories.map((category) => <button key={category} type="button" aria-pressed={filter === category}
          onClick={() => setFilter(category)}>{labels.categories[category]}</button>)}
        {filter === "note" && marks.length>0 && <div className="notebook-colors" role="group" aria-label="Filter highlights">
          {markStyles.filter(style=>marks.some(mark=>mark.style===style)).map(style=>
            <button type="button" key={style} aria-label={"Filter by "+style} title={style}
              data-mark-style={style} aria-pressed={style===color} onClick={()=>setColor(style===color ? undefined : style)} />)}
        </div>}
      </div>
    </div>
    {entries.isPending && filter !== "notebook" && <p role="status">{labels.loading}</p>}
    {entries.error && filter !== "notebook" && <p className="error-text" role="alert">{entries.error.message}</p>}
    {change.error && !editing && <p className="error-text" role="alert">{change.error.message}</p>}
    {language && filter === "notebook" && <EnglishNotebook key={normalized} courseId={courseId} language={language} term={normalized}
      onOpen={onOpenEnglishSource} restoreFocus={() => search.current?.focus({ preventScroll: true })} />}
    {entries.data && !visible.length && filter !== "notebook" && <p className="notebook-empty" role="status"><Bookmark size={21} aria-hidden="true" />{entries.data.items.length ? labels.noMatch : labels.empty}</p>}
    {filter !== "notebook" && [...grouped].map(([chapterId, chapterItems]) => <section key={chapterId ?? "lessons"} className="notebook-chapter">
      {showChapters && <h3 dir="auto"><BidiText text={lessonById.get(chapterItems[0].lessonId)?.chapter?.title ?? "Earlier lessons"} /></h3>}
      {[...groupItems(chapterItems, item => item.lessonId)].map(([lessonId, items]) => <section key={lessonId} className="notebook-lesson">
        <h4 dir="auto">{lessonById.has(lessonId) && <span>{lessonById.get(lessonId)?.number}</span>}
          <BidiText text={lessonById.get(lessonId)?.title ?? items[0].lessonTitle} /></h4>
        <ul className="notebook-list">
          {items.map((item) => {
            if (item.kind==="highlight") return <li key={item.id}>
              <button type="button" className="notebook-mark" title={labels.go} onClick={()=>onOpenLesson(item,item.quote)}>
                <span dir="auto"><mark data-mark-style={item.style}>{item.quote}</mark></span>
                <ArrowUpRight size={16} aria-hidden="true"/>
              </button>
            </li>;
            const category = item.kind === "practice" ? "practice" : "note";
            const Icon = icons[category];
            const excerpt = item.excerpt;
            return <li key={item.id} data-category={category}>
              <div className="notebook-item-meta">
                <span className="notebook-chip"><Icon size={14} aria-hidden="true" />{labels.categories[category]}</span>
              </div>
              {(!excerpt || item.heading && item.heading !== item.lessonTitle) &&
                <strong dir="auto"><BidiText text={item.heading || item.lessonTitle} /></strong>}
              {editing === item.id ? <SaveFields key={item.id} note={item.note}
                onSave={fields => change.mutate({ id: item.id, fields })} pending={change.isPending} error={change.error}
                onCancel={() => {
                  restore.current = rowPrefix + item.id + "-edit";
                  change.reset();
                  setEditing(undefined);
                }} /> :
                item.note && <div className="notebook-note">
                  {item.note.split(/\r?\n[ \t]*\r?\n/).map((block, index) => <div key={index}>
                    {block.split(/\r?\n/).map((line, index) => <p key={index} dir="auto"><BidiText text={line} /></p>)}
                  </div>)}
                </div>}
              {excerpt && (item.note ? <details className="notebook-source">
                <summary>Saved excerpt</summary>
                <SavedExcerpt text={excerpt} />
              </details> : <SavedExcerpt text={excerpt} />)}
              <div className="notebook-item-actions">
                <div className="notebook-item-links">
                  <button type="button" className="subtle-button" id={rowPrefix + item.id + "-open"} onClick={() => item.kind === "practice" ? setArchivedId(item.id) : onOpenLesson(item,item.excerpt)}>
                    {item.kind === "practice" ? labels.open : labels.go}<ArrowUpRight size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className="subtle-button notebook-ask" onClick={() => onAsk(item)}>
                    <MessageCircle size={16} aria-hidden="true" />Ask Vulkan
                  </button>
                </div>
                {editing !== item.id && <div className="notebook-item-tools">
                  <button type="button" className="icon-button" id={rowPrefix + item.id + "-edit"} aria-label={labels.edit} title={labels.edit}
                    disabled={change.isPending} onClick={() => {
                      change.reset(); setEditing(item.id);
                    }}><Pencil size={16} aria-hidden="true" /></button>
                  <button type="button" className="icon-button notebook-remove" aria-label={labels.remove} title={labels.remove}
                    disabled={change.isPending} onClick={() => change.mutate({ id: item.id })}><Trash2 size={16} /></button>
                </div>}
              </div>
            </li>;
          })}
        </ul>
      </section>)}
    </section>)}
  </div>;
}
