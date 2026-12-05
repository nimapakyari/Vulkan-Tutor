import { ArrowRight, Check, ClipboardCheck, RotateCcw } from "lucide-react";
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { workspaceStorage } from "../../app/workspaceStorage";
import { LoaderGrid } from "../../ui/LoaderGrid";
import { BidiText } from "../study/BidiText";
import { LessonContent } from "../study/LessonContent";
import { InteractionCard } from "../practice/InteractionCard";
import { StudyEnding } from "../study/StudyEnding";
import { showAnswerSpark } from "../../../shared/practice/answerFeedback";
import "./englishFocus.css";

export type EnglishFocusActivity = {
  id: string;
  title: string;
  status?: "in-progress" | "complete" | "skipped";
  outcome?: "correct" | "incorrect" | "reviewed" | "finished";
  content: (status: ReactNode, next?: () => void) => ReactNode;
  optional?: boolean;
  autoAdvanceEligible?: boolean;
};

export type EnglishFocusChapter = { id: string; title: string; position: number; count: number; completed: number };

const outcomeLabels = { correct: "Correct", incorrect: "Try another approach", reviewed: "Reviewed", finished: "Done" };

type FocusLessonProps = {
  lessonId: string;
  title: string;
  direction?: "ltr" | "rtl";
  teachingLanguage?: "en" | "fa";
  headingRef?: Ref<HTMLHeadingElement>;
  motion: boolean;
  introduction: Omit<ComponentProps<typeof LessonContent>, "renderFocusedLayout">;
  targetActivityId?: string;
  activities: EnglishFocusActivity[];
  completed: boolean;
  chapter?: EnglishFocusChapter;
  buildingNext?: boolean;
  next?: () => void;
  nextLabel?: string;
  onCourse: () => void;
  onChapterEnd: () => void;
  arriving?: boolean;
  onComplete: () => Promise<boolean | void> | boolean | void;
  onSkip?: (ids: string[]) => Promise<void> | void;
  onSelectActivity?: (id: string) => void;
  onPractice?: () => void;
  onQuiz?: () => void;
  onCelebrate?: () => Promise<boolean> | boolean;
  autoAdvance?: boolean;
};

export function EnglishFocusLesson(props: FocusLessonProps) {
  const { chapter, completed } = props;
  const count = chapter?.count ?? 1;
  const complete = Math.min(count, chapter?.completed ?? Number(completed));
  return <LessonStep key={props.lessonId} {...props} count={count} complete={complete} />;
}

function LessonStep({ lessonId, title, direction = "ltr", teachingLanguage = "en", headingRef, motion, introduction, targetActivityId, activities, completed, chapter,
  buildingNext, next, nextLabel, onCourse, onChapterEnd, arriving, onComplete, onSkip, onSelectActivity, onPractice, onQuiz, onCelebrate, autoAdvance,
  count, complete }: FocusLessonProps & { count: number; complete: number }) {
  const uid = useId();
  const activityKey = `english-active-activity/${lessonId}`;
  const [activityId, setActivityId] = useState(() => {
    if (targetActivityId) return targetActivityId;
    try { return workspaceStorage.getItem(activityKey) ?? ""; }
    catch { return ""; }
  });
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [end, setEnd] = useState<{ complete: number; celebrate: boolean } | null>(null);
  const [localComplete, setLocalComplete] = useState(false);
  const [continuePulse, setContinuePulse] = useState(false);
  const working = useRef(false);
  const nextButton = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const tabList = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const chosen = activities.find(item => item.id === activityId) ?? activities[0];
  const chosenIndex = chosen ? activities.indexOf(chosen) : -1;
  const multipleActivities = activities.length > 1;
  const activityStatus = chosen?.status === "skipped" ? "Skipped for now" : chosen?.outcome ? outcomeLabels[chosen.outcome] :
    chosen?.status === "complete" ? "Done" : null;
  const practiceStatus = <div className="english-activity-status" role="status" data-outcome={chosen?.outcome} data-status={chosen?.status}>
    {activityStatus && <>{chosen?.status === "complete" && chosen.outcome !== "incorrect" && <Check size={15} aria-hidden="true" />}{activityStatus}</>}
  </div>;
  const unfinished = activities.filter(item => !item.optional && (item.status !== "complete" || item.outcome === "incorrect")).map(item => item.id);
  const remainingCount = unfinished.length;
  const previousRemaining = useRef<number | undefined>(undefined);
  const fa = teachingLanguage === "fa";
  const isComplete = completed || localComplete;
  const chapterEnd = Boolean(chapter && chapter.position === chapter.count);
  const progressCount = Math.min(count, complete + Number(localComplete && !completed));

  useLayoutEffect(() => {
    if (confirm) keepButton.current?.focus({ preventScroll: true });
  }, [confirm]);

  useLayoutEffect(() => {
    const previousCount = previousRemaining.current;
    previousRemaining.current = remainingCount;
    if (remainingCount) { setContinuePulse(false); return; }
    if (!previousCount || confirm || end || document.hidden || !motion || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setContinuePulse(true);
    showAnswerSpark(nextButton.current ?? undefined, 1.65);
  }, [remainingCount, confirm, end, motion]);

  useLayoutEffect(() => {
    if (targetActivityId) setActivityId(targetActivityId);
  }, [targetActivityId]);

  useLayoutEffect(() => {
    const list = tabList.current;
    const selected = list?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    if (!list || !selected) return;
    function align() {
      const { offsetLeft, offsetTop } = selected!;
      list!.style.setProperty("--active-tab-offset", `${offsetLeft}px ${offsetTop}px`);
      list!.setAttribute("data-indicator-ready", "");
    }
    align();
    const observer = new ResizeObserver(align);
    observer.observe(list);
    observer.observe(selected);
    return () => observer.disconnect();
  }, [chosenIndex, multipleActivities]);

  const previous = useRef<{ id: string; outcome: EnglishFocusActivity["outcome"] } | null>(null);
  const eligible = Boolean(chosen?.autoAdvanceEligible);
  const activeId = chosen?.id;
  const activeOutcome = chosen?.outcome;
  const autoNext = useEffectEvent(() => {
    if (document.hidden || document.querySelector("dialog[open]")) return;
    const following = activities.findIndex((item, index) => index > chosenIndex && item.status !== "complete");
    if (following < 0) return;
    const focused = document.activeElement;
    if (focused && focused !== document.body && !panel.current?.contains(focused)) return;
    const moveFocus = panel.current?.contains(focused);
    chooseActivity(following, Boolean(moveFocus));
  });
  useEffect(() => {
    if (!activeId) return;
    const prior = previous.current;
    previous.current = { id: activeId, outcome: activeOutcome };
    if (!autoAdvance || !eligible || prior?.id !== activeId || prior.outcome === "correct" || activeOutcome !== "correct" ||
      confirm || end) return;
    const timer = window.setTimeout(() => autoNext(), 750);
    return () => clearTimeout(timer);
  }, [activeId, activeOutcome, autoAdvance, confirm, eligible, end]);

  function chooseActivity(index: number, focus = false) {
    const activity = activities[index];
    if (!activity) return;
    setActivityId(activity.id);
    try { workspaceStorage.setItem(activityKey, activity.id); }
    catch { /* Tab navigation is available without browser storage. */ }
    onSelectActivity?.(activity.id);
    if (focus) tabList.current?.querySelector<HTMLButtonElement>(`[data-english-tab="${index}"]`)?.focus({ preventScroll: true });
  }

  const nextActivity = chosenIndex >= 0 && chosenIndex + 1 < activities.length
    ? () => chooseActivity(chosenIndex + 1, true) : undefined;

  function navigateTabs(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = activities.length - 1;
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const backward = rtl ? "ArrowRight" : "ArrowLeft";
    const target = event.key === "Home" ? 0 : event.key === "End" ? last : event.key === forward ?
      (index + 1) % activities.length : event.key === backward ? (index + last) % activities.length : undefined;
    if (target === undefined) return;
    event.preventDefault();
    chooseActivity(target, true);
  }

  function closeConfirm(refocus: boolean) {
    setConfirm(false);
    if (refocus) requestAnimationFrame(() => nextButton.current?.focus({ preventScroll: true }));
    else {
      const index = activities.findIndex(item => unfinished.includes(item.id));
      if (index >= 0) {
        chooseActivity(index, multipleActivities);
        if (!multipleActivities) panel.current?.focus();
      }
    }
  }

  async function advance(skip = false) {
    if (working.current) return;
    if (!isComplete && unfinished.length && !skip) { setConfirm(true); return; }
    working.current = true;
    setPending(true);
    setError("");
    try {
      const skipping = skip && !isComplete && unfinished.length > 0;
      if (skipping) await onSkip?.(unfinished);
      else if (!isComplete) {
        if (await onComplete() === false) throw new Error("This lesson couldn’t be saved.");
        setLocalComplete(true);
      }
      setConfirm(false);
      const finished = Math.min(count, progressCount + Number(!isComplete && !skipping));
      if (chapterEnd) {
        onChapterEnd();
        setEnd({ complete: finished, celebrate: false });
        if (finished === count && onCelebrate) {
          const celebrate = await Promise.resolve().then(onCelebrate).catch(() => false);
          if (celebrate) setEnd({ complete: finished, celebrate: true });
        }
      } else next?.();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Progress couldn’t be saved. Try again.");
    } finally {
      working.current = false;
      setPending(false);
    }
  }

  const label = chapterEnd ? (fa ? "پایان فصل" : "Finish chapter") : next || buildingNext ? nextLabel ?? (fa ? "ادامه" : "Continue") :
    isComplete ? (fa ? "درس کامل شد" : "Lesson complete") : (fa ? "تکمیل درس" : "Mark lesson complete");
  const dock = <footer className="english-focus-dock">
    {error && <p className="english-focus-error" role="alert">{error}</p>}
    <div className="english-focus-controls">
      <div className="english-focus-status" role="status" aria-atomic="true">
        {buildingNext && !next && <span className="english-focus-building"><LoaderGrid />Preparing the next lesson</span>}
      </div>
      <div className="english-next-transition" data-confirm={confirm || undefined}>
        <button type="button" ref={nextButton} className="english-focus-next english-continue-button"
          data-ready-pulse={continuePulse || undefined} inert={confirm} aria-hidden={confirm || undefined}
          onAnimationEnd={() => setContinuePulse(false)} disabled={pending || (!chapterEnd && isComplete && !next)}
          aria-label={label} aria-describedby={uid + "-progress"}
          aria-busy={pending || undefined} onClick={() => void advance()}>
          <i className="english-progress-fill" aria-hidden="true"
            style={{ "--english-progress": progressCount / count } as CSSProperties} />
          <span>{label}</span>
          {count > 1 && <span className="english-next-count" dir="ltr" aria-hidden="true">{progressCount} / {count}</span>}
          <span className="screen-reader-only" id={uid + "-progress"}>{progressCount} of {count} lessons complete</span>
          {pending ? <LoaderGrid /> : !chapterEnd && isComplete && !next ?
            <Check size={20} aria-hidden="true" /> : <ArrowRight size={20} aria-hidden="true" />}
        </button>
        <div className="english-skip-actions" role="group" aria-label={fa ? "تمرین‌های ناتمام" : "Unfinished activities"}
          inert={!confirm} aria-hidden={!confirm || undefined}
          onKeyDown={event => {
            if (event.key === "Escape" && !pending) { event.stopPropagation(); closeConfirm(true); }
          }}>
          <p className="english-skip-message">{fa ? "تمرین این درس را هنوز کامل نکرده‌ای." : "You haven’t finished this lesson’s practice yet."}</p>
          <button type="button" className="english-focus-next" ref={keepButton} disabled={pending} onClick={() => closeConfirm(false)}>{fa ? "ادامهٔ تمرین" : "Keep practicing"}</button>
          <button type="button" className="subtle-button" disabled={pending} onClick={() => { void advance(true); }}>{fa ? "رد کردن" : "Skip"}</button>
        </div>
      </div>
    </div>
  </footer>;
  if (end && chapter) return <StudyEnding title={chapter.title} chapterTotal={chapter.count}
    lessons={end.complete} teachingLanguage={teachingLanguage} motion={motion} celebrate={end.celebrate}
    onFinish={next} finishLabel={nextLabel ?? (fa ? "فصل بعد" : "Next chapter")} onCourse={onCourse}
    onLesson={() => {
      setEnd(null);
      requestAnimationFrame(() => nextButton.current?.focus({ preventScroll: true }));
    }}
    extra={onPractice || onQuiz || buildingNext && !next ? <>
      {onPractice && <button type="button" className="subtle-button" onClick={onPractice}>
        <RotateCcw size={17} aria-hidden="true" />{fa ? "تمرین فصل" : "Practice chapter"}
      </button>}
      {onQuiz && <button type="button" className="subtle-button" onClick={onQuiz}>
        <ClipboardCheck size={17} aria-hidden="true" />{fa ? "آزمون فصل" : "Chapter quiz"}
      </button>}
      {buildingNext && !next && <span className="english-focus-building" role="status"><LoaderGrid />
        {fa ? "در حال آماده‌سازی فصل بعد" : "Preparing the next chapter"}
      </span>}
    </> : undefined} />;
  return <section className="english-focus" dir={direction} data-motion={motion ? undefined : "off"} data-arrival={arriving || undefined} aria-labelledby={uid + "-title"}>
      <LessonContent {...introduction} renderFocusedLayout={(reading, exercises) => <div className="english-focus-stage"
        data-has-activities={Boolean(chosen || exercises.length) || undefined}>
        <div className="english-focus-intro">
          <h1 id={`${uid}-title`} ref={headingRef} dir={direction} tabIndex={-1}><BidiText text={title} direction={direction} /></h1>
          {reading}
          {!chosen && exercises.length === 0 && dock}
        </div>
        {(chosen || exercises.length > 0) && <div className="english-focus-practice">
          {chosen && <InteractionCard variant="language" className="english-focus-work" label={multipleActivities ? "Activities" : "Activity"}>
          {multipleActivities && <div className="english-focus-tools">
            <div className="english-focus-tabs" role="tablist" aria-label="Lesson activities" ref={tabList}>
              <span className="english-selected-tab" aria-hidden="true" />
              {activities.map((item, index) => <button key={item.id} id={`${uid}-tab-${index}`} type="button" role="tab"
                data-english-tab={index} data-status={item.status} aria-selected={item.id === chosen.id} aria-controls={`${uid}-activity-${index}`}
                aria-label={`${index + 1}. ${item.title}${item.status === "complete" ? ", complete" : item.status === "skipped" ? ", skipped" : ""}`}
                tabIndex={item.id === chosen.id ? 0 : -1} onClick={() => chooseActivity(index)} onKeyDown={event => navigateTabs(event, index)}>
                {index + 1}
                {item.status === "complete" && <span className="english-tab-check"><Check size={10} aria-hidden="true" /></span>}
              </button>)}
            </div>
            <span className="english-focus-count" aria-hidden="true" dir="ltr"><strong>{chosenIndex + 1}</strong> / {activities.length}</span>
          </div>}
          {multipleActivities ? activities.map((item, index) => <div key={item.id} className="english-focus-activity"
            id={`${uid}-activity-${index}`} role="tabpanel" aria-labelledby={`${uid}-tab-${index}`} tabIndex={item.id === chosen.id ? 0 : undefined}
            hidden={item.id !== chosen.id} ref={item.id === chosen.id ? panel : undefined}>
            {item.id === chosen.id ? item.content(practiceStatus, nextActivity) : null}
          </div>) : <div className="english-focus-activity" ref={panel} tabIndex={-1}>{chosen.content(practiceStatus)}</div>}
          </InteractionCard>}
          {exercises.length > 0 && <section className="english-supplemental" aria-label={chosen ? "Additional practice" : "Practice"}>{exercises}</section>}
          {dock}
        </div>}
      </div>} />
  </section>;
}
