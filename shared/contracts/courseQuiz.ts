import { z } from "zod";
import { teachingLanguageSchema } from "../course/teachingLanguage.ts";
import { defaultQuizOptions, maxQuizQuestions, quizOptionsSchema } from "./course.ts";
import { chartEvidenceSchema } from "./scene.ts";

const boundedText = (max: number) => z.string().trim().min(1).max(max);
const question = { lessonNumber: z.int().positive().optional(), prompt: boundedText(210), reason: boundedText(185) };
const option = boundedText(88);
const normalized = (text: string) => text.trim().normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
const distinct = (answers: string[]) => new Set(answers.map(normalized)).size === answers.length;
export const englishQuizSkills = ["mixed", "reading", "writing", "speaking"] as const;
export const englishQuizCount = { min: 3, max: 10 } as const;
export const fullReadingPractice = { questions: [13, 13, 14], seconds: 3600, minWords: 2150, maxWords: 2750 } as const;
const fullReadingCount = fullReadingPractice.questions.reduce((total, count) => total + count, 0);
export const maxReadingChoices = 9;
export const englishQuizSettingsSchema = z.strictObject({
  skill: z.enum(englishQuizSkills),
  mode: z.enum(["guided", "timed"]),
  fullReading: z.literal(true).optional(),
  fullWriting: z.literal(true).optional(),
});
export const courseQuizRequestSchema = quizOptionsSchema.extend({
  questionCount: z.number().int().min(1).max(fullReadingCount).default(defaultQuizOptions.questionCount),
  english: englishQuizSettingsSchema.optional(),
});
export type EnglishQuizSettings = z.infer<typeof englishQuizSettingsSchema>;
const englishQuizSession = englishQuizSettingsSchema.extend({
  track: z.enum(["general", "ielts-academic"]), targetLanguage: z.string().regex(/^[a-z]{2,3}$/u).optional(),
});
export type EnglishQuizSession = z.infer<typeof englishQuizSession>;

const passage = z.strictObject({ title: boundedText(100), paragraphs: z.array(z.strictObject({
  id: z.string().regex(/^[A-H]$/), text: boundedText(1400),
})).min(2).max(8) }).refine(({ paragraphs }) => distinct(paragraphs.map(({ id }) => id)), "Give each paragraph a different letter.");
const evidence = z.strictObject({ paragraph: z.string().regex(/^[A-H]$/), quote: boundedText(240),
  passage: z.number().int().min(1).max(3).optional() });
const readingChoice = evidence.extend({ kind: z.enum(["multiple-choice", "facts", "claims", "matching-headings", "matching-information"]) });
const readingFill = evidence.extend({ kind: z.literal("completion"), words: z.number().int().min(1).max(3), number: z.literal(true).optional() });
const statements = { facts: ["true", "false", "not given"], claims: ["yes", "no", "not given"] };
const choice = z.object({ ...question, type: z.literal("choice"), options: z.array(option).min(2).max(maxReadingChoices),
  answer: z.number().int().min(0).max(maxReadingChoices - 1), reading: readingChoice.optional(),
}).refine(({ options, answer, reading }) => {
  if (!distinct(options) || answer >= options.length) return false;
  if (!reading || reading.kind === "multiple-choice") return options.length === 4;
  if (reading.kind === "matching-headings") return options.length >= 3;
  if (reading.kind === "matching-information") return options[answer] === reading.paragraph && options.every(label => /^[A-H]$/.test(label));
  return options.length === 3 && statements[reading.kind].every((label, index) => normalized(options[index]) === label);
}, "Use the choice bank and answer format required by the question type.");
const fill = z.object({ ...question, type: z.literal("fill"), accepted: z.array(option).min(1).max(6), reading: readingFill.optional() })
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
const response = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("writing") }),
  z.strictObject({ kind: z.literal("task1"), chart: chartEvidenceSchema }),
  z.strictObject({ kind: z.literal("task2") }),
  z.strictObject({ kind: z.literal("typed-speaking"), part: z.number().int().min(1).max(3),
    cues: z.array(boundedText(90)).min(2).max(4).optional() })
    .refine(({ part, cues }) => part === 2 ? Boolean(cues) : cues === undefined, "Use cue points only on the Part 2 task card."),
]);
const explain = z.object({ ...question, type: z.literal("explain"), criteria: boundedText(350), response: response.optional() });

export function withinReadingLimit(answer: string, limit: { words: number; number?: true }) {
  const tokens = answer.trim().split(/\s+/u).filter(Boolean);
  const numbers = tokens.filter(token => /^[+-]?\d[\d,.]*$/u.test(token)).length;
  return tokens.length > 0 && numbers <= (limit.number ? 1 : 0) && tokens.length - numbers <= limit.words;
}

export const courseQuizSetSchema = z.object({
  lang: teachingLanguageSchema, passage: passage.optional(), passages: z.tuple([passage, passage, passage]).optional(), session: englishQuizSession.optional(),
  questions: z.array(z.discriminatedUnion("type", [choice, fill, multiple, order, match, numeric, explain])).min(1).max(fullReadingCount),
}).superRefine(({ questions, passage, passages, session }, context) => {
  if (!distinct(questions.map(({ prompt }) => prompt))) {
    context.addIssue({ code: "custom", path: ["questions"], message: "Every question needs a distinct prompt." });
  }
  if (session?.fullWriting && (session.fullReading || session.track !== "ielts-academic" || session.mode !== "timed" ||
      session.skill !== "writing" || questions.length !== 2 || questions.some((question, index) =>
        question.type !== "explain" || question.response?.kind !== (index === 0 ? "task1" : "task2")))) {
    context.addIssue({ code: "custom", path: ["questions"], message: "A full Writing section needs one Task 1 followed by one Task 2." });
  }
  if (session?.fullReading) {
    const words = passages?.flatMap(item => item.paragraphs).reduce((total, paragraph) =>
      total + paragraph.text.trim().split(/\s+/u).length, 0) ?? 0;
    const expectedPassages = fullReadingPractice.questions.flatMap((count, index) => Array(count).fill(index + 1));
    if (!passages || passage || session.track !== "ielts-academic" || session.mode !== "timed" || session.skill !== "reading" ||
        words < fullReadingPractice.minWords || words > fullReadingPractice.maxWords || questions.length !== fullReadingCount ||
        questions.some((question, index) => !("reading" in question) || question.reading?.passage !== expectedPassages[index])) {
      context.addIssue({ code: "custom", path: ["passages"], message: "Use three consecutive full Reading passages with 13, 13 and 14 evidence-backed questions, 2,150–2,750 total words and a timed Academic session." });
    }
  } else if (passages || questions.length > maxQuizQuestions) {
    context.addIssue({ code: "custom", path: ["questions"], message: "Only a complete Academic Reading section may use three passages or exceed the ordinary quiz limit." });
  }
  const paragraphMaps = (passages ?? (passage ? [passage] : [])).map(item =>
    new Map(item.paragraphs.map(({ id, text }) => [id, normalized(text)])));
  const headingSets = new Map<number, { index: number; question: z.infer<typeof choice> }[]>();
  questions.forEach((question, index) => {
    if (!("reading" in question) || !question.reading) return;
    const { paragraph, quote } = question.reading;
    const passageIndex = (question.reading.passage ?? 1) - 1;
    const passageParagraphs = paragraphMaps[passageIndex];
    const matchingParagraph = passageParagraphs?.get(paragraph);
    if ((!passages && question.reading.passage !== undefined) || !matchingParagraph?.includes(normalized(quote))) {
      context.addIssue({ code: "custom", path: ["questions", index, "reading"],
        message: "Quote the relevant passage paragraph exactly." });
    }
    if (question.type === "fill" && question.accepted.some(answer => !withinReadingLimit(answer, question.reading!) ||
      !normalized(quote).includes(normalized(answer)))) {
      context.addIssue({ code: "custom", path: ["questions", index, "accepted"],
        message: "Each accepted completion must fit the limit and appear in the evidence quote." });
    }
    if (question.type === "choice" && question.reading.kind === "facts" && question.answer !== 0 &&
        normalized(question.prompt).replace(/[.!?]+$/, "") === normalized(quote).replace(/[.!?]+$/, "")) {
      context.addIssue({ code: "custom", path: ["questions", index, "answer"], message: "A statement repeated verbatim in its evidence is True." });
    }
    if (question.type === "choice" && question.reading.kind === "matching-information") {
      const paragraphLabels = [...(passageParagraphs?.keys() ?? [])];
      if (question.options.length !== paragraphLabels.length || question.options.some((option, i) => option !== paragraphLabels[i])) {
        context.addIssue({ code: "custom", path: ["questions", index, "options"],
          message: "Matching information uses every paragraph letter from its passage, in passage order." });
      }
    }
    if (question.type === "choice" && question.reading.kind === "matching-headings") {
      if (!new RegExp(`\\bparagraph\\s+${paragraph}\\b`, "iu").test(question.prompt)) {
        context.addIssue({ code: "custom", path: ["questions", index, "prompt"],
          message: "A matching headings prompt must identify its target paragraph letter." });
      }
      const set = headingSets.get(passageIndex) ?? [];
      set.push({ question, index });
      headingSets.set(passageIndex, set);
    }
  });
  for (const set of headingSets.values()) {
    const bank = set[0].question.options;
    const targets = new Set(set.map(({ question }) => question.reading?.paragraph));
    const selected = new Set(set.map(({ question }) => question.answer));
    if (bank.length <= set.length || targets.size !== set.length || selected.size !== set.length || set.some(({ question }) =>
        question.options.length !== bank.length || question.options.some((label, i) => normalized(label) !== normalized(bank[i])))) {
      context.addIssue({ code: "custom", path: ["questions", set[0].index, "options"],
        message: "Use one ordered heading bank per passage, include unused headings, and match distinct paragraphs to distinct headings." });
    }
  }
});

export type CourseQuizSet = z.infer<typeof courseQuizSetSchema>;
