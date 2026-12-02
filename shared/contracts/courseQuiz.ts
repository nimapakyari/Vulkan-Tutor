import { z } from "zod";
import { maxQuizQuestions } from "./course.ts";

const boundedText = (max: number) => z.string().trim().min(1).max(max);
const question = { prompt: boundedText(210), reason: boundedText(185) };
const option = boundedText(88);
const normalized = (text: string) => text.trim().normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
const distinct = (answers: string[]) => new Set(answers.map(normalized)).size === answers.length;
const choice = z.object({ ...question, type: z.literal("choice"), options: z.tuple([option, option, option, option]),
  answer: z.number().int().min(0).max(3) }).refine(({ options }) => distinct(options), "Use four different choices.");
const fill = z.object({ ...question, type: z.literal("fill"), accepted: z.array(option).min(1).max(6) })
  .refine(({ accepted }) => distinct(accepted), "Use different accepted responses.");

export const courseQuizSetSchema = z.object({
  lang: z.literal("en"), questions: z.array(z.discriminatedUnion("type", [choice, fill])).min(1).max(maxQuizQuestions),
}).refine(({ questions }) => distinct(questions.map(({ prompt }) => prompt)), "Every question needs a distinct prompt.");
