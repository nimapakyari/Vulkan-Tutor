import { z } from "zod";
import { maxLessonScenes } from "../practice/slots.ts";
import { sceneRecipeSchema, studioPresets } from "./scene.ts";

export const maxCourseChapters = 20;
export const maxChapterLessons = 20;
export const maxCourseLessons = maxCourseChapters * maxChapterLessons;

export const courseSubjects = ["computing", "ai", "language", "mathematics", "physics", "engineering", "astronomy", "music", "arts", "humanities"] as const;
export type CourseSubject = typeof courseSubjects[number];

export const courseSizes = {
  auto: { label: "Auto", min: 1, max: maxCourseLessons },
  short: { label: "Short", min: 1, max: 5 },
  standard: { label: "Standard", min: 5, max: 15 },
  deep: { label: "Complete", min: 1, max: maxCourseLessons },
} as const;

export const modelSelectionSchema = z.object({
  provider: z.string().trim().min(1).max(64),
  model: z.string().trim().min(1).max(180),
  effort: z.enum(["low", "medium", "high"]).optional(),
  speed: z.enum(["standard", "fast"]).optional(),
});

export const courseOptionsSchema = modelSelectionSchema.partial().extend({
  size: z.enum(["auto", "short", "standard", "deep"]).default("auto"),
  depth: z.enum(["auto", "foundation", "advanced"]).optional(),
  language: z.literal("en").optional(),
  research: z.boolean().optional(),
  buildAll: z.boolean().optional(),
});

const lessonDepthSchema = z.enum(["foundation", "core", "advanced"]);

export const sceneKindSchema = z.enum(sceneRecipeSchema.options.map((recipe) => recipe.shape.kind.value));

export const scenePlanSchema = z.object({
  behavior: z.enum(["mix", "frames", "poseEdit", "shapeEdit", "pathEdit", "pitches", "spots"]).optional().catch(undefined),
  form: z.enum(["adjust", "compare", "inspect", "assemble", "run"]),
  kind: sceneKindSchema.or(z.literal("custom")).optional(),
  kinds: z.array(sceneKindSchema).min(2).max(maxLessonScenes).optional(),
  count: z.number().int().min(1).max(maxLessonScenes).optional(),
  items: z.array(z.string().trim().min(1).max(56)).min(2).max(maxLessonScenes).optional(),
  groups: z.array(z.array(z.string().trim().min(1).max(48)).min(1).max(6)).min(1).max(maxLessonScenes).optional(),
  presets: z.array(z.enum(studioPresets).nullable()).min(1).max(maxLessonScenes).optional(),
  action: z.string().trim().min(4).max(160),
  observation: z.string().trim().min(4).max(190),
}).refine(({ kind, kinds, count, items, groups, presets }) => (!count || count === 1 || kind !== "custom") &&
  (!kinds || (!kind && !groups && kinds.length === count && new Set(kinds).size > 1)) && (!items || items.length === count) &&
  (!groups || (kind === "language-lab" && groups.length === (count ?? 1))) &&
  (!presets || (presets.length === (count ?? 1) &&
    presets.every((preset, index) => (kinds?.[index] ?? kind) === "studio" ? preset !== null : preset === null))),
  "Match slot kinds, labels, practice groups and studio presets to the activity count.");

const outlineLessonSchema = z.object({
  title: z.string().trim().min(1).max(200),
  objective: z.string().trim().min(1).max(400),
  deferred: z.literal(true).optional(),
  deferredTitle: z.literal(true).optional(),
  practiceBrief: z.string().trim().max(1200).default(""),
  scenePlan: scenePlanSchema.optional(),
  nextStep: z.string().trim().min(1).max(400).optional(),
  topics: z.array(z.string().trim().min(1).max(180)).max(8).optional(),
  minutes: z.number().int().min(1).max(90).optional(),
  learning: z.object({
    skill: z.string().trim().min(1).max(100).optional(),
    phase: z.enum(["model", "guided", "transfer"]),
    depth: lessonDepthSchema.optional(),
    prerequisites: z.array(z.number().int().min(1).max(maxCourseLessons - 1)).max(3)
      .refine((items) => new Set(items).size === items.length).optional(),
    transfer: z.string().trim().min(8).max(200),
    runnableExercise: z.enum(["python", "javascript"]).optional(),
    recallFrom: z.number().int().min(1).max(courseSizes.auto.max - 1).optional(),
    languageTargets: z.array(z.string().trim().min(1).max(60)).min(2).max(12)
      .refine((targets) => new Set(targets.map((target) => target.normalize("NFKC").toLowerCase())).size === targets.length).optional(),
  }).optional(),
}).transform((lesson) => ({
  ...lesson,
  nextStep: lesson.nextStep ?? lesson.learning?.transfer ?? lesson.objective,
}));

export const courseReferenceSchema = z.object({
  title: z.string().trim().min(1).max(180),
  url: z.url({ protocol: /^https$/ }).max(700),
  excerpt: z.string().trim().min(1).max(780),
  supplied: z.literal(true).optional(),
  sections: z.array(z.string().trim().min(1).max(120)).max(18).optional(),
  passages: z.array(z.object({
    heading: z.string().trim().max(120),
    text: z.string().trim().min(1).max(440),
  })).max(8).optional(),
  image: z.object({
    source: z.union([z.literal("bedroom"), z.url({ protocol: /^https$/ }).max(900).refine(
      (value) => new URL(value).hostname === "upload.wikimedia.org" && /\.(jpe?g|png|webp)$/i.test(new URL(value).pathname))]),
    alt: z.string().trim().min(1).max(170),
    credit: z.string().trim().min(1).max(240),
    width: z.number().int().positive().max(1200),
    height: z.number().int().positive().max(1200),
  }).optional().catch(undefined),
});
export const courseResearchSchema = z.object({
  requests: z.number().int().nonnegative(),
  bytes: z.number().int().nonnegative(),
  cached: z.boolean(),
  unavailable: z.array(z.string().max(253)).max(3).optional(),
});
const chapterSchema = z.object({
  title: z.string().trim().min(1).max(95),
  objective: z.string().trim().min(1).max(320),
  lessonCount: z.number().int().min(1).max(maxChapterLessons),
});
export const courseChaptersSchema = z.array(chapterSchema).min(1).max(maxCourseChapters);
const followUpsSchema = z.array(z.object({
  title: z.string().trim().min(1).max(64),
  goal: z.string().trim().min(1).max(155),
})).min(1).max(2).refine(items =>
  new Set(items.map(({ title }) => title.normalize("NFKC").toLowerCase())).size === items.length &&
  new Set(items.map(({ goal }) => goal.normalize("NFKC").toLowerCase())).size === items.length,
"Offer distinct follow-up courses.").optional().catch(undefined);
export const chapterBuildRequestSchema = z.object({
  start: z.number().int().min(0).max(maxCourseLessons - 1),
  instruction: z.string().trim().max(1800).default(""),
});
export const chapterRefinementSchema = z.object({
  followUps: followUpsSchema,
  directions: z.array(z.object({
    scope: z.enum(["chapter", "remaining", "later"]),
    text: z.string().trim().min(1).max(1800),
  })).max(8),
  path: z.discriminatedUnion("scope", [
    z.object({ scope: z.literal("chapter"), chapters: z.tuple([chapterSchema]) }),
    z.object({ scope: z.literal("remaining"), chapters: courseChaptersSchema }),
    z.object({ scope: z.literal("later"), chapters: z.array(chapterSchema).max(maxCourseChapters - 1) }),
  ]).optional(),
}).refine(({ directions, path }) => directions.length > 0 || path, "Provide at least one teaching instruction or a new chapter path.");

export const outlineSchema = z.object({
  title: z.string().trim().min(1).max(95),
  goal: z.string().trim().min(1).max(600),
  subject: z.enum(courseSubjects).optional(),
  chapters: courseChaptersSchema.optional(),
  followUps: followUpsSchema,
  lessons: z.array(outlineLessonSchema).min(1).max(courseSizes.auto.max).refine((lessons) =>
    new Set(lessons.map(({ title }) => title.normalize("NFKC").toLowerCase())).size === lessons.length,
  "Lesson titles must be distinct."),
  memory: z.array(z.unknown()).max(3).optional().catch([]),
  references: z.array(courseReferenceSchema).max(4).optional(),
  research: courseResearchSchema.optional(),
}).refine(({ chapters, lessons }) => {
  if (lessons.some(lesson => lesson.deferredTitle && !lesson.deferred)) return false;
  if (!chapters) return lessons.every(lesson => !lesson.deferred);
  return chapters.reduce((total, chapter) => total + chapter.lessonCount, 0) === lessons.length;
}, { path: ["chapters"], message: "Chapter lengths must cover the lessons in order." });

const courseBriefSchema = z.object({
  question: z.string().trim().min(1).max(3500),
  parentCourseId: z.string().min(1).max(200).optional(),
  options: courseOptionsSchema.optional(),
  outline: outlineSchema.optional(),
});

export const coursePlanRequestSchema = courseBriefSchema.extend({
  refinement: z.object({
    instruction: z.string().trim().min(1).max(1800),
    lessonIndex: z.number().int().min(0).max(courseSizes.auto.max - 1).optional(),
    lessonIndices: z.array(z.number().int().min(0).max(courseSizes.auto.max - 1)).min(1)
      .max(courseSizes.auto.max).refine((indices) => new Set(indices).size === indices.length).optional(),
  }).optional(),
});

export const maxRevisionLessons = 40;
const revisionLessonIds = z.array(z.string().min(1).max(200)).min(1).max(maxRevisionLessons);
const revisionInstruction = z.string().trim().min(1).max(1800);
export const courseRevisionPreviewSchema = z.object({
  instruction: revisionInstruction,
  lessonIds: revisionLessonIds.refine((ids) => new Set(ids).size === ids.length),
});
export const courseRevisionApplySchema = z.object({
  requestId: z.uuid(),
  instruction: revisionInstruction,
  plan: outlineSchema,
  targets: z.array(z.object({ id: z.string().min(1).max(200), version: z.string().regex(/^[a-f0-9]{20}$/) }))
    .min(1).max(maxRevisionLessons).refine((items) => new Set(items.map(({ id }) => id)).size === items.length),
}).refine(({ plan, targets }) => plan.lessons.length === targets.length);
export type CourseRevisionProposal = { plan: CourseOutline; targets: z.infer<typeof courseRevisionApplySchema>["targets"] };

export const quizDifficulties = ["review", "standard", "challenge", "progressive"] as const;
export const quizFormats = ["mixed", "choice", "fill", "multiple", "order", "match", "numeric", "explain"] as const;
export const maxQuizQuestions = 24;
export const defaultQuizOptions = { questionCount: 8, difficulty: "challenge", format: "mixed" } as const;
export const quizOptionsSchema = z.object({
  questionCount: z.number().int().min(1).max(maxQuizQuestions).default(defaultQuizOptions.questionCount),
  difficulty: z.enum(quizDifficulties).default(defaultQuizOptions.difficulty),
  format: z.enum(quizFormats).default(defaultQuizOptions.format),
  instruction: z.string().trim().max(600).optional(),
});
export type QuizOptions = z.output<typeof quizOptionsSchema>;

export const courseBuildRequestSchema = courseBriefSchema.extend({
  requestId: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i).nullish(),
  courseId: z.string().min(1).max(200).nullish(),
  previousId: z.string().min(1).max(200).nullish(),
  previousActivity: z.number().int().nonnegative().nullish(),
  provider: z.string().optional(),
});

export const generationEventSchema = z.object({
  id: z.number().int().positive(),
  kind: z.enum(["build.changed", "lesson.ready", "course.changed"]),
  courseId: z.string().min(1),
  lessonId: z.string().nullable().optional(),
});

export type CourseOptions = z.input<typeof courseOptionsSchema>;
export type CourseOutline = z.infer<typeof outlineSchema>;
export type ModelSelection = z.infer<typeof modelSelectionSchema>;
export type CourseSize = keyof typeof courseSizes;
export type GenerationEvent = z.infer<typeof generationEventSchema>;
export type ProviderModel = { id: string; name: string; efforts: Array<NonNullable<ModelSelection["effort"]>>; speeds: Array<NonNullable<ModelSelection["speed"]>> };
export type ProviderConnection = {
  id: string; name: string; available: boolean; defaultModel: string;
  models: ProviderModel[]; local: boolean; setup?: string;
};
