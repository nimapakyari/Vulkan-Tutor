import { offlinePreview } from "../../app/offlinePreview";
import { useEffect, useRef, useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { SaveItemInput } from "../../../shared/contracts/study";
import type { useWorkspace } from "../../app/useWorkspace";
import type { Lesson } from "../../types";
import { BidiText } from "../study/BidiText";
import { readSavedItems, savedItemsKey } from "../saved/SavedPanel";
import { ActivityFrame } from "./ActivityPanels";
import { PracticeMenu } from "./PracticeMenu";
import { getRelativityExample, RelativityScene, relativityTitle } from "./RelativityScene";

type PracticeActions = Pick<ReturnType<typeof useWorkspace>, "buildPractice" | "practice" | "record">;

export function InlinePractice({ lesson, index, actions, onCoach, onQuickSave, onSpeak }: {
  lesson: Lesson; index: number; actions: PracticeActions; onCoach: ReturnType<typeof useWorkspace>["coach"];
  onQuickSave?: (item: SaveItemInput) => Promise<boolean>; onSpeak: (text: string, language?: string) => void;
}) {
  const activity = lesson.activities[index];
  const container = useRef<HTMLElement>(null);
  const deferred = lesson.activities.length >= 6;
  const [opened, setOpened] = useState(false);
  const [turnIndex, setTurnIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const mounted = !deferred || opened;
  useEffect(() => {
    const element = container.current;
    if (mounted || !element) return;
    if (typeof IntersectionObserver === "undefined") { setOpened(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setOpened(true); observer.disconnect(); }
    }, { rootMargin: "240px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [mounted]);
  const word = activity?.recipe?.kind === "word";
  const bookmarks = activity?.recipe?.bookmarks;
  const lab = activity?.recipe?.kind === "language-lab" && Boolean(bookmarks?.length);
  const current = bookmarks?.[word ? 0 : turnIndex];
  const term = current?.term ?? (word ? activity.recipe?.term ??
    (activity.html.toLowerCase().includes(`<mark>${activity.title.toLowerCase()}</mark>`) ? activity.title : undefined) : undefined);
  const blockId = `activity-${index}`;
  const saved = useQuery({
    queryKey: savedItemsKey(lesson.courseId), queryFn: ({ signal }) => readSavedItems(lesson.courseId, signal),
    enabled: Boolean(onQuickSave && term && mounted), staleTime: 45_000,
    select: ({ items }) => items.some((item) => item.lessonId === lesson.id && item.blockId === blockId && item.excerpt === term),
  });
  if (!activity) return null;
  const compact = word || activity.recipe?.kind === "quiz";
  const target = (lesson.scenePlan?.count ?? 1) > 1 ? index : undefined;

  const example = getRelativityExample(activity.html);
  const title = example ? relativityTitle[example] : activity.title;
  const savedHere = saved.data === true;
  const bookmarkLabel = savedHere ? "Saved" :
    word ? "Save word" : "Save phrase";
  async function bookmark(value: string) {
    setSaving(true);
    try {
      await onQuickSave?.({ kind: "quote", category: word ? "vocabulary" : "structure", lessonId: lesson.id,
        blockId, heading: value, excerpt: value, note: current?.note });
    } finally { setSaving(false); }
  }
  const headingId = `inline-practice-${lesson.id}-${index}`;
  return <aside className="inline-practice" id={`${lesson.id}-activity-${index}`} tabIndex={-1}
    dir="ltr" aria-labelledby={headingId} ref={container}
    data-activity-kind={activity.recipe?.kind} data-compact={compact || undefined} data-deferred={!mounted || undefined}>
    <div className="inline-practice-heading">
      <h2 id={headingId} dir="auto"><BidiText text={title} /></h2>
      <div className="inline-practice-actions">
        {onQuickSave && term && mounted && <button className="practice-bookmark subtle-button" type="button"
          aria-label={bookmarkLabel} title={term} aria-disabled={savedHere || saving}
          onClick={() => { if (!savedHere && !saving) void bookmark(term); }}>
          {savedHere ? <BookmarkCheck size={16} aria-hidden="true" /> : <Bookmark size={16} aria-hidden="true" />}
          <span>{bookmarkLabel}</span>
        </button>}
        {!offlinePreview && <PracticeMenu busy={actions.practice.busy}
          onRegenerate={(request) => void actions.buildPractice(lesson, request, target)} />}
      </div>
    </div>
    {!mounted ? <button type="button" className="practice-placeholder" onClick={() => setOpened(true)}>
      {"Open activity"}</button> : example ? <RelativityScene example={example} /> :
      <ActivityFrame lesson={lesson} index={index}
      onState={lab ? (state) => {
        const next = state && typeof state === "object" && "index" in state ? state.index : 0;
        setTurnIndex(typeof next === "number" && Number.isInteger(next) && next >= 0 && next < (bookmarks?.length ?? 0) ? next : 0);
      } : undefined}
      onAttempt={(attempt, activityIndex) => void actions.record(lesson, activityIndex, attempt)}
      onCoach={(request, activityIndex, signal) => onCoach(lesson, activityIndex, request, signal)} onSpeak={onSpeak}
      onRepair={offlinePreview ? undefined : (error) => void actions.buildPractice(lesson, "Rebuild the practice and address this error: " + error, target)} />}
    {activity.validation?.state === "fallback" && <p className="practice-fallback">Reading practice</p>}
  </aside>;
}
