import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, ArrowRight, ArrowUp, Bookmark, CircleAlert, ClipboardCheck, Layers3, Plus, X,
} from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import { useSpeech } from "../features/study/useSpeech";
import { newCourseKey, useWorkspace } from "./useWorkspace";
import { useGlassChrome } from "../ui/useGlassChrome";
import { GlassLens } from "../ui/GlassLens";
import { LoaderGrid } from "../ui/LoaderGrid";
import { readingDirection } from "../features/study/bidi";
import { BidiText } from "../features/study/BidiText";
import { Dialog, openFromButton } from "../ui/Dialog";
import { CourseLibrary } from "../features/courses/CourseLibrary";
import { LessonPicker } from "../features/study/LessonPicker";
import { LessonSkeleton, LessonQuestions } from "../features/study/StudyFeedback";
import { InlinePractice } from "../features/practice/InlinePractice";
import { getRelativityExample } from "../features/practice/RelativityScene";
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

const CourseMemory = lazy(() => import("../features/study/CourseMemory").then((module) => ({ default: module.CourseMemory })));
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
  const sound = useWorkspaceSound(preferences.soundscape === "auto" ? (work.studying ? "focus" : "mira") : preferences.soundscape);
  const voice = useSpeech(work.localVoice, !sound.enabled);
  function toggleSound() {
    if (sound.enabled) voice.stop();
    sound.toggle();
  }
  const memoryAction = useRef<() => void>(null);
  const savedAction = useRef<() => void>(null);
  const lessonPane = useRef<HTMLElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const composerForm = useRef<HTMLFormElement>(null);
  const questionAnchor = useRef<HTMLDivElement>(null);
  const lessonFocus = useRef<{ courseId: string; lessonId?: string; target?: string | null }>(null);
  const [lessonMotion, setLessonMotion] = useState<{ lessonId: string; direction: "next" | "previous" } | null>(null);
  const [newCourseOpen, setNewCourseOpen] = useState(false);
  const [activePlanId, setActivePlanId] = useState("");
  const [parentCourseId, setParentCourseId] = useState<string>();
  const [revisionId, setRevisionId] = useState<string>();
  const [revisionIds, setRevisionIds] = useState<string[]>([]);
  const glass = useGlassChrome(work.studying);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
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
  const upcoming = slot.build?.outline?.lessons.slice(settledCount ?? slot.build.ready) ?? [];
  const hasBuildControl = Boolean(slot.build?.paced) && (slot.busy || slot.waiting || buildPaused);
  const finishingAll = Boolean(course?.buildFinishing) && slot.busy;
  const buildActions = [];
  if (hasBuildControl && !finishingAll) buildActions.push({ label: "Build all lessons", run: work.finishBuild });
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
  const draft = work.conversation.draft;
  const questionPending = Boolean(work.conversation.pending);

  useEffect(() => {
    if (!saveStatus) return;
    const timeout = window.setTimeout(() => setSaveStatus(""), 3000);
    return () => window.clearTimeout(timeout);
  }, [saveStatus]);

  useEffect(() => {
    if (lessonPane.current) lessonPane.current.scrollTop = 0;
    window.scrollTo({ top: 0 });
  }, [work.studying, work.selectedKey, lesson?.id]);

  useEffect(() => {
    if (!work.conversation.pending) return;
    questionAnchor.current?.scrollIntoView({ block: "nearest" });
  }, [work.conversation.pending]);

  useEffect(() => {
    if (work.studying) {
      void loadLessonContent().catch(() => {});
    } else {
      voice.stop();
      setMemoryOpen(false);
      setAddOpen(false);
      setQuizOpen(false);
      setSavedOpen(false);
      setSaveItem(null);
    }
  }, [work.studying]);

  function openLibrary() {
    setSettingsOpen(false);
    work.openLibrary();
    requestAnimationFrame(() => document.getElementById("library-title")?.focus({ preventScroll: true }));
  }

  function openBuilder(id: string = crypto.randomUUID(), parent?: string) {
    setParentCourseId(parent ?? plans.drafts.find((item) => item.id === id)?.parentCourseId);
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
    setSavedTarget(target);
    setSaveStatus("");
    voice.stop();
    voice.clearError();
    setMemoryOpen(false);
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
    setMemoryOpen(false);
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
  return <OutputMuted.Provider value={!sound.enabled}><div className="app-shell" ref={glass.shell} data-page={page}>
    <a className="skip-link" href={work.studying ? "#study-main" : "#library-title"}>Skip to content</a>
    {work.studying && <header className="top-bar workspace-bar">
      <div className="workspace-controls">
        <div className="workspace-brand">
          <a className="dashboard-back glass-surface" data-glass href="/" aria-label="Back to dashboard" title="Back to dashboard" onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          openLibrary();
          }}><ArrowLeft size={19} aria-hidden="true" /></a>
        </div>
        <LessonPicker lessons={lessons} upcoming={revision ? [] : upcoming} lessonId={lesson?.id} building={building}
          buildActions={buildActions} notice={buildNotice}
          onOpen={(id) => { if (course) open(course.id, id, null, preferences.motion); }} />
        <div className="workspace-actions">
          {course && <div className="workspace-lesson-actions glass-surface" data-glass>
            <SoundButton enabled={sound.enabled} onClick={toggleSound} />
            <button type="button" className="icon-button" aria-label="Course memory" title="Course memory" disabled={isLoading}
              onClick={(event) => openFromButton(event, () => setMemoryOpen(true))}><Layers3 size={18} /></button>
            <button type="button" className="icon-button" aria-label="Saved" title="Saved" disabled={isLoading}
              onClick={(event) => openFromButton(event, () => setSavedOpen(true))}><Bookmark size={19} /></button>
            <button type="button" className="icon-button" aria-label="Course quiz" title="Course quiz" disabled={isLoading || !lessons.length}
              onClick={(event) => openFromButton(event, () => setQuizOpen(true))}><ClipboardCheck size={19} /></button>
            {readyLesson && <button className="icon-button study-add-lesson" type="button" onClick={(event) => openFromButton(event, () => setAddOpen(true))}
              disabled={work.queuedExtension || isLoading} aria-label="Add lessons" aria-haspopup="dialog" title="Add lessons"><Plus size={20} /></button>}
            </div>}
        </div>
      </div>
    </header>}

    {!work.studying ? <CourseLibrary courses={work.courses} drafts={plans.drafts} loading={work.initializing} error={work.libraryError}
      onNew={(parent) => openBuilder(undefined, parent)} onOpen={open} onRetry={work.retryBuild} onStop={work.stop} onOpenPlan={(id) => openBuilder(id)}
      onSettings={() => setSettingsOpen(true)} onRevise={openRevision}
      motion={preferences.motion} soundEnabled={sound.enabled} onToggleSound={toggleSound}
      onDeletePlan={(draft) => { setDeleteError(""); setDeleteTarget({ id: draft.id, title: coursePlanTitle(draft), plan: true }); }}
      onDelete={(item) => { setDeleteError(""); setDeleteTarget(item); }} /> : <div className="shell-body">
      <div className="main-area">
        <main id="study-main" tabIndex={-1} className="study" aria-label="Study workspace">
          <section id="lesson-pane" className="lesson-pane" aria-label="Lesson" aria-busy={openingLesson || undefined} ref={lessonPane}>
            <div className="lesson-inner">
              <div className="lesson-toolbar">
                <span className="lesson-label" lang={lessonLanguage} title={courseName}><span className="lesson-course-name"><BidiText text={courseName} /></span>
                  {hasLesson && <small>{"Lesson"} {lessonNumber.toLocaleString(lessonLanguage)}</small>}</span>
              </div>
              {openingLesson ? <LessonSkeleton /> : hasLesson ? <Suspense key={lesson?.id} fallback={<LessonSkeleton />}><div className="lesson-flow"
                data-motion={lessonMotion?.lessonId === lesson?.id ? lessonMotion?.direction : undefined}>
                <h1 ref={focusLesson} tabIndex={-1} dir={lessonDirection}><BidiText text={lessonTitleText} direction={lessonDirection} /></h1>
                {lesson?.body && <LessonContent lessonId={lesson.id} title={lessonTitleText} body={lesson.body} direction={lessonDirection} language={lessonLanguage}
                  openingPractice={openingPractice < 0 ? undefined : openingPractice}
                  references={slot.data?.references?.map(({ url }) => url)}
                  target={savedTarget} onSave={readyLesson ? save : undefined} onQuickSave={readyLesson ? quickSave : undefined}
                  practice={readyLesson ? readyLesson.activities.map((activity, activityIndex) =>
                    <InlinePractice key={activity.id ?? activityIndex} lesson={readyLesson} index={activityIndex} actions={work}
                      onQuickSave={quickSave} onSpeak={voice.speak} />) : undefined} />}
                {readyLesson && <LessonQuestions lesson={readyLesson} language={lessonLanguage} actions={work} onSpeak={voice.speak} pending={work.conversation.pending}
                  preview={work.conversation.preview} anchor={questionAnchor} />}
                {readyLesson && <footer className="lesson-finish">
                  {work.practice.busy && <span className="inline-status" role="status"><LoaderGrid />Preparing activity</span>}
                  {work.practice.error && <span className="inline-status" role="alert">{work.practice.error}</span>}
                  <LessonCompletion key={readyLesson.id} completed={Boolean(readyLesson.completed)} lang={lessonLanguage}
                    onChange={(completed) => work.setLessonCompleted(readyLesson, completed)} />
                </footer>}
              </div></Suspense> : buildPaused ? <h1 dir={readingDirection(courseName)}><BidiText text={courseName} /></h1> :
                <div className="first-lesson">
                  <h1>{course ? courseName : "Courses"}</h1>
                  {!course && <button className="primary-button" type="button" onClick={() => {
                    work.openLibrary();
                    openBuilder();
                  }}>New course</button>}
                </div>}
            </div>
          </section>
          <div className="composer-dock" ref={glass.dock}>
            <GlassLens target={composerForm} />
            {slot.error && <div className="composer-error" role="alert">
              <CircleAlert size={17} /><span>{slot.error}</span>
              {slot.retry && <button type="button" className="subtle-button" onClick={() => ask(slot.retry)}>Retry</button>}
              <button type="button" className="icon-button" aria-label="Dismiss message" onClick={work.clearError}><X size={16} /></button>
            </div>}
            {work.conversation.error && <div className="composer-error" role="alert"><CircleAlert size={17} /><span>{work.conversation.error}</span></div>}
            {voice.error && <div className="composer-error" role="status"><CircleAlert size={17} /><span>{voice.error}</span></div>}
            {readyLesson && <div className="composer-row">
              <form ref={composerForm} className="composer glass-surface" data-glass
                onClick={(event) => { if (event.target === event.currentTarget) composer.current?.focus(); }}
                onSubmit={(event) => { event.preventDefault(); sendQuestion(); }}>
                <TextareaAutosize ref={composer} minRows={1} maxRows={5} dir="auto" aria-label="Ask about this lesson"
                  placeholder="Ask about this lesson…" maxLength={3500}
                  value={draft} onChange={(event) => work.updateQuestion(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.altKey && event.key === "ArrowRight" && !draft && nextLesson && course && !isLoading) {
                      event.preventDefault();
                      open(course.id, nextLesson.id);
                      return;
                    }
                    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      sendQuestion();
                    }
                  }} />

                <button className="send-button" type="submit" aria-label="Send lesson question"
                  disabled={isLoading || questionPending || !draft.trim()}>{questionPending ? <LoaderGrid /> : <ArrowUp size={20} />}</button>
              </form>
              {nextLesson && course && <button className="continue-button composer-next glass-surface" data-glass type="button"
                disabled={isLoading} aria-label="Next lesson" aria-keyshortcuts="Alt+ArrowRight" title="Next lesson · Alt + Right Arrow" onClick={(event) => open(course.id, nextLesson.id, null, event.detail > 0)}>
                <span>Next lesson</span><ArrowRight size={17} />
              </button>}
            </div>}
          </div>
        </main>
      </div>
    </div>}
    <Dialog title="Settings" className="workspace-settings-dialog" open={!work.studying && settingsOpen} onClose={() => setSettingsOpen(false)}>
      {settingsOpen && <Suspense fallback={<p className="settings-status" role="status">Opening settings…</p>}>
        <WorkspaceSettings settings={preferences} onChange={setPreferences} />
      </Suspense>}
    </Dialog>
    <NewCourseDialog key={"plan-" + activePlanId} open={!work.studying && !settingsOpen && newCourseOpen} defaults={preferences.course}
      draft={plans.drafts.find((draft) => draft.id === activePlanId)} onClose={() => setNewCourseOpen(false)}
      parents={work.courses.filter(({ lessonCount }) => lessonCount > 0)}
      parentCourseId={parentCourseId} onParentChange={setParentCourseId}
      onPreview={(goal, options, refinement) => plans.preview(activePlanId, goal, options, refinement, parentCourseId)}
      onApprove={() => plans.approve(activePlanId)} onAfterClose={() => {
        if (document.activeElement !== document.body) return;
        const target = document.querySelector<HTMLElement>(`[data-course-id="${CSS.escape(activePlanId)}"] .library-course:not(:disabled)`)
          ?? document.querySelector<HTMLElement>(".new-course");
        target?.focus({ preventScroll: true });
      }} />
    {work.courses.filter(({ id }) => revisionIds.includes(id)).map((target) =>
      <CourseRevisionDialog key={"revision-" + target.id} course={target} open={revisionId === target.id && page === "library"}
        onClose={() => setRevisionId((id) => id === target.id ? undefined : id)} onQueued={work.applyLibraryBuild} />)}
    {course && <CourseQuiz key={"quiz-" + course.id} courseId={course.id} lessonCount={lessons.length}
      language="en" open={work.studying && quizOpen}
      onClose={() => setQuizOpen(false)} record={work.record} coach={work.coach} speak={voice.speak} />}
    <Dialog title="Course memory" open={work.studying && memoryOpen} onClose={() => setMemoryOpen(false)}
      onAfterClose={() => runDialogAction(memoryAction)}>
      {memoryOpen && <Suspense fallback={<p className="dialog-empty" role="status">Opening course memory…</p>}><CourseMemory key={work.selectedKey} memory={work.memory} courseId={course?.id}
        onEvidence={(id) => {
          if (!course) return;
          memoryAction.current = () => open(course.id, id);
          setMemoryOpen(false);
        }}
        onForget={work.forget} /></Suspense>}
    </Dialog>
    <Dialog title="Saved" lang={lessonLanguage}
      className="saved-dialog" open={Boolean(course && savedOpen)} onClose={() => setSavedOpen(false)}
      onAfterClose={() => runDialogAction(savedAction)}>
      {course && savedOpen && <SavedPanel key={course.id} courseId={course.id} lang={lessonLanguage} onOpenLesson={openSavedLesson} />}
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
  </div></OutputMuted.Provider>;
}
