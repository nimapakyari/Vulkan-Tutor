import type { TeachingLanguage } from "../shared/course/teachingLanguage";
import type { CourseOutline, CourseSubject } from "../shared/contracts/course";
import type { CourseChapterRange } from "../shared/course/chapters";
import type { SceneRecipe } from "../shared/contracts/scene";
import type { SceneSpec } from "../shared/contracts/sceneSpec";
import type { LessonMediaId } from "../shared/contracts/lessonMedia";
import type { EvidenceRecord } from "../shared/contracts/study";
import type { ActivityLibrary } from "../shared/practice/libraries";
import type { LessonChapter } from "../shared/practice/courseChapters";
import type { SubjectModuleProfile } from "../shared/subjectModules/registry";

export type Activity = {
  id?: string;
  title: string;
  skill: string;
  html: string;
  mediaAsset?: LessonMediaId;
  recipe?: {
    kind: SceneRecipe["kind"];
    version: SceneRecipe["v"];
    visual?: true;
    role?: "exercise" | "writing" | "demonstration";
    moments?: true;
    term?: string;
    bookmarks?: ({ term: string; note: string } | null)[];
    task1?: { prompt: string; chart: NonNullable<Extract<SceneRecipe, { kind: "writing" }>["graph"]>; criteria: string[] };
  };
  libraries?: ActivityLibrary[];
  scene?: { spec: SceneSpec; experience: "explore" | "demonstrate" | "manipulate" | "exercise" };
  validation?: { state: "verified" | "fallback"; keyCheck: string; renderer?: string };
};

export type Course = {
  id: string;
  title: string;
  subject?: CourseSubject | null;
  subjectModule?: SubjectModuleProfile | null;
  referenceChapter?: "arrays-v1" | null;
  parentCourseId?: string | null;
  lessonCount: number;
  completedLessonCount?: number;
  teachingLanguage?: TeachingLanguage | null;
  latestLessonId: string | null;
  nextStep: string | null;
  goal: string;
  resumeLessonId: string | null;
  resumeTitle: string | null;
  resumeLessonNumber: number;
  updated: number;
  buildId?: string | null;
  buildState?: BuildState | null;
  buildMessage?: string | null;
  buildReady?: number | null;
  buildSettled?: number | null;
  buildOpeningTotal?: number | null;
  buildFinishing?: number | null;
  lessonExperience?:number | null;
  buildLive?: number | null;
  buildChapterMode?: number | null;
  buildTotal?: number | null;
  buildKind?: "revision" | null;
};

export type BuildState = "queued" | "building" | "waiting" | "complete" | "failed" | "stopped";
export type CourseBuild = {
  id: string; courseId: string; state: BuildState; message: string; question: string;
  previousId: string | null; previousActivity: number | null;
  previewTitle: string; previewBody: string; resultId: string | null;
  ready: number;
  paced?: number;
  practiceReady?: number;
  outline: CourseOutline | null;
  options?: { targetChapter?: Omit<LessonChapter, "position"> & { afterLessonId: string } };
};

export type Lesson = {
  id: string;
  courseId: string;
  title: string;
  body: string;
  question: string;
  activities: Activity[];
  scenePlan?: { count?: number } | null;
  chapter?: LessonChapter;
  objective: string;
  completed?: boolean;
  questions: LessonQuestion[];
  nextStep?: string;
  version?: string;
};

type QuestionPracticeResult = { state: "ready"; activity: Activity } | { state: "skipped"; reason: string };
export type LessonQuestion = { sourceLessonId?: string; sourceTitle?: string; exercise?: string | null; savedHeading?: string | null; id: string; question: string; answer: string; created: number;
  practiceState?: QuestionPracticeResult["state"] | null };
export type QuestionEvent =
  | { type: "text"; answer: string }
  | { type: "done"; turn: LessonQuestion; memory?: Memory }
  | { type: "error"; message: string };

export type Attempt = {
  question: string;
  answer: string;
  expected: string;
  correct: boolean;
  help?: "none" | "hint" | "solution" | "unknown";
  misconception?: string;
};

export type CoachingRequest = { prompt: string; answer: string; rubric: string;
  writing?: { focus: "task1" | "task2" | "grammar" | "short"; language: "en"; draftLanguage: string } };
type CoachingEdit = { original: string; revision: string; reason: string };
export type CoachingResult = { verdict: "met" | "needs_work" | "unscored"; feedback: string; hint: string; edits?: CoachingEdit[] };

export type LessonSummary = Pick<Lesson, "id" | "courseId" | "title" | "question" | "objective" | "completed" | "chapter">;
type PracticeStage = "observed" | "checking" | "needs_practice" | "improving" | "steady";

export type Memory = {
  evidence?: EvidenceRecord[];
  notes: { id: number; kind: "goal" | "preference" | "difficulty"; note: string; evidence: string }[];
  skills: { skill: string; attempts: number; misses: number; correct: number; stage: PracticeStage; lastId: number }[];
  profile: { key: string; skill: string | null; summary: string; nextStep: string; lastEvidence: number; revision: number }[];
};

export type CourseView = { course: Course; lessons: LessonSummary[]; memory: Memory; lesson: Lesson | null; build: CourseBuild | null;
  chapters?: CourseChapterRange[]; references?: CourseOutline["references"]; followUps?: CourseOutline["followUps"] };
export type Bootstrap = { courses: Course[]; view: CourseView | null; voice: boolean; openai: boolean };
