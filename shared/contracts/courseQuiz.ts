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
const options = z.array(option).min(3).max(5);
const indices = z.array(z.number().int().min(0).max(4));
const multiple = z.object({ ...question, type: z.literal("multiple"), options, answers: indices.min(2).max(4) })
  .refine(({ options, answers }) => distinct(options) && new Set(answers).size === answers.length &&
    answers.length < options.length && answers.every(index => index < options.length), "Use distinct choices with at least one distractor.");
const order = z.object({ ...question, type: z.literal("order"), options, answer: indices.min(3).max(5) })
  .refine(({ options, answer }) => distinct(options) && answer.length === options.length && new Set(answer).size === answer.length &&
    answer.every(index => index < options.length) && answer.some((index, position) => index !== position),
  "Scramble the choices and give every index once in the correct order.");
const match = z.object({ ...question, type: z.literal("match"),
  pairs: z.array(z.tuple([option, option])).min(3).max(4) })
  .refine(({ pairs }) => distinct(pairs.map(([left]) => left)) && distinct(pairs.map(([, right]) => right)), "Use distinct labels on each side.");
const input = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,20}$/).refine(name => name !== "pi");
const calculation = z.object({
  inputs: z.array(z.tuple([input, z.number().finite()])).min(1).max(8)
    .refine(inputs => new Set(inputs.map(([name]) => name)).size === inputs.length, "Give each calculation input a distinct name."),
  expression: boundedText(160),
  decimals: z.number().int().min(0).max(10).optional(),
});
const numeric = z.object({ ...question, type: z.literal("numeric"),
  calculation, unit: boundedText(20).optional(), tolerance: z.number().finite().positive().optional(),
});
const explain = z.object({ ...question, type: z.literal("explain"), criteria: boundedText(220) });

export const courseQuizSetSchema = z.object({
  lang: z.literal("en"), questions: z.array(z.discriminatedUnion("type", [choice, fill, multiple, order, match, numeric, explain]))
    .min(1).max(maxQuizQuestions),
}).refine(({ questions }) => distinct(questions.map(({ prompt }) => prompt)), "Every question needs a distinct prompt.");
