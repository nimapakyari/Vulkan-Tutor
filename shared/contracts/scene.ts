import { trendWinner } from "../practice/trends.ts";
import * as problems from "./problemLabs.ts";
import { z } from "zod";
import { cascadeLabSchema } from "./cascadeLab.ts";
import { boardSchemas } from "./boards.ts";
import { canvasSchema } from "./canvas.ts";
export { canvasTools } from "./canvas.ts";
import { arrayLabSchema } from "./arrayLab.ts";
import { programmingLabSchema } from "./programmingLab.ts";
import { computingWorkbenchSchema } from "./computingWorkbench.ts";
import { composedSceneSchema } from "./composedScene.ts";
import { guitarPositions } from "../practice/fretboard.ts";
import { lessonMediaIds } from "./lessonMedia.ts";
import { languageTagSchema } from "./language.ts";
import { teachingLanguageSchema } from "../course/teachingLanguage.ts";

const text = (max: number) => z.string().trim().min(1).max(max);
export const workedStepLimits = { given: 120, question: 100, hint: 75, answer: 105, why: 128 } as const;
export const workedTransferLimits = { given: 165, question: 100, answer: 160, why: 165 } as const;
export const rcLimits = { voltage: 12, minKOhm: 0.5, sourceKOhm: 20, loadKOhm: 100, microfarads: 100 } as const;
const number = z.number().finite().min(-1_000_000).max(1_000_000);
const coordinate = z.number().finite().min(0).max(100);
const point = z.tuple([coordinate, coordinate]);
const tone = z.enum(["active", "compare", "quiet"]);
const hex = z.string().regex(/^#[0-9a-f]{6}$/i, "Use a six-digit RGB hex color.");
const designSample = z.object({ heading: text(34), detail: text(84), action: text(20) });
const common = {
  v: z.literal(1),
  lang: teachingLanguageSchema,
  title: text(72),
};

export const notationBeats = { eighth: .5, quarter: 1, half: 2, whole: 4 } as const;
const naturalNotes = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const;
export function notationMidi(pitch: string) {
  const match = /^([A-G])([#b]?)([1-6])$/.exec(pitch);
  if (!match) return NaN;
  const [, letter, accidental, octave] = match;
  return (Number(octave) + 1) * 12 + naturalNotes[letter as keyof typeof naturalNotes] + (accidental === "#" ? 1 : accidental === "b" ? -1 : 0);
}
const scoreNote = z.strictObject({ pitch: z.string().regex(/^[A-G][#b]?[1-6]$/).nullable(),
  duration: z.enum(["eighth", "quarter", "half", "whole"]) });

export const chartEvidenceSchema = z.object({
  type: z.enum(["bar", "line"]).optional(),
  labels: z.array(text(16)).min(2).max(8),
  unit: text(28),
  series: z.array(z.object({ name: text(30), values: z.array(number).min(2).max(8) })).min(1).max(3),
}).refine(({ type, labels, series }) => series.every(({ values }) => values.length === labels.length) &&
  (type !== "bar" || new Set(labels.map((label) => label.normalize("NFKC").toLowerCase())).size === labels.length),
"Use one value per label and distinct categories for a bar chart.");

const sphere = z.object({
  shape: z.literal("circle"), at: point, radius: z.number().min(2).max(25), tone,
  label: text(16).optional(),
});
const box = z.object({
  shape: z.literal("box"), at: point, size: z.tuple([z.number().min(4).max(75), z.number().min(4).max(75)]), tone,
  label: text(16).optional(),
});
const line = z.object({
  shape: z.literal("arrow"), from: point, to: point, tone, label: text(16).optional(),
}).refine(({ from, to }) => from[0] !== to[0] || from[1] !== to[1], "Arrows must have a direction.");
const diagramObject = z.discriminatedUnion("shape", [sphere, box, line]);
const objects = z.array(diagramObject).min(1).max(10);

export const focusIcons = ["person", "bike", "book", "cup", "clock", "pin", "gift", "ticket", "train", "bag", "door", "seat"] as const;
export const focusColors = ["blue", "red", "green", "violet", "amber"] as const;
const focusItem = z.object({ label: text(24), icon: z.enum(focusIcons), color: z.enum(focusColors) });
const focusPlacement = z.object({ at: z.number().int().min(0).max(5),
  included: focusItem, excluded: focusItem, meaning: text(128),
}).refine(({ included, excluded }) => included.label.normalize("NFKC").toLowerCase() !== excluded.label.normalize("NFKC").toLowerCase(),
"Show a different alternative for the focused item.");
const words = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}\u200c]+/gu, " ").trim();
const containsTerm = (text: string, term: string, locale: string) => {
  const source = words(text);
  const target = words(term);
  return /^(?:ja|zh|yue|th|lo|km|my)(?:-|$)/iu.test(locale) ? source.includes(target) :
    (" " + source + " ").includes(" " + target + " ");
};
const wordExample = z.object({ cue: text(23), line: text(110), gloss: text(92), icon: z.enum(focusIcons) });
export const flashcardLimits = { min: 2, max: 24 } as const;
export const flashcardTermKey = (term: string) => term.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
const flashcard = z.strictObject({ term: text(56), meaning: text(125), example: text(150).optional(),
  exampleMeaning: text(150).optional(), usage: text(30).optional() }).refine(card => !card.exampleMeaning || Boolean(card.example),
  "Give the example sentence when translating it.");
const replyOrder = z.array(z.number().int().min(0).max(7)).min(2).max(5);
const replyBranch = z.object({ order: replyOrder, reply: text(100), note: text(128) });
const optionalTurnText = (max: number) => z.string().trim().max(max).nullish().transform((value) => value || undefined);
const productionTurn = z.object({
  // Keep a little room beyond the 120-character authoring target for a
  // second clause or localized wording. The full instruction stays intact.
  target: text(48), mode: z.enum(["write", "speak", "rewrite", "essay", "retrieve"]), task: text(150),
  cue: optionalTurnText(155), hint: optionalTurnText(120), sample: text(260), note: text(130),
  patterns: z.array(text(48)).min(1).max(3).optional(),
  reply: optionalTurnText(130), seconds: z.number().int().min(10).max(120).optional(),
  prepare: z.number().int().min(10).max(90).optional(),
  accept: z.array(text(80)).min(1).max(4).optional(),
}).refine(({ mode, cue, accept }) => (mode !== "rewrite" || Boolean(cue)) &&
  Boolean(accept) === (mode === "retrieve"),
  "Give the rewrite cue and use literal accepted alternatives only for short recall.");
const readingVerdict = z.enum(["true", "false", "not-given"]);
const timeWindow = z.object({ label: text(24), task: text(105), sample: text(120), reason: text(145) });
const clauseCase = z.object({
  group: text(45), clause: text(65).regex(/^(?:who|which)\s/iu), action: text(65),
  task: text(145), property: z.tuple([text(29), text(29)]),
  members: z.array(z.object({ name: text(24), matches: z.boolean() })).min(3).max(5),
});
const mixedRoster = ({ members }: z.infer<typeof clauseCase>) =>
  members.some(({ matches }) => matches) && members.some(({ matches }) => !matches);
const readingItem = z.object({
  claim: text(155), verdict: readingVerdict, evidence: z.array(z.number().int().min(0).max(14)).max(2), reason: text(160),
}).refine(({ verdict, evidence }) => (verdict === "not-given" ? evidence.length === 0 : evidence.length > 0) &&
  new Set(evidence).size === evidence.length, "Give evidence for a true or false statement and an empty list for not given.");

export const studioPresets = ["target-acquisition", "visual-hierarchy", "feedback-flow", "contrast", "type-measure", "color-mix",
  "ellipse", "trajectory", "triangle", "curve"] as const;

const markCheckpoint = z.object({
  index: z.number().int().min(0).max(7), reason: text(165), retry: text(115),
});
const registerContext = z.object({ person: text(28), relationship: text(36), cue: text(76), sample: text(190), why: text(125) });

// A layer has a 100 × 100 local drawing space inside the 200 × 120 stage.
const vectorShape = z.union([z.enum(["oval", "panel", "bottle", "drop", "leaf", "capsule", "figure", "profile"]),
  z.string().regex(/^icon:[A-Z][a-zA-Z0-9]{0,40}$/),
  text(320).regex(/^[Mm][MmLlHhVvCcSsQqTtAaZz0-9., +\-]*$/, "Use SVG path coordinates only.")]);
const size = z.number().positive().max(210);
const layerIndex = z.number().int().min(0).max(11);
const offset = z.number().min(-200).max(200);
const stretch = z.number().min(0.1).max(4);
const pose = z.tuple([layerIndex, offset, offset, z.number().min(-360).max(360)]).rest(stretch).refine((p) => p.length <= 6);
const segment = z.discriminatedUnion("op", [
  z.object({ op: z.literal("M"), points: z.tuple([point]) }),
  z.object({ op: z.literal("L"), points: z.tuple([point]) }),
  z.object({ op: z.literal("Q"), points: z.tuple([point, point]) }),
  z.object({ op: z.literal("C"), points: z.tuple([point, point, point]) }),
  z.object({ op: z.literal("Z"), points: z.tuple([]) }),
]);
const illustration = z.object({ ...common, kind: z.literal("illustration"), task: text(260),
  layers: z.array(z.object({ shape: vectorShape, box: z.tuple([z.number().min(0).max(200), z.number().min(0).max(120), size, size]),
    profile: z.array(z.tuple([coordinate, coordinate])).min(2).max(9).optional(),
    color: hex, finish: z.enum(["ink", "glass", "fabric", "paper", "metal"]).optional() }).refine((l) => l.shape !== "profile" ? !l.profile :
      Boolean(l.profile?.some(([, w]) => w > 0) && l.profile.every(([y], i, a) => !i || y > a[i - 1][0])), "Profiles need ordered [height, width] stations.")).min(1).max(12),
  pathEdit: z.object({ landmarks: z.array(z.object({ segment:z.number().int().nonnegative(), point:z.number().int().min(0).max(2), label:text(32) })).max(4).optional(), layer: layerIndex, segments: z.array(segment).min(2).max(22),
    handles: z.array(z.object({ segment: z.number().int().nonnegative(), point: z.number().int().min(0).max(2),
      label: text(32), axis: z.enum(["x","y","both"]).default("both") })).min(1).max(6)
  }).optional(),
  shapeEdit: z.object({ layer: layerIndex, station: z.number().int().min(0).max(8), label: text(26),
    fullWidth: z.number().positive().max(10000), unit: text(8) }).optional(),
  adjust: z.object({ layer: layerIndex, label: text(26), property: z.enum(["angle", "dx", "dy", "width", "height"]),
    range: z.tuple([offset, offset]).refine(([lo, hi]) => lo <= 0 && hi >= 0 && hi > lo && Number.isInteger(lo) && Number.isInteger(hi)),
  }).optional(),
  pitches: z.array(z.object({ layer: layerIndex, midi: z.number().int().min(0).max(127), label: text(24).optional() })).min(2).max(12).optional(),
  phrase: z.object({ notes: z.array(z.number().int().min(0).max(11)).min(3).max(8), beatMs: z.number().int().min(220).max(1000).default(550),
    reason: text(125), retry: text(115) }).optional(),
  spots: z.array(z.object({ layer: layerIndex, label: text(36), finding: text(220) })).min(2).max(6).optional(),
  mix: z.object({ layer: layerIndex, unit: text(8), target: z.array(z.number().int().nonnegative().max(500)).min(2).max(4).optional(), parts: z.array(z.object({
    name: text(22), color: hex, max: z.number().int().positive().max(500), start: z.number().int().nonnegative(),
  }).refine((p) => p.start <= p.max)).min(2).max(4) }).optional(),
  frames: z.array(z.object({ name: text(36), note: text(220), poses: z.array(pose).max(12) })).min(2).max(8).optional(),
}).refine(({ layers, mix, frames, adjust, spots, pitches, phrase, shapeEdit, pathEdit }) => {
  if (pitches) return !shapeEdit && !pathEdit && !spots && !mix && !frames && !adjust &&
    pitches.every(({ layer }) => layer < layers.length) && new Set(pitches.map(p => p.layer)).size === pitches.length &&
    (!phrase || (new Set(phrase.notes).size > 1 && phrase.notes.every(index => index < pitches.length)));
  if (phrase) return false;
  if (pathEdit) {
    const { segments, handles, layer, landmarks = [] } = pathEdit;
    return !shapeEdit && !adjust && !spots && !mix && !frames && layers[layer]?.shape === "panel" &&
      segments[0].op === "M" && segments.some(s => ["L","Q","C"].includes(s.op)) &&
      [...handles, ...landmarks].every(h => segments[h.segment]?.points[h.point]) &&
      landmarks.every(a => !handles.some(h => h.segment === a.segment && h.point === a.point)) &&
      new Set(handles.map(h => h.segment + ":" + h.point)).size === handles.length;
  }
  if (shapeEdit) return !adjust && !spots && !mix && !frames && Boolean(layers[shapeEdit.layer]?.profile?.[shapeEdit.station]);
  if (spots) return !adjust && !mix && !frames && spots.every((s) => s.layer < layers.length) &&
    new Set(spots.map((s) => s.layer)).size === spots.length && new Set(spots.map((s) => s.label)).size === spots.length;
  if (adjust && (mix || adjust.layer >= layers.length || (["width", "height"].includes(adjust.property) && adjust.range[0] <= -100))) return false;
  if (mix) return !frames && mix.layer < layers.length && !layers[mix.layer].shape.startsWith("icon:") && layers[mix.layer].shape !== "figure" &&
    new Set(mix.parts.map((p) => p.name)).size === mix.parts.length &&
    (!mix.target || (mix.target.length === mix.parts.length && mix.target.some((n) => n > 0) && mix.target.every((n, i) => n <= mix.parts[i].max)));
  if (!frames || !frames.every((f) => new Set(f.poses.map(([i]) => i)).size === f.poses.length &&
    f.poses.every(([i]) => i < layers.length))) return false;
  const transforms = frames.map((f) => JSON.stringify(layers.map((_, i) => {
    const [, x, y, angle, sx = 1, sy = 1] = f.poses.find(([j]) => j === i) ?? [i, 0, 0, 0];
    return [x, y, angle, sx, sy];
  })));
  return new Set(transforms).size > 1 && new Set(frames.map((f) => f.name)).size === frames.length;
}, "Choose exactly one behavior: mix, frames, pathEdit, shapeEdit, pitches or spots. Refer to existing layers and profile station indices.");

const missingPhrase = text(145).refine(line => line.split("___").length === 2 && !line.includes("____"),
  "Use one ___ for the missing phrase.");
const phraseKey = {
  accept: z.array(text(52)).min(1).max(4), hint: text(105), why: text(155),
};
// In a sentence-boundary exercise the punctuation or case can be the entire correction.
const editedText = (value: string) => value.normalize("NFKC").replace(/[‘’]/gu, "'").trim().replace(/\s+/gu, " ");
export function requiresLiteralEdit(source: string, accepted: string[]) {
  return accepted.some(value => words(value) === words(source));
}
const phraseDeck = { ...common, exampleLang: languageTagSchema.default("en") };
const differentCues = (lines: string[]) => new Set(lines.map(words)).size === lines.length;
// A labelled plain-text plan or table can be the source for an Academic report.
export function isWritingDiagram(value: string) {
  const rows = value.split("\n").filter(row => /[\p{L}\p{N}]/u.test(row) && /[|│┃→↓↑←]|->/u.test(row));
  return value.length <= 4800 && new Set(rows.map(row => row.trim())).size >= 2;
}
const stateValue = text(18).regex(/^[^\r\n]+$/u);
const stateVector = z.array(stateValue).min(2).max(5);

const transitionLab = z.object({
  ...common, kind: z.literal("transition-lab"),
  fields: z.array(z.object({ name: text(28), values: z.array(stateValue).min(2).max(4) })).min(2).max(5),
  start: stateVector,
  events: z.array(z.object({ action: text(105), after: stateVector, why: text(140) })).min(2).max(6),
}).refine(({ fields, start, events }) => {
  const distinct = (values: string[]) => new Set(values.map(value => value.normalize("NFKC").replace(/\s+/gu, " "))).size === values.length;
  return distinct(fields.map(field => field.name)) && fields.every(field => distinct(field.values)) &&
    [start, ...events.map(event => event.after)].every(vector => vector.length === fields.length &&
      vector.every((value, i) => fields[i].values.includes(value))) &&
    events[0]?.after.some((value, i) => value !== start[i]);
}, "Use distinct fields and options. Each state needs one listed value per field, in order. The first event must change something.");

export const sceneRecipeSchema = z.discriminatedUnion("kind", [
  cascadeLabSchema,
  ...boardSchemas,
  transitionLab,
  z.object({ ...common, kind:z.literal("trend-lab"), unit:text(22),
    periods:z.tuple([text(24),text(24)]),
    rows:z.array(z.object({ name:text(36), start:number.nonnegative().multipleOf(.01), end:number.nonnegative().multipleOf(.01) })).min(2).max(6),
    targets:z.array(z.enum(["highest","lowest","rise","fall","steady"])).min(1).max(5),
  }).refine(({ periods, rows, targets }) => differentCues(periods) && differentCues(rows.map(row => row.name)) &&
    new Set(targets).size === targets.length && targets.every(target => trendWinner(rows,target) !== -1),
    "Use distinct labels, non-repeated targets and one unambiguous winner for every comparison."),
  z.object({ ...phraseDeck, kind: z.literal("recall-lab"),
    items: z.array(z.object({ ...phraseKey, cue: missingPhrase, transfer: missingPhrase })).min(2).max(8),
  }).refine(({ items }) => differentCues(items.flatMap(item => [item.cue, item.transfer])),
    "Provide two distinct contexts per phrase, without repeating a sentence."),
  z.object({ ...phraseDeck, kind: z.literal("edit-lab"),
    items: z.array(z.object({ ...phraseKey, chunks: z.array(text(55)).min(2).max(6),
      error: z.number().int().min(0).max(5) }).refine(({ chunks, error, accept }) =>
      error < chunks.length && !accept.some(value => editedText(value) === editedText(chunks[error])),
    "Identify one incorrect chunk and supply a different replacement.")).min(1).max(6),
  }).refine(({ items }) => differentCues(items.map(item => item.chunks.join(" "))), "Use different sentences."),
  composedSceneSchema,
  arrayLabSchema,
  programmingLabSchema,
  computingWorkbenchSchema,
  problems.cohortLab, problems.pipelineLab, problems.stackLab, problems.scheduleLab, problems.compareLab, problems.coverageLab, problems.windowLab, problems.gridLab,
  illustration,
  z.object({ ...common, kind: z.literal("table-lab"),
    columns: z.tuple([text(20), text(20), text(20)]),
    rows: z.array(z.tuple([text(18), text(18), number.multipleOf(.01)])).min(4).max(8),
    group: z.union([z.literal(0), z.literal(1)]), filter: text(18).optional(),
    operation: z.enum(["count", "sum", "mean", "min", "max"]), why: text(150),
  }).refine(({ columns, rows, group, filter }) => {
    const kept = filter ? rows.filter(row => row[1 - group] === filter) : rows;
    const groups = new Set(kept.map(row => row[group]));
    return differentCues(columns) && (!filter || kept.length < rows.length) &&
      groups.size >= 2 && groups.size < kept.length;
  }, "Use distinct headers. Keep at least two groups including one repeated group. A filter must remove some rows."),
  z.object({ ...common, kind: z.literal("plot-lab"), prompt: text(120), view: z.enum(["scatter", "rank", "range", "slope"]),
    axes: z.tuple([text(32), text(32)]), checkpoint: markCheckpoint.optional(),
    marks: z.array(z.object({ label: text(36), x: number, y: number, detail: text(130) })).min(2).max(8),
  }).refine(({ marks, view, checkpoint }) => new Set(marks.map(mark => words(mark.label))).size === marks.length &&
    (!checkpoint || checkpoint.index < marks.length) &&
    (view === "rank" ? marks.every(mark => mark.y >= 0) && marks.some(mark => mark.y > 0) :
      view !== "range" || marks.every(mark => mark.x <= mark.y)), "Give each mark a distinct name and use valid range endpoints."),
  z.object({ ...common, kind: z.literal("timeline-lab"), prompt: text(120),
    events: z.array(z.object({ when: z.union([text(20), z.number().int().min(-100_000).max(100_000).transform(String)]),
      label: text(48), evidence: text(215), consequence: text(190),
      symbol: z.enum(["milestone", "idea", "document", "place", "change"]).optional(),
      imageSubject: text(140).optional().catch(undefined) })).min(3).max(8),
    checkpoint: z.object({ event: z.number().int().min(0).max(7), reason: text(165), retry: text(115) }).optional(),
  }).refine(({ events, checkpoint }) => new Set(events.map(event => words(event.label))).size === events.length &&
    (!checkpoint || checkpoint.event < events.length), "Give each event a distinct label and point the checkpoint to an existing event."),
  z.object({ ...common, kind: z.literal("phase-lab"), prompt: text(140),
    start: z.number().int().min(0).max(359).default(35),
    target: z.enum(["new", "first-quarter", "full", "third-quarter"]).optional(),
  }),
  z.object({ ...common, kind: z.literal("event-lab"), prompt: text(140), register: text(28),
    events: z.array(z.object({ key: text(15), label: text(34) })).min(2).max(4),
  }).refine(({ events }) => new Set(events.map(({ key }) => words(key))).size === events.length, "Use a different key for each operation."),
  z.object({ ...common, kind: z.literal("match-lab"), prompt: text(140), exampleLang: languageTagSchema.optional(),
    pairs: z.array(z.object({ left: text(52), right: text(55), reason: text(150) })).min(3).max(6),
  }).refine(({ pairs }) => ["left", "right"].every(side => new Set(pairs.map(pair => words(side === "left" ? pair.left : pair.right))).size === pairs.length),
    "Make every item on each side distinct and give each item only one valid match."),
  z.object({ ...common, kind: z.literal("gap-lab"), prompt: text(140), exampleLang: languageTagSchema.optional(),
    rounds: z.array(z.object({ before: text(100).optional(), after: text(100).optional(), audio: text(140).optional(),
      choices: z.array(text(30)).min(2).max(5).optional(), accept: z.array(text(50)).min(1).max(4),
      reason: text(165), hint: text(105),
    }).refine(({ before, after, audio, choices, accept }) => (before || after || audio) &&
      (!choices || (new Set(choices.map(words)).size === choices.length && accept.some(value => choices.some(choice => words(choice) === words(value))))),
    "Include a sentence or audio cue, and keep an accepted answer in a distinct word bank.")).min(1).max(10),
  }),
  z.strictObject({ ...common, kind: z.literal("listening-set"), context: text(145), audioLanguage: languageTagSchema.default("en-US"),
    script: z.string().trim().min(120).max(1800), questions: z.array(z.object({
      prompt: text(145), choices: z.array(text(90)).min(2).max(4).optional(),
      accept: z.array(text(90)).min(1).max(4), evidence: z.string().trim().min(10).max(165), reason: text(180),
    }).refine(({ choices, accept }) => !choices || (new Set(choices.map(words)).size === choices.length &&
      accept.length === 1 && choices.includes(accept[0])),
    "Choose one accepted answer from distinct options.")).min(3).max(10),
  }).refine(({ script, questions }) => {
    const transcript = words(script);
    let offset = 0;
    for (const { evidence } of questions) {
      const start = transcript.indexOf(words(evidence), offset);
      if (start < 0) return false;
      offset = start;
    }
    return new Set(questions.map(({ prompt }) => words(prompt))).size === questions.length;
  }, "Use distinct questions and exact evidence excerpts in the order they occur in the recording."),
  z.object({ ...common, kind: z.literal("inspect-lab"), prompt: text(120),
    image: z.literal("bedroom").optional(), diagram: objects.optional(), checkpoint: markCheckpoint.optional(),
    pins: z.array(z.object({ at: point, label: text(38), observation: text(155), interpretation: text(155) })).min(2).max(6),
  }).refine(({ image, diagram, pins, checkpoint }) => Boolean(image) !== Boolean(diagram) &&
    (!checkpoint || checkpoint.index < pins.length) &&
    new Set(pins.map(pin => words(pin.label))).size === pins.length &&
    new Set(pins.map(pin => pin.at.join())).size === pins.length, "Choose one image or diagram and use distinct locations and labels."),
  z.object({ ...common, kind: z.literal("parameter-lab"), prompt: text(120),
    visual: z.enum(["bars", "vessel", "dimension"]),
    operation: z.enum(["sum", "difference", "product", "ratio", "share", "scale"]),
    result: z.tuple([text(34), text(18)]),
    inputs: z.array(z.object({ label: text(23), min: number, max: number, initial: number,
      color: z.enum(["blue", "violet", "teal", "amber"]).optional() })).min(2).max(3),
  }).refine(({ inputs, operation, visual }) => inputs.every(({ min, max, initial }) => max - min >= .01 && min <= initial && initial <= max) &&
    new Set(inputs.map(input => words(input.label))).size === inputs.length &&
    (["sum", "product", "share"].includes(operation) || inputs.length === (operation === "scale" ? 3 : 2)) &&
    ((operation !== "ratio" && operation !== "scale") || inputs.at(-1)!.min >= .01) &&
    (operation !== "share" || inputs.every(input => input.min >= 0) && inputs.some(input => input.min >= .01)) &&
    (visual !== "vessel" || inputs.every(input => input.min >= 0)) &&
    (visual !== "dimension" || operation === "sum" && inputs[0].min >= .01 && inputs.every(input => input.min >= 0)),
  "Bound each input around its start value and keep denominators above zero."),
  z.object({ ...common, kind: z.literal("motion-lab"), prompt: text(120),
    tracks: z.array(z.object({ name: text(24), tone, head: z.boolean().optional() })).min(2).max(13),
    links: z.array(z.tuple([z.number().int().min(0).max(12), z.number().int().min(0).max(12)])).max(18),
    frames: z.array(z.object({ label: text(30), cue: text(145), positions: z.array(point).min(2).max(13) })).min(2).max(6),
    angle: z.tuple([z.number().int().min(0).max(12), z.number().int().min(0).max(12), z.number().int().min(0).max(12)]).optional(),
  }).refine(({ tracks, links, frames, angle }) => links.every(([a, b]) => a !== b && a < tracks.length && b < tracks.length) &&
    frames.every(frame => frame.positions.length === tracks.length) &&
    frames.some(frame => JSON.stringify(frame.positions) !== JSON.stringify(frames[0].positions)) &&
    new Set(frames.map(frame => words(frame.label))).size === frames.length &&
    (!angle || new Set(angle).size === 3 && angle.every(index => index < tracks.length)),
  "Link existing tracks and provide distinct, aligned poses."),
  z.object({ ...common, kind: z.literal("sequence-lab"), prompt: text(120),
    pieces: z.array(text(75)).min(3).max(8), order: z.array(z.number().int().min(0).max(7)).min(2).max(8),
    why: text(170), retry: text(120),
  }).refine(({ pieces, order }) => new Set(pieces.map(words)).size === pieces.length && new Set(order).size === order.length &&
    order.every(index => index < pieces.length), "Use distinct pieces and valid indices for the correct order."),
  z.object({ ...common, kind: z.literal("decision-lab"), prompt: text(170),
    nodes: z.array(z.object({ title: text(48), evidence: text(380), visual: objects.optional(), success: z.boolean().optional(), outcomes: z.array(z.object({ label: text(48),
      next: z.number().int().min(1).max(6), why: text(150) })).min(2).max(4).optional() })).min(3).max(7),
  }).refine(({ nodes }) => {
    const reached = new Set([0]);
    const scored = nodes.some(node => node.success !== undefined);
    return Boolean(nodes[0].outcomes) &&
      (!scored || (nodes.some(node => node.success === true) && nodes.some(node => node.success === false))) &&
      nodes.every(({ outcomes, success }, index) => reached.has(index) && (outcomes ? success === undefined : !scored || success !== undefined) && (!outcomes ||
      new Set(outcomes.map(choice => words(choice.label))).size === outcomes.length &&
      new Set(outcomes.map(choice => choice.next)).size >= 2 && outcomes.every(({ next }) => {
        reached.add(next);
        return next > index && next < nodes.length;
      })));
  }, "Use at least two destinations per decision. Keep all nodes reachable and all links forward."),
  canvasSchema,
  z.object({ ...common, kind: z.literal("register-shift"), situation: text(85), intent: text(100), exampleLang: languageTagSchema,
    contexts: z.tuple([registerContext, registerContext]),
  }).refine(({ contexts: [a, b] }) => words(a.person) !== words(b.person) && words(a.sample) !== words(b.sample),
  "Use two distinct audiences and model responses for the same intent."),
  z.object({ ...common, kind: z.literal("algorithm-sort"), algorithm: z.enum(["selection", "insertion"]),
    values: z.array(z.number().int().min(-99).max(99)).min(3).max(8),
  }).refine(({ values }) => values.some((value, index) => index > 0 && value < values[index - 1]), "Start with an unsorted array."),
  z.object({ ...common, kind: z.literal("distribution"), caption: text(100), control: text(40), unit: text(24),
    values: z.array(z.number().int().min(-10).max(30)).min(4).max(8),
    initial: z.number().int().min(-10).max(60),
  }),
  z.object({ ...common, kind: z.literal("buffer-trace"), mode: z.enum(["stack", "queue"]),
    operations: z.array(z.discriminatedUnion("op", [
      z.object({ op: z.literal("add"), value: text(10) }), z.object({ op: z.literal("take") }),
    ])).min(3).max(10),
  }).refine(({ operations }) => operations.some(({ op }) => op === "add") &&
    operations.some(({ op }) => op === "take"), "Include both adding and removing an item."),
  z.object({ ...common, kind: z.literal("focus-order"), elements: z.array(text(25)).min(3).max(5),
    orders: z.array(z.object({ label: text(24), sequence: z.array(z.number().int().min(0).max(4)).min(3).max(5) })).length(2),
  }).refine(({ elements, orders }) => orders[0].sequence.join(",") !== orders[1].sequence.join(",") &&
    orders.every(({ sequence }) => sequence.length === elements.length && new Set(sequence).size === elements.length &&
      sequence.every((index) => index < elements.length)), "Compare two different full focus orders for the same controls."),
  z.object({ ...common, kind: z.literal("step-motion"), caption: text(120),
    objects: z.array(z.object({ label: text(14), tone })).min(1).max(4),
    frames: z.array(z.object({ label: text(28), note: text(130),
      positions: z.array(z.object({ at: point, radius: z.number().min(4).max(17).optional() })).min(1).max(4),
    })).min(2).max(7),
  }).refine(({ objects, frames }) => frames.every(({ positions }) => positions.length === objects.length) &&
    frames.some(({ positions }, index) => index > 0 && positions.some(({ at, radius }, item) => {
      const previous = frames[index - 1].positions[item];
      return previous && (at[0] !== previous.at[0] || at[1] !== previous.at[1] || radius !== previous.radius);
    })), "Supply matching positions and a visible change between steps."),
  z.object({ ...common, kind: z.literal("ux-scale"), mode: z.enum(["type", "spacing"]), sample: designSample }),
  z.object({ ...common, kind: z.literal("palette-audit"), sample: designSample,
    palettes: z.array(z.object({ name: text(24), text: hex, surface: hex, accent: hex, onAccent: hex })).min(2).max(3),
  }).refine(({ palettes }) => new Set(palettes.map(({ name }) => name)).size === palettes.length, "Use distinct palette labels."),
  z.object({ ...common, kind: z.literal("source-compare"), claim: text(110),
    sources: z.array(z.object({ label: text(24), publisher: text(45), year: text(16), excerpt: text(220),
      verdict: z.enum(["direct", "partial", "none"]), evidence: text(105),
    })).min(2).max(3),
  }).refine(({ sources }) => new Set(sources.map(({ verdict }) => verdict)).size >= 2 &&
    new Set(sources.map(({ label }) => label)).size === sources.length, "Compare sources with different support and distinct labels."),
  z.object({ ...common, kind: z.literal("search-strategy"), goal: text(105),
    queries: z.array(z.object({ label: text(24), query: text(88), lesson: text(108),
      results: z.array(z.object({ title: text(55), snippet: text(100) })).min(1).max(2),
    })).min(2).max(3),
  }).refine(({ queries }) => new Set(queries.map(({ query }) => query)).size === queries.length,
    "Compare distinct queries for the same information need."),
  z.object({
    ...common, kind: z.literal("studio"), preset: z.enum(studioPresets), prompt: text(125),
    sample: text(64).optional(), caption: text(110).optional(),
    target: z.object({ distance: z.number().int().min(80).max(340), width: z.number().int().min(24).max(76) }).optional(),
    flow: z.object({ action: text(30), context: text(80), pending: text(100), success: text(100), done: text(26) }).optional(),
  }).refine(({ preset, target, flow }) => (!target || preset === "target-acquisition") && (!flow || preset === "feedback-flow"),
    "Use target measurements or feedback copy only with the corresponding studio preset."),
  z.object({
    ...common, kind: z.literal("refraction"), angle: text(24), transmitted: text(24), reflected: text(34),
    from: z.object({ name: text(20), index: z.number().min(1).max(3.6) }),
    to: z.object({ name: text(20), index: z.number().min(1).max(3.6) }),
  }),
  z.object({
    ...common, kind: z.literal("orbit"), radius: text(24), period: text(24), years: text(10),
    play: text(22), pause: text(22), step: text(22),
  }),
  z.object({
    ...common, kind: z.literal("rc"),
    supplyV: z.number().min(-rcLimits.voltage).max(rcLimits.voltage),
    initialV: z.number().min(-rcLimits.voltage).max(rcLimits.voltage),
    sourceKOhm: z.number().min(rcLimits.minKOhm).max(rcLimits.sourceKOhm),
    capacitanceMicroF: z.number().min(1).max(rcLimits.microfarads),
    loadsKOhm: z.tuple([z.number(), z.number(), z.number()]),
  }).refine(({ supplyV, initialV, loadsKOhm: [low, middle, high] }) =>
    (supplyV !== 0 || initialV !== 0) && low >= rcLimits.minKOhm && high <= rcLimits.loadKOhm && low < middle && middle < high,
  "Choose three ascending loads and an actual transient."),
  z.object({
    ...common, kind: z.literal("diagram"), description: text(120),
    states: z.array(z.object({ name: text(20), note: text(105), objects })).min(2).max(4),
  }).refine(({ states }) => new Set(states.map(({ name }) => name)).size === states.length &&
    new Set(states.map(({ objects }) => JSON.stringify(objects))).size === states.length,
  "Each state needs a different name and a visible change in the diagram."),
  z.object({ ...common, kind: z.literal("chart"), control: text(31), graph: chartEvidenceSchema, playback: z.literal(true).optional() }),
  z.strictObject({
    ...common, kind: z.literal("notation"), prompt: text(120), clef: z.enum(["treble", "bass"]).default("treble"),
    beats: z.union([z.literal(2), z.literal(3), z.literal(4)]).default(4), tempo: z.number().int().min(45).max(160).optional(),
    measures: z.array(z.array(scoreNote).min(1).max(8)).min(1).max(3),
  }).superRefine(({ measures, clef, beats }, ctx) => {
    const [min, max] = clef === "treble" ? [55, 84] : [33, 64];
    measures.forEach((notes, bar) => {
      if (notes.reduce((sum, { duration }) => sum + notationBeats[duration], 0) !== beats) {
        ctx.addIssue({ code: "custom", path: ["measures", bar], message: "Fill the stated meter with notes and rests." });
      }
      notes.forEach(({ pitch }, index) => {
        if (pitch === null) return;
        const midi = notationMidi(pitch);
        if (midi < min || midi > max) ctx.addIssue({ code: "custom", path: ["measures", bar, index, "pitch"],
          message: clef === "treble" ? "Use an introductory treble pitch from G3 to C6." : "Use an introductory bass pitch from A1 to E4." });
      });
    });
  }),
  z.object({
    ...common, kind: z.literal("color-context"), mode: z.enum(["lightness", "hue"]), prompt: text(96),
  }),
  z.object({
    ...common, kind: z.literal("fretboard"), prompt: text(96), firstFret: z.number().int().min(1).max(8).default(1),
    reference: z.object({ string: z.number().int().min(1).max(6), fret: z.number().int().min(0).max(12) }).optional(),
  }).refine(({ reference, firstFret }) => {
    if (!reference) return true;
    const positions = guitarPositions(firstFret);
    const start = positions.find(({ string, fret }) => string === reference.string && fret === reference.fret);
    return start && positions.some((candidate) => candidate !== start && candidate.midi === start.midi);
  }, "Choose a visible reference pitch with a second playable position."),
  z.object({
    ...common, kind: z.literal("guitar-score"), prompt: text(120), tempo: z.number().int().min(45).max(160),
    beats: z.union([z.literal(3), z.literal(4)]).default(4),
    measures: z.array(z.array(z.object({ string: z.number().int().min(1).max(6), fret: z.number().int().min(0).max(12),
      duration: z.enum(["eighth", "quarter", "half", "whole"]) })).min(1).max(8)).min(1).max(3),
  }).refine(({ measures, beats }) => measures.every((notes) => notes.reduce((total, { duration }) =>
    total + { eighth: .5, quarter: 1, half: 2, whole: 4 }[duration], 0) === beats), "Each measure must fill the stated meter."),
  z.object({
    ...common, kind: z.literal("binary-search"), prompt: text(120),
    values: z.array(z.number().int().min(-99).max(999)).min(5).max(12),
    targets: z.tuple([z.number().int().min(-99).max(999), z.number().int().min(-99).max(999)]),
  }).refine(({ values, targets: [first, second] }) => values.every((value, index) => index === 0 || value > values[index - 1]) &&
    values.includes(first) && first !== second, "Use a strictly increasing array, a present first target and a different second target."),
  z.object({
    ...common, kind: z.literal("classifier"), prompt: text(120), positiveLabel: text(22),
    samples: z.array(z.object({ label: text(36), score: z.number().int().min(0).max(100), actual: z.boolean() })).min(5).max(12),
  }).refine(({ samples }) => samples.some(({ actual }) => actual) && samples.some(({ actual }) => !actual) &&
    samples.some(({ score }) => score < 50) && samples.some(({ score }) => score > 50), "Include positive and negative examples with scores on both sides of 50."),
  z.object({
    ...common, kind: z.literal("dialogue"), setup: text(80), exampleLang: languageTagSchema.optional(),
    choices: z.array(z.object({ label: text(20), line: text(130), reply: text(105), note: text(85) })).min(2).max(4),
  }).refine(({ choices }) => new Set(choices.map(({ label }) => label)).size === choices.length &&
    new Set(choices.map(({ line, reply }) => JSON.stringify([line, reply]))).size === choices.length,
  "Changing the expression must change the visible conversation."),
  z.object({
    ...common, kind: z.literal("focus"), exampleLang: languageTagSchema, word: text(18),
    parts: z.array(text(30)).min(2).max(6), placements: z.array(focusPlacement).min(2).max(3),
  }).refine(({ parts, placements }) => placements.every(({ at }, index) => at < parts.length &&
    (index === 0 || at > placements[index - 1].at)) &&
    new Set(placements.map(({ meaning }) => meaning.normalize("NFKC").toLowerCase())).size === placements.length,
  "Provide distinct meanings at two or three increasing positions within the sentence.")
    .refine(({ word, parts, exampleLang }) => Boolean(words(word)) && !containsTerm(parts.join(" "), word, exampleLang),
      "Keep the movable word outside the base sentence."),
  z.object({
    ...common, kind: z.literal("word"), exampleLang: languageTagSchema, term: text(28),
    examples: z.tuple([wordExample, wordExample]),
  }).refine(({ term, exampleLang, examples: [first, second] }) => Boolean(words(term)) && words(first.line) !== words(second.line) &&
    words(first.cue) !== words(second.cue) && [first, second].every(({ line }) => containsTerm(line, term, exampleLang)),
  "Use the same target term in two distinct situations."),
  z.strictObject({ ...common, kind: z.literal("flashcards"), termLanguage: languageTagSchema, meaningLanguage: languageTagSchema.optional(),
    cards: z.array(flashcard).min(flashcardLimits.min).max(flashcardLimits.max),
  }).refine(({ cards }) => new Set(cards.map(({ term }) => flashcardTermKey(term))).size === cards.length,
    "Use one distinct term per card."),
  z.object({
    ...common, kind: z.literal("compose"), exampleLang: languageTagSchema, icon: z.enum(focusIcons),
    incoming: text(94), prompt: text(100), hint: text(100), end: z.enum([".", "?", "!"]),
    tiles: z.array(text(32)).min(3).max(8),
    answers: z.array(replyBranch).min(1).max(3),
    repair: replyBranch.optional(),
  }).refine(({ tiles, answers, repair }) => {
    const branches = repair ? [...answers, repair] : answers;
    const normalized = tiles.map(words);
    return normalized.every(Boolean) && new Set(normalized).size === tiles.length &&
      normalized.join(" ").split(" ").length <= 22 &&
      tiles.every((tile) => !/[.!?]$/u.test(tile)) &&
      branches.every(({ order, reply }) => new Set(order).size === order.length &&
        order.every((tile) => tile < tiles.length) && words(reply) !== order.map((index) => normalized[index]).join(" ")) &&
      new Set(branches.map(({ order }) => order.map((index) => normalized[index]).join(" "))).size === branches.length &&
      answers.every(({ order }) => order.some((tile, position) => position > 0 && order[position - 1] > tile));
  }, "Provide shuffled phrase tiles, valid distinct orders, and listener responses that don't repeat the learner's sentence."),
  z.object({
    ...common, kind: z.literal("writing"), format: z.enum(["paragraph", "task1"]).optional(),
    prompt: text(95), reveal: text(26), example: text(1400), tip: text(110),
    exampleLang: languageTagSchema.optional(), checks: z.array(text(80)).min(1).max(3).optional(), reason: text(150).optional(),
    drills: z.array(z.object({ pattern: text(52), task: text(116), sample: text(165), reason: text(122) })).min(2).max(3).optional(),
    joinDrills: z.boolean().optional(),
    graph: chartEvidenceSchema.optional(), illustration: z.object({ description: text(120), objects }).optional(),
    diagramText: z.string().max(4800).refine(isWritingDiagram).optional(),
  }).refine(({ graph, illustration, diagramText }) => [graph, illustration, diagramText].filter(Boolean).length <= 1,
      "Give the writing exercise a single visual reference.")
    .refine(({ joinDrills, format, drills }) => !joinDrills || (format === "paragraph" && Boolean(drills)),
      "Only join connected sentence drills into a paragraph.")
    .refine(({ format, example, exampleLang, graph, illustration, diagramText }) => format === "task1" ?
      Boolean(graph || illustration || diagramText) && (!exampleLang || /^en(?:-|$)/iu.test(exampleLang)) && words(example).split(" ").length >= 150 :
      example.length <= (format === "paragraph" ? 650 : 220),
      "Use a visual and a 150-word Task 1 model, a paragraph up to 650 characters, or a sentence up to 220."),
  z.object({
    ...common, kind: z.literal("tense-timeline"), situation: text(100), event: text(34),
    outsideBefore: z.number().int().min(0).max(2).default(2),
    closed: timeWindow, through: timeWindow,
  }).refine(({ closed, through }) => words(closed.label) !== words(through.label) && words(closed.sample) !== words(through.sample),
    "Use two distinct time expressions and model responses."),
  z.object({
    ...common, kind: z.literal("voice-shift"), situation: text(96), agent: text(34), receiver: text(34),
    activeVerb: text(28), be: z.enum(["is", "are", "was", "were", "will be"]), participle: text(23),
    time: text(26).optional(), activeWhy: text(110), passiveWhy: text(110), task: text(120), cue: text(110).optional(), sample: text(120),
  }).refine(({ agent, receiver, activeVerb, participle }) => words(agent) !== words(receiver) &&
    [agent, receiver, activeVerb, participle].every((value) => !/[.!?]$/u.test(value)),
    "Provide distinct noun phrases and verb forms without sentence punctuation."),
  z.object({ ...common, kind: z.literal("clause-scope"), icon: z.enum(focusIcons),
    guided: clauseCase, transfer: clauseCase.extend({ intent: z.enum(["limit", "add"]) }),
  }).refine(({ guided, transfer }) => mixedRoster(guided) && words(guided.group) !== words(transfer.group) &&
    (transfer.intent === "limit" ? mixedRoster(transfer) : transfer.members.every(({ matches }) => matches)) &&
    [guided, transfer].every(({ group, clause, action, property, members }) =>
      [group, clause, action].every((part) => !/[,.!?]/u.test(part)) && words(property[0]) !== words(property[1]) &&
      new Set(members.map(({ name }) => words(name))).size === members.length),
  "Supply distinct groups and names, bare sentence parts, and a roster consistent with the transfer intent."),
  z.object({
    ...common, kind: z.literal("language-lab"), exampleLang: languageTagSchema, situation: text(100),
    turns: z.array(productionTurn).min(1).max(6), format: z.literal("task2").optional(),
  }).refine(({ turns }) => new Set(turns.map(({ task }) => words(task))).size === turns.length &&
    turns.filter(({ mode }) => mode === "essay").length <= 1,
    "Use a different communicative action on each turn.").refine(({ format, turns, exampleLang }) =>
      !format || (turns.at(-1)?.mode === "essay" && /^en(?:-|$)/iu.test(exampleLang)),
    "Use format task2 for a full English response in the final essay turn."),
  z.object({
    ...common, kind: z.literal("reading-evidence"), passageLang: languageTagSchema,
    passage: z.array(z.array(text(240)).min(1).max(4)).min(2).max(3),
    items: z.array(readingItem).min(2).max(4),
  }).refine(({ passage, items }) => items.every(({ evidence }) => evidence.every((line) => line < passage.flat().length)) &&
    new Set(items.map(({ claim }) => words(claim))).size === items.length,
    "Tie evidence to a real sentence and use distinct reading claims."),
  z.object({
    ...common, kind: z.literal("reading-headings"), passageLang: languageTagSchema,
    headings: z.array(text(76)).min(3).max(6),
    paragraphs: z.array(z.object({
      sentences: z.array(text(215)).min(2).max(5),
      heading: z.number().int().nonnegative(), clue: z.number().int().nonnegative(),
      reason: text(190), distractor: z.number().int().nonnegative(), contrast: text(175),
    })).min(2).max(4),
  }).refine(({ headings, paragraphs }) => {
    const keys = new Set(paragraphs.map(({ heading }) => heading));
    return headings.length > paragraphs.length && keys.size === paragraphs.length &&
      new Set(headings.map(words)).size === headings.length &&
      paragraphs.every(({ sentences, heading, clue, distractor }) =>
        heading < headings.length && clue < sentences.length && distractor < headings.length && !keys.has(distractor));
  }, "Use unique heading matches, spare headings as distractors, and clues within their own paragraphs."),
  z.object({
    ...common, kind: z.literal("worked"),
    steps: z.array(z.object({ given: text(workedStepLimits.given), question: text(workedStepLimits.question),
      hint: text(workedStepLimits.hint), answer: text(workedStepLimits.answer), why: text(workedStepLimits.why) }))
      .min(2).max(3),
    transfer: z.object({ given: text(workedTransferLimits.given), question: text(workedTransferLimits.question),
      answer: text(workedTransferLimits.answer), why: text(workedTransferLimits.why) }).optional(),
  }).refine(({ steps, transfer }) => {
    const normalize = (value: string) => value.normalize("NFKC").replace(/\s/g, "").toLowerCase();
    if (new Set(steps.map(({ question }) => normalize(question))).size !== steps.length ||
        steps.some(({ given, hint, answer }) => given === answer || hint === answer)) return false;
    return !transfer || (normalize(transfer.given) !== normalize(transfer.answer) && steps.every((step) =>
      (["given", "question", "answer"] as const).every((field) => normalize(step[field]) !== normalize(transfer[field]))));
  }, "Give each step a distinct question, keep the answer out of the cue, and use a fresh transfer problem."),
  z.object({
    ...common, kind: z.literal("code"), prompt: text(85), run: text(24), output: text(24), error: text(65),
    source: text(700), sample: text(220),
  }).refine(({ source, sample }) => source !== sample, "Provide an edit that changes the program's output."),
  z.object({
    ...common, kind: z.literal("code-trace"),
    codeLanguage: text(24), source: text(780), prompt: text(118),
    watch: z.array(text(24)).min(1).max(3),
    cases: z.array(z.object({
      name: text(30), input: text(90),
      steps: z.array(z.object({
        line: z.number().int().min(1).max(24),
        values: z.array(text(28)).min(1).max(3),
        result: text(76), why: text(130),
      })).min(2).max(5),
    })).length(2),
  }).refine(({ source, watch, cases }) => {
    const lines = source.split(/\r?\n/);
    const distinct = new Set(watch.map(words)).size === watch.length;
    return distinct && lines.length <= 24 && cases[0].name !== cases[1].name && cases[0].input !== cases[1].input &&
      cases.every(({ steps }) => steps.some((step) => JSON.stringify(step.values) !== JSON.stringify(steps[0].values) ||
        step.result !== steps[0].result) && steps.every(({ values, line }) => values.length === watch.length && lines[line - 1]?.trim())) &&
      JSON.stringify(cases[0].steps.map(({ line, values, result }) => [line, values, result])) !==
        JSON.stringify(cases[1].steps.map(({ line, values, result }) => [line, values, result]));
  }, "Use one real snippet and two meaningfully different cases; each step must point to a real line and give one value per watched variable."),
  z.object({
    ...common, kind: z.literal("quiz"), question: text(120),
    choices: z.array(z.object({ label: text(42), feedback: text(100) })).min(2).max(4),
    correct: z.number().int().min(0).max(3),
  }).refine(({ choices, correct }) => correct < choices.length &&
    new Set(choices.map(({ label }) => label)).size === choices.length &&
    new Set(choices.map(({ feedback }) => feedback)).size === choices.length,
  "Give each distinct choice its own feedback and identify the answer."),
  z.strictObject({ ...common, kind: z.literal("media"), asset: z.enum(lessonMediaIds), prompt: text(155), moments: z.boolean().optional() }),
]);

export const maxSceneRecipeLength = 5_000;
export const maxComposedSceneRecipeLength = 9_000;
export const maxFlashcardRecipeLength = 13_000;
export type SceneRecipe = z.infer<typeof sceneRecipeSchema>;
