import { offlinePreview } from "./offlinePreview";
import { installIconTooltips } from "../../shared/ui/iconTooltips";
import { lazy, Suspense, useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, Bookmark, CircleAlert, ListChecks, X,
} from "lucide-react";
import { useSpeech } from "../features/study/useSpeech";
import { newCourseKey, useWorkspace } from "./useWorkspace";
import { useGlassChrome } from "../ui/useGlassChrome";
import { LoaderGrid } from "../ui/LoaderGrid";
import { readingDirection } from "../features/study/bidi";
import { BidiText } from "../features/study/BidiText";
import { Dialog, openFromButton } from "../ui/Dialog";
import { CourseLibrary } from "../features/courses/CourseLibrary";
import { reviewActionStyle } from "../../shared/practice/reviewControl";
import { courseChapters, lessonChapter } from "../../shared/practice/courseChapters";
import { LessonActions } from "../features/study/LessonActions";
import { LessonPicker } from "../features/study/LessonPicker";
import { ChapterOpening } from "../features/study/ChapterOpening";
import { CourseEnding } from "../features/study/CourseEnding";
import { courseReadyToFinish } from "../features/courses/buildRequests";
import { TutorLauncher } from "../features/study/TutorLauncher";
import { LessonTutor } from "../features/study/LessonTutor";
import { LessonSkeleton } from "../features/study/StudyFeedback";
import { InlinePractice } from "../features/practice/InlinePractice";
import { getRelativityExample } from "../features/practice/RelativityScene";
import { ProposalPanel } from "../features/study/ProposalPanel";
import { LessonCompletion } from "../features/study/LessonCompletion";
import { SavedPanel, SaveForm, saveCourseItem, savedItemsKey } from "../features/saved/SavedPanel";
import type { SavedItem, SaveItemInput } from "../../shared/contracts/study";
import { NewCourseDialog } from "../features/courses/NewCourseDialog";
import { CourseRevisionDialog, discardCourseRevisionDraft } from "../features/courses/CourseRevisionDialog";
import type { Course } from "../types";
import { coursePlanTitle, useCoursePlans } from "../features/courses/useCoursePlans";
import { CourseQuiz } from "../features/practice/CourseQuiz";
import { useWorkspacePreferences } from "../ui/useWorkspacePreferences";
import { OutputMuted, SoundButton, useWorkspaceSound } from "../ui/WorkspaceSound";

const loadLessonContent = () => import("../features/study/LessonContent");
const LessonContent = lazy(() => loadLessonContent().then((module) => ({ default: module.LessonContent })));
const WorkspaceSettings = lazy(() => import("../features/settings/WorkspaceSettings").then((module) => ({ default: module.WorkspaceSettings })));

export function App() {
  const query = useQueryClient();
  const work = useWorkspace();
  const [preferences, setPreferences] = useWorkspacePreferences();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const plans = useCoursePlans(work.createCourse);
  const { slot } = work;
  const { lesson } = slot;
  const lessonTitleText = lesson?.title ?? "";
  const lessonDirection = readingDirection(lessonTitleText);
  const course = work.courses.find((item) => item.id === work.selectedKey) ?? slot.data?.course ?? null;
  const lessonLanguage = "en";
  const courseName = course?.title ?? (work.selectedKey === newCourseKey ? "New course" : "Course");
  const storedLessons = slot.data?.lessons ?? [];
  const buildPaused = course?.buildState === "failed" || course?.buildState === "stopped";
  const settledCount = !buildPaused && course?.buildId === course?.id ? course?.buildSettled : null;
  const lessons = settledCount == null ? storedLessons : storedLessons.slice(Math.max(0, storedLessons.length - settledCount));
  const sound = useWorkspaceSound(
    preferences.soundscape === "auto" ? (work.studying ? "focus" : "mira") : preferences.soundscape,
    preferences.soundscape === "auto",
  );
  const voice = useSpeech(work.localVoice, !sound.enabled);
  function toggleSound() {
    if (sound.enabled) voice.stop();
    sound.toggle();
  }
  const savedAction = useRef<() => void>(null);
  const lessonPane = useRef<HTMLElement>(null);
  const lessonFocus = useRef<{ courseId: string; lessonId?: string; target?: string | null }>(null);
  const [lessonMotion, setLessonMotion] = useState<{ lessonId: string; direction: "next" | "previous" } | null>(null);
  const [newCourseOpen, setNewCourseOpen] = useState(false);
  const [holdEmptyLibrary, setHoldEmptyLibrary] = useState(false);
  const [activePlanId, setActivePlanId] = useState("");
  const [starterGoal, setStarterGoal] = useState<string>();
  const [parentCourseId, setParentCourseId] = useState<string>();
  const [revisionId, setRevisionId] = useState<string>();
  const [revisionIds, setRevisionIds] = useState<string[]>([]);
  const glass = useGlassChrome(work.studying);
  const [chatLesson, setChatLesson] = useState("");
  const [enteredChapters, setEnteredChapters] = useState<Set<string>>(() => new Set());
  const [chapterSelection, setChapterSelection] = useState<{ buildId: string; start: number; launched: boolean }>();
  const [ending, setEnding] = useState<{ courseId: string; celebrate: boolean }>();
  const chatOpen = Boolean(lesson && chatLesson === lesson.id && work.studying);
  const [addOpen, setAddOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizChapter, setQuizChapter] = useState<{ id: string; title: string; lessonNumbers: number[] }>();
  const [savedOpen, setSavedOpen] = useState(false);
  const [saveItem, setSaveItem] = useState<SaveItemInput | null>(null);
  const [savedTarget, setSavedTarget] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string; plan?: boolean } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const focusAfterDeletion = useRef(false);
  const isLoading = work.initializing || slot.loading;
  const hasLesson = Boolean(lesson?.title && (!slot.busy || lesson.body));
  const openingLesson = (isLoading || slot.busy) && !hasLesson;
  const index = lessons.findIndex((item) => item.id === lesson?.id);
  const lessonNumber = index >= 0 ? lessons.length - index : lessons.length + 1;
  const readyLesson = lesson && index >= 0 ? lesson : null;
  const openingPractice = readyLesson?.activities.findIndex((activity) => getRelativityExample(activity.html)) ?? -1;
  const outline = slot.build?.outline;
  const outlineBuildId = slot.build?.id;
  const upcomingStart = settledCount ?? slot.build?.ready ?? 0;
  const upcoming = outline && outlineBuildId ? outline.lessons.slice(upcomingStart).map((step, index) =>
    ({ ...step, chapter: lessonChapter(outline, outlineBuildId, upcomingStart + index) })) : [];
  const chapterIds = [...new Set([...lessons.toReversed(), ...upcoming].flatMap(step => step.chapter ? [step.chapter.id] : []))];
  const chapter = lesson?.chapter;
  const chapterOpening = chapterIds.length > 1 && hasLesson && !savedTarget && chapter?.position === 1 &&
    !enteredChapters.has(chapter.id) ? chapter : undefined;
  const hasBuildControl = Boolean(slot.build?.paced) && (slot.busy || slot.waiting || buildPaused);
  const finishingAll = Boolean(course?.buildFinishing);
  const buildActions = [];
  if (hasBuildControl && !finishingAll && !course?.buildChapterMode) buildActions.push({ label: "Build all lessons", run: work.finishBuild });
  if (buildPaused) buildActions.push({ label: course?.buildState === "stopped" ? "Resume build" : "Retry build", run: work.retryBuild });
  else if (slot.busy && slot.build) buildActions.push({ label: "Pause build", run: work.stop });
  const revision = course?.buildKind === "revision";
  const building = slot.busy ? {
    title: (revision ? slot.build?.outline?.lessons[slot.build.ready] : upcoming[0])?.title
      || slot.build?.previewTitle || ("Next lesson"),
    label: (revision ? "Revising" : "Building"),
  } : undefined;
  const buildNotice = work.queuedExtension ? "Extra lessons queued" : buildPaused || slot.waiting ? slot.status : "";
  const nextLesson = index > 0 ? lessons[index - 1] : undefined;
  const finishable = courseReadyToFinish(course) && !work.queuedExtension;
  const settlingCourse = Boolean(slot.busy && !revision && !work.queuedExtension && course?.buildTotal && course.buildTotal === course.lessonCount);
  const completedLessons = course?.completedLessonCount ?? 0;
  const showEnding = finishable && course?.id === ending?.courseId && completedLessons === course?.lessonCount;
  const nextTopic = course?.nextStep?.trim() || undefined;
  const manual = Boolean(course?.buildChapterMode && outline?.chapters && outline.chapters.length > 1 && outlineBuildId);
  const staged = manual && chapterSelection?.buildId === outlineBuildId ? chapterSelection : undefined;
  const pendingStart = staged?.start ?? (!readyLesson && manual ? 0 : undefined);
  const pendingChapter = outline && outlineBuildId && pendingStart !== undefined ?
    lessonChapter(outline, outlineBuildId, pendingStart) : undefined;
  const pendingRange = pendingStart !== undefined && outline ? courseChapters(outline).find(({ start }) => start === pendingStart) : undefined;
  const canOpenNextChapter = manual && !nextLesson && readyLesson && chapter?.position === chapter?.count &&
    upcoming[0]?.chapter?.position === 1 && (slot.waiting || buildPaused);
  const next = course && nextLesson ? () => open(course.id, nextLesson.id, null, preferences.motion) :
    canOpenNextChapter && outlineBuildId ? () => {
      setChatLesson("");
      setChapterSelection({ buildId: outlineBuildId, start: upcomingStart, launched: false });
    } : undefined;
  const draft = work.conversation.draft;

  const enterBuiltChapter = useEffectEvent((start: number) => {
    if (!work.studying || !course || !outline || !outlineBuildId) return;
    const first = lessons.at(-(start + 1));
    if (!first) return;
    const incoming = lessonChapter(outline, outlineBuildId, start);
    if (incoming) setEnteredChapters(previous => new Set(previous).add(incoming.id));
    open(course.id, first.id, null, preferences.motion);
  });
  useEffect(() => {
    if (staged?.launched && lessons.length > staged.start) enterBuiltChapter(staged.start);
  }, [staged, lessons.length]);

  useEffect(installIconTooltips, []);

  useEffect(() => {
    if (!saveStatus) return;
    const timeout = window.setTimeout(() => setSaveStatus(""), 3000);
    return () => window.clearTimeout(timeout);
  }, [saveStatus]);

  useEffect(() => {
    if (lessonPane.current) lessonPane.current.scrollTop = 0;
    window.scrollTo({ top: 0 });
  }, [work.studying, work.selectedKey, lesson?.id, showEnding]);

  useEffect(() => {
    if (work.studying) {
      void loadLessonContent().catch(() => {});
    } else {
      voice.stop();
      setAddOpen(false);
      setQuizOpen(false);
      setSavedOpen(false);
      setSaveItem(null);
    }
  }, [work.studying]);

  function openLibrary() {
    setSettingsOpen(false);
    setChatLesson("");
    setChapterSelection(undefined);
    setEnding(undefined);
    work.openLibrary();
    requestAnimationFrame(() => document.getElementById("library-title")?.focus({ preventScroll: true }));
  }

  function openBuilder(id: string = crypto.randomUUID(), parent?: string, goal?: string) {
    setHoldEmptyLibrary(!work.courses.length && !plans.drafts.length);
    setParentCourseId(parent ?? plans.drafts.find((item) => item.id === id)?.parentCourseId);
    setStarterGoal(goal);
    setActivePlanId(id);
    setNewCourseOpen(true);
  }

  function openRevision(target: Course) {
    setRevisionId(target.id);
    setRevisionIds((ids) => ids.includes(target.id) ? ids : [...ids, target.id]);
  }

  const focusLesson = useCallback((heading: HTMLHeadingElement | null) => {
    const request = lessonFocus.current;
    if (!heading || !request || !work.studying || isLoading || work.selectedKey !== request.courseId ||
        !lesson?.id || (request.lessonId && request.lessonId !== lesson.id)) return;
    lessonFocus.current = null;
    if (!request.target || !document.getElementById(request.target)) heading.focus({ preventScroll: true });
  }, [work.studying, work.selectedKey, isLoading, lesson?.id]);

  function open(id: string, lessonId?: string, target: string | null = null, animate = false) {
    setEnding(undefined);
    setChapterSelection(undefined);
    setSavedTarget(target);
    setSaveStatus("");
    voice.stop();
    voice.clearError();
    setChatLesson("");
    setAddOpen(false);
    const destination = lessonId ? lessons.findIndex((item) => item.id === lessonId) : -1;
    setLessonMotion(animate && lessonId && id === work.selectedKey && destination >= 0 && index >= 0 && destination !== index
      ? { lessonId, direction: destination < index ? "next" : "previous" } : null);
    lessonFocus.current = { courseId: id, lessonId, target };
    if (lessonId) void work.openCourse(id, lessonId);
    else void work.enterCourse(id);
  }

  function ask(question: string) {
    if (!question.trim() || slot.loading || work.queuedExtension) return;
    voice.stop();
    voice.clearError();
    setChatLesson("");
    setAddOpen(false);
    void work.ask(question);
  }

  function sendQuestion() {
    if (!readyLesson || !draft.trim() || isLoading) return;
    void work.askAbout(readyLesson, draft);
  }

  async function confirmDeletion() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      if (deleteTarget.plan) plans.discard(deleteTarget.id);
      else {
        if (await work.deleteCourse(deleteTarget.id)) {
          voice.stop();
          voice.clearError();
        }
        discardCourseRevisionDraft(deleteTarget.id);
        setRevisionIds((ids) => ids.filter((id) => id !== deleteTarget.id));
      }
      focusAfterDeletion.current = true;
      setDeleteTarget(null);
    } catch {
      setDeleteError("Unable to delete this course. Try again.");
    } finally {
      setDeleting(false);
    }
  }

  function dismissDelete() {
    setDeleteTarget(null);
    if (!focusAfterDeletion.current) return;
    focusAfterDeletion.current = false;
    const next = document.querySelector<HTMLButtonElement>(".library-course:not(:disabled)")
      ?? document.querySelector<HTMLButtonElement>(".new-course");
    next?.focus({ preventScroll: true });
  }

  function openSavedLesson(item: SavedItem) {
    savedAction.current = () => open(item.courseId, item.lessonId, item.blockId ? item.lessonId + "-" + item.blockId : null);
    setSavedOpen(false);
  }

  function askAboutSaved(item: SavedItem) {
    savedAction.current = () => {
      open(item.courseId, item.lessonId, item.blockId ? item.lessonId + "-" + item.blockId : null);
      setChatLesson(item.lessonId);
      work.attachSavedMaterial(item.lessonId, { id: item.id, heading: item.heading || item.lessonTitle });
    };
    setSavedOpen(false);
  }

  function runDialogAction(action: { current: (() => void) | null }) {
    const next = action.current;
    action.current = null;
    next?.();
  }

  function save(item: SaveItemInput) {
    setSaveStatus("");
    setSaveItem(item);
  }

  function announceSave() { setSaveStatus("Saved to this course."); }

  async function quickSave(item: SaveItemInput) {
    if (!course || readyLesson?.id !== item.lessonId) return false;
    setSaveStatus("");
    try {
      const { item: saved } = await saveCourseItem(course.id, item);
      query.setQueryData<{ items: SavedItem[] }>(savedItemsKey(course.id), (current) => current &&
        { items: [saved, ...current.items.filter(({ id }) => id !== saved.id)] });
      void query.invalidateQueries({ queryKey: savedItemsKey(course.id) });
      if (new URLSearchParams(location.search).get("course") === course.id) announceSave();
      return true;
    } catch {
      if (new URLSearchParams(location.search).get("course") === course.id) {
        setSaveStatus("Couldn’t save this item. Try again.");
      }
      return false;
    }
  }

  const page = work.studying ? "study" : "library";
  const numberedActivities = (readyLesson?.scenePlan?.count ?? 1) > 1;
  const practiceExamples = !offlinePreview && readyLesson ?
    (numberedActivities ? readyLesson.activities : readyLesson.activities.slice(0, 1)).map((activity, index) => ({
      title: activity.title,
      run: () => void work.buildPractice(readyLesson,
        "Create a harder transfer activity using a fresh situation. Use my recent attempts to focus on repeated mistakes.",
        numberedActivities ? index : undefined),
    })) : [];
  const lessonActions = {
    disabled: isLoading || !lessons.length,
    canAdd: Boolean(readyLesson) && !work.queuedExtension,
    onAdd: offlinePreview ? undefined : () => setAddOpen(true),
    onQuiz: offlinePreview ? undefined : () => { setQuizChapter(undefined); setQuizOpen(true); },
    practiceExamples,
    practiceBusy: work.practice.busy,
  };
  return <OutputMuted.Provider value={!sound.enabled}><div className="app-shell" ref={glass.shell} data-page={page} data-tutor-open={chatOpen || undefined}>
    <style>{reviewActionStyle}</style>
    <a className="skip-link" href={work.studying ? "#study-main" : "#library-title"}>Skip to content</a>
    {work.studying && <header className="top-bar workspace-bar">
      <div className="workspace-controls">
        <div className="workspace-brand">
          <a className="dashboard-back glass-surface" data-control="glass" data-glass href="/" aria-label="Back to dashboard" title="Back to dashboard" onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          openLibrary();
          }}><ArrowLeft size={19} aria-hidden="true" /></a>
        </div>
        <LessonPicker lessons={lessons} upcoming={revision ? [] : upcoming} lessonId={lesson?.id} building={building} courseTitle={courseName}
          onNext={!showEnding && !chapterOpening && !pendingChapter ? next : undefined} nextLabel={canOpenNextChapter ? "Next chapter" : undefined}
          buildActions={buildActions} notice={buildNotice} onCourses={openLibrary}
          onOpen={(id) => { if (course) open(course.id, id, null, preferences.motion); }} />
        <div className="workspace-actions" inert={chatOpen} aria-hidden={chatOpen || undefined}>
          {course && <div className="workspace-lesson-actions">
            <div className="workspace-desktop-actions">
              <SoundButton enabled={sound.enabled} onClick={toggleSound} />
              <button type="button" className="icon-button glass-surface" data-control="glass" data-glass aria-label="Saved" title="Saved"
                disabled={offlinePreview || isLoading}
                onClick={(event) => openFromButton(event, () => setSavedOpen(true))}><Bookmark size={19} /></button>
              <LessonActions {...lessonActions} />
            </div>
            <div className="workspace-mobile-actions">
              <LessonActions {...lessonActions} mobile={{
                soundEnabled: sound.enabled, onToggleSound: toggleSound, onCourses: openLibrary,
                savedDisabled: isLoading, onSaved: offlinePreview ? undefined : () => setSavedOpen(true),
                onNewCourse: offlinePreview ? undefined : () => {
                  work.openLibrary();
                  openBuilder();
                },
              }} />
            </div>
          </div>}
        </div>
      </div>
    </header>}

    {!work.studying ? <CourseLibrary courses={work.courses} drafts={plans.drafts} loading={work.initializing} error={work.libraryError} holdEmpty={holdEmptyLibrary}
      onNew={(parent) => openBuilder(undefined, parent)} onOpen={open} onRetry={work.retryBuild} onStop={work.stop} onOpenPlan={(id) => openBuilder(id)}
      onSettings={() => setSettingsOpen(true)} onRevise={openRevision}
      motion={preferences.motion} soundEnabled={sound.enabled} onToggleSound={toggleSound}
      onDeletePlan={(draft) => { setDeleteError(""); setDeleteTarget({ id: draft.id, title: coursePlanTitle(draft), plan: true }); }}
      onDelete={(item) => { setDeleteError(""); setDeleteTarget(item); }} /> : <div className="shell-body">
      <div className="main-area">
        <main id="study-main" tabIndex={-1} className="study" aria-label="Study workspace">
          <section id="lesson-pane" className="lesson-pane" aria-label="Lesson" aria-busy={openingLesson || undefined} ref={lessonPane}>
            <div className="lesson-inner">
              {!showEnding && <div className="lesson-toolbar">
                <span className="lesson-label" lang={lessonLanguage} title={courseName}><span className="lesson-course-name"><BidiText text={courseName} /></span>
                  {hasLesson && <small>{"Lesson"} {lessonNumber.toLocaleString(lessonLanguage)}</small>}</span>
              </div>}
              {showEnding && course ? <CourseEnding title={courseName} lessons={completedLessons}
                motion={preferences.motion} celebrate={Boolean(ending?.celebrate)} followUps={slot.data?.followUps} suggestion={nextTopic}
                onFinish={openLibrary} onFollowUp={!offlinePreview ? (goal) => {
                  openLibrary();
                  openBuilder(undefined, course.id, goal);
                } : undefined} /> : pendingChapter && pendingRange && course && outlineBuildId ? <ChapterOpening key={pendingChapter.id}
                chapter={pendingChapter} number={pendingRange.number} total={outline?.chapters?.length ?? 1}
                motion={preferences.motion} building={slot.busy} failure={buildPaused ? slot.status : undefined}
                onBack={readyLesson && staged ? () => setChapterSelection(undefined) : undefined}
                onBuild={async (instruction) => {
                  await work.startChapter(course.id, outlineBuildId, pendingRange.start, instruction);
                  setChapterSelection({ buildId: outlineBuildId, start: pendingRange.start, launched: true });
                }} /> : openingLesson ? <LessonSkeleton /> : chapterOpening && course ? <ChapterOpening key={chapterOpening.id}
                chapter={chapterOpening} number={chapterIds.indexOf(chapterOpening.id) + 1} total={chapterIds.length}
                motion={preferences.motion} onStart={() => {
                  lessonFocus.current = { courseId: course.id, lessonId: lesson?.id };
                  setEnteredChapters(previous => new Set(previous).add(chapterOpening.id));
                }} /> : hasLesson ? <Suspense key={lesson?.id} fallback={<LessonSkeleton />}><div className="lesson-flow"
                data-motion={lessonMotion?.lessonId === lesson?.id ? lessonMotion?.direction : undefined}>
                <h1 ref={focusLesson} tabIndex={-1} dir={lessonDirection}><BidiText text={lessonTitleText} direction={lessonDirection} /></h1>
                {lesson?.body && <LessonContent onReview={(prompt, answer, output) => {
                  setChatLesson(lesson.id);
                  return work.reviewTask(lesson, prompt, answer, output);
                }} lessonId={lesson.id} title={lessonTitleText} body={lesson.body} direction={lessonDirection}
                  openingPractice={openingPractice < 0 ? undefined : openingPractice}
                  references={slot.data?.references}
                  target={savedTarget} onSave={!offlinePreview && readyLesson ? save : undefined} onQuickSave={!offlinePreview && readyLesson ? quickSave : undefined}
                  practice={readyLesson ? readyLesson.activities.map((activity, activityIndex) =>
                    <InlinePractice key={activity.id ?? activityIndex} lesson={readyLesson} index={activityIndex} actions={work}
                      onCoach={(target, index, input, signal) => {
                        setChatLesson(target.id);
                        return work.review(target.id, input.answer, () => work.coach(target, index, input, signal));
                      }}
                      onQuickSave={offlinePreview ? undefined : quickSave} onSpeak={voice.speak} />) : undefined} />}
                {readyLesson && <footer className="lesson-finish">
                  {work.practice.inlineIndex === undefined && work.practice.busy && <span className="inline-status" role="status"><LoaderGrid />Preparing activity</span>}
                  {work.practice.inlineIndex === undefined && work.practice.error && <span className="inline-status" role="alert">{work.practice.error}</span>}
                  <LessonCompletion key={readyLesson.id} completed={Boolean(readyLesson.completed)}
                    buildingNext={!nextLesson && !revision && (work.queuedExtension || (Boolean(building) && (!slot.build?.outline || upcoming.length > 0)))}
                    onChange={completed => work.setLessonCompleted(readyLesson, completed)}
                    completesCourse={finishable && completedLessons + 1 === course?.lessonCount}
                    onFinishCourse={count => {
                      if (!course || !(finishable || settlingCourse) || (count ?? completedLessons + 1) !== course.lessonCount) return false;
                      setChatLesson("");
                      setEnding({ courseId: course.id, celebrate: true });
                      return true;
                    }}
                    onNext={next ?? (finishable && course && completedLessons === course.lessonCount ? () =>
                      setEnding({ courseId: course.id, celebrate: false }) : undefined)}
                    nextLabel={canOpenNextChapter ? "Next chapter" : finishable && !next && completedLessons === course?.lessonCount
                      ? "Course completion" : undefined} />
                  {!offlinePreview && chapter && chapterIds.length > 1 && chapter.position === chapter.count &&
                    <button className="subtle-button chapter-practice-action" type="button" onClick={() => {
                      const lessonNumbers = lessons.toReversed().flatMap((step, index) => step.chapter?.id === chapter.id ? [index + 1] : []);
                      setQuizChapter({ id: chapter.id, title: chapter.title, lessonNumbers });
                      setQuizOpen(true);
                    }}><ListChecks size={17} aria-hidden="true" />Chapter practice</button>}
                </footer>}
              </div></Suspense> : buildPaused ? <h1 dir={readingDirection(courseName)}><BidiText text={courseName} /></h1> :
                <div className="first-lesson">
                  <h1>{course ? courseName : "Courses"}</h1>
                  {!offlinePreview && !course && <button className="primary-button" type="button" onClick={() => {
                    work.openLibrary();
                    openBuilder();
                  }}>New course</button>}
                </div>}
            </div>
          </section>
          <div className="composer-dock" ref={glass.dock}>
            {slot.error && <div className="composer-error" role="alert">
              <CircleAlert size={17} /><span>{slot.error}</span>
              {slot.retry && <button type="button" className="subtle-button" onClick={() => ask(slot.retry)}>Retry</button>}
              <button type="button" className="icon-button" aria-label="Dismiss message" onClick={work.clearError}><X size={16} /></button>
            </div>}
            {voice.error && <div className="composer-error" role="status"><CircleAlert size={17} /><span>{voice.error}</span></div>}
            {readyLesson && !pendingChapter && !showEnding &&
              <TutorLauncher working={Boolean(work.conversation.pending)} open={chatOpen} motion={preferences.motion} onOpen={() => setChatLesson(readyLesson.id)} />
            }
          </div>
        </main>
      </div>
    </div>}
    {readyLesson && <LessonTutor lessonNumber={lessonNumber} lesson={readyLesson} courseName={courseName} open={chatOpen && !pendingChapter && !showEnding} onClose={() => setChatLesson("")}
      conversation={work.conversation} onChange={work.updateQuestion} onSend={sendQuestion} loading={isLoading}
      onRemoveSavedMaterial={() => work.removeSavedMaterial(readyLesson.id)}
      onNext={!draft && nextLesson && course ? () => open(course.id, nextLesson.id, null, preferences.motion) : undefined} />}
    {!offlinePreview && <>
    <Dialog title="Settings" className="workspace-settings-dialog" open={!work.studying && settingsOpen} onClose={() => setSettingsOpen(false)}>
      {settingsOpen && <Suspense fallback={<p className="settings-status" role="status">Opening settings…</p>}>
        <WorkspaceSettings settings={preferences} onChange={setPreferences} />
      </Suspense>}
    </Dialog>
    <NewCourseDialog key={"plan-" + activePlanId} open={!work.studying && !settingsOpen && newCourseOpen} defaults={preferences.course} initialGoal={starterGoal}
      draft={plans.drafts.find((draft) => draft.id === activePlanId)} onClose={() => setNewCourseOpen(false)}
      parents={work.courses.filter(({ lessonCount }) => lessonCount > 0)}
      parentCourseId={parentCourseId} onParentChange={setParentCourseId}
      onDirect={(goal, options) => plans.buildDirect(activePlanId, goal, options, parentCourseId)}
      onPreview={(goal, options, refinement) => plans.preview(activePlanId, goal, options, refinement, parentCourseId)}
      onApprove={() => plans.approve(activePlanId)} onAfterClose={() => {
        setHoldEmptyLibrary(false);
        if (document.activeElement !== document.body) return;
        const target = document.querySelector<HTMLElement>(`[data-course-id="${CSS.escape(activePlanId)}"] .library-course:not(:disabled)`)
          ?? document.querySelector<HTMLElement>(".new-course");
        target?.focus({ preventScroll: true });
      }} />
    {work.courses.filter(({ id }) => revisionIds.includes(id)).map((target) =>
      <CourseRevisionDialog key={"revision-" + target.id} course={target} open={revisionId === target.id && page === "library"}
        onClose={() => setRevisionId((id) => id === target.id ? undefined : id)} onQueued={work.applyLibraryBuild} />)}
    {course && <CourseQuiz key={"quiz-" + course.id + (quizChapter?.id ?? "")} courseId={course.id} lessonCount={lessons.length} chapter={quizChapter}
      language="en" open={work.studying && quizOpen} motion={preferences.motion}
      onClose={() => setQuizOpen(false)} record={work.record} coach={work.coach} speak={voice.speak} />}
    <Dialog title="Saved" lang={lessonLanguage}
      className="saved-dialog" open={Boolean(course && savedOpen)} onClose={() => setSavedOpen(false)}
      onAfterClose={() => runDialogAction(savedAction)}>
      {course && savedOpen && <SavedPanel key={course.id} courseId={course.id} lessons={lessons} lang={lessonLanguage}
        onOpenLesson={openSavedLesson} onAsk={askAboutSaved} />}
    </Dialog>
    <Dialog title="Save selection"
      lang={lessonLanguage} className="notebook-capture" open={Boolean(course && saveItem)} onClose={() => setSaveItem(null)}>
      {course && saveItem && <SaveForm courseId={course.id} input={saveItem} lang={lessonLanguage} onSaved={() => {
        setSaveItem(null);
        announceSave();
      }} />}
    </Dialog>
    <div className={saveStatus ? "notebook-toast glass-surface" : "screen-reader-only"} role="status" dir="auto">{saveStatus}</div>
    <Dialog title="Add lessons" open={work.studying && addOpen} onClose={() => setAddOpen(false)} footer={
      <div className="dialog-actions">
        <button type="button" className="secondary-button" onClick={() => {
          if ((slot.busy || slot.waiting) && course && lessons[0]) open(course.id, lessons[0].id);
          else ask("Continue");
        }}>Continue course</button>
        <button type="submit" form="add-lesson-form" className="primary-button" disabled={!slot.draft.trim() || work.queuedExtension}>Add lessons</button>
      </div>
    }>
      {addOpen && course && <ProposalPanel courseId={course.id} canSuggest={Boolean(work.memory.evidence?.some(item => !item.correct))} />}
      <form id="add-lesson-form" className="add-lessons-form" onSubmit={(event) => { event.preventDefault(); ask(slot.draft); }}>
        {(slot.busy || slot.waiting) && <p className="dialog-empty">These lessons will start after the current plan.</p>}
        <label htmlFor="add-lesson-topic">What should this course cover next?</label>
        <textarea id="add-lesson-topic" data-initial-focus rows={3} dir="auto" maxLength={3500}
          placeholder="A topic, skill, or project" value={slot.draft} onChange={(event) => work.updateDraft(event.target.value)} />
      </form>
    </Dialog>
    <Dialog title={deleteTarget ? <>Delete <bdi>{deleteTarget.title}</bdi>?</> : "Delete course?"}
      open={Boolean(deleteTarget)} busy={deleting} descriptionId="delete-course-description" onClose={() => setDeleteTarget(null)} onAfterClose={dismissDelete}>
      <p id="delete-course-description" className="dialog-empty">{deleteTarget?.plan
        ? "This discards the draft and stops any planning in progress."
        : "This permanently deletes the course, its lessons, practice history, and tutor memory."}</p>
      {deleteError && <p className="error-text" role="alert">{deleteError}</p>}
      <div className="dialog-actions">
        <button type="button" className="secondary-button" data-initial-focus disabled={deleting} onClick={() => setDeleteTarget(null)}>Cancel</button>
        <button type="button" className="danger-button" disabled={deleting} onClick={() => void confirmDeletion()}>
          {deleting ? "Deleting…" : "Delete course"}
        </button>
      </div>
    </Dialog>
    </>}
  </div></OutputMuted.Provider>;
}
