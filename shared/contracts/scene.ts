import { z } from "zod";
import { guitarPositions } from "../practice/fretboard.ts";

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
const language = z.literal("en");
const common = {
  v: z.literal(1),
  lang: language,
  title: text(72),
};

const graph = z.object({
  type: z.enum(["bar", "line"]).optional(),
  labels: z.array(text(16)).min(2).max(8),
  unit: text(28),
  series: z.array(z.object({ name: text(30), values: z.array(number).min(2).max(8) })).min(1).max(2),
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
const containsTerm = (text: string, term: string) => (" " + words(text) + " ").includes(" " + words(term) + " ");
const wordExample = z.object({ cue: text(23), line: text(110), gloss: text(92), icon: z.enum(focusIcons) });
const replyOrder = z.array(z.number().int().min(0).max(7)).min(2).max(5);
const replyBranch = z.object({ order: replyOrder, reply: text(100), note: text(128) });
const optionalTurnText = (max: number) => z.string().trim().max(max).nullish().transform((value) => value || undefined);
const productionTurn = z.object({
  target: text(48), mode: z.enum(["write", "speak", "rewrite", "essay", "retrieve"]), task: text(120),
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

export const canvasTools = ["client", "server", "database", "cloud", "queue", "lock", "code", "person", "image", "text",
  "button", "box", "circle", "triangle", "star", "bolt", "point"] as const;
const canvasNode = z.tuple([text(22), z.enum(canvasTools), z.number().int().min(16).max(84), z.number().int().min(13).max(87),
  z.enum(["mint", "iris", "peach", "sky", "stone"]).optional()]);
const canvasLink = z.tuple([z.number().int().min(0).max(7), z.number().int().min(0).max(7),
  z.enum(["flow", "line"]).optional()]);
const registerContext = z.object({ person: text(28), relationship: text(36), cue: text(76), sample: text(190), why: text(125) });

export const sceneRecipeSchema = z.discriminatedUnion("kind", [
  z.object({ ...common, kind: z.literal("canvas"), mode: z.enum(["flow", "layout", "triangle", "field"]),
    task: text(115), nodes: z.array(canvasNode).min(2).max(8), links: z.array(canvasLink).max(12).optional(),
    tools: z.array(z.enum(canvasTools)).min(1).max(8).optional(),
  }).refine(({ mode, nodes, links = [], tools = [] }) => new Set(nodes.map(([label]) => label.toLocaleLowerCase())).size === nodes.length &&
    new Set(links.map(([from, to]) => `${from}:${to}`)).size === links.length && new Set(tools).size === tools.length &&
    links.every(([from, to]) => from !== to && from < nodes.length && to < nodes.length) &&
    (mode !== "triangle" || (nodes.length === 3 && nodes.every(([, tool]) => tool === "point") && !links.length && !tools.length)) &&
    (mode !== "field" || (nodes.length === 2 && !links.length && !tools.length && nodes[0].slice(2, 4).join() !== nodes[1].slice(2, 4).join())),
  "Use distinct labels and tools, and unique directed links between existing nodes. Triangle requires three points; field requires two separate bodies. Both omit links and tools."),
  z.object({ ...common, kind: z.literal("register-shift"), situation: text(85), intent: text(100), exampleLang: language,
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
  z.object({ ...common, kind: z.literal("chart"), control: text(31), graph }),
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
  }).refine(({ values, targets: [present, absent] }) => values.every((value, index) => index === 0 || value > values[index - 1]) &&
    values.includes(present) && !values.includes(absent), "Use a strictly increasing array, one present target and one absent target."),
  z.object({
    ...common, kind: z.literal("classifier"), prompt: text(120), positiveLabel: text(22),
    samples: z.array(z.object({ label: text(36), score: z.number().int().min(0).max(100), actual: z.boolean() })).min(5).max(12),
  }).refine(({ samples }) => samples.some(({ actual }) => actual) && samples.some(({ actual }) => !actual) &&
    samples.some(({ score }) => score < 50) && samples.some(({ score }) => score > 50), "Include positive and negative examples with scores on both sides of 50."),
  z.object({
    ...common, kind: z.literal("dialogue"), setup: text(80), exampleLang: language.optional(),
    choices: z.array(z.object({ label: text(20), line: text(130), reply: text(105), note: text(85) })).min(2).max(4),
  }).refine(({ choices }) => new Set(choices.map(({ label }) => label)).size === choices.length &&
    new Set(choices.map(({ line, reply }) => JSON.stringify([line, reply]))).size === choices.length,
  "Changing the expression must change the visible conversation."),
  z.object({
    ...common, kind: z.literal("focus"), exampleLang: language, word: text(18),
    parts: z.array(text(30)).min(2).max(6), placements: z.array(focusPlacement).min(2).max(3),
  }).refine(({ parts, placements }) => placements.every(({ at }, index) => at < parts.length &&
    (index === 0 || at > placements[index - 1].at)) &&
    new Set(placements.map(({ meaning }) => meaning.normalize("NFKC").toLowerCase())).size === placements.length,
  "Provide distinct meanings at two or three increasing positions within the sentence.")
    .refine(({ word, parts }) => Boolean(words(word)) && !containsTerm(parts.join(" "), word),
      "Keep the movable word outside the base sentence."),
  z.object({
    ...common, kind: z.literal("word"), exampleLang: language, term: text(28),
    examples: z.tuple([wordExample, wordExample]),
  }).refine(({ term, examples: [first, second] }) => Boolean(words(term)) && words(first.line) !== words(second.line) &&
    words(first.cue) !== words(second.cue) && [first, second].every(({ line }) => containsTerm(line, term)),
  "Use the same target term in two distinct situations."),
  z.object({
    ...common, kind: z.literal("compose"), exampleLang: language, icon: z.enum(focusIcons),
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
    exampleLang: language.optional(), checks: z.array(text(80)).min(1).max(3).optional(), reason: text(150).optional(),
    drills: z.array(z.object({ pattern: text(52), task: text(116), sample: text(165), reason: text(122) })).min(2).max(3).optional(),
    graph: graph.optional(), illustration: z.object({ description: text(120), objects }).optional(),
  }).refine(({ graph, illustration }) => !graph || !illustration, "Give the writing exercise a single visual reference.")
    .refine(({ format, example, graph, illustration }) => format === "task1" ?
      Boolean(graph || illustration) && words(example).split(" ").length >= 150 : example.length <= (format === "paragraph" ? 650 : 220),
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
    ...common, kind: z.literal("language-lab"), exampleLang: language, situation: text(100),
    turns: z.array(productionTurn).min(1).max(6),
  }).refine(({ turns }) => new Set(turns.map(({ task }) => words(task))).size === turns.length &&
    turns.filter(({ mode }) => mode === "essay").length <= 1,
    "Use a different communicative action on each turn."),
  z.object({
    ...common, kind: z.literal("reading-evidence"), passageLang: language,
    passage: z.array(z.array(text(240)).min(1).max(4)).min(2).max(3),
    items: z.array(readingItem).min(2).max(4),
  }).refine(({ passage, items }) => items.every(({ evidence }) => evidence.every((line) => line < passage.flat().length)) &&
    new Set(items.map(({ claim }) => words(claim))).size === items.length,
    "Tie evidence to a real sentence and use distinct reading claims."),
  z.object({
    ...common, kind: z.literal("reading-headings"), passageLang: language,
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
]);

export const maxSceneRecipeLength = 5_000;
export type SceneRecipe = z.infer<typeof sceneRecipeSchema>;
