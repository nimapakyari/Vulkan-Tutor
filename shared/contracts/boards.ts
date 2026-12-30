import { z } from "zod";
import { teachingLanguageSchema } from "../course/teachingLanguage.ts";

// Keep the input declarative. A family shares one view and one set of
// materials. Changing its goal changes the legal actions and verification.
const text = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\n\r]+$/);
const base = {
  v: z.literal(1), lang: teachingLanguageSchema, title: text(72),
  prompt: text(120), why: text(155),
};
const distinct = (items: unknown[]) => new Set(items).size === items.length;
const index = z.int().min(0).max(5);
const amount = z.int().min(1).max(999);
const network = z.strictObject({
  ...base, kind: z.literal("network-lab"),
  nodes: z.array(text(6)).min(3).max(6).refine(distinct, "Use distinct names."),
  edges: z.array(z.tuple([index, index]).or(z.tuple([index, index, amount]))).min(2).max(9),
  goal: z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("path"), from: index, to: index, contrast: z.boolean().optional() }),
    z.strictObject({ type: z.literal("cut"), from: index, to: index }),
    z.strictObject({ type: z.literal("span") }),
    z.strictObject({ type: z.literal("match") }),
    z.strictObject({ type: z.literal("separate"), groups: z.int().min(2).max(3) }),
    z.strictObject({ type: z.literal("visit"), start: index, order: z.enum(["breadth", "depth"]) }),
    z.strictObject({ type: z.literal("bridges") }),
  ]),
});

const bits = z.array(z.string().regex(/^[01]{2,5}$/)).min(2).max(5)
  .refine(rows => rows.every(row => row.length === rows[0].length), "Use equally long rows of zeros and ones.");
const pixel = z.tuple([index, index]);
const field = z.strictObject({
  ...base, kind: z.literal("field-lab"), grid: bits,
  goal: z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("transform"), operation: z.enum(["turnRight", "turnLeft", "halfTurn", "flipRows", "flipColumns", "transpose"]) }),
    z.strictObject({ type: z.literal("region"), start: pixel, neighbors: z.literal(4).or(z.literal(8)) }),
    z.strictObject({ type: z.literal("stencil"), weights: z.array(z.array(z.int().min(-9).max(9)).length(2)).length(2) }),
    z.strictObject({ type: z.literal("mask"), other: bits, operation: z.enum(["union", "intersection", "difference", "xor"]) }),
    z.strictObject({ type: z.literal("route"), start: pixel, end: pixel }),
    z.strictObject({ type: z.literal("neighbors"), born: z.array(z.int().min(0).max(8)).min(1).max(4).refine(distinct),
      survive: z.array(z.int().min(0).max(8)).max(4).refine(distinct) }),
  ]),
});

const item = text(20);
const piece = z.union([z.int().min(-99).max(99), text(12)]);
const moves = z.strictObject({
  ...base, kind: z.literal("move-lab"), pieces: z.array(piece).min(3).max(10),
  goal: z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("swap"), target: z.array(piece).min(3).max(10), adjacent: z.boolean().optional() }),
    z.strictObject({ type: z.literal("merge"), split: z.int().min(1).max(9) }),
    z.strictObject({ type: z.literal("partition"), pivot: z.int().min(-99).max(99) }),
    z.strictObject({ type: z.literal("subsequence") }),
    z.strictObject({ type: z.literal("pair"), target: z.int().min(-198).max(198) }),
    z.strictObject({ type: z.literal("heap"), order: z.enum(["min", "max"]) }),
  ]),
});

const items = z.array(z.tuple([item, amount, amount])).min(3).max(8);
const tradeoffs = z.strictObject({
  ...base, kind: z.literal("constraint-lab"),
  goal: z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("budget"), axes: z.tuple([item,item]), limit: amount, items }),
    z.strictObject({ type: z.literal("frontier"), axes: z.tuple([item,item]), items }),
    z.strictObject({ type: z.literal("isolate"), factors: z.array(item).min(2).max(3).refine(distinct), vary: index,
      outcome: item, rows: z.array(z.array(item).min(3).max(4)).min(3).max(6) }),
    z.strictObject({ type: z.literal("support"), claim: text(95), excerpts: z.array(z.tuple([text(78), z.boolean()])).min(3).max(6) }),
  ]),
});

const sample = z.array(piece).min(1).max(5);
const label = text(24);
const rules = z.strictObject({
  ...base, kind: z.literal("rule-lab"), examples: z.tuple([sample,sample]),
  actions: z.array(z.union([
    z.strictObject({ label, order:z.array(index).min(2).max(5) }),
    z.strictObject({ label, replace:z.array(z.tuple([text(12),text(12)])).min(1).max(8) }),
    z.strictObject({ label, add:z.int().min(-20).max(20).refine(n=>n!==0) }),
    z.strictObject({ label, multiply:z.int().min(-5).max(5).refine(n=>n!==1 && n!==0) }),
  ])).min(2).max(5),
  solution:z.array(index).min(2).max(4),
});

export const boardSchemas = [network, field, moves, tradeoffs, rules] as const;
