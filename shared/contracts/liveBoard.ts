import { z } from "zod";
import { sceneRecipeSchema } from "./scene.ts";

const label = (max: number) => z.string().trim().min(1).max(max);
const index = z.int().min(0).max(23);
const point = z.number().min(-10).max(10);
const edge = z.tuple([index, index]);
const length = z.number().min(.2).max(3);
const angle = z.number().min(5).max(85);
const speed = z.number().min(1).max(40);
const scalar = z.union([z.string().max(80), z.number(), z.boolean(), z.null()]);
const variables = z.array(z.tuple([label(32), scalar])).min(1).max(8)
  .refine(rows => new Set(rows.map(([key]) => key)).size === rows.length, "Duplicate variable.");
const common = {
  title: label(100),
  prompt: label(420),
  focus: label(180).optional(),
  steps: z.array(z.object({ focus: label(180), note: label(220), variables: variables.optional() })).min(1).max(12).optional(),
  step: index.optional(),
  draft: z.string().max(20_000).optional(),
  selection: z.tuple([z.int().min(0).max(20_000), z.int().min(0).max(20_000)]).optional(),
};

const activityWork = {
  snapshot: z.json().refine(value => JSON.stringify(value).length <= 16_000).optional(),
  helped:z.boolean().optional(), completed:z.boolean().optional(), action:label(240).optional(),
  verdict:z.enum(["correct","incorrect","unscored"]).optional(),
  attempt:z.object({question:label(500),answer:label(500)}).optional(),
};

export const liveBoardSchema = z.discriminatedUnion("kind", [
  // Only persist the validated recipe and bounded learner data. The renderer
  // is compiled from trusted components on demand, never from saved HTML.
  z.object({
    ...common, kind: z.literal("activity"),
    recipe: sceneRecipeSchema.refine(recipe => JSON.stringify(recipe).length <= 16_000),
    ...activityWork,
  }),
  z.object({...common,...activityWork,kind:z.literal("published"), activityId:label(180), version:label(64)}),
  z.object({
    ...common, kind: z.literal("code"), language: label(30), code: z.string().max(20_000),
    cases: z.array(z.object({name:label(48), check:label(240), expected:label(160)})).min(2).max(4).optional(),
    results: z.array(z.object({passed:z.boolean(), actual:z.string().max(350)})).min(2).max(4).optional(),
    suggestion: z.string().max(20_000).refine(code => !!code.trim()).optional(),
    run: z.object({ status: z.enum(["ok", "runtime-error", "compile-error", "timeout", "output-limit"]), output: z.string().max(2000) }).optional(),
  }),
  z.object({
    ...common, kind: z.literal("reading"), text: label(12_000),
    evidence: z.tuple([z.int().min(0).max(12_000), z.int().min(0).max(12_000)]).optional(),
  }),
  z.object({ ...common, kind: z.literal("writing"), text: z.string().max(6000).optional() }),
  z.object({
    ...common, kind: z.literal("data"), rows: z.array(z.tuple([label(48), z.number().min(-1e9).max(1e9).nullable()])).min(1).max(20),
    original: z.array(z.number().min(-1e9).max(1e9).nullable()).max(20).optional(),
    unit: label(16).optional(), language: z.enum(["python","javascript"]).optional(), editable: z.boolean().optional(),
  }),
  z.object({
    ...common, kind: z.literal("sequence"), items: z.array(z.union([label(160), z.number()])).min(2).max(24),
    reference:z.string().max(3500).optional(), answerIndices:z.array(index).max(24).optional(), explanation:label(320).optional(),
    mode: z.enum(["order", "select"]).optional(), single: z.boolean().optional(), allowNone: z.boolean().optional(), selected: z.array(index).max(24).optional(),
  }),
  z.object({ ...common, kind: z.literal("diagram"), nodes: z.array(label(40)).min(2).max(10), edges: z.array(edge).max(30) }),
  z.object({
    ...common, kind: z.literal("physics"), model: z.enum(["pendulum", "projectile"]),
    length: length.optional(), angle: angle.optional(), speed: speed.optional(),
    progress: z.number().min(0).max(1).optional(),
    // Store only the input to each run. Recompute the readout from the same model on restore.
    measurements: z.array(z.union([z.tuple([length]), z.tuple([angle,speed])])).max(8).optional(),
  }),
  z.object({
    ...common, kind: z.literal("scene"), parts: z.array(z.object({
      label: label(42), shape: z.enum(["box", "sphere", "cylinder"]), at: z.tuple([point,point,point]),
      size: z.number().min(.2).max(4).optional(),
    })).min(1).max(16),
    rotation: z.number().min(-180).max(180).optional(), spread: z.number().min(0).max(1).optional(),
    part: index.optional(),
  }),
]).superRefine((board, ctx) => {
  function invalid(key: string) { ctx.addIssue({ code: "custom", path: [key], message: "Invalid " + key + " for this board." }); }
  if (board.step !== undefined && board.step >= (board.steps?.length ?? 0)) invalid("step");
  const source = board.draft ?? (board.kind === "code" ? board.code : "");
  if (board.selection?.some(i => i > source.length)) invalid("selection");
  if (board.kind === "reading" && board.evidence &&
    (board.evidence[0] >= board.evidence[1] || board.evidence[1] > board.text.length)) invalid("evidence");
  if (board.kind === "diagram" && (new Set(board.nodes).size !== board.nodes.length ||
    new Set(board.edges.map(String)).size !== board.edges.length ||
    board.edges.some(([a,b]) => a === b || a >= board.nodes.length || b >= board.nodes.length))) invalid("edges");
  if (board.kind === "data" && board.original && board.original.length !== board.rows.length) invalid("original");
  if (board.kind === "sequence" && board.answerIndices && (new Set(board.answerIndices).size!==board.answerIndices.length || board.answerIndices.some(i=>i>=board.items.length))) invalid("answerIndices");
  if (board.kind === "sequence" && board.single && (board.selected?.length ?? 0)>1 && board.mode !== "order") invalid("selected");
  if (board.kind === "sequence" && board.selected && (new Set(board.selected).size !== board.selected.length ||
    board.selected.some(i => i >= board.items.length))) invalid("selected");
  if (board.kind === "scene" && board.part !== undefined && board.part >= board.parts.length) invalid("part");
  if (board.kind === "physics" && board.measurements?.some(row => row.length !== (board.model === "pendulum" ? 1 : 2))) invalid("measurements");
});

export type LiveBoardData = z.infer<typeof liveBoardSchema>;

export function liveWorkChanged(before: LiveBoardData | null, after: LiveBoardData | null) {
  if (!before || !after) return before !== after;
  const prior: Record<string, unknown> = before;
  const next: Record<string, unknown> = after;
  return [...new Set([...Object.keys(prior), ...Object.keys(next)])].some(key =>
    !["selection", "step", "focus"].includes(key) && JSON.stringify(prior[key]) !== JSON.stringify(next[key]));
}

export const liveBoardDirections = `One live board, plain JSON. Include kind, title (2–5 words naming the object), prompt (one concrete action, usually <18 words). Don't repeat speech or labels. Optional focus (exact quote or label), steps:[{focus,note}] only to reveal a change or guide attention, one short insight each. Fields by kind:
code: language, code (manual run python/javascript/sql; rust/go if installed; others editable). For a trace, add variables:[["x",0],["known",true]] to each step and focus exact code. These are guided examples, never observed output.
reading: text (original passage, select evidence). writing: optional text (reference to respond to).
data: rows:[[label,number|null],...], optional unit. Editable with linked bars. null = missing. Set editable:false for fixed evidence like IELTS. Only for code lessons add language:"python" or "javascript" for linked values.
sequence: items:[string|number,...], mode:"select" or "order" (tap items in desired order). For one correct option set single:true. Set allowNone:true if the answer could be empty.
diagram: nodes:[distinct labels], edges:[[fromIndex,toIndex],...] zero-based directed.
physics: model:"pendulum" (length .2–3 m) or "projectile" (angle 5–85 degrees, speed 1–40 m/s). Play records one cycle or flight.
scene: parts:[{label,shape:"box"|"sphere"|"cylinder",at:[x,y,z],size:1}] for spatial concepts.
Use labels people know. Never invent learner state, output, or evidence. No HTML.`;
