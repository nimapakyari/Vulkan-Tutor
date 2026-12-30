import { z } from "zod";
import { teachingLanguageSchema } from "../course/teachingLanguage.ts";
import { compositionCueLimits } from "./playbackLimits.ts";

const label = (max: number) => z.string().trim().min(1).max(max);
const id = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,30}$/);
const identifier = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,25}$/);
const value = z.number().min(-10_000).max(10_000);
const formula = z.union([value, label(120)]);
const vector = z.tuple([formula, formula, formula]);
const color = z.enum(["blue", "teal", "amber", "violet", "rose", "slate"]);
const material = z.enum(["solid", "glass"]);
const joints = z.record(id, vector).refine(items => Object.keys(items).length <= 24, "Use at most 24 joints.");
export const compositionControlLabelLimit = 48;
export const compositionCurveSampleLimit = 96;
export const compositionScaleTickLimit = 96;
export const compositionTextScale = { min: .75, max: 2.4 } as const;
export const compositionReadingLimits = { label: 40, unit: 24 } as const;
export const compositionGoalLimits = { when: 240, success: 155, hint: 165 } as const;
const tickIndex = z.number().int().min(0).max(compositionScaleTickLimit - 1);
const target = z.union([id, z.tuple([id, tickIndex])]);
const scaleBase = { from: value, to: value, step: z.number().min(.001).max(10_000),
  major: z.number().int().min(1).max(96).default(5), tick: z.number().gt(0).max(250).default(.2),
  side: z.union([z.literal(-1), z.literal(1)]).default(1), labels: z.boolean().default(true),
  labelSide: z.enum(["ticks", "opposite"]).default("ticks") };
const scales = z.discriminatedUnion("kind", [
  z.object({ ...scaleBase, kind: z.literal("linear"), start: vector, end: vector }),
  z.object({ ...scaleBase, kind: z.literal("radial"), radius: formula,
    startAngle: z.number().min(-360).max(360).default(90), sweep: z.number().min(-360).max(360).default(-360) }),
]);
const controlLabel = label(compositionControlLabelLimit);
const anchor = z.union([id, z.tuple([id, z.union([tickIndex, label(120)])]),
  z.tuple([id, value, value, value])]);
const axis = z.enum(["x", "y", "z"]);
const measuredPair = { id: identifier, anchors: z.tuple([anchor, anchor]), guide: z.boolean().optional() };
const measures = z.discriminatedUnion("kind", [
  z.object({ ...measuredPair, kind: z.literal("distance") }),
  z.object({ ...measuredPair, kind: z.literal("delta"), axis }),
  z.object({ id: identifier, kind: z.literal("angle"), anchors: z.tuple([anchor, anchor, anchor]),
    axis: axis.optional(), guide: z.boolean().optional() }),
  z.object({ id: identifier, kind: z.literal("length"), mark: id }),
  z.object({ id: identifier, kind: z.literal("area"), mark: id }),
]);

const controls = z.discriminatedUnion("type", [
  z.object({ type: z.literal("range"), id: identifier, label: controlLabel, min: value, max: value,
    start: value, step: z.number().min(.001).max(1000).default(1),
    handle: z.strictObject({
      mark: id, anchor: z.tuple([value, value, value]).optional(), detail: label(120).optional(),
      stops: z.array(z.strictObject({ at: value, note: label(120) })).min(1).max(4).optional(),
    }).optional() }),
  z.object({ type: z.literal("choice"), id: identifier, label: controlLabel,
    options: z.array(z.object({ label: label(32), value, target: target.optional(), note: label(120).optional() })).min(2).max(12),
    start: z.number().int().min(0).max(11).default(0) }),
  z.object({ type: z.literal("tick"), id: identifier, label: controlLabel, scale: id,
    first: tickIndex.default(0), last: tickIndex.optional(), stride: z.number().int().min(1).max(24).default(1),
    start: tickIndex.optional() }),
  z.object({ type: z.literal("action"), id, label: controlLabel, set: z.array(z.tuple([identifier, label(120)])).min(1).max(4) }),
  z.object({ type: z.literal("pad"), id: identifier, label: controlLabel, start: z.tuple([value, value]),
    step: z.number().min(.05).max(20).default(1), trace: z.boolean().optional(), side: identifier.optional() }),
]);

export const composedSceneSchema = z.object({
  v: z.literal(1), kind: z.literal("composed-scene"), lang: teachingLanguageSchema, title: label(72), prompt: label(175),
  view: z.enum(["flat", "projection", "3d"]).default("flat"), extent: z.number().min(.1).max(500).default(10),
  material: material.optional(),
  grid: z.boolean().optional(),
  playback: z.object({ control: identifier, seconds: z.number().min(1).max(12).default(3),
    cues: z.array(z.object({ at: formula, midi: formula })).min(1).max(compositionCueLimits.count).optional(),
  }).optional(),
  backdrop: z.literal("bedroom").optional(),
  state: z.array(z.tuple([identifier, value])).max(8).optional(),
  controls: z.array(controls).min(1).max(5),
  derived: z.array(z.tuple([identifier, formula])).max(10).optional(),
  measures: z.array(measures).max(5).optional(),
  marks: z.array(z.object({
    id, parent: id.optional(), joint: id.optional(), along: z.tuple([id, id]).optional(), shape: z.enum(["group", "sphere", "box", "plane", "cylinder", "cone", "torus", "path", "polygon", "lathe", "extrude", "tube", "label", "scale"]),
    at: vector.optional(), size: vector.optional(), rotate: vector.optional(), points: z.array(vector).min(2).max(30).optional(),
    curve: z.object({ parameter: identifier, from: value, to: value,
      samples: z.number().int().min(8).max(compositionCurveSampleLimit).default(32), at: vector }).optional(),
    color: color.optional(), label: label(52).optional(), textScale: formula.optional(), show: formula.optional(), scale: scales.optional(),
    radius: formula.optional(), endRadius: formula.optional(), depth: formula.optional(),
    finish: z.enum(["matte", "gloss"]).optional(), material: material.optional(),
    opacity: z.union([z.number().min(.15).max(1), label(120)]).optional(),
  })).max(30).default([]),
  rig: z.object({ preset: z.literal("human").optional(), at: vector.optional(), scale: z.number().min(.2).max(20).default(1),
    color: color.optional(), style: z.enum(["skeleton", "solid"]).optional(),
    widths: z.array(z.number().min(.03).max(8)).min(1).max(32).optional(), joints: joints.optional(), links: z.array(z.tuple([id, id])).min(1).max(32).optional(),
    drive: identifier.optional(), measures: z.array(z.object({ id: identifier, joints: z.union([z.tuple([id, id]), z.tuple([id, id, id])]) })).max(4).optional(), frames: z.array(z.object({ pose: joints })).min(2).max(6).optional(),
  }).optional(),
  readings: z.array(z.object({ label: label(compositionReadingLimits.label), value: formula, unit: label(compositionReadingLimits.unit).optional(),
    precision: z.number().int().min(0).max(3).default(1) })).min(1).max(4),
  goal: z.object({ when: label(compositionGoalLimits.when), success: label(compositionGoalLimits.success),
    hint: label(compositionGoalLimits.hint) }).optional(),
  tests: z.array(z.object({ control: id, action: z.enum(["min", "max", "value", "option", "left", "right", "up", "down", "press"]),
    option: z.number().int().min(0).max(11).optional(), value: value.optional(), reading: z.number().int().min(0).max(3), expect: value, passes: z.boolean().optional() })).min(1).max(4),
}).refine(studio => studio.marks.some(mark => !["group", "label"].includes(mark.shape) ||
  mark.shape === "label" && mark.textScale !== undefined) || studio.rig || studio.backdrop ||
  studio.controls.some(control => control.type === "pad" && control.trace),
"Show a visible object, image, rig or editable trace. For a scene made of labels, set textScale to 1 or a meaningful scale formula on a label.");

export type ComposedScene = z.infer<typeof composedSceneSchema>;
