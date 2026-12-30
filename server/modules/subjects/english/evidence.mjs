import { z } from "zod";
import { cascadeRows } from "../../../../shared/contracts/cascadeLab.ts";
import { withinReadingLimit } from "../../../../shared/contracts/courseQuiz.ts";
import { trendQuestion, trendWinner } from "../../../../shared/practice/trends.ts";

const normalize = (value, locale = "en") => String(value ?? "").normalize("NFKC").toLocaleLowerCase(locale).replace(/[‘’]/gu, "'")
  .trim().replace(/[.!?。！]+$/u, "").replace(/\s+/gu, " ").trim();
const matches = (left, right, locale) => normalize(left, locale) === normalize(right, locale);

function gradeReading(recipe, question, answer) {
  const item = recipe.items.find(value => matches(value.claim, question, recipe.passageLang));
  if (!item) return;
  try {
    const { verdict, marks } = JSON.parse(answer);
    if (!Array.isArray(marks)) return;
    return verdict === item.verdict && marks.length === item.evidence.length && item.evidence.every(id => marks.includes(id));
  } catch { return; }
}

function headingQuestion(index) { return `Choose a heading for paragraph ${index + 1}`; }
function gapQuestion(round) { return `${round.before ?? ""} ___ ${round.after ?? ""}`.trim(); }

function acceptedAnswers(recipe, question, locale) {
  const sameQuestion = prompt => matches(prompt, question, locale);
  switch (recipe.kind) {
    case "cascade-lab": {
      // The first input is worked and the last ones are free exploration.
      // Only the two prediction rounds count as learner attempts.
      const index = recipe.values.findIndex(value => question === recipe.prompt + " · " + recipe.input + " = " + value);
      if (index !== 1 && index !== 2) return;
      const value = cascadeRows(recipe)?.at(-1)?.[index];
      return value === undefined ? undefined : [String(value)];
    }
    case "trend-lab": {
      const target = recipe.targets.find(key => sameQuestion(trendQuestion(key, recipe.periods, recipe.lang)));
      return target && [recipe.rows[trendWinner(recipe.rows, target)].name];
    }
    case "recall-lab": return recipe.items.find(item => sameQuestion(item.cue) || sameQuestion(item.transfer))?.accept;
    case "edit-lab": return recipe.items.find(item => sameQuestion(item.chunks.join(" ")))?.accept;
    case "gap-lab": return recipe.rounds.find(round => sameQuestion(gapQuestion(round)))?.accept;
    case "match-lab": {
      const partner = recipe.pairs.find(({ left }) => sameQuestion(left));
      return partner && [partner.right];
    }
    case "listening-set": return recipe.questions.find(item => sameQuestion(item.prompt))?.accept;
    case "language-lab": return recipe.turns.find(turn => turn.mode === "retrieve" && sameQuestion(turn.task))?.accept;
    case "reading-headings": {
      const paragraph = recipe.paragraphs.find((_, index) => sameQuestion(headingQuestion(index)));
      return paragraph && [recipe.headings[paragraph.heading]];
    }
    case "compose": return sameQuestion(recipe.prompt) ? recipe.answers.map(({ order }) =>
      order.map(index => recipe.tiles[index]).join(" ") + recipe.end) : undefined;
    case "quiz": return sameQuestion(recipe.question) ? [recipe.choices[recipe.correct].label] : undefined;
  }
}

export function englishAssessmentEvidence(lesson, activity, report) {
  if (typeof report.question !== "string" || !report.question || typeof report.answer !== "string" || !report.answer.trim()) return;
  const skill = activity.skill || lesson.objective || lesson.title;
  if (report.outcome === "reviewed") return { skill, question: report.question, answer: report.answer,
    outcome: "reviewed", note: typeof report.note === "string" ? report.note : undefined };
  const index = lesson.activities.findIndex(candidate => candidate.id === activity.id);
  if (index < 0 || activity.validation?.state !== "verified") return;
  const recipe = lesson.scenePlan?.recipes?.[index] ?? (index === 0 ? lesson.scenePlan?.recipe : undefined);
  if (!recipe || recipe.kind !== activity.recipe?.kind) return;
  const locale = recipe.exampleLang ?? recipe.passageLang ?? recipe.audioLanguage ?? "en";
  const accepted = acceptedAnswers(recipe, report.question, locale);
  const match = recipe.kind === "reading-evidence" ? gradeReading(recipe, report.question, report.answer) :
    recipe.kind === "cascade-lab" ? accepted?.includes(report.answer.trim()) :
    accepted?.some(answer => matches(answer, report.answer, locale));
  if (typeof match !== "boolean") return;
  const help = ["none", "hint", "solution"].includes(report.help) ? report.help : "unknown";
  return { skill, question: report.question, answer: normalize(report.answer, locale), outcome: match ? "correct" : "incorrect", help,
    note: !match && typeof report.misconception === "string" ? report.misconception : undefined };
}

const readingKeySchema = z.object({ questions: z.array(z.discriminatedUnion("type", [
  z.object({ type: z.literal("choice"), prompt: z.string(), options: z.array(z.string()), answer: z.number().int().nonnegative() }),
  z.object({ type: z.literal("fill"), prompt: z.string(), accepted: z.array(z.string()),
    reading: z.object({ words: z.number().int().min(1).max(3), number: z.literal(true).optional() }) }),
])).min(1).max(40) });

// Quiz artifacts contain server-compiled keys. Decode only the bounded JSON payload and never run its script.
export function englishTimedReadingEvidence(activity, answers) {
  if (!answers || activity.quizSession?.mode !== "timed" || activity.quizSession?.skill !== "reading" ||
      activity.validation?.state !== "verified") return;
  const source = activity.html;
  if (!source?.includes('data-scene-kind="course-quiz"')) return;
  const payload = /\n\}\)\((\{[^\n]*\})(?=,function withinReadingLimit\(|\);<\/script>)/.exec(source)?.[1];
  if (!payload || payload.length > 95_000) return;
  let parsed;
  try { parsed = readingKeySchema.safeParse(JSON.parse(payload)); } catch { return; }
  if (!parsed.success) return;
  const { questions } = parsed.data;
  if (answers.some(({ question }) => !questions[question])) return;
  const normalizeReading = text => text.normalize("NFKC").replace(/’/g, "'").trim().toLowerCase().replace(/\s+/gu, " ");
  const evidence = answers.flatMap(({ question, answer }) => {
    const key = questions[question];
    let correct;
    if (key.type === "choice") {
      if (!key.options.includes(answer) || !key.options[key.answer]) return [];
      correct = key.options[key.answer] === answer;
    } else correct = withinReadingLimit(answer, key.reading) && key.accepted.some(expected => normalizeReading(expected) === normalizeReading(answer));
    return [{ skill: activity.quizSession.track === "ielts-academic" ? "IELTS Reading" : "English reading",
      question: key.prompt, answer: normalizeReading(answer), outcome: correct ? "correct" : "incorrect", help: "none" }];
  });
  return evidence.length === answers.length ? evidence : undefined;
}
