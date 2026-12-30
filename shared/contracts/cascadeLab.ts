import { z } from "zod";
import { teachingLanguageSchema } from "../course/teachingLanguage.ts";

const label = (length: number) => z.string().trim().min(1).max(length).regex(/^[^\r\n]+$/);
const amount = z.int().min(0).max(999_999);
const value = z.union([amount, label(22)]);
const operation = z.union([
  z.strictObject({
    label: label(28), op: z.enum(["add", "multiply", "floorDiv", "ceilDiv", "min", "max"]), by: amount,
  }),
  z.strictObject({
    label: label(28), op: z.literal("map"), pairs: z.array(z.tuple([value, value])).min(2).max(5),
  }),
]);
const cascade = z.strictObject({
  v: z.literal(1), kind: z.literal("cascade-lab"), lang: teachingLanguageSchema, title: label(72),
  prompt: label(120), input: label(28), values: z.array(value).min(3).max(5),
  steps: z.array(operation).min(2).max(4), why: label(155),
});

type Cascade = z.infer<typeof cascade>;
type Value = z.infer<typeof value>;

// Also serialized into the isolated frame to recalculate intermediate slider positions.
export function calculateCascadeStep(input: Value, step: Cascade["steps"][number]) {
  if (step.op === "map") return step.pairs.find(([key]) => input === key)?.[1];
  if (typeof input !== "number") return;
  switch (step.op) {
    case "add": return input + step.by;
    case "multiply": return input * step.by;
    case "floorDiv": return Math.floor(input / step.by);
    case "ceilDiv": return Math.ceil(input / step.by);
    case "min": return Math.min(input, step.by);
    case "max": return Math.max(input, step.by);
  }
}

// Resolve the entire chain at compile time. No formulas or authored code reach the frame.
export function cascadeRows({ values, steps }: Cascade) {
  const rows = [values];
  for (const step of steps) {
    const previous = rows.at(-1)!;
    const next: Value[] = [];
    if (step.op === "map" && step.pairs.length !== new Set(previous).size) return;
    for (const input of previous) {
      const result = calculateCascadeStep(input, step);
      if (result === undefined || (typeof result === "number" && !amount.safeParse(result).success)) return;
      next.push(result);
    }
    rows.push(next);
  }
  return rows;
}

export const cascadeLabSchema = cascade.superRefine((recipe, ctx) => {
  const { input, values, steps } = recipe;
  if (new Set(values).size !== values.length || new Set([input, ...steps.map(s => s.label)]).size !== steps.length + 1) {
    ctx.addIssue({ code: "custom", message: "Use distinct inputs and distinct stage labels." });
  }
  const rows = cascadeRows(recipe);
  if (!rows) {
    ctx.addIssue({ code: "custom", message: "Map each distinct preceding value once. Use whole numbers 0–999999 for arithmetic and nonzero divisors." });
    return;
  }
  if (rows.some(row => row.some(item => typeof item !== typeof row[0]))) {
    ctx.addIssue({ code: "custom", message: "Use one value type per row." });
  }
  const outputs = rows.at(-1)!;
  if (outputs[1] === outputs[2]) {
    ctx.addIssue({ code: "custom", message: "Give the second and third inputs different outcomes for the two predictions." });
  }
});
