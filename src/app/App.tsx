import { TeacherSlot, ExerciseSlot, LessonEndTarget, LessonEnd } from "../features/live/LessonFlow";
import { DictatedField } from "../features/study/DictatedField";
import { lessonSpeechLanguages } from "../features/study/speechLanguages";
import { CourseAudio } from "../ui/CourseAudio";
import { courseLocked } from "../features/courses/buildRequests";
import { ReadingSettings } from "../ui/ReadingSettings";
import { ThemeButton } from "../ui/WorkspaceTheme";
import { lessonPracticeParts } from "../../shared/practice/slots";
import { coursePath } from "../features/study/coursePath";
import type { CourseOutline } from "../../shared/contracts/course";
import { LessonChecks } from "../features/study/LessonChecks";
import { offlinePreview } from "./offlinePreview";
import { installIconTooltips } from "../../shared/ui/iconTooltips";
import { lazy, Suspense, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { json, post } from "./apiClient";
import {
  ArrowLeft, ChevronLeft, ChevronRight, Bookmark, Map as CourseMapIcon, CircleAlert, ListChecks, X,
} from "lucide-react";
import { NarrationPlayer } from "../features/study/Narration";
import { useSpeech } from "../features/study/useSpeech";
import { newCourseKey, useWorkspace } from "./useWorkspace";
import { useGlassChrome } from "../ui/useGlassChrome";
import { readingDirection } from "../features/study/bidi";
import { BidiText } from "../features/study/BidiText";
import { Dialog, openFromButton } from "../ui/Dialog";
import { CourseLibrary } from "../features/courses/CourseLibrary";
import { reviewActionStyle } from "../../shared/practice/reviewControl";
import { courseChapters, lessonChapter, type LessonChapter } from "../../shared/practice/courseChapters";
import { ChapterOpening } from "../features/study/ChapterOpening";
import { StudyEnding } from "../features/study/StudyEnding";
import { courseReadyToFinish } from "../features/courses/buildRequests";
import { LessonActivity, createLessonActivity } from "../features/live/lessonActivity";
import { LessonQuestions, LessonSkeleton } from "../features/study/StudyFeedback";
import { InlinePractice } from "../features/practice/InlinePractice";
import { ActivityLoading } from "../features/practice/ActivityLoading";
import { ActivityRevisionDialog } from "../features/practice/ActivityRevisionDialog";
import { getRelativityExample } from "../features/practice/RelativityScene";
import { ProposalPanel } from "../features/study/ProposalPanel";
import { LessonCompletion } from "../features/study/LessonCompletion";
import { SavedPanel, SaveForm, saveCourseItem, savedItemsKey } from "../features/saved/SavedPanel";
import { englishNotebookKey, recordEnglishNotebookEncounter, saveEnglishNotebookEntry } from "../features/saved/EnglishNotebook";
import { studyLanguageForCourse, studyLanguageName, type EnglishNotebookEncounter, type EnglishNotebookSave,
  type EnglishNotebookSource } from "../../shared/contracts/englishNotebook";
import type { SavedItem, SaveItemInput } from "../../shared/contracts/study";
import type { Activity, Course } from "../types";
import { coursePlanTitle, discardCourseRevisionDraft, useCoursePlans } from "../features/courses/useCoursePlans";
import { ChapterAssessmentAction } from "../features/study/ChapterAssessmentAction";
import { programmingActivityIcon } from "../features/programming/ProgrammingActivityIcon";
import { ProgrammingProgress } from "../features/programming/ProgrammingProgress";
import { ProgrammingWorkshop } from "../features/programming/ProgrammingWorkshop";
import { useEnglishStudy } from "../features/english/useEnglishStudy";
import { workspaceStorage } from "./workspaceStorage";
import { requiresEnglishActivityCompletion, type EnglishActivityProgress, type EnglishStudyPurpose } from "../../shared/subjectModules/english/study";
import { z } from "zod";
import { useWorkspacePreferences } from "../ui/useWorkspacePreferences";
import { AnswerFeedback, ConversationAudio, OutputMuted, useWorkspaceSound } from "../ui/WorkspaceSound";

import type { LiveEntry } from "../../shared/contracts/live";
const LiveClass = lazy(() => import("../features/live/LiveClass"));
const CourseMap = lazy(() => import("../features/live/CourseMap").then(module => ({ default:module.CourseMap })));
const loadCourseBuilder = () => import("../features/courses/NewCourseDialog");
const prepareBuilder = () => { void loadCourseBuilder().catch(() => {}); };
const NewCourseDialog = lazy(() => loadCourseBuilder().then(({ NewCourseDialog }) => ({ default: NewCourseDialog })));
const CourseRevisionDialog = lazy(() => import("../features/courses/CourseRevisionDialog").then(module => ({ default: module.CourseRevisionDialog })));
const CourseQuiz = lazy(() => import("../features/practice/CourseQuiz").then(module => ({ default: module.CourseQuiz })));
const ArrayChapterAssessment = lazy(() => import("../features/programming/ArrayChapterAssessment").then(module => ({ default: module.ArrayChapterAssessment })));
const loadLessonContent = () => import("../features/study/LessonContent");
const LessonContent = lazy(() => loadLessonContent().then((module) => ({ default: module.LessonContent })));
const EnglishFocusLesson = lazy(() => import("../features/english/EnglishFocusLesson").then(module => ({ default: module.EnglishFocusLesson })));
const EnglishStudyProgressDialog = lazy(() => import("../features/english/EnglishStudyProgressDialog")
  .then(module => ({ default: module.EnglishStudyProgressDialog })));
const englishDraftSchema = z.json();
const WorkspaceSettings = lazy(() => import("../features/settings/WorkspaceSettings").then((module) => ({ default: module.WorkspaceSettings })));
const VoiceSettingsPanel = lazy(() => import("../features/settings/VoiceSettings").then((module) => ({ default: module.VoiceSettingsPanel })));

// Defer the first mount, then keep drafts, pending requests and native dialog close/focus behavior intact.
function DeferredDialog({ open, children }: { open: boolean; children: ReactNode }) {
  const [visited, setVisited] = useState(open);
  useEffect(() => { if (open) setVisited(true); }, [open]);
  return open || visited ? <Suspense fallback={null}>{children}</Suspense> : null;
}

function isVisualPractice(activity: Activity) {
  return activity.validation?.keyCheck === "scene-build-incomplete" ||
    (activity.validation?.state !== "fallback" && Boolean(activity.scene || activity.recipe?.visual || getRelativityExample(activity.html)));
}

export function App() {
  const query = useQueryClient();
  const work = useWorkspace();
  const [preferences, setPreferences] = useWorkspacePreferences();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [live,setLive] = useState<LiveEntry>();
  const [showMap,setShowMap] = useState(false);
  const [liveQuestion,setLiveQuestion] = useState<{lessonId:string; text:string} | {lessonId:string; boardId:string} | {lessonId:string; savedItemId:string; heading:string}>();
  const earlierQuestions = useRef<HTMLDivElement>(null);
  const [requestedMap,setRequestedMap] = useState<string>();
  const [advance,setAdvance] = useState<{ course:string; lesson:string }>();
  const [advanceError,setAdvanceError] = useState("");
  const [openingPlan,setOpeningPlan] = useState<string>();
  const plans = useCoursePlans(async (goal,options,outline,id,parent) => {
    const failure = await work.createCourse(goal,options,outline,id,parent);
    if (!failure && options.live && !options.buildAll && options.language !== "fa") {
      setOpeningPlan(id);
    }
    return failure;
  });
  const { slot } = work;
  const { lesson } = slot;
  const activity = useMemo(createLessonActivity,[lesson?.id]);
  const lessonTitleText = lesson?.title ?? "";
  const course = work.courses.find((item) => item.id === work.selectedKey) ?? slot.data?.course ?? null;
  const teachingLanguage = course?.teachingLanguage === "fa" ? "fa" : "en";
  const lessonDirection = teachingLanguage === "fa" ? "rtl" : readingDirection(lessonTitleText);
  const studyLanguage = studyLanguageForCourse(course) ?? undefined;
  const languageName = studyLanguage ? studyLanguageName(studyLanguage) : "";
  const subjectModules = useQuery({ queryKey: ["subject-modules"], enabled: Boolean(studyLanguage),
    queryFn: ({ signal }) => json<{ modules: { id: string; capabilities?: { focusedStudy?: boolean } }[] }>("/api/subject-modules", { signal }), staleTime: 45_000 });
  const focusedEnglish = course?.subjectModule?.id === "english" &&
    Boolean(subjectModules.data?.modules.some(module => module.id === "english" && module.capabilities?.focusedStudy));
  const englishCapabilityPending = course?.subjectModule?.id === "english" && subjectModules.isPending;
  const englishNotebook = !offlinePreview && Boolean(studyLanguage) && subjectModules.data?.modules.some(module => module.id === "english");
  const englishEncounter = useCallback((input: EnglishNotebookEncounter) => {
    if (englishNotebook && course) void recordEnglishNotebookEncounter(course.id, input).catch(() => {});
  }, [course?.id, englishNotebook]);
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
  const speechLanguages = useMemo(() => lessonSpeechLanguages(lesson?.body ?? "", studyLanguage, teachingLanguage),
    [lesson?.body, studyLanguage, teachingLanguage]);
  const voice = useSpeech(work.localVoice, false, speechLanguages);
  // Older language exercises used the teaching locale for their example audio.
  function speakExample(text: string, locale?: string) {
    const inherited = !locale || locale.split("-")[0] === teachingLanguage;
    return voice.speak(text, inherited && studyLanguage ? studyLanguage : locale);
  }
  function toggleSound() {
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
  const [chapterSelection, setChapterSelection] = useState<{ buildId: string; start: number; launched: boolean }>();
  const [ending, setEnding] = useState<{ courseId: string; celebrate: boolean; chapterId?: string }>();
  const [courseArrival, setCourseArrival] = useState<string>();
  const courseDeparture = useRef<Animation>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addChapter, setAddChapter] = useState<LessonChapter>();
  const mapTrigger = useRef<HTMLButtonElement>(null);
  const [activityRevision, setActivityRevision] = useState<{ lessonId: string; index: number; activityId?: string; title: string }>();
  const [quizOpen, setQuizOpen] = useState(false);
  const [arrayAssessmentOpen, setArrayAssessmentOpen] = useState(false);
  const [quizChapter, setQuizChapter] = useState<{ id: string; title: string; lessonNumbers: number[]; kind?: "lesson"; purpose?: EnglishStudyPurpose }>();
  const [englishProgressOpen, setEnglishProgressOpen] = useState(false);
  const [englishAutoAdvance, setEnglishAutoAdvance] = useState(() => workspaceStorage.getItem("vulkan-english-auto-advance") === "true");
  const recentlyCompletedEnglish = useRef<string>(null);
  const [savedOpen, setSavedOpen] = useState(false);
  const [lessonNotes, setLessonNotes] = useState(false);
  const [noteTarget, setNoteTarget] = useState<HTMLDivElement | null>(null);
  const [stepTarget, setStepTarget] = useState<HTMLDivElement | null>(null);
  const [exerciseTarget,setExerciseTarget] = useState<HTMLDivElement | null>(null);
  const [endTarget, setEndTarget] = useState<HTMLDivElement | null>(null);
  const [teacherAudio, setTeacherAudio] = useState(()=>workspaceStorage.getItem("live/read-lessons") !== "off");
  const [speakerReady,setSpeakerReady] = useState(false);
  useEffect(() => {
    if (!openingPlan) return;
    const pending = work.courses.find(item=>item.id===openingPlan);
    if (work.studying || live || settingsOpen || activePlanId !== openingPlan ||
        pending?.buildState==="stopped" || pending?.buildState==="failed") {
      setOpeningPlan(undefined);
      return;
    }
    if (newCourseOpen || !pending?.lessonCount || courseLocked(pending)) return;
    setOpeningPlan(undefined);
    open(pending.id);
  },[openingPlan,work.courses,work.studying,live,settingsOpen,activePlanId,newCourseOpen]);
  function notebook(notes: boolean) {
    setLessonNotes(notes);
    setSavedOpen(true);
  }
  const [saveItem, setSaveItem] = useState<SaveItemInput | null>(null);
  const [savedTarget, setSavedTarget] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string; plan?: boolean } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const focusAfterDeletion = useRef(false);
  const isLoading = work.initializing || slot.loading;
  const hasLesson = Boolean(lesson?.title && (!slot.busy || lesson.body));
  const openingLesson = (isLoading || slot.busy) && !hasLesson || englishCapabilityPending && hasLesson;
  const index = lessons.findIndex((item) => item.id === lesson?.id);
  const lessonNumber = index >= 0 ? lessons.length - index : lessons.length + 1;
  const readyLesson = lesson && index >= 0 ? lesson : null;
  const englishStudy = useEnglishStudy(focusedEnglish && work.studying ? course?.id : undefined,
    focusedEnglish && work.studying ? readyLesson?.id : undefined);
  const openingPractice = readyLesson?.activities.findIndex((activity) => getRelativityExample(activity.html)) ?? -1;
  const outline = slot.build?.outline;
  const outlineBuildId = slot.build?.id;
  const revision = course?.buildKind === "revision";
  const buildingActivity = Boolean(!revision && slot.busy && lesson?.scenePlan && !lesson.activities.length);
  const plannedScene = outlineBuildId === course?.id && outline?.lessons[lessonNumber - 1]?.scenePlan;
  const hasEnglishProfile = course?.subjectModule?.id === "english";
  const programmingCourse = course?.subjectModule?.id === "programming";
  const usesEnglishVisual = (kind?: string) => hasEnglishProfile && (kind === "tense-timeline" || kind === "focus");
  const visualPractice = buildingActivity ? [Boolean(plannedScene &&
    (plannedScene.scene || plannedScene.sceneSlots?.length || usesEnglishVisual(plannedScene.kind)))] :
    readyLesson?.activities.map(activity => isVisualPractice(activity) || (activity.validation?.state !== "fallback" &&
      (usesEnglishVisual(activity.recipe?.kind) || (hasEnglishProfile && Boolean(activity.recipe?.task1)))));
  // Match the roadmap to the same snapshot as the openable lessons during feed updates.
  const viewedBuild = slot.data?.build;
  const upcomingStart = outlineBuildId === course?.id ? lessons.length :
    viewedBuild?.id === outlineBuildId ? viewedBuild?.ready ?? 0 : 0;
  const targetChapter = slot.build?.options?.targetChapter;
  const upcoming = !revision && outline && outlineBuildId ? outline.lessons.slice(upcomingStart).map((step, index) =>
    ({ ...step, chapter: targetChapter ? { ...targetChapter, count: targetChapter.count + 1, position: targetChapter.count + 1 } :
      lessonChapter(outline, outlineBuildId, upcomingStart + index) })) : [];
  const {data:branches} = useQuery({
    queryKey:["live-branches",course?.id],
    enabled:Boolean(showMap && course && !offlinePreview),
    queryFn:({signal})=>json<{id:string;lessonId:string;title:string}[]>(
      "/api/live/branches?courseId="+encodeURIComponent(course!.id),{signal}),
    staleTime:0, retry:1,
  });
  // Revisions and chapter additions have partial plans. The saved lessons
  // are the source of truth for the route in those courses.
  const mapPlan = useMemo(() => {
    if (!showMap || !course) return;
    const {chapters,rows} = coursePath(lessons,upcoming);
    if (outline && !revision && outlineBuildId === course.id && outline.lessons.length >= lessons.length)
      return {outline: outline.references?.length ? outline : { ...outline, references:slot.data?.references },rows};
    if (!rows.length) return;
    const savedById = new Map(lessons.map(lesson=>[lesson.id,lesson]));
    const reconstructed: CourseOutline = {
      title: course.title, goal: course.goal || course.title, followUps:[], references:slot.data?.references,
      chapters: chapters.map(({chapter,rows})=>({ title:chapter?.title || course.title,
        objective:chapter?.objective || course.goal || course.title, lessonCount:rows.length })),
      lessons: rows.map(row=>({title:row.title, objective:row.objective || row.title, nextStep:row.objective || row.title, practiceBrief:""})),
    };
    return {outline:reconstructed, rows, alignedLessons:rows.map(row=>row.id ? savedById.get(row.id) : undefined)};
  },[showMap,course,outline,revision,outlineBuildId,lessons,upcoming,slot.data?.references]);
  const chapter = lesson?.chapter;
  const arrayWorkshop = programmingCourse && readyLesson?.activities.length === 2 &&
    readyLesson.activities.every(activity => activity.recipe?.kind === "array-lab");
  // Group adjacent full labs. Keep authored inline anchors exactly where the lesson puts them.
  const workshop = arrayWorkshop || (programmingCourse && readyLesson && readyLesson.activities.length > 1 &&
    readyLesson.activities.length <= 4 && visualPractice?.every(Boolean) &&
    !lessonPracticeParts(readyLesson.body).some(part => "practiceIndex" in part && (part.compact || part.practiceIndex !== null)));
  const arrayChapterId = programmingCourse && course.referenceChapter === "arrays-v1" ? course.id + ":1" : undefined;
  const arrayChapterEnd = arrayChapterId && chapter?.id === arrayChapterId && chapter.position === chapter.count;
  const lessonChapterEnd = chapter && chapter.position === chapter.count ? chapter : undefined;
  const hasBuildControl = Boolean(slot.build?.paced) && (slot.busy || slot.waiting || buildPaused);
  const finishingAll = Boolean(course?.buildFinishing);
  const buildActions = [];
  if (hasBuildControl && !course?.buildLive && !finishingAll && !course?.buildChapterMode) buildActions.push({ label: "Build all lessons", run: work.finishBuild });
  if (buildPaused) buildActions.push({ label: course?.buildState === "stopped" ? "Resume build" : "Retry build", run: work.retryBuild });
  else if (slot.busy && slot.build) buildActions.push({ label: "Pause build", run: work.stop });
  const nextBuildStatus = slot.busy ? (course?.buildState === "queued" ?
    (teachingLanguage === "fa" ? "در صف" : "Queued") : (teachingLanguage === "fa" ? "در حال ساخت" : "Building")) :
    buildPaused ? (course?.buildState === "stopped" ? (teachingLanguage === "fa" ? "ساخت متوقف شد" : "Build paused") :
      (teachingLanguage === "fa" ? "ساخت ناموفق بود" : "Build failed")) : undefined;
  const activeBuildNotice = revision ? "Revising lessons…" : outline ? "Finishing lessons…" : "Preparing the course outline…";
  const buildNotice = work.queuedExtension ? "Extra lessons queued" : buildPaused || slot.waiting ? slot.status :
    slot.busy && !upcoming.length ? activeBuildNotice : "";
  // Share the lesson's own completion checks with the live teacher and header.
  function advanceLesson() {
    const action = lessonPane.current?.querySelector<HTMLButtonElement>("[data-lesson-advance]");
    if (!action || action.disabled) return;
    if (!action.inert) action.click();
    requestAnimationFrame(() => {
      if (action.inert) action.closest(".lesson-completion")?.scrollIntoView({ block:"nearest" });
    });
  }
  const previousLesson = index >= 0 ? lessons[index + 1] : undefined;
  const nextLesson = index > 0 ? lessons[index - 1] : undefined;
  const finishable = courseReadyToFinish(course) && !work.queuedExtension;
  const settlingCourse = Boolean(slot.busy && !revision && !work.queuedExtension && course?.buildTotal && course.buildTotal === course.lessonCount);
  const completedLessons = course?.completedLessonCount ?? 0;
  const courseComplete = Boolean(finishable && course && completedLessons === course.lessonCount);
  const nextCourse = courseComplete && course ? work.courses.find(candidate => candidate.lessonCount > 0 &&
    candidate.completedLessonCount !== candidate.lessonCount &&
    candidate.parentCourseId === course.id) : undefined;
  const chapterEnding = Boolean(lessonChapterEnd && ending?.chapterId === lessonChapterEnd.id);
  const showEnding = course?.id === ending?.courseId &&
    (chapterEnding || (finishable && completedLessons === course?.lessonCount));
  const nextTopic = course?.nextStep?.trim() || undefined;
  const manual = Boolean(course?.buildChapterMode && outline?.chapters && outline.chapters.length > 1 && outlineBuildId);
  const staged = manual && chapterSelection?.buildId === outlineBuildId ? chapterSelection : undefined;
  const pendingStart = staged?.start ?? (!readyLesson && manual ? 0 : undefined);
  const pendingChapter = outline && outlineBuildId && pendingStart !== undefined ?
    lessonChapter(outline, outlineBuildId, pendingStart) : undefined;
  // Keep the authored exercise mounted while the tutor answers. Navigating
  // to a saved lesson restores its own live notes, board and draft.
  const liveLesson = !offlinePreview && work.studying && !live && !pendingChapter && !showEnding &&
    !openingLesson && course && readyLesson?.courseId === course.id ? readyLesson : null;
  useEffect(() => {
    if (!requestedMap || requestedMap !== course?.id || !liveLesson) return;
    setShowMap(true);
    setRequestedMap(undefined);
  },[requestedMap,course?.id,liveLesson]);
  const pendingRange = pendingStart !== undefined && outline ? courseChapters(outline).find(({ start }) => start === pendingStart) : undefined;
  const canOpenNextChapter = manual && !nextLesson && readyLesson && chapter?.position === chapter?.count &&
    upcoming[0]?.chapter?.position === 1 && (slot.waiting || buildPaused);
  function requestStep() {
    if (!course?.buildId || !readyLesson || advance) return;
    setAdvanceError("");
    setAdvance({course:course.id,lesson:readyLesson.id});
    void work.continueLive(course.id,course.buildId,readyLesson.id).catch(() => {
      setAdvance(undefined); setAdvanceError("Couldn’t prepare the next step. Try Continue again.");
    });
  }
  useEffect(() => {
    if (!advance) return;
    if (!work.studying || course?.id!==advance.course || readyLesson?.id!==advance.lesson || buildPaused) {
      setAdvance(undefined); return;
    }
    if (nextLesson && !live) {
      setAdvance(undefined);
      open(course.id,nextLesson.id,null,preferences.motion);
    }
  }, [advance,course?.id,readyLesson?.id,nextLesson?.id,work.studying,buildPaused,live]);
  const canContinueLive = course?.buildLive && slot.waiting && readyLesson && upcoming.length && !advance;
  const next = course && nextLesson ? () => open(course.id, nextLesson.id, null, preferences.motion) :
    canContinueLive ? requestStep : canOpenNextChapter && outlineBuildId ? () => {
      setChapterSelection({ buildId: outlineBuildId, start: upcomingStart, launched: false });
    } : undefined;
  function teachHere(question:string) {
    if (!liveLesson) return;
    voice.stop();
    setLiveQuestion({lessonId:liveLesson.id,text:question.slice(0,3500)});
  }

  const enterBuiltChapter = useEffectEvent((start: number) => {
    if (!work.studying || !course || !outline || !outlineBuildId) return;
    const first = lessons.at(-(start + 1));
    if (!first) return;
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
      setActivityRevision(undefined);
      setQuizOpen(false);
      setArrayAssessmentOpen(false);
      setEnglishProgressOpen(false);
      setSavedOpen(false);
      setSaveItem(null);
    }
  }, [work.studying]);

  function openLibrary() {
    setRequestedMap(undefined);
    setLiveQuestion(undefined);
    setShowMap(false);
    courseDeparture.current?.cancel();
    setCourseArrival(undefined);
    setSettingsOpen(false);
    setChapterSelection(undefined);
    setEnding(undefined);
    work.openLibrary();
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) {
        document.getElementById("library-title")?.focus({ preventScroll: true });
      }
    });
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
    setLiveQuestion(undefined);
    setShowMap(false);
    courseDeparture.current?.cancel();
    setCourseArrival(undefined);
    setEnding(undefined);
    setChapterSelection(undefined);
    setSavedTarget(target);
    setSaveStatus("");
    voice.stop();
    voice.clearError();
    setAddOpen(false);
    setActivityRevision(undefined);
    setArrayAssessmentOpen(false);
    const destination = lessonId ? lessons.findIndex((item) => item.id === lessonId) : -1;
    setLessonMotion(animate && lessonId && id === work.selectedKey && destination >= 0 && index >= 0 && destination !== index
      ? { lessonId, direction: destination < index ? "next" : "previous" } : null);
    lessonFocus.current = { courseId: id, lessonId, target };
    if (lessonId) void work.openCourse(id, lessonId);
    else void work.enterCourse(id);
  }

  function advanceFromEnding(destination: () => void, id: string) {
    if (courseDeparture.current) return;
    const arrive = () => { destination(); setCourseArrival(id); };
    sound.transition();
    const surface = lessonPane.current?.querySelector<HTMLElement>(".lesson-inner");
    if (!preferences.motion || matchMedia("(prefers-reduced-motion: reduce)").matches || !surface?.animate) { arrive(); return; }
    const style = getComputedStyle(surface);
    const animation = surface.animate([{ opacity: 1 }, { opacity: 0, transform: "translateY(-6px)" }],
      { duration: 130, easing: style.getPropertyValue("--ease-out").trim() || "ease-out" });
    courseDeparture.current = animation;
    void animation.finished.then(arrive, () => {}).finally(() => { courseDeparture.current = null; });
  }

  function ask(question: string, chapterId?: string, oneLesson = false) {
    if (!question.trim() || slot.loading || work.queuedExtension) return;
    voice.stop();
    voice.clearError();
    setAddOpen(false);
    void work.ask(question, oneLesson ? { lessonCount: 1, lessonCountMode: "exact", buildAll: true } : undefined, chapterId);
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
        void query.invalidateQueries({queryKey:["live-sessions"]});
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
    const next = document.querySelector<HTMLButtonElement>(".library-collection:not([inert]) .library-course:not(:disabled)")
      ?? document.querySelector<HTMLButtonElement>(".new-course");
    next?.focus({ preventScroll: true });
  }

  function openSavedLesson(item: SavedItem) {
    savedAction.current = () => open(item.courseId, item.lessonId, item.blockId ? item.lessonId + "-" + item.blockId : null);
    setSavedOpen(false);
  }

  function openEnglishSource(source: EnglishNotebookSource) {
    const { courseId, lessonId, blockId } = source;
    if (!courseId || !lessonId) return;
    savedAction.current = () => open(courseId, lessonId, blockId ? `${lessonId}-${blockId}` : null);
    setSavedOpen(false);
  }

  function askAboutSaved(item: SavedItem) {
    savedAction.current = () => {
      open(item.courseId, item.lessonId, item.blockId ? item.lessonId + "-" + item.blockId : null);
      setLiveQuestion({lessonId:item.lessonId,savedItemId:item.id,heading:item.heading || item.lessonTitle});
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
      query.setQueryData<{ items: SavedItem[]; englishNotebook?: boolean }>(savedItemsKey(course.id), (current) => current &&
        { ...current, items: [saved, ...current.items.filter(({ id }) => id !== saved.id)] });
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

  async function saveEnglish(item: EnglishNotebookSave) {
    if (!englishNotebook || !course || readyLesson?.id !== item.lessonId) return false;
    setSaveStatus("");
    try {
      await saveEnglishNotebookEntry(course.id, item);
      void query.invalidateQueries({ queryKey: englishNotebookKey });
      if (new URLSearchParams(location.search).get("course") === course.id) setSaveStatus("Saved to your notebook.");
      return true;
    } catch {
      if (new URLSearchParams(location.search).get("course") === course.id) setSaveStatus("Couldn’t save to your notebook. Try again.");
      return false;
    }
  }

  const page = work.studying ? "study" : "library";
  const numberedActivities = (readyLesson?.scenePlan?.count ?? 1) > 1;
  const activityRevisions = !offlinePreview && readyLesson ?
    (numberedActivities ? readyLesson.activities : readyLesson.activities.slice(0, 1)).map((activity, index) => ({
      title: activity.title,
      run: () => setActivityRevision({ lessonId: readyLesson.id, activityId: activity.id, index, title: activity.title }),
    })) : [];
  const canCreate = !offlinePreview && !isLoading && lessons.length > 0;
  const focusedLesson = focusedEnglish && readyLesson && !pendingChapter && !showEnding && !openingLesson;
  const savedActivityIndex = savedTarget?.match(/-activity-(\d+)$/)?.[1];
  const savedActivity = savedActivityIndex !== undefined && readyLesson ? readyLesson.activities[Number(savedActivityIndex)] : undefined;
  const lessonCountInChapter = chapter ? lessons.filter(step => step.chapter?.id === chapter.id && step.completed).length : 0;
  const allOtherLessonsComplete = Boolean(readyLesson && course && completedLessons + Number(!readyLesson.completed) === course.lessonCount);
  const finishEnglishCourse = finishable && course ? () => {
    if (!allOtherLessonsComplete || !(readyLesson?.completed || recentlyCompletedEnglish.current === readyLesson?.id)) return openLibrary();
    setEnding({ courseId: course.id, celebrate: !chapter });
  } : undefined;
  function finishChapter(complete: boolean) {
    if (!course || !lessonChapterEnd) return;
    const page = { courseId: course.id, chapterId: lessonChapterEnd.id, celebrate: complete && !focusedEnglish };
    setEnding(page);
    if (complete && focusedEnglish) {
      // A late celebration belongs only to the same visit to this ending.
      void englishStudy.celebrate().then(granted => {
        if (granted) setEnding(current => current === page ? { ...page, celebrate: true } : current);
      }).catch(() => {});
    }
  }
  function endingAction() {
    if (!course) return;
    const fa = teachingLanguage === "fa";
    if (chapterEnding) {
      if (next) return { label: fa ? "فصل بعد" : "Next chapter",
        run: () => advanceFromEnding(() => { setEnding(undefined); next(); }, course.id) };
      if (courseComplete) return { label: fa ? "پایان دوره" : "Finish course",
        run: () => setEnding({ courseId: course.id, celebrate: false }) };
      return;
    }
    if (nextCourse) return { label: fa ? "دورهٔ بعد" : "Next course",
      run: () => advanceFromEnding(() => open(nextCourse.id), nextCourse.id) };
  }
  function openChapterAssessment() {
    if (!lessonChapterEnd) return;
    if (arrayChapterEnd) {
      setArrayAssessmentOpen(true);
      return;
    }
    const lessonNumbers = lessons.toReversed().flatMap((step, index) => step.chapter?.id === lessonChapterEnd.id ? [index + 1] : []);
    setQuizChapter({ id: lessonChapterEnd.id, title: lessonChapterEnd.title, lessonNumbers,
      purpose: focusedEnglish ? "quiz" : undefined });
    setQuizOpen(true);
  }
  const chapterAssignment = !offlinePreview && lessonChapterEnd && (!arrayChapterEnd || (course?.lessonCount ?? 0) >= 16)
    ? openChapterAssessment : undefined;
  const buildingNextChapter = !next && !finishable && (slot.busy || !!advance || work.queuedExtension);
  function changeEnglishAutoAdvance(enabled: boolean) {
    setEnglishAutoAdvance(enabled);
    workspaceStorage.setItem("vulkan-english-auto-advance", String(enabled));
  }
  async function changeLearningMemory(id: string, note?: string) {
    if (!course) return;
    await json(`/api/course/${encodeURIComponent(course.id)}/english-study/evidence/${encodeURIComponent(id)}`,
      note === undefined ? { method: "DELETE" } : { ...post({ note }), method: "PATCH" });
    await query.invalidateQueries({ queryKey: ["english-study"] });
  }
  const practice = buildingActivity ? [<ActivityLoading key="building-activity"
    label={teachingLanguage === "fa" ? "در حال ساخت تمرین…" : "Building this activity…"} />] :
    readyLesson?.activities.map((activity, activityIndex) =>
      <InlinePractice key={activity.id ?? activityIndex} lesson={readyLesson} index={activityIndex} actions={work}
        headerIcon={programmingCourse && programmingActivityIcon(activity.recipe?.kind)}
        onAdvance={!workshop && activityIndex + 1 < readyLesson.activities.length ? () => {
          const following = document.getElementById(`${readyLesson.id}-activity-${activityIndex + 1}`);
          following?.focus({ preventScroll: true });
          following?.scrollIntoView({ block: "nearest", behavior: preferences.motion &&
            !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant" });
        } : undefined}
        onCoach={work.coach}
        onQuickSave={offlinePreview || studyLanguage ? undefined : quickSave}
        language={studyLanguage} teachingLanguage={teachingLanguage} motion={preferences.motion}
        onEnglishSave={englishNotebook ? saveEnglish : undefined}
        onEnglishEncounter={englishNotebook ? englishEncounter : undefined} onSpeak={speakExample} />);
  const lessonPractice = workshop && practice ?
    [<ProgrammingWorkshop key="workshop" lessonId={readyLesson?.id} language={teachingLanguage}
      steps={arrayWorkshop ? undefined : practice.map((_, i) => (teachingLanguage === "fa" ? "تمرین " : "Lab ") + (i + 1))}
      activities={practice} motion={preferences.motion} />] : practice;
  return <OutputMuted.Provider value={!sound.enabled}><AnswerFeedback.Provider value={sound.feedback}><NarrationPlayer value={voice}><div className="app-shell" ref={glass.shell} data-page={page}
    data-language-workspace={focusedEnglish && work.studying ? studyLanguage : undefined}
    data-english-focus={focusedLesson ? "" : undefined}>
    <style>{reviewActionStyle}</style>
    <a className="skip-link" href={work.studying ? "#study-main" : "#library-title"}>Skip to content</a>
    {work.studying && <header className="top-bar workspace-bar" lang={teachingLanguage} dir={teachingLanguage === "fa" ? "rtl" : undefined}>
      <div className="workspace-controls">
        <div className="workspace-brand">
          <a className="dashboard-back glass-surface" data-control="glass" data-glass href="/" aria-label={teachingLanguage === "fa" ? "بازگشت به داشبورد" : "Back to dashboard"}
            title={teachingLanguage === "fa" ? "بازگشت به داشبورد" : "Back to dashboard"} onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          openLibrary();
          }}><ArrowLeft className="course-directional-icon" size={19} aria-hidden="true" /></a>
        </div>
        <div className="lesson-navigation" data-current-lesson={readyLesson && !pendingChapter && !showEnding ? "" : undefined}>
          {readyLesson && !pendingChapter && !showEnding && <button type="button" className="icon-button"
            aria-label={teachingLanguage === "fa" ? "درس قبل" : "Previous lesson"} title={previousLesson?.title}
            disabled={!previousLesson || openingLesson}
            onClick={() => { if (course && previousLesson) open(course.id, previousLesson.id, null, preferences.motion); }}>
            <ChevronLeft className="course-directional-icon" size={18} />
          </button>}
          <div className="lesson-picker-titles">
            <span className="lesson-picker-course" dir="auto"><BidiText text={courseName} /></span>
            {readyLesson && !pendingChapter && !showEnding && <span className="lesson-picker-caption" dir="auto"><BidiText text={lessonTitleText} /></span>}
          </div>
          {readyLesson && !pendingChapter && !showEnding && <button type="button" className="icon-button"
            aria-label={teachingLanguage === "fa" ? "درس بعد" : "Next lesson"} title={nextLesson?.title}
            disabled={!next || openingLesson} onClick={advanceLesson}>
            <ChevronRight className="course-directional-icon" size={18} />
          </button>}
        </div>
        <div className="workspace-actions">
          {course && <div className="workspace-lesson-actions">
            {(lessons.length > 0 || upcoming.length > 0) && <button type="button" className="icon-button glass-surface" data-control="glass" data-glass
              ref={mapTrigger} aria-label={teachingLanguage === "fa" ? "نقشهٔ دوره" : "Course map"}
              aria-description={readyLesson ? (teachingLanguage === "fa" ? "درس " : "Lesson ") + lessonNumber + " · " + readyLesson.title : undefined}
              title={teachingLanguage === "fa" ? "نقشهٔ دوره" : "Course map"} aria-haspopup="dialog" aria-expanded={showMap}
              onClick={event=>openFromButton(event,()=>setShowMap(true))}><CourseMapIcon size={19} aria-hidden="true"/></button>}
            {!offlinePreview && <button type="button" className="icon-button glass-surface" data-control="glass" data-glass aria-label="Saved" title="Saved"
              disabled={isLoading}
              onClick={(event) => openFromButton(event, () => notebook(false))}><Bookmark size={19} /></button>}
            <ReadingSettings />
            <CourseAudio music={sound.enabled} teacher={teacherAudio} canSpeak={Boolean(liveLesson && speakerReady)}
              toggleMusic={toggleSound} toggleTeacher={()=>{
                if (teacherAudio) voice.stop();
                workspaceStorage.setItem("live/read-lessons",teacherAudio ? "off":"on");
                setTeacherAudio(!teacherAudio);
              }}/>
          </div>}
        </div>
      </div>
    </header>}

    {!work.studying ? <CourseLibrary courses={work.courses} drafts={plans.drafts} loading={work.initializing} error={work.libraryError} holdEmpty={holdEmptyLibrary}
      onLive={entry => {
        setOpeningPlan(undefined);
        if (entry.courseId) open(entry.courseId,entry.lessonId);
        else setLive(entry);
      }} onRetryLibrary={work.retryLibrary}
      onPrepareNew={prepareBuilder} onNew={(parent) => openBuilder(undefined, parent)} onOpen={open} onRetry={work.retryBuild} onStop={work.stop} onOpenPlan={(id) => openBuilder(id)}
      onSettings={() => setSettingsOpen(true)} onRevise={openRevision}
      motion={preferences.motion} soundEnabled={sound.enabled} onToggleSound={toggleSound}
      onDeletePlan={(draft) => { setDeleteError(""); setDeleteTarget({ id: draft.id, title: coursePlanTitle(draft), plan: true }); }}
      onDelete={(item) => { setDeleteError(""); setDeleteTarget(item); }} /> : <div className="shell-body">
      <div className="main-area">
        <main id="study-main" tabIndex={-1} className="study" data-live-lesson={liveLesson ? "true" : undefined} aria-label="Study workspace">
          <LessonActivity.Provider value={liveLesson ? activity : null}>
          <TeacherSlot value={liveLesson ? setStepTarget : null}><ExerciseSlot value={liveLesson ? setExerciseTarget : null}>
          <LessonEndTarget value={liveLesson ? endTarget : null}>
          <section id="lesson-pane" className="lesson-pane" lang={teachingLanguage} data-programming-lesson={programmingCourse || undefined}
            aria-label={teachingLanguage === "fa" ? "درس" : "Lesson"} aria-busy={openingLesson || undefined} ref={lessonPane}>
            <div className="lesson-inner" data-course-arrival={preferences.motion && Boolean(courseArrival) && courseArrival === course?.id && !openingLesson && !showEnding || undefined}>
              {showEnding && course ? <StudyEnding key={chapterEnding ? chapter?.id : course.id} title={chapterEnding && chapter ? chapter.title : courseName}
                lessons={chapterEnding ? lessonCountInChapter : completedLessons}
                chapterTotal={chapterEnding ? chapter?.count : undefined} teachingLanguage={teachingLanguage}
                onAssignment={chapterAssignment} buildingNext={chapterEnding && buildingNextChapter}
                motion={preferences.motion} celebrate={Boolean(ending?.celebrate)} onHome={openLibrary}
                followUps={chapterEnding ? undefined : slot.data?.followUps} suggestion={chapterEnding ? undefined : nextTopic}
                advance={endingAction()} onFollowUp={!offlinePreview && !chapterEnding ? (goal) => {
                  openLibrary();
                  openBuilder(undefined, course.id, goal);
                } : undefined} /> : pendingChapter && pendingRange && course && outlineBuildId ? <ChapterOpening key={pendingChapter.id}
                chapter={pendingChapter} total={outline?.chapters?.length ?? 1}
                motion={preferences.motion} building={slot.busy} failure={buildPaused ? slot.status : undefined}
                onBack={readyLesson && staged ? () => setChapterSelection(undefined) : undefined}
                onBuild={async (instruction) => {
                  await work.startChapter(course.id, outlineBuildId, pendingRange.start, instruction);
                  setChapterSelection({ buildId: outlineBuildId, start: pendingRange.start, launched: true });
                }} /> : openingLesson ? <LessonSkeleton /> : focusedLesson && readyLesson && course ? <Suspense fallback={<LessonSkeleton />}>
                <EnglishFocusLesson lessonId={readyLesson.id} title={readyLesson.title} direction={lessonDirection} headingRef={focusLesson}
                  teachingLanguage={teachingLanguage}
                  motion={preferences.motion} completed={Boolean(readyLesson.completed)} onChapterEnd={finishChapter}
                  arriving={lessonMotion?.lessonId === readyLesson.id}
                  targetActivityId={savedActivity ? savedActivity.id ?? savedActivityIndex : undefined}
                  chapter={chapter ? { ...chapter, completed: lessonCountInChapter } : undefined}
                  buildingNext={buildingNextChapter}
                  next={next ?? (!chapter ? finishEnglishCourse : undefined)}
                  nextLabel={next || chapter || !finishEnglishCourse ? undefined :
                    allOtherLessonsComplete ? (teachingLanguage === "fa" ? "پایان دوره" : "Finish course") :
                    (teachingLanguage === "fa" ? "بازگشت به فهرست دوره‌ها" : "Back to courses")}
                  introduction={{ lessonId: readyLesson.id, title: readyLesson.title, body: readyLesson.body, direction: lessonDirection, studyLanguage,
                    references: slot.data?.references, target: savedTarget, onSave: offlinePreview ? undefined : save,
                    onQuickSave: offlinePreview ? undefined : quickSave,
                    onExplain: offlinePreview ? undefined : text=>teachHere("Explain this in context: "+text),
                    onEnglishSave: englishNotebook ? saveEnglish : undefined, onEnglishEncounter: englishNotebook ? englishEncounter : undefined,
                    onTaskResult: offlinePreview ? undefined : (id, result) => void work.recordTask(readyLesson, id, result),
                    onReview: (prompt, answer, output) => work.reviewTask(readyLesson, prompt, answer, output) }}
                  activities={readyLesson.activities.map((activity, index) => {
                    const id = activity.id ?? String(index);
                    const saved = englishStudy.data?.activities[id];
                    const kind = activity.recipe?.kind ?? "";
                    return { id, title: activity.title, status: saved?.status, outcome: saved?.outcome,
                      optional: !requiresEnglishActivityCompletion(activity),
                      autoAdvanceEligible: ["gap-lab", "match-lab"].includes(kind),
                      content: (status, nextActivity) => englishStudy.isPending ? <ActivityLoading label="Restoring this activity…" /> : <InlinePractice key={id} status={status}
                        lesson={readyLesson} index={index} actions={work} onCoach={work.coach} inlineReview motion={preferences.motion} language={studyLanguage}
                        onAdvance={nextActivity} completedCorrectly={saved?.outcome === "correct"}
                        onRestart={() => { void englishStudy.setStatus(id, "in-progress", undefined, true).catch(() => {
                          setSaveStatus("Couldn’t reset the saved activity progress.");
                        }); }}
                        timedLanguagePractice={course.subjectModule?.track === "ielts-academic" && kind === "language-lab"}
                        onComplete={outcome => { void englishStudy.setStatus(id, "complete", outcome).catch(() => {
                          setSaveStatus("Couldn’t save your activity progress. Try the activity again.");
                        }); }}
                        initialState={saved?.draft} initialStateUpdatedAt={saved?.updatedAt} onStateChange={state => {
                          const result = englishDraftSchema.safeParse(state);
                          if (!result.success || result.data === null) return;
                          englishStudy.storeDraft(id, result.data as NonNullable<EnglishActivityProgress["draft"]>);
                        }} onEnglishSave={englishNotebook ? saveEnglish : undefined}
                        onEnglishEncounter={englishNotebook ? englishEncounter : undefined} onSpeak={speakExample} /> };
                  })}
                  onComplete={async () => { await work.setLessonCompleted(readyLesson, true); recentlyCompletedEnglish.current = readyLesson.id;
                    void englishStudy.refetch(); return true; }}
                  onSkip={async ids => { await Promise.all(ids.map(id => englishStudy.setStatus(id, "skipped"))); }}
                  autoAdvance={englishAutoAdvance} />
              </Suspense> : hasLesson ? <Suspense key={lesson?.id} fallback={<LessonSkeleton />}><LessonChecks lesson={readyLesson ?? undefined}><div className="lesson-flow"
                data-motion={lessonMotion?.lessonId === lesson?.id ? lessonMotion?.direction : undefined}>
                {lesson && (lesson.body || readyLesson) ? <LessonContent
                  heading={<h1 ref={focusLesson} tabIndex={-1}><BidiText text={lessonTitleText} direction={lessonDirection} /></h1>}
                  onTaskResult={!offlinePreview && readyLesson ? (id, result) => void work.recordTask(readyLesson, id, result) : undefined}
                  onReview={(prompt,answer,output)=>work.reviewTask(lesson,prompt,answer,output)} lessonId={lesson.id} title={lessonTitleText} body={lesson.body} direction={lessonDirection} teachingLanguage={teachingLanguage} studyLanguage={studyLanguage}
                  openingPractice={openingPractice < 0 ? undefined : openingPractice}
                  references={slot.data?.references}
                  onExplain={offlinePreview ? undefined : text=>teachHere("Explain this in context: "+text)}
                  target={savedTarget} onSave={!offlinePreview && readyLesson ? save : undefined} onQuickSave={!offlinePreview && readyLesson ? quickSave : undefined}
                  onEnglishSave={englishNotebook && readyLesson ? saveEnglish : undefined}
                  onEnglishEncounter={englishNotebook && readyLesson ? englishEncounter : undefined}
                  practice={lessonPractice} completion={readyLesson && <LessonEnd><footer className="lesson-finish" dir={teachingLanguage === "fa" ? "rtl" : undefined}>
                  {arrayChapterEnd && chapterAssignment && <ChapterAssessmentAction language={teachingLanguage} onOpen={chapterAssignment} />}
                  {!arrayChapterEnd && !offlinePreview && lessonChapterEnd &&
                    <button className="subtle-button chapter-practice-action" type="button" onClick={event => openFromButton(event, () => {
                      if (lessonChapterEnd) {
                        openChapterAssessment();
                        return;
                      } else {
                        setQuizChapter({ id: readyLesson.id, title: readyLesson.title, lessonNumbers: [lessonNumber], kind: "lesson" });
                      }
                      setQuizOpen(true);
                    })}><ListChecks size={17} aria-hidden="true" />{programmingCourse ?
                      (teachingLanguage === "fa" ? "ارزیابی اختیاری فصل" : "Chapter assessment") :
                      lessonChapterEnd ? "Chapter practice" : "Practice this lesson"}</button>}
                  <LessonCompletion key={readyLesson.id} completed={Boolean(readyLesson.completed)} teachingLanguage={teachingLanguage}
                    count={chapter?.count ?? course?.lessonCount ?? 1} done={chapter ? lessonCountInChapter : completedLessons}
                    motion={preferences.motion}
                    buildingNext={!next && !revision && (!!advance || work.queuedExtension || (slot.busy && (!slot.build?.outline || upcoming.length > 0)))}
                    onUndo={() => work.setLessonCompleted(readyLesson, false)}
                    disabled={Boolean(readyLesson.completed && !next && !lessonChapterEnd && !courseComplete)}
                    label={lessonChapterEnd ? (teachingLanguage === "fa" ? "پایان فصل" : "Finish chapter") :
                      (finishable || settlingCourse) && allOtherLessonsComplete && (!next || !readyLesson.completed) ? (teachingLanguage === "fa" ? "پایان دوره" : "Finish course") :
                      next ? (teachingLanguage === "fa" ? "ادامه" : "Continue") :
                      readyLesson.completed ? (teachingLanguage === "fa" ? "درس کامل شد" : "Lesson complete") :
                      (teachingLanguage === "fa" ? "تکمیل درس" : "Mark lesson complete")}
                    onAdvance={async (skip, active) => {
                      const mark = !skip && !readyLesson.completed;
                      const count = mark ? await work.setLessonCompleted(readyLesson, true) : completedLessons;
                      if (!active()) return;
                      if (course && lessonChapterEnd) {
                        finishChapter(mark && lessonCountInChapter + 1 === lessonChapterEnd.count);
                      } else if (course && !skip && (mark || !next) && (finishable || settlingCourse) && (count ?? completedLessons + Number(mark)) === course.lessonCount) {
                        setEnding({ courseId: course.id, celebrate: mark });
                      } else if (next) next();
                      else if (skip) setShowMap(true);
                    }} />
                </footer></LessonEnd>} /> : <h1 ref={focusLesson} tabIndex={-1} dir={lessonDirection}>
                  <BidiText text={lessonTitleText} direction={lessonDirection} />
                </h1>}
              </div></LessonChecks></Suspense> : buildPaused ? <h1 dir={readingDirection(courseName)}><BidiText text={courseName} /></h1> :
                <div className="first-lesson">
                  <h1>{course ? courseName : "Courses"}</h1>
                  {!offlinePreview && !course && <button className="primary-button" type="button" onClick={() => {
                    work.openLibrary();
                    openBuilder();
                  }}>New course</button>}
                </div>}
              {liveLesson && <div className="lesson-turn-end" ref={setEndTarget} />}
            </div>
          </section>
          </LessonEndTarget></ExerciseSlot></TeacherSlot>
          {liveLesson && course && <Suspense fallback={<div className="lv-reserved"/>}>
            <ConversationAudio.Provider value={sound.setConversation}>
              <LiveClass key={liveLesson.id} options={preferences.course} courses={work.courses}
                entry={{courseId:course.id,lessonId:liveLesson.id,goal:(liveLesson.objective || liveLesson.title).slice(0,3500),
                  languagePractice:hasEnglishProfile,resumeLesson:true}}
                dock={{stepTarget, exerciseTarget, notes:lessonNotes && savedOpen ? noteTarget : null,
                  audio:teacherAudio, speakerReady:setSpeakerReady, reading:!!voice.playback, covered:showMap || savedOpen || quizOpen || arrayAssessmentOpen,
                  quiz:canCreate ? ()=>{ setQuizChapter({ id:liveLesson.id,title:liveLesson.title,lessonNumbers:[lessonNumber],kind:"lesson",purpose:"quiz" }); setQuizOpen(true); } : undefined,
                  openNotes:()=>notebook(true),closeNotes:()=>setSavedOpen(false),
                  request:liveQuestion,consumed:()=>setLiveQuestion(undefined),onVoice:voice.stop,
                  onMap:()=>setShowMap(true),
                  advance:advanceLesson,
                  history:liveLesson.questions?.length ? <LessonQuestions lesson={liveLesson} language="en"
                    pending="" preview="" anchor={earlierQuestions}/> : undefined}}/>
            </ConversationAudio.Provider>
          </Suspense>}
          </LessonActivity.Provider>
          <div className="composer-dock" ref={glass.dock}>
            {slot.error && <div className="composer-error" role="alert">
              <CircleAlert size={17} /><span>{slot.error}</span>
              {slot.retry && <button type="button" className="subtle-button" onClick={() => ask(slot.retry, slot.retryChapterId, Boolean(slot.retryOptions))}>Retry</button>}
              <button type="button" className="icon-button" aria-label="Dismiss message" onClick={work.clearError}><X size={16} /></button>
            </div>}
            {advanceError && <div className="composer-error" role="alert">{advanceError}</div>}
            {voice.error && <div className="composer-error" role="status"><CircleAlert size={17} /><span>{voice.error}</span></div>}
          </div>
        </main>
      </div>
    </div>}
    {showMap && mapPlan && course && <Suspense fallback={null}><CourseMap {...mapPlan} lessons={lessons}
      lessonId={readyLesson?.id} branches={branches} teachingLanguage={teachingLanguage}
      chapterId={pendingChapter?.id} nextBuildStatus={nextBuildStatus}
      evidence={focusedEnglish ? englishStudy.data?.review?.due.filter(entry => entry.courseId === course?.id) : work.memory.evidence}
      chapterPractice={focusedEnglish ? englishStudy.data?.chapters : undefined}
      buildActions={buildActions} notice={buildNotice}
      activityRevisions={activityRevisions} revisionBusy={work.practice.busy}
      onQuiz={canCreate && !arrayChapterId ? () => { setQuizChapter(undefined); setQuizOpen(true); } : undefined}
      onAdd={canCreate && !work.queuedExtension ? chapter => { setAddChapter(chapter); setAddOpen(true); } : undefined}
      onProgress={(focusedEnglish || programmingCourse) && !offlinePreview ? () => {
        setShowMap(false);
        setEnglishProgressOpen(true);
      } : undefined}
      onBranch={(id,lessonId)=>{
        setShowMap(false);
        if (!liveLesson || lessonId !== liveLesson.id) open(course.id,lessonId,null,preferences.motion);
        setLiveQuestion({lessonId,boardId:id});
      }}
      onSelect={id=>{
        setShowMap(false);
        if (id !== readyLesson?.id || pendingChapter || showEnding) open(course.id,id,null,preferences.motion);
      }} onClose={()=>setShowMap(false)}/></Suspense>}
    {live && !offlinePreview && <Suspense fallback={null}><ConversationAudio.Provider value={sound.setConversation}><LiveClass entry={live} options={preferences.course}
      courses={work.courses}
      onPlan={(goal,id)=>work.createCourse(goal,{...preferences.course,live:true,buildAll:false,language:"en"},undefined,id)}
      onCourse={(id,lessonId,map)=>{ if (map) setRequestedMap(id); if (!work.studying || id!==course?.id || (lessonId && lessonId!==readyLesson?.id)) open(id,lessonId); }}
      onClose={()=>{setLive(undefined);void query.invalidateQueries({queryKey:["live-sessions"]});}}/></ConversationAudio.Provider></Suspense>}
    <Dialog title="Settings" className="workspace-settings-dialog" open={!work.studying && settingsOpen} onClose={() => setSettingsOpen(false)}>
      {settingsOpen && <Suspense fallback={<p className="settings-status" role="status">Opening settings…</p>}>
        {offlinePreview ? <VoiceSettingsPanel /> : <WorkspaceSettings settings={preferences} onChange={setPreferences} />}
      </Suspense>}
    </Dialog>
    {!offlinePreview && <>
    {activePlanId && <Suspense fallback={null}><NewCourseDialog key={"plan-" + activePlanId} open={!work.studying && !settingsOpen && newCourseOpen} defaults={preferences.course} initialGoal={starterGoal}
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
      }} /></Suspense>}
    {work.courses.filter(({ id }) => revisionIds.includes(id)).map((target) =>
      <Suspense fallback={null} key={"revision-" + target.id}><CourseRevisionDialog course={target} open={revisionId === target.id && page === "library"}
        onClose={() => setRevisionId((id) => id === target.id ? undefined : id)} onQueued={work.applyLibraryBuild} /></Suspense>)}
    {programmingCourse && <Dialog title="Programming progress" className="program-progress" open={englishProgressOpen} onClose={() => setEnglishProgressOpen(false)}>
      <ProgrammingProgress lessons={lessons} upcoming={upcoming} skills={slot.data?.memory.skills} />
    </Dialog>}
    {focusedEnglish && course && <DeferredDialog open={englishProgressOpen}><EnglishStudyProgressDialog key={studyLanguage} open={englishProgressOpen && work.studying}
      onClose={() => setEnglishProgressOpen(false)} study={englishStudy.data} languageName={languageName}
      loading={englishStudy.isPending} error={englishStudy.isError} onRetry={() => void englishStudy.refetch()}
      onForget={changeLearningMemory} onEdit={changeLearningMemory} autoAdvance={englishAutoAdvance}
      onAutoAdvanceChange={changeEnglishAutoAdvance}
      onOpenSource={entry => { setEnglishProgressOpen(false); open(entry.courseId, entry.lessonId); }} /></DeferredDialog>}
    {course && <DeferredDialog open={quizOpen}><CourseQuiz key={"quiz-" + course.id + (quizChapter?.id ?? "") + (quizChapter?.purpose ?? "")} courseId={course.id} lessonCount={lessons.length} chapter={quizChapter}
      subjectModule={course.subjectModule?.id === "english" ? course.subjectModule : undefined} language={teachingLanguage}
      programming={programmingCourse} open={work.studying && quizOpen} motion={preferences.motion} durable={focusedEnglish}
      onClose={() => setQuizOpen(false)} record={work.record} coach={work.coach} speak={speakExample} /></DeferredDialog>}
    {course && arrayChapterId && <DeferredDialog open={arrayAssessmentOpen}><ArrayChapterAssessment key={arrayChapterId} courseId={course.id} chapterId={arrayChapterId}
      language={teachingLanguage} open={work.studying && arrayAssessmentOpen} onClose={() => setArrayAssessmentOpen(false)}
      onReviewLesson={position => {
        const target = lessons.find(step => step.chapter?.id === arrayChapterId && step.chapter.position === position);
        if (target) open(course.id, target.id, null, preferences.motion);
      }} /></DeferredDialog>}
    <Dialog title={englishNotebook ? languageName + " notebook" : "Saved"} lang={lessonLanguage}
      className={englishNotebook ? "saved-dialog language-saved-dialog" : "saved-dialog"} open={Boolean(course && savedOpen)} onClose={() => setSavedOpen(false)}
      onAfterClose={() => runDialogAction(savedAction)}>
      {liveLesson && savedOpen && <div role="group" aria-label="Notebook" className="notebook-sections">
        <button type="button" aria-pressed={!lessonNotes} onClick={()=>setLessonNotes(false)}>Saved</button>
        <button type="button" aria-pressed={lessonNotes} onClick={()=>setLessonNotes(true)}>This lesson</button>
      </div>}
      {course && savedOpen && lessonNotes && liveLesson ? <div className="course-notes" ref={setNoteTarget} /> :
      course && savedOpen && <SavedPanel key={course.id} courseId={course.id} lessons={lessons} lang={lessonLanguage}
        language={englishNotebook ? studyLanguage : undefined}
        onOpenLesson={openSavedLesson} onOpenEnglishSource={openEnglishSource} onAsk={askAboutSaved} />}
    </Dialog>
    <Dialog title="Save selection"
      lang={lessonLanguage} className="notebook-capture" open={Boolean(course && saveItem)} onClose={() => setSaveItem(null)}>
      {course && saveItem && <SaveForm courseId={course.id} input={saveItem} lang={lessonLanguage} onSaved={() => {
        setSaveItem(null);
        announceSave();
      }} />}
    </Dialog>
    <div className={saveStatus ? "notebook-toast glass-surface" : "screen-reader-only"} role="status" dir="auto">{saveStatus}</div>
    <Dialog title="Add lesson" open={work.studying && addOpen} onClose={() => setAddOpen(false)} onAfterClose={() => {
      if (!document.querySelector("dialog[open]")) mapTrigger.current?.focus({ preventScroll: true });
    }} footer={
      <div className="dialog-actions">
        {!addChapter && <button type="button" className="secondary-button" onClick={() => {
          if ((slot.busy || slot.waiting) && course && lessons[0]) open(course.id, lessons[0].id);
          else ask("Continue");
        }}>Continue course</button>}
        <button type="submit" form="add-lesson-form" className="primary-button" disabled={!slot.draft.trim() || work.queuedExtension}>Add lesson</button>
      </div>
    }>
      {addOpen && course && <ProposalPanel courseId={course.id} canSuggest={Boolean(work.memory.evidence?.some(item => !item.correct))} />}
      <form id="add-lesson-form" className="add-lessons-form" onSubmit={(event) => { event.preventDefault(); ask(slot.draft, addChapter?.id, true); }}>
        {addChapter && <strong dir="auto"><BidiText text={addChapter.title} /></strong>}
        {(slot.busy || slot.waiting) && <p className="dialog-empty">The lesson will start after the current build.</p>}
        <label htmlFor="add-lesson-topic">What should this lesson cover?</label>
        <DictatedField label="Dictate lesson topic">
          <textarea id="add-lesson-topic" data-initial-focus rows={3} dir="auto" maxLength={3500}
            placeholder="A topic, skill, or project" value={slot.draft} onChange={(event) => work.updateDraft(event.target.value)} />
        </DictatedField>
      </form>
    </Dialog>
    <ActivityRevisionDialog title={activityRevision?.title} open={Boolean(work.studying && activityRevision && activityRevision.lessonId === readyLesson?.id)}
      onClose={() => setActivityRevision(undefined)} onSubmit={instructions => {
        if (!activityRevision || readyLesson?.id !== activityRevision.lessonId || work.practice.busy) return;
        const { index, activityId } = activityRevision;
        setActivityRevision(undefined);
        void work.buildPractice(readyLesson, instructions, numberedActivities ? index : undefined, index, activityId);
      }} />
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
  </div></NarrationPlayer></AnswerFeedback.Provider></OutputMuted.Provider>;
}
