import { z } from "zod";
import { teachingLanguageSchema } from "../course/teachingLanguage.ts";

const text = (max: number) => z.string().trim().min(1).max(max);
const index = z.number().int().min(0).max(7);
const x = z.number().int().min(16).max(84);
const y = z.number().int().min(13).max(87);
export const canvasTools = ["client", "server", "database", "cloud", "queue", "lock", "code", "person", "image", "text",
  "button", "box", "circle", "triangle", "star", "bolt", "point", "api", "cache", "router", "terminal", "storage"] as const;
const shape = z.enum(canvasTools);
const palette = z.array(shape).min(1).max(8);
const node = z.tuple([text(22), shape, x, y, z.enum(["mint", "iris", "peach", "sky", "stone"]).optional()]);
const link = z.tuple([index, index, z.enum(["flow", "line"]).optional()]);
const piece = z.union([index, shape]);
const edit = z.object({
  move: z.boolean().optional(),
  connect: z.boolean().default(false),
  remove: z.boolean().default(false),
  label: z.boolean().default(false),
  add: palette.optional(),
  shape: palette.optional(),
});
const rule = z.discriminatedUnion("op", [
  z.object({ op: z.literal("link"), from: piece, to: piece, present: z.boolean().default(true) }),
  z.object({ op: z.literal("align"), a: piece, b: piece, axis: z.enum(["x", "y"]), tolerance: z.number().int().min(1).max(20).default(3) }),
  z.object({ op: z.literal("place"), piece, at: z.tuple([x, y]), tolerance: z.number().int().min(1).max(20).default(5) }),
  z.object({ op: z.literal("count"), shape, count: z.number().int().min(0).max(10) }),
  z.object({ op: z.literal("name"), piece, name: text(22) }),
  z.object({ op: z.literal("shape"), piece, shape }),
  z.object({ op: z.literal("quantity"), min: z.number().min(0).max(500), max: z.number().min(0).max(500) }).refine(({ min, max }) => min < max),
]);
const frame = z.strictObject({
  label: text(105),
  nodes: z.array(index).min(1).max(8),
  links: z.array(z.number().int().min(0).max(11)).max(12).default([]),
});
const solutionAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("add"), shape }),
  z.strictObject({ op: z.literal("name"), node: z.number().int().min(0).max(9), name: text(22) }),
  z.strictObject({ op: z.literal("shape"), node: z.number().int().min(0).max(9), shape }),
  z.strictObject({ op: z.literal("link"), from: z.number().int().min(0).max(9), to: z.number().int().min(0).max(9), present: z.boolean().default(true) }),
]);

const canvasFields = z.object({
  v: z.literal(1),
  lang: teachingLanguageSchema,
  title: text(72),
  kind: z.literal("canvas"),
  mode: z.enum(["arrange", "flow", "layout", "triangle", "field"]),
  intent: z.enum(["demonstrate", "exercise"]).optional(),
  task: text(115),
  background: z.enum(["plain", "dots", "grid", "blueprint"]).optional(),
  nodes: z.array(node).min(2).max(8),
  links: z.array(link).max(12).optional(),
  tools: palette.optional(),
  edit: edit.optional(),
  steps: z.array(frame).min(2).max(8).optional(),
  goal: z.object({ rules: z.array(rule).min(1).max(5), success: text(155), hint: text(150),
    solution: z.array(solutionAction).min(1).max(8).optional() }).optional(),
});

type Canvas = z.infer<typeof canvasFields>;
type CanvasCapabilities = Partial<z.infer<typeof edit>> & { move: boolean };
const legacyBuild = /^(?:add|build|insert|put|place|replace|arrange|complete|assemble|create)\b|(?:اضافه کن|درج کن|قرار بده|بچین|جایگزین کن)/iu;
const legacyChange = /^(?:move|drag|connect|wire|rewire|route|align|adjust|change|remove)\b|(?:جابه‌جا کن|وصل کن|تغییر بده|تراز کن|حذف کن)/iu;

export function canvasCapabilities({ mode, intent, steps, task, edit, tools, goal }: Canvas): CanvasCapabilities {
  if (intent === "demonstrate" || steps) return { move: false };
  if (edit) return { ...edit, move: edit.move ?? true };
  if (intent === "exercise") return { move: true };
  const builds = mode !== "flow" || legacyBuild.test(task);
  const changes = builds || legacyChange.test(task) || Boolean(goal);
  return { move: changes, connect: changes && Boolean(tools?.length), add: builds ? tools : undefined };
}

const unique = (values: unknown[]) => new Set(values).size === values.length;
const validFrameLinks = (frames: NonNullable<Canvas["steps"]>, nodes: Canvas["nodes"], links: NonNullable<Canvas["links"]>) => {
  const visualKey = ({ nodes, links }: typeof frames[number]) => [...nodes].sort().join(",") + ":" + [...links].sort().join(",");
  return unique(frames.map(visualKey)) && frames.every(frame => unique(frame.nodes) && unique(frame.links) &&
    frame.nodes.every(i => i < nodes.length) && frame.links.every(i => links[i] && frame.nodes.includes(links[i][0]) && frame.nodes.includes(links[i][1])));
};

export const canvasSchema = canvasFields.refine(recipe => {
  const { mode, intent, steps, nodes, links = [], tools = [], edit, goal } = recipe;
  const geometric = mode === "triangle" || mode === "field";
  const allowed = canvasCapabilities(recipe);
  const additions = allowed.add ?? [];
  const reshapes = allowed.shape ?? [];
  const editable = allowed.move || allowed.connect || allowed.remove || allowed.label || additions.length || reshapes.length;
  const validPiece = (piece: number | string) => typeof piece === "number" ? piece < nodes.length
    : nodes.some(([, shape]) => shape === piece) || additions.some(shape => shape === piece) || reshapes.some(shape => shape === piece);
  if (!unique(nodes.map(([name]) => name.toLocaleLowerCase())) || !unique(links.map(([from, to]) => from + ":" + to)) ||
      !unique(tools) || !unique(additions) || !unique(reshapes) || (edit && tools.length) ||
      links.some(([from, to]) => from === to || from >= nodes.length || to >= nodes.length)) return false;
  if (steps && (edit || goal || geometric || intent === "exercise" || !validFrameLinks(steps, nodes, links))) return false;
  if (intent === "demonstrate" && (edit || goal)) return false;
  if (goal?.solution && (intent !== "exercise" || goal.rules.some(rule => ["align", "place", "quantity"].includes(rule.op)))) return false;
  if (intent === "exercise" && !editable) return false;
  if (mode === "triangle" && (nodes.length !== 3 || nodes.some(([, shape]) => shape !== "point"))) return false;
  if (mode === "field" && (nodes.length !== 2 || nodes[0].slice(2, 4).join() === nodes[1].slice(2, 4).join())) return false;
  if (geometric && (links.length || additions.length || reshapes.length || allowed.connect || allowed.remove)) return false;
  const requiredLinks = new Map<string, boolean>();
  const requiredNames = new Map<number | string, string>();
  for (const rule of goal?.rules ?? []) {
    if (rule.op === "link") {
      const key = JSON.stringify([rule.from, rule.to]);
      if (requiredLinks.has(key) && requiredLinks.get(key) !== rule.present) return false;
      requiredLinks.set(key, rule.present);
    } else if (rule.op === "name") {
      const name = rule.name.normalize("NFKC").trim().toLowerCase();
      if (requiredNames.has(rule.piece) && requiredNames.get(rule.piece) !== name) return false;
      requiredNames.set(rule.piece, name);
    }
  }
  return !goal || Boolean(editable && goal.rules.every(rule => {
    switch (rule.op) {
      case "quantity": return geometric && allowed.move;
      case "count": return true;
      case "place":
      case "name": return validPiece(rule.piece);
      case "shape": return validPiece(rule.piece) && (typeof rule.piece === "number" || rule.piece === rule.shape);
      case "link": return validPiece(rule.from) && validPiece(rule.to) && (rule.from !== rule.to || typeof rule.from === "string");
      case "align": return validPiece(rule.a) && validPiece(rule.b) && (rule.a !== rule.b || typeof rule.a === "string");
    }
  }));
}, "Use distinct labels, valid references, and a unique palette. Demo frames contain only visible nodes and links; exercise goals use enabled edits.");
