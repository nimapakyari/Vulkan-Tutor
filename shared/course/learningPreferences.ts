import { z } from "zod";

export const preferenceLabels = ["Starting point", "Goal", "Study time", "Challenge", "Progress check"] as const;
const heading = "\n\nLearning preferences\n";
const isUnique = (items: string[]) => new Set(items.map(item => item.toLowerCase())).size === items.length;
const line = z.string().trim().min(2).max(150).regex(/^[^\r\n]+$/u);

export const intakeSchema = z.strictObject({
  questions: z.array(z.strictObject({
    question: line,
    choices: z.array(line.max(110)).length(4).refine(isUnique),
  })).length(preferenceLabels.length).refine(items => isUnique(items.map(item => item.question))),
});
export type IntakeQuestion = z.infer<typeof intakeSchema>["questions"][number];

// Keep the brief in the existing editable request, including round trips through plan review.
export function splitPreferences(request = "") {
  const start = request?.lastIndexOf(heading) ?? -1;
  if (start < 1) return { topic: request, brief: "" };
  const lines = request.slice(start + heading.length).split("\n");
  let count = 0;
  while (count < preferenceLabels.length && lines[count] && preferenceLabels.some(label => lines[count].startsWith(label + " — "))) count++;
  if (!count) return { topic: request, brief: "" };
  const brief = heading + lines.slice(0, count).join("\n");
  return { topic: request.slice(0, start) + request.slice(start + brief.length), brief };
}

export function withPreferences(request: string, answers: string[]) {
  const lines = answers.flatMap((answer, i) => answer ? [preferenceLabels[i] + " — " + answer] : []);
  return lines.length ? splitPreferences(request).topic.trimEnd() + heading + lines.join("\n") : request;
}
