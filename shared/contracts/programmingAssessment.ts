import { z } from "zod";

export const arrayAssessmentVersion = 1;
export const arrayAssessmentSize = 5;

export const arrayAssessmentAnswerSchema = z.union([
  z.number().int().min(-100).max(100),
  z.string().regex(/^[a-z][a-z-]{0,20}$/),
  z.array(z.number().int().min(0).max(7)).min(1).max(8)
    .refine(items => new Set(items).size === items.length),
]);

export const arrayAssessmentUpdate = z.strictObject({
  version: z.literal(arrayAssessmentVersion),
  revision: z.number().int().nonnegative(),
  position: z.number().int().min(0).max(arrayAssessmentSize - 1),
  answers: z.array(arrayAssessmentAnswerSchema.nullable()).length(arrayAssessmentSize),
  submit: z.boolean(),
});

export type ArrayAssessmentUpdate = z.infer<typeof arrayAssessmentUpdate>;
export type ArrayAssessmentAnswer = z.infer<typeof arrayAssessmentAnswerSchema>;

type Option = { id: string; label: string };
type Task = { id: string; skill: string; prompt: string; lessonPosition?: number };

export type ArrayAssessmentQuestion = Task & (
  | { kind: "cell" | "order" | "number"; values: number[] }
  | { kind: "choice"; options: Option[]; values?: number[] }
);

export type ArrayAssessmentResult = { correct: boolean; explanation: string; expected?: ArrayAssessmentAnswer };

export type ArrayAssessmentSession = {
  revision: number;
  position: number;
  answers: (ArrayAssessmentAnswer | null)[];
  result: ArrayAssessmentResult[] | null;
};

export type ArrayAssessment = {
  version: typeof arrayAssessmentVersion;
  language: "en" | "fa";
  questions: ArrayAssessmentQuestion[];
  session: ArrayAssessmentSession;
};
