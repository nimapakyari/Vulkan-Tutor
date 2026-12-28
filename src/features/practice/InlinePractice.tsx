import { offlinePreview } from "../../app/offlinePreview";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Bookmark, BookmarkCheck, RotateCw } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { SaveItemInput } from "../../../shared/contracts/study";
import { inferEnglishNotebookKind, normalizeEnglishNotebookText, type EnglishNotebookEncounter,
  type EnglishNotebookSave } from "../../../shared/contracts/englishNotebook";
import type { useWorkspace } from "../../app/useWorkspace";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";
import type { Lesson } from "../../types";
import { ActivityReset, InteractionCard, InteractionHeader } from "./InteractionCard";
import { readSavedItems, savedItemsKey } from "../saved/SavedPanel";
import { englishNotebookQueryKey, readEnglishNotebook } from "../saved/EnglishNotebook";
import type { EnglishActivityOutcome } from "../../../shared/subjectModules/english/study";
import { ActivityFrame } from "./ActivityFrame";
import { ActivityLoading } from "./ActivityLoading";
import { getRelativityExample, RelativityScene, relativityTitle } from "./RelativityScene";

type PracticeActions = Pick<ReturnType<typeof useWorkspace>, "buildPractice" | "practice" | "record">;

export function InlinePractice({ lesson, index, actions, onCoach, onQuickSave, onEnglishSave, onEnglishEncounter, onSpeak,
  onStateChange, onComplete, onAdvance, onRestart, completedCorrectly, status, language, initialState, initialStateUpdatedAt, inlineReview, timedLanguagePractice, motion, teachingLanguage = "en", headerIcon }: {
  lesson: Lesson; index: number; actions: PracticeActions; onCoach: ReturnType<typeof useWorkspace>["coach"];
  onQuickSave?: (item: SaveItemInput) => Promise<boolean>; onSpeak: (text: string, language?: string) => void;
  onEnglishSave?: (item: EnglishNotebookSave) => Promise<boolean>;
  onEnglishEncounter?: (event: EnglishNotebookEncounter) => void;
  onStateChange?: (state: unknown) => void;
  onComplete?: (outcome: EnglishActivityOutcome) => void;
  onAdvance?: () => void;
  onRestart?: () => void;
  completedCorrectly?: boolean;
  status?: ReactNode;
  language?: string;
  initialState?: unknown;
  initialStateUpdatedAt?: number;
  inlineReview?: boolean;
  timedLanguagePractice?: boolean;
  motion?: boolean;
  teachingLanguage?: TeachingLanguage;
  headerIcon?: ReactNode;
}) {
  const [exampleRun, setExampleRun] = useState(0);
  const persian = teachingLanguage === "fa";
  const activity = lesson.activities[index];
  const container = useRef<HTMLElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const preserveOpenFocus = useRef(false);
  const deferred = lesson.activities.length >= 6;
  const [opened, setOpened] = useState(false);
  const [turnIndex, setTurnIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();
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
  const phrases = activity?.recipe?.kind === "recall-lab" || activity?.recipe?.kind === "edit-lab";
  const [phraseIndex, setPhraseIndex] = useState(-1);
  const current = bookmarks?.[word ? 0 : phrases ? phraseIndex : turnIndex];
  const term = current?.term ?? (word ? activity.recipe?.term ??
    (activity.html.toLowerCase().includes(`<mark>${activity.title.toLowerCase()}</mark>`) ? activity.title : undefined) : undefined);
  const blockId = `activity-${index}`;
  const notebookTerm = term && /\p{L}/u.test(term) ? term : undefined;
  const known = useQuery({
    queryKey: englishNotebookQueryKey(language), queryFn: ({ signal }) => readEnglishNotebook(lesson.courseId, signal),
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
  const canBookmark = (onQuickSave || onEnglishSave) && Boolean(saveTerm) && mounted;
  const labTurns = inlineReview && lab ? bookmarks?.length ?? 0 : 0;
  const savedHere = (onEnglishSave ? known.data : saved.data) === true;
  const bookmarkLabel = saving ? (persian ? "در حال ذخیره…" : "Saving…") : savedHere ? (persian ? "ذخیره شد" : "Saved") :
    onEnglishSave ? (persian ? "ذخیره در دفتر" : "Save to notebook") : word ? (persian ? "ذخیرهٔ واژه" : "Save word") :
      (persian ? "ذخیرهٔ یادداشت" : "Save note");
  async function bookmark(value: string) {
    setSaving(true);
    setSaveError(undefined);
    try {
      const ok = onEnglishSave ? await onEnglishSave({ lessonId: lesson.id, text: value, kind: inferEnglishNotebookKind(value),
        note: current?.note?.slice(0, 800), blockId }) : await onQuickSave?.({ kind: "quote", category: "note", lessonId: lesson.id,
        blockId, heading: value, excerpt: value, note: current?.note });
      if (!ok) setSaveError(value);
    } catch { setSaveError(value); }
    finally { setSaving(false); }
  }
  const bookmarkButton = canBookmark && saveTerm && <button className="practice-bookmark icon-button" type="button"
    aria-label={bookmarkLabel} title={bookmarkLabel} aria-disabled={savedHere || saving} data-saved={savedHere || undefined}
    onClick={() => { if (!savedHere && !saving) void bookmark(saveTerm); }}>
    {savedHere ? <BookmarkCheck size={17} aria-hidden="true" /> : <Bookmark size={17} aria-hidden="true" />}
  </button>;
  const headingId = `inline-practice-${lesson.id}-${index}`;
  if (activity.validation?.keyCheck === "scene-build-incomplete") {
    const retryLabel = persian ? "ساخت دوبارهٔ تصویر" : "Rebuild this visual";
    const showingJob = actions.practice.inlineIndex === index;
    const preparing = showingJob && actions.practice.busy;
    const error = showingJob && actions.practice.error;
    return <aside className="inline-practice scene-unavailable" data-building={preparing || undefined}>
      {preparing ? <ActivityLoading label={persian ? "در حال ساخت تصویر…" : "Building this visual…"} /> :
        <p role="status" aria-atomic="true">{error || (persian ? "تصویر تعاملی در دسترس نیست." : "Interactive visual unavailable.")}</p>}
      {!offlinePreview && <button className="icon-button" type="button" title={retryLabel} aria-label={retryLabel}
        aria-disabled={actions.practice.busy} onClick={() => {
          if (!actions.practice.busy) void actions.buildPractice(lesson,
            "Rebuild the planned visual with its intended learner action and a clear, uncluttered composition.", target, index);
        }}>
        <RotateCw aria-hidden="true" size={18} />
      </button>}
    </aside>;
  }
  const attributes = {
    className: "inline-practice", id: `${lesson.id}-activity-${index}`, tabIndex: -1,
    dir: persian ? "rtl" : "ltr", lang: teachingLanguage, "aria-labelledby": headingId, ref: container,
    "data-activity-kind": activity.scene ? "scene-engine" : activity.recipe?.kind,
    "data-compact": compact || undefined, "data-deferred": !mounted || undefined,
  };
  const repeatedHeading = title.trim().toLowerCase() === lesson.title.trim().toLowerCase();
  const compactHeading = mounted && !bookmarkButton && !headerIcon && labTurns < 2 &&
    ((inlineReview && ["compose", "edit-lab", "recall-lab", "language-lab"].includes(activity.recipe?.kind ?? "")) || (repeatedHeading && !status));
  const renderHeader = (reset?: ReactNode) => <>
    {compactHeading
      ? <header className="interaction-header" data-activity-region="header">
        <h2 id={headingId} className="screen-reader-only">{title}</h2>
        {status}{reset}
      </header>
      : <InteractionHeader title={title} titleId={headingId} icon={headerIcon}
      progress={labTurns > 1 ? { current: turnIndex + 1, total: labTurns } : undefined} status={status} action={reset ? <>{bookmarkButton}{reset}</> : bookmarkButton} />}
    {saveError && saveError === saveTerm && !savedHere && <small className="interaction-save-status" role="status">
      {persian ? "ذخیره نشد. دوباره امتحان کن." : "Couldn’t save. Try again."}</small>}
  </>;
  const content = <>
    {!mounted && renderHeader()}
    {!mounted ? <button ref={openButton} type="button" className="practice-placeholder" onClick={openActivity}>
      {persian ? "باز کردن تمرین" : "Open activity"}</button> : example ? <>
      {renderHeader(<ActivityReset persian={persian} onReset={() => setExampleRun(n => n + 1)} />)}
      <RelativityScene key={exampleRun} example={example} />
    </> :
      <ActivityFrame renderHeader={renderHeader} lesson={lesson} index={index} onStateChange={onStateChange} onComplete={onComplete} initialState={initialState}
      key={activity.id ?? index} onAdvance={onAdvance} onRestart={onRestart} completedCorrectly={completedCorrectly}
      initialStateUpdatedAt={initialStateUpdatedAt} inlineReview={inlineReview} timedLanguagePractice={timedLanguagePractice} motion={motion} teachingLanguage={teachingLanguage}
      onState={lab || deck || phrases ? (state) => {
        if (phrases) {
          const item = state && typeof state === "object" && "bookmark" in state ? state.bookmark : -1;
          setPhraseIndex(typeof item === "number" && Number.isInteger(item) ? item : -1);
          return;
        }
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
    {activity.validation?.state === "fallback" && <p className="practice-fallback">{persian ? "تمرین خواندنی" : "Reading practice"}</p>}
  </>;
  return inlineReview ? <aside {...attributes}>{content}</aside> : <InteractionCard as="aside" {...attributes}>{content}</InteractionCard>;
}
