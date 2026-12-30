import { z } from "zod";

const text = (max: number) => z.string().trim().min(1).max(max);
export const lessonAction = z.enum([
  "start",
  "next",
  "predict",
  "pass",
  "example",
  "aside",
  "return",
  "practice",
  "replace",
  "read",
  "help",
  "solution",
  "check",
  "skip",
]);
export type LessonAction = z.infer<typeof lessonAction>;

const coordinate = z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)]);
export const demonstration = z
  .discriminatedUnion("kind", [
    z.object({
      kind: z.literal("figure"),
      index: z.int().nonnegative().max(60),
      activityId: text(180).optional(),
      version: text(64).optional(),
    }),
    z.object({
      kind: z.literal("drawing"),
      description: text(240),
      lines: z
        .array(z.object({ from: coordinate, to: coordinate, focus: z.boolean().optional() }))
        .min(1)
        .max(20),
      points: z
        .array(z.object({ at: coordinate, label: text(48) }))
        .max(8)
        .optional(),
    }),
    z.object({ kind: z.literal("formula"), tex: text(800) }),
    z.object({ kind: z.literal("code"), language: text(24), code: text(2500), focus: text(160).optional() }),
    z.object({
      kind: z.literal("table"),
      columns: z.array(z.string().max(60)).min(1).max(5),
      rows: z
        .array(
          z
            .array(z.union([text(90), z.number().finite().transform(String)]))
            .min(1)
            .max(5),
        )
        .min(1)
        .max(12),
      focus: text(90).optional(),
    }),
    z.object({ kind: z.literal("text"), text: text(1200), focus: text(160).optional() }),
  ])
  .refine((item) => item.kind !== "table" || item.rows.every((row) => row.length === item.columns.length));
export const teachingStep = z
  .object({
    show: demonstration.optional(),
    question: text(280).optional(),
    choices: z.array(text(100)).min(2).max(4).optional(),
    ready: z.boolean().default(false),
  })
  .refine((step) => !step.choices || !!step.question);
export type TeachingStep = z.infer<typeof teachingStep> & {
  id: string;
  text: string;
  lessonVersion?: string;
  response?: string;
  feedback?: string;
};
export type LessonFlow = {
  phase: "teaching" | "practice";
  teachingScroll?: number;
  practiceScroll?: number;
  steps: TeachingStep[];
  aside?: string;
  feedback?: string;
  outcome?: "assisted" | "independent" | "skipped" | "retry";
  help: number;
  practiceId?: string;
};
