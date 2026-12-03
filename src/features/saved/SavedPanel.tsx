
import { lazy, Suspense, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, Bookmark, Captions, FileText, LibraryBig, MessageCircle, Pencil, Search, Trash2, X, Zap } from "lucide-react";
import { json, post } from "../../app/apiClient";
import { BidiText } from "../study/BidiText";
import type { Activity, LessonSummary } from "../../types";
import { readingDirection } from "../study/bidi";
import type { SaveItemInput, SavedCategory, SavedItem } from "../../../shared/contracts/study";

const Sandbox = lazy(() => import("../practice/Sandbox").then((module) => ({ default: module.Sandbox })));
const SavedMarkdown = lazy(() => import("../study/Markdown").then(({ LessonMarkdown }) => ({ default: LessonMarkdown })));
const path = (courseId: string) => "/api/course/" + encodeURIComponent(courseId) + "/saved";
export const savedItemsKey = (courseId: string) => ["saved", courseId];
export const readSavedItems = (courseId: string, signal: AbortSignal) => json<{ items: SavedItem[] }>(path(courseId), { signal });
export const saveCourseItem = (courseId: string, input: SaveItemInput) => json<{ item: SavedItem }>(path(courseId), post(input));
const categories = ["note", "vocabulary", "structure", "practice"] as const;
const icons = { note: FileText, vocabulary: Captions, structure: LibraryBig, practice: Zap };
const labels = {
    categories: { note: "Key notes", vocabulary: "Words", structure: "Structures", practice: "Practice" },
    saveAs: "Save as", note: "Note", optional: "Optional", addNote: "Add a note", save: "Save", saving: "Saving…",
    all: "All", search: "Search saved items", clear: "Clear search", loading: "Loading saved items…",
    empty: "Select a useful line in your lesson to keep it here.", noMatch: "No saved items match.", back: "Back to saved",
    opening: "Opening saved practice…", go: "Go to lesson", open: "Open practice", edit: "Edit saved item", remove: "Remove saved item",
    cancel: "Cancel", changes: "Save changes",
  };
type Language = "en";
type Fields = { note: string; category: SavedCategory };

function SaveFields({ note, category, onSave, pending, error, editing = false }: {
  note?: string; category: SavedCategory; onSave: (fields: Fields) => void; pending: boolean; error?: Error | null;
  editing?: boolean;
}) {
  const [chosen, setChosen] = useState(category);
  const [noteOpen, setNoteOpen] = useState(Boolean(note) || editing);
  return <form className="study-form notebook-save-form" onSubmit={(event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    onSave({ note: String(fields.get("note") ?? "").trim(), category: chosen });
  }}>
    {category !== "practice" && <fieldset className="notebook-category-picker">
      <legend>{labels.saveAs}</legend>
      {categories.slice(0, 3).map((category) => {
        const Icon = icons[category];
        return <label key={category}><input type="radio" name="category" value={category} checked={chosen === category}
          onChange={() => setChosen(category)} /><span><Icon size={16} aria-hidden="true" />{labels.categories[category]}</span></label>;
      })}
    </fieldset>}
    {noteOpen && <label className="notebook-note-input"><span>{labels.note} <small className="field-optional">{labels.optional}</small></span>
      <textarea name="note" dir="auto" maxLength={4000} defaultValue={note} rows={2} /></label>}
    {error && <p className="error-text" role="alert">{error.message}</p>}
    <div className="dialog-actions notebook-save-actions">
      {!noteOpen && <button type="button" className="subtle-button" onClick={() => setNoteOpen(true)}><Pencil size={15} />{labels.addNote}</button>}
      <button type="submit" className="primary-button" disabled={pending}>{pending ? labels.saving : editing ? labels.changes : labels.save}</button>
    </div>
  </form>;
}

export function SaveForm({ courseId, input, onSaved, lang = "en" }: {
  courseId: string; input: SaveItemInput; onSaved: () => void; lang?: Language;
}) {
  const query = useQueryClient();
  const category = input.kind === "practice" ? "practice" : input.category ?? "note";
  const save = useMutation({
    mutationFn: (fields: Fields) => saveCourseItem(courseId, { ...input, ...fields }),
    onSuccess: () => { void query.invalidateQueries({ queryKey: savedItemsKey(courseId) }); onSaved(); },
  });
  return <div lang={lang} dir="ltr">
    <div className="notebook-save-preview">
      <span className="notebook-preview-icon" aria-hidden="true"><Bookmark size={19} /></span>
      <SavedExcerpt text={input.excerpt || input.heading || ""} />
    </div>
    <SaveFields category={category} onSave={(fields) => save.mutate(fields)} pending={save.isPending} error={save.error} />
  </div>;
}

function SavedExcerpt({ text }: { text: string }) {
  const formatted = /\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]|\$\$|\n\s*\|\s*:?-{3,}/.test(text);
  const plain = <p dir="auto"><BidiText text={text} /></p>;
  return <div className="notebook-excerpt lesson-copy">{formatted ? <Suspense fallback={plain}>
    <SavedMarkdown body={text} direction={readingDirection(text)} />
  </Suspense> : plain}</div>;
}

function groupItems<Key>(items: SavedItem[], keyFor: (item: SavedItem) => Key) {
  const groups = new Map<Key, SavedItem[]>();
  for (const item of items) {
    const key = keyFor(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

export function SavedPanel({ courseId, lessons, onOpenLesson, onAsk, lang = "en" }: {
  courseId: string; lessons: LessonSummary[]; onOpenLesson: (item: SavedItem) => void;
  onAsk: (item: SavedItem) => void; lang?: Language;
}) {
  const query = useQueryClient();
  const search = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<SavedCategory | "all">("all");
  const [term, setTerm] = useState("");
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
    onSuccess: () => { setEditing(undefined); void query.invalidateQueries({ queryKey: savedItemsKey(courseId) }); },
  });
  const normalized = term.trim().normalize("NFKC").toLocaleLowerCase();
  const ordered = lessons.toReversed();
  const lessonById = new Map(ordered.map((lesson, index) => [lesson.id, { ...lesson, number: index + 1 }]));
  const showChapters = new Set(lessons.flatMap(({ chapter }) => chapter ? [chapter.id] : [])).size > 1;
  const visible = entries.data?.items.filter((item) => (filter === "all" || item.category === filter) &&
    (!normalized || [item.heading, item.excerpt, item.note, item.lessonTitle, lessonById.get(item.lessonId)?.chapter?.title ?? ""].some((part) =>
      part.normalize("NFKC").toLocaleLowerCase().includes(normalized)))) ?? [];
  const grouped = groupItems(visible.toSorted((a, b) => (lessonById.get(a.lessonId)?.number ?? Number.MAX_SAFE_INTEGER) -
    (lessonById.get(b.lessonId)?.number ?? Number.MAX_SAFE_INTEGER)), item => showChapters ? lessonById.get(item.lessonId)?.chapter?.id : undefined);
  if (archivedId) return <div className="study-list">
    <button type="button" className="subtle-button notebook-back" onClick={() => setArchivedId(undefined)}><ArrowLeft size={16} />{labels.back}</button>
    {archive.isPending && <p role="status">{labels.opening}</p>}
    {archive.error && <p role="alert" className="error-text">{archive.error.message}</p>}
    {archive.data?.activity && <Suspense fallback={<p role="status">{labels.opening}</p>}>
      <Sandbox activity={archive.data.activity} activityId={"archive/" + archivedId}
        onAnswer={() => {}} onSpeak={() => {}}
        onCoach={async () => { throw new Error("Open the lesson to ask your tutor for feedback."); }}
        onRepair={() => {}} />
    </Suspense>}
  </div>;
  return <div className="notebook" lang={lang} dir="ltr">
    <div className="notebook-tools">
      <div className="library-search notebook-search">
        <Search size={17} aria-hidden="true" /><input ref={search} type="search" dir="auto" aria-label={labels.search}
          placeholder={labels.search} value={term} onChange={(event) => setTerm(event.target.value)} />
        {term && <button type="button" className="icon-button" aria-label={labels.clear} onClick={() => {
          setTerm(""); search.current?.focus({ preventScroll: true });
        }}><X size={15} /></button>}
      </div>
      <div className="notebook-filter" role="group" aria-label={labels.saveAs}>
        <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>{labels.all}</button>
        {categories.map((category) => <button key={category} type="button" aria-pressed={filter === category}
          onClick={() => setFilter(category)}>{labels.categories[category]}</button>)}
      </div>
    </div>
    {entries.isPending && <p role="status">{labels.loading}</p>}
    {entries.error && <p className="error-text" role="alert">{entries.error.message}</p>}
    {change.error && !editing && <p className="error-text" role="alert">{change.error.message}</p>}
    {entries.data && !visible.length && <p className="notebook-empty" role="status"><Bookmark size={21} aria-hidden="true" />{entries.data.items.length ? labels.noMatch : labels.empty}</p>}
    {[...grouped].map(([chapterId, chapterItems]) => <section key={chapterId ?? "lessons"} className="notebook-chapter">
      {showChapters && <h3 dir="auto"><BidiText text={lessonById.get(chapterItems[0].lessonId)?.chapter?.title ?? "Earlier lessons"} /></h3>}
      {[...groupItems(chapterItems, item => item.lessonId)].map(([lessonId, items]) => <section key={lessonId} className="notebook-lesson">
        <h4 dir="auto">{lessonById.has(lessonId) && <span>{lessonById.get(lessonId)?.number}</span>}
          <BidiText text={lessonById.get(lessonId)?.title ?? items[0].lessonTitle} /></h4>
        <ul className="notebook-list">
          {items.map((item) => {
            const category = item.category ?? (item.kind === "practice" ? "practice" : "note");
            const Icon = icons[category];
            const excerpt = item.excerpt;
            const short = excerpt && (category === "vocabulary" || category === "structure") && excerpt.length <= 140;
            return <li key={item.id} data-category={category}>
              <div className="notebook-item-meta">
                <span className="notebook-chip"><Icon size={14} aria-hidden="true" />{labels.categories[category]}</span>
              </div>
              {(short || !excerpt || item.heading && item.heading !== item.lessonTitle) &&
                <strong dir="auto"><BidiText text={short ? excerpt : item.heading || item.lessonTitle} /></strong>}
              {editing === item.id ? <SaveFields key={item.id} note={item.note} category={category} editing
                onSave={(fields) => change.mutate({ id: item.id, fields })} pending={change.isPending} error={change.error} /> :
                item.note && <div className="notebook-note">
                  {item.note.split(/\r?\n[ \t]*\r?\n/).map((block, index) => <div key={index}>
                    {block.split(/\r?\n/).map((line, index) => <p key={index} dir="auto"><BidiText text={line} /></p>)}
                  </div>)}
                </div>}
              {excerpt && !short && (item.note ? <details className="notebook-source">
                <summary>Saved excerpt</summary>
                <SavedExcerpt text={excerpt} />
              </details> : <SavedExcerpt text={excerpt} />)}
              <div className="notebook-item-actions">
                <div className="notebook-item-links">
                  <button type="button" className="subtle-button" onClick={() => item.kind === "practice" ? setArchivedId(item.id) : onOpenLesson(item)}>
                    {item.kind === "practice" ? labels.open : labels.go}<ArrowUpRight size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className="subtle-button notebook-ask" onClick={() => onAsk(item)}>
                    <MessageCircle size={16} aria-hidden="true" />Ask Vulcan
                  </button>
                </div>
                <div className="notebook-item-tools">
                  {editing === item.id ? <button type="button" className="subtle-button" onClick={() => setEditing(undefined)}>{labels.cancel}</button> :
                    <button type="button" className="icon-button" aria-label={labels.edit} title={labels.edit} onClick={() => {
                      change.reset(); setEditing(item.id);
                    }}><Pencil size={16} /></button>}
                  <button type="button" className="icon-button notebook-remove" aria-label={labels.remove} title={labels.remove}
                    disabled={change.isPending} onClick={() => change.mutate({ id: item.id })}><Trash2 size={16} /></button>
                </div>
              </div>
            </li>;
          })}
        </ul>
      </section>)}
    </section>)}
  </div>;
}
