import { z } from "zod";
import { teachingLanguageSchema } from "../course/teachingLanguage.ts";

const text = (max: number) => z.string().trim().min(1).max(max);
const integer = (low: number, high: number) => z.number().int().min(low).max(high);
const common = { v: z.literal(1), lang: teachingLanguageSchema, title: text(72), prompt: text(180), why: text(160) };
const unique = (values: string[]) => new Set(values).size === values.length;
const index = integer(0, 7);

// A checkpoint in an authored execution, never an evaluator for model-supplied code.
export const stackLab = z.strictObject({
  ...common, kind: z.literal("stack-lab"),
  lines: z.array(z.string().max(85)).min(2).max(12),
  fields: z.array(text(18)).min(1).max(5).refine(unique),
  frames: z.array(z.strictObject({ line: integer(0, 11), stack: z.array(text(34)).min(1).max(6),
    values: z.array(text(32)).min(1).max(5), note: text(105) })).min(2).max(10),
  predict: index,
}).refine(({ lines, fields, frames, predict }) => predict < fields.length &&
  frames.every(f => lines[f.line]?.trim() && f.values.length === fields.length) &&
  frames.at(-1)!.values[predict] !== frames.at(-2)!.values[predict],
  "Use an existing line, one value per field and a changing final prediction.");

type Job = { name: string; lane: string; duration: number; after: number[] };
// At most 5! serial orders. Every feasible schedule admits an order by start time.
export function planJobs(jobs: Job[], deadline: number): number[] | undefined {
  const starts: number[] = [];
  function visit(depth: number): number[] | undefined {
    if (depth === jobs.length) return [...starts];
    for (const [i, job] of jobs.entries()) {
      if (starts[i] !== undefined || job.after.some(j => starts[j] === undefined)) continue;
      const start = jobs.reduce((at, other, j) => starts[j] !== undefined &&
        (job.lane === other.lane || job.after.includes(j)) ? Math.max(at, starts[j] + other.duration) : at, 0);
      if (start + job.duration > deadline) continue;
      starts[i] = start;
      const result = visit(depth + 1);
      if (result) return result;
      delete starts[i];
    }
  }
  return visit(0);
}
export const scheduleLab = z.strictObject({
  ...common, kind: z.literal("schedule-lab"), deadline: integer(2, 24),
  jobs: z.array(z.strictObject({ name: text(24), lane: text(16), duration: integer(1, 15),
    after: z.array(index).max(4) })).min(2).max(5),
}).refine(({ jobs, deadline }) => unique(jobs.map(j => j.name)) &&
  jobs.some(j => j.after.length || jobs.some(other => j !== other && other.lane === j.lane)) &&
  jobs.every((j, i) => j.after.every(k => k < i)) && Boolean(planJobs(jobs, deadline)),
  "Give unique names, earlier dependencies and a reachable nontrivial deadline.");

const sample = z.tuple([integer(0, 1_000_000), integer(0, 1_000_000)]);
export const compareLab = z.strictObject({
  ...common, kind: z.literal("compare-lab"), inputs: z.array(text(32)).min(2).max(8).refine(unique),
  metrics: z.tuple([text(24), text(24)]).refine(unique),
  runs: z.array(z.strictObject({ name: text(28), samples: z.array(sample).min(2).max(8) })).min(2).max(4),
  budget: integer(0, 1_000_000), target: index,
}).refine(({ inputs, runs, target, budget }) => target < inputs.length && unique(runs.map(r => r.name)) &&
  runs.every(r => r.samples.length === inputs.length) &&
  runs.some(r => r.samples[target][1] <= budget) &&
  new Set(runs.map(r => r.samples[target][1] <= budget ? r.samples[target][0] : null)).size > 1,
  "Supply pairs for every input and a feasible alternative with a different outcome.");

type Trial = { expected: string; actual: string[] };
export function smallestSuite(cases: Trial[]) {
  let best: number[] | undefined;
  for (let mask = 1; mask < 2 ** cases.length; mask++) {
    const ids = cases.flatMap((_, i) => mask & (1 << i) ? [i] : []);
    if (best && ids.length >= best.length) continue;
    if (cases[0].actual.every((_, j) => ids.some(i => cases[i].actual[j] !== cases[i].expected))) best = ids;
  }
  return best;
}
export const coverageLab = z.strictObject({
  ...common, kind: z.literal("coverage-lab"), variants: z.array(text(26)).min(2).max(4).refine(unique),
  cases: z.array(z.strictObject({ input: text(40), expected: text(24), actual: z.array(text(24)).min(2).max(4) })).min(3).max(8),
}).refine(({ cases, variants }) => unique(cases.map(c => c.input)) && cases.every(c => c.actual.length === variants.length) &&
  (smallestSuite(cases)?.length ?? Infinity) < cases.length, "Provide one output per variant and allow full coverage with a subset.");

export const windowLab = z.strictObject({
  ...common, kind: z.literal("window-lab"), values: z.array(integer(-99, 99)).min(3).max(12),
  goal: z.enum(["shortest-sum", "longest-distinct", "within-budget", "distinct-limit"]), threshold: integer(1, 1000).optional(),
}).refine(({ values, goal, threshold }) => {
  if (goal === "longest-distinct") return threshold === undefined && new Set(values).size < values.length;
  if (threshold === undefined) return false;
  if (goal === "distinct-limit") return threshold < new Set(values).size;
  if (goal === "within-budget") return Math.min(...values) <= threshold && values.reduce((a,b) => a+b, 0) > threshold;
  return values.some((_, i) => values.slice(i).some((_, j) =>
    values.slice(i, i + j + 1).reduce((a, b) => a + b, 0) >= threshold));
}, "Use a reachable threshold that changes the best interval, or repeated values for longest-distinct.");

export const gridLab = z.strictObject({
  ...common, kind: z.literal("grid-lab"), rule: z.enum(["min-cost", "paths"]),
  grid: z.array(z.array(integer(0, 99)).min(2).max(6)).min(2).max(6),
  cell: z.tuple([index, index]),
}).refine(({ grid, rule, cell: [r, c] }) => r > 0 && c > 0 && grid[r]?.[c] !== undefined &&
  grid.every(row => row.length === grid[0].length && (rule !== "paths" || row.every(v => v < 2))) &&
  (rule !== "paths" || Boolean(grid[0][0] && grid[r][c])), "Use a rectangular grid and an interior cell. In paths use 1=open, 0=blocked.");

// Author in one valid order. Earlier references make cycles impossible.
export const pipelineLab = z.strictObject({
  ...common, kind: z.literal("pipeline-lab"),
  stages: z.array(z.strictObject({
    label: text(64),
    after: z.array(index).max(4),
    reason: text(120).optional(),
  })).min(3).max(6),
}).refine(({ stages }) => unique(stages.map(step => step.label)) &&
  stages.some(step => step.after.length) &&
  stages.every(({ after }, i) => new Set(after).size === after.length && after.every(j => j < i)),
  "Use unique steps with at least one dependency. Reference distinct earlier indices only.");

// The selected group defines the denominator. Keep repeated observations.
export const cohortLab = z.strictObject({
  ...common, kind: z.literal("cohort-lab"),
  rows: z.array(z.tuple([text(16), text(16)])).min(4).max(9),
  group: text(16), outcome: text(16),
}).refine(({ rows, group, outcome }) => {
  const matches = rows.filter(([key]) => key === group);
  return matches.some(([, value]) => value === outcome) && matches.some(([, value]) => value !== outcome)
    && rows.some(([key, value]) => key !== group && value === outcome);
}, "Include both outcomes in the target group and a matching outcome outside it.");
