import { z } from "zod";

export const englishProgressAttribute = 'data-english-progress="3"';

export function supportsEnglishActivityCompletion(activity: {
  html: string; recipe?: { version: number } | null; validation?: { state: string } | null; scene?: unknown;
}) {
  return !activity.scene && activity.recipe?.version === 1 && activity.validation?.state === "verified" &&
    activity.html.includes(englishProgressAttribute);
}

export function requiresEnglishActivityCompletion(activity: Parameters<typeof supportsEnglishActivityCompletion>[0] & {
  recipe?: { version: number; kind?: string } | null;
}) {
  return supportsEnglishActivityCompletion(activity) && !["dialogue", "focus", "word"].includes(activity.recipe?.kind ?? "");
}

const identifier = z.string().min(1).max(200);
export const englishActivityStatus = z.enum(["in-progress", "complete", "skipped"]);
export const englishActivityOutcome = z.enum(["correct", "incorrect", "reviewed", "finished"]);
export const englishQuizPurpose = z.enum(["practice", "quiz"]);
export const englishMemoryUpdate = z.strictObject({ note: z.string().trim().max(800) });

const identity = { lessonId: identifier };

const activityUpdate = z.strictObject({
  ...identity, activityId: identifier, status: englishActivityStatus.optional(), draft: z.json().optional(),
  outcome: englishActivityOutcome.optional(),
}).refine(value => value.status !== undefined || value.draft !== undefined, "Send a status or a draft.")
  .refine(value => !value.outcome || value.status === "complete", "Add an outcome only when the activity is complete.");

export const englishStudyMutation = z.union([
  activityUpdate,
  z.strictObject({ ...identity, kind: z.literal("celebrate") }),
  z.strictObject({ ...identity, kind: z.literal("quiz"), sessionId: identifier,
    purpose: englishQuizPurpose, questions: z.number().int().min(0).max(40),
    answers: z.array(z.strictObject({ question: z.number().int().min(0).max(39),
      answer: z.string().trim().min(1).max(500) })).max(40)
      .refine(items => new Set(items.map(item => item.question)).size === items.length, "Send one answer per question.").optional() }),
  z.strictObject({ ...identity, kind: z.literal("quiz-draft"), sessionId: identifier, draft: z.json() }),
]);

export type EnglishStudyMutation = z.infer<typeof englishStudyMutation>;
export type EnglishStudyPurpose = z.infer<typeof englishQuizPurpose>;
export type EnglishActivityOutcome = z.infer<typeof englishActivityOutcome>;

export type EnglishActivityProgress = {
  status: z.infer<typeof englishActivityStatus>;
  outcome?: EnglishActivityOutcome;
  draft?: z.infer<ReturnType<typeof z.json>>;
  updatedAt: number;
};

export type EnglishChapterProgress = {
  lessonsComplete: number;
  lessonsTotal: number;
  practiceQuestions: number;
  quizAttempts: number;
  celebrated: boolean;
};

export type EnglishMemoryEntry = {
  id: string;
  courseId: string;
  lessonId: string;
  skill: string;
  question: string;
  outcome: "correct" | "incorrect" | "reviewed";
  help: "none" | "hint" | "solution" | "unknown";
  note?: string;
  createdAt: number;
};

export type EnglishReviewItem = EnglishMemoryEntry & {
  dueAt: number;
  reason: "retry" | "coached" | "recall";
};

export type EnglishReviewSummary = {
  dueCount: number;
  due: EnglishReviewItem[];
  nextAt?: number;
};

export type EnglishStudy = {
  language: string;
  totals: Omit<EnglishChapterProgress, "celebrated"> & { courses: number };
  activities: Record<string, EnglishActivityProgress>;
  chapters: Record<string, EnglishChapterProgress>;
  memory: EnglishMemoryEntry[];
  review: EnglishReviewSummary;
};

export function englishChapterId(lesson: { chapter?: { id: string }; courseId: string }) {
  return lesson.chapter?.id ?? `course:${lesson.courseId}`;
}
