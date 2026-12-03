import { z } from "zod";

const label = (max: number) => z.string().trim().min(1).max(max);
const id = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,30}$/);
const identifier = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,25}$/);
const value = z.number().min(-10_000).max(10_000);
const formula = z.union([value, label(120)]);
const vector = z.tuple([formula, formula, formula]);
const xyz = z.tuple([value, value, value]);
const color = z.enum(["blue", "teal", "amber", "violet", "rose", "slate"]);
const joints = z.record(id, vector).refine(items => Object.keys(items).length <= 24, "Use at most 24 joints.");

const controls = z.discriminatedUnion("type", [
  z.object({ type: z.literal("range"), id: identifier, label: label(38), min: value, max: value,
    start: value, step: z.number().min(.001).max(1000).default(1) }),
  z.object({ type: z.literal("choice"), id: identifier, label: label(38),
    options: z.array(z.object({ label: label(32), value, target: id.optional() })).min(2).max(7),
    start: z.number().int().min(0).max(6).default(0) }),
  z.object({ type: z.literal("action"), id, label: label(38), set: z.array(z.tuple([identifier, label(120)])).min(1).max(4) }),
  z.object({ type: z.literal("pad"), id: identifier, label: label(38), start: z.tuple([value, value]),
    step: z.number().min(.05).max(20).default(1), trace: z.boolean().optional(), side: identifier.optional() }),
]);

export const composedSceneSchema = z.object({
  v: z.literal(1), kind: z.literal("composed-scene"), lang: z.literal("en"), title: label(72), prompt: label(175),
  view: z.enum(["flat", "projection", "3d"]).default("flat"), extent: z.number().min(3).max(500).default(10),
  grid: z.boolean().optional(),
  backdrop: z.literal("bedroom").optional(),
  state: z.array(z.tuple([identifier, value])).max(8).optional(),
  controls: z.array(controls).min(1).max(5),
  derived: z.array(z.tuple([identifier, label(120)])).max(10).optional(),
  marks: z.array(z.object({
    id, parent: id.optional(), joint: id.optional(), shape: z.enum(["group", "sphere", "box", "plane", "cylinder", "cone", "torus", "path", "polygon", "label"]),
    at: vector.optional(), size: vector.optional(), rotate: vector.optional(), points: z.array(vector).min(2).max(30).optional(),
    curve: z.object({ parameter: identifier, from: value, to: value, samples: z.number().int().min(8).max(64).default(32), at: vector }).optional(),
    color: color.optional(), label: label(36).optional(), show: formula.optional(),
  })).max(30).default([]),
  rig: z.object({ preset: z.literal("human").optional(), at: vector.optional(), scale: z.number().min(.2).max(20).default(1),
    color: color.optional(), joints: joints.optional(), links: z.array(z.tuple([id, id])).min(1).max(32).optional(),
    drive: identifier.optional(), measures: z.array(z.object({ id: identifier, joints: z.union([z.tuple([id, id]), z.tuple([id, id, id])]) })).max(4).optional(), frames: z.array(z.object({ pose: joints })).min(2).max(6).optional(),
  }).optional(),
  readings: z.array(z.object({ label: label(40), value: formula, unit: label(15).optional(),
    precision: z.number().int().min(0).max(3).default(1) })).min(1).max(4),
  goal: z.object({ when: label(120), success: label(155), hint: label(150) }).optional(),
  tests: z.array(z.object({ control: id, action: z.enum(["min", "max", "option", "left", "right", "up", "down", "press"]),
    option: z.number().int().min(0).max(6).optional(), reading: z.number().int().min(0).max(3), expect: value })).min(1).max(4),
}).refine(studio => studio.marks.some(mark => !["group", "label"].includes(mark.shape)) || studio.rig || studio.backdrop ||
  studio.controls.some(control => control.type === "pad" && control.trace), "Show a visible object, image, rig or editable trace.");

export type ComposedScene = z.infer<typeof composedSceneSchema>;
