import { z } from "zod";

export const learnerNoteSchema = z.object({
  kind: z.enum(["goal", "preference", "difficulty"]),
  note: z.string().trim().min(2).max(280),
  quote: z.string().min(5).max(300),
});

const savedNoteSchema = z.string().trim().max(4000);
export const savedCategorySchema = z.enum(["note", "vocabulary", "structure", "practice"]);
export type SavedCategory = z.infer<typeof savedCategorySchema>;
export const savedFieldsSchema = z.object({
  note: savedNoteSchema.default(""),
  category: savedCategorySchema.optional(),
});
export const saveItemSchema = savedFieldsSchema.extend({
  lessonId: z.string().min(1).max(200),
  kind: z.enum(["section", "quote", "practice"]),
  blockId: z.string().max(100).optional(),
  heading: z.string().trim().max(500).optional(),
  excerpt: z.string().trim().max(8000).optional(),
  activityId: z.string().max(200).optional(),
  activityIndex: z.number().int().nonnegative().optional(),
});

export const savedEditSchema = savedFieldsSchema.partial();
export const answerMessageSchema = z.object({
  question: z.string().trim().min(1).max(500),
  answer: z.string().trim().min(1).max(500),
  expected: z.string().trim().min(1).max(500),
  correct: z.boolean(),
  help: z.enum(["none", "hint", "solution", "unknown"]).optional(),
  misconception: z.string().trim().max(100).optional(),
});
const activityRef = {
  lessonId: z.string().min(1),
  activityId: z.string().optional(),
  activityIndex: z.number().int().nonnegative(),
};
export const attemptSchema = answerMessageSchema.extend(activityRef);
export const maxCoachingAnswer = 5000;
export const writingFeedbackRequestSchema = z.object({
  focus: z.enum(["task1", "task2", "grammar", "short"]),
  language: z.literal("en"),
  draftLanguage: z.literal("en"),
});
export const coachMessageSchema = z.object({
  prompt: z.string().trim().min(1).max(1200),
  answer: z.string().trim().min(1).max(maxCoachingAnswer),
  rubric: z.string().trim().min(1).max(1200),
  writing: writingFeedbackRequestSchema.optional(),
});
export const coachingSchema = coachMessageSchema.extend({ ...activityRef, provider: z.string().optional() });

export const practiceCheckSchema = z.object({
  question: z.string().min(1).max(500),
  answer: z.string().max(500),
  expected: z.union([z.string().min(1).max(500), z.array(z.string().min(1).max(500)).min(1).max(12)]),
  mode: z.enum(["exact", "words"]).optional(),
  hint: z.string().max(500).optional(),
  misconception: z.string().max(100).optional(),
});
const elementId = z.string().regex(/^[a-zA-Z][\w-]{0,80}$/);
const sceneAttribute = z.string().regex(/^(?:aria-[a-z-]+|data-[a-z0-9-]+|value|[xy][12]?|cx|cy|r|width|height|d|points|transform)$/);
const sceneKey = z.enum(["Enter", "Space", "ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Home", "End"]);
const keyAction = z.object({
  control: elementId,
  key: sceneKey,
  count: z.number().int().min(1).max(12).optional(),
});

export const numericOperations = ["sum", "difference", "product", "ratio", "maximum", "minimum"] as const;
const numericResult = z.object({
  operation: z.enum(numericOperations),
  numbers: z.array(z.number().finite()).min(1).max(12),
  tolerance: z.number().positive().max(0.1).optional(),
}).refine(({ operation, numbers }) =>
  (operation !== "difference" && operation !== "ratio") || (numbers.length === 2 && (operation !== "ratio" || numbers[1] !== 0)),
  "Difference and ratio require two numbers, with a nonzero divisor for ratio.");

const sceneAssertion = z.object({
  target: elementId,
  attribute: sceneAttribute.optional(),
  expected: z.union([z.string().trim().min(1).max(220), numericResult]),
});
const sceneStep = z.discriminatedUnion("action", [
  z.object({ action: z.literal("key"), ...keyAction.shape }),
  z.object({ action: z.literal("click"), control: elementId }),
  z.object({ action: z.literal("select"), control: elementId, value: z.string().min(1).max(100) }),
  z.object({ action: z.literal("input"), control: elementId, value: z.string().max(4000) }),
  z.object({ action: z.literal("drag"), control: elementId, to: elementId, keyboard: keyAction }),
]).and(z.object({ verify: z.array(sceneAssertion).min(1).max(4) }));

export const learningSceneSchema = z.object({ steps: z.array(sceneStep).min(1).max(8) });

const legacyInteractionSchema = z.object({
  control: elementId,
  output: elementId,
  action: z.enum(["click", "increment", "decrement", "select"]),
  value: z.string().min(1).max(100).optional(),
}).refine((item) => item.action !== "select" || Boolean(item.value));
export const learningInteractionSchema = z.union([learningSceneSchema, legacyInteractionSchema]);

export const practiceVerificationSchema = z.object({
  control: z.string().regex(/^[A-Za-z][\w-]{0,63}$/),
  input: z.string().regex(/^[A-Za-z][\w-]{0,63}$/),
  feedback: z.string().regex(/^[A-Za-z][\w-]{0,63}$/),
  question: z.string().trim().min(1).max(500),
  answer: z.string().trim().min(1).max(220),
  wrong: z.string().trim().min(1).max(220),
  mode: z.enum(["exact", "words"]).default("exact"),
  check: z.enum(["text", "arithmetic", "chart"]).default("text"),
  numbers: z.array(z.number()).max(12).optional(),
  operation: z.enum(["sum", "difference", "maximum", "minimum"]).optional(),
});

export type SavedItem = {
  id: string; courseId: string; lessonId: string; lessonTitle: string; kind: "section" | "quote" | "practice";
  blockId: string | null; heading: string; excerpt: string; lessonVersion: string; activityId: string | null;
  note: string; category: SavedCategory; created: number; updated: number;
};
export type SaveItemInput = z.input<typeof saveItemSchema>;
export type SourceRecord = { id: string; name: string; kind: "text" | "markdown" | "pdf"; pages: number; created: number };
export type EvidenceRecord = { id: number; lessonId: string; skill: string; question: string; answer: string; correct: boolean;
  help: "none" | "hint" | "solution" | "unknown"; misconception: string | null; created: string };
export type CourseProposal = { id: string; courseId: string; title: string; reason: string;
  state: "pending" | "applied" | "dismissed"; jobId: string | null; lessonId: string; evidenceIds: number[]; created: number };
