import { offlinePreview } from "../../app/offlinePreview";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bookmark, BookmarkCheck, RotateCw } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { SaveItemInput } from "../../../shared/contracts/study";
import { inferEnglishNotebookKind, normalizeEnglishNotebookText, type EnglishNotebookEncounter,
  type EnglishNotebookSave } from "../../../shared/contracts/englishNotebook";
import type { useWorkspace } from "../../app/useWorkspace";
import type { Lesson } from "../../types";
import { BidiText } from "../study/BidiText";
import { readSavedItems, savedItemsKey } from "../saved/SavedPanel";
import { englishNotebookKey, readEnglishNotebook } from "../saved/EnglishNotebook";
import { ActivityFrame } from "./ActivityFrame";
import { ActivityLoading } from "./ActivityLoading";
import { getRelativityExample, RelativityScene, relativityTitle } from "./RelativityScene";

type PracticeActions = Pick<ReturnType<typeof useWorkspace>, "buildPractice" | "practice" | "record">;

export function InlinePractice({ lesson, index, actions, onCoach, onQuickSave, onEnglishSave, onEnglishEncounter, onSpeak }: {
  lesson: Lesson; index: number; actions: PracticeActions; onCoach: ReturnType<typeof useWorkspace>["coach"];
  onQuickSave?: (item: SaveItemInput) => Promise<boolean>; onSpeak: (text: string, language?: string) => void;
  onEnglishSave?: (item: EnglishNotebookSave) => Promise<boolean>;
  onEnglishEncounter?: (event: EnglishNotebookEncounter) => void;
}) {
  const activity = lesson.activities[index];
  const container = useRef<HTMLElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const preserveOpenFocus = useRef(false);
  const deferred = lesson.activities.length >= 6;
  const [opened, setOpened] = useState(false);
  const [turnIndex, setTurnIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const mounted = !deferred || opened;
  const openActivity = useCallback(() => {
    const button = openButton.current;
    preserveOpenFocus.current ||= Boolean(button && button.ownerDocument.activeElement === button);
    setOpened(true);
  }, []);
  useEffect(() => {
    const element = container.current;
    if (mounted || !element) return;
    if (typeof IntersectionObserver === "undefined") { openActivity(); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { openActivity(); observer.disconnect(); }
    }, { rootMargin: "240px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [mounted, openActivity]);
  useLayoutEffect(() => {
    const element = container.current;
    if (!mounted || !element || !preserveOpenFocus.current) return;
    preserveOpenFocus.current = false;
    const { activeElement, body, documentElement } = element.ownerDocument;
    if (!activeElement || activeElement === body || activeElement === documentElement) {
      element.focus({ preventScroll: true });
    }
  }, [mounted]);
  const word = activity?.recipe?.kind === "word";
  const deck = activity?.recipe?.kind === "flashcards";
  const bookmarks = activity?.recipe?.bookmarks;
  const lab = activity?.recipe?.kind === "language-lab" && Boolean(bookmarks?.length);
  const current = bookmarks?.[word ? 0 : turnIndex];
  const term = current?.term ?? (word ? activity.recipe?.term ??
    (activity.html.toLowerCase().includes(`<mark>${activity.title.toLowerCase()}</mark>`) ? activity.title : undefined) : undefined);
  const blockId = `activity-${index}`;
  const notebookTerm = term && /[a-z]/i.test(term) ? term : undefined;
  const known = useQuery({
    queryKey: englishNotebookKey, queryFn: ({ signal }) => readEnglishNotebook(lesson.courseId, signal),
    enabled: Boolean(onEnglishSave && notebookTerm && mounted), staleTime: 45_000,
    select: ({ entries }) => entries.some(item => normalizeEnglishNotebookText(item.text) === normalizeEnglishNotebookText(notebookTerm ?? "")),
  });
  useEffect(() => {
    const node = container.current;
    if (!node || !mounted || !notebookTerm || !onEnglishEncounter) return;
    const observer = new IntersectionObserver(records => {
      if (!records.some(record => record.isIntersecting)) return;
      observer.disconnect();
      onEnglishEncounter({ lessonId: lesson.id, entries: [{ text: notebookTerm, blockId }] });
    }, { root: node.closest(".lesson-pane") });
    observer.observe(node);
    return () => observer.disconnect();
  }, [blockId, lesson.id, mounted, notebookTerm, onEnglishEncounter]);
  const saved = useQuery({
    queryKey: savedItemsKey(lesson.courseId), queryFn: ({ signal }) => readSavedItems(lesson.courseId, signal),
    enabled: Boolean(onQuickSave && term && mounted), staleTime: 45_000,
    select: ({ items }) => items.some((item) => item.lessonId === lesson.id && item.blockId === blockId && item.excerpt === term),
  });
  if (!activity) return null;
  const compact = word || activity.recipe?.kind === "quiz";
  const target = (lesson.scenePlan?.count ?? 1) > 1 ? index : undefined;
  const repairStatus = actions.practice.inlineIndex === index
    ? { pending: actions.practice.busy, error: actions.practice.error }
    : undefined;

  const example = getRelativityExample(activity.html);
  const title = example ? relativityTitle[example] : activity.title;
  const saveTerm = onEnglishSave ? notebookTerm : term;
  const savedHere = (onEnglishSave ? known.data : saved.data) === true;
  const bookmarkLabel = savedHere ? "Saved" : onEnglishSave ? "Save to English notebook" : "Save note";
  async function bookmark(value: string) {
    setSaving(true);
    try {
      if (onEnglishSave) await onEnglishSave({ lessonId: lesson.id, text: value, kind: inferEnglishNotebookKind(value),
        note: current?.note?.slice(0, 800), blockId });
      else await onQuickSave?.({ kind: "quote", category: "note", lessonId: lesson.id,
        blockId, heading: value, excerpt: value, note: current?.note });
    } finally { setSaving(false); }
  }
  const headingId = `inline-practice-${lesson.id}-${index}`;
  if (activity.validation?.keyCheck === "scene-build-incomplete") {
    const retryLabel = "Rebuild this visual";
    const showingJob = actions.practice.inlineIndex === index;
    const preparing = showingJob && actions.practice.busy;
    const error = showingJob && actions.practice.error;
    return <aside className="inline-practice scene-unavailable" data-building={preparing || undefined}>
      {preparing ? <ActivityLoading label="Building this visual…" /> :
        <p role="status" aria-atomic="true">{error || "Interactive visual unavailable."}</p>}
      {!offlinePreview && <button className="icon-button" type="button" title={retryLabel} aria-label={retryLabel}
        aria-disabled={actions.practice.busy} onClick={() => {
          if (!actions.practice.busy) void actions.buildPractice(lesson,
            "Rebuild the planned visual with its intended learner action and a clear, uncluttered composition.", target, index);
        }}>
        <RotateCw aria-hidden="true" size={18} />
      </button>}
    </aside>;
  }
  return <aside className="inline-practice" id={`${lesson.id}-activity-${index}`} tabIndex={-1}
    dir="ltr" aria-labelledby={headingId} ref={container}
    data-activity-kind={activity.scene ? "scene-engine" : activity.recipe?.kind} data-compact={compact || undefined} data-deferred={!mounted || undefined}>
    {word ? <div className="inline-practice-heading"><h2 id={headingId} dir="auto"><BidiText text={title} /></h2></div> :
      <h2 id={headingId} className="scene-accessible-heading" dir="auto"><BidiText text={title} /></h2>}
    {!mounted ? <button ref={openButton} type="button" className="practice-placeholder" onClick={openActivity}>
      {"Open activity"}</button> : example ? <RelativityScene example={example} /> :
      <ActivityFrame lesson={lesson} index={index}
      onState={lab || deck ? (state) => {
        const next = state && typeof state === "object" && "index" in state ? state.index : 0;
        setTurnIndex(typeof next === "number" && Number.isInteger(next) && next >= 0 && next < (bookmarks?.length ?? 0) ? next : 0);
      } : undefined}
      onAttempt={(attempt, activityIndex) => void actions.record(lesson, activityIndex, attempt)}
      onCoach={(request, activityIndex, signal) => onCoach(lesson, activityIndex, request, signal)} onSpeak={onSpeak}
      repairStatus={repairStatus}
      onRepair={offlinePreview ? undefined : (error) => {
        if (!actions.practice.busy) void actions.buildPractice(lesson,
          "Rebuild the practice and address this error: " + error, target, index);
      }} />}
    {(onQuickSave || onEnglishSave) && saveTerm && mounted && <div className="inline-practice-actions">
      <button className="practice-bookmark subtle-button" type="button"
        aria-label={bookmarkLabel} title={saveTerm} aria-disabled={savedHere || saving}
        onClick={() => { if (!savedHere && !saving) void bookmark(saveTerm); }}>
        {savedHere ? <BookmarkCheck size={16} aria-hidden="true" /> : <Bookmark size={16} aria-hidden="true" />}
        <span>{bookmarkLabel}</span>
      </button>
    </div>}
    {activity.validation?.state === "fallback" && <p className="practice-fallback">Reading practice</p>}
  </aside>;
}
