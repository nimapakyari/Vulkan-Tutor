import { z } from "zod";

export const arrayLabTopics = [
  "zero-index", "read", "overwrite", "last-index", "empty", "loop-bound", "traversal", "first-match",
  "comparisons", "early-stop", "absent-target", "append", "insert", "delete", "growth", "cost",
] as const;

const integer = z.number().int().min(-99).max(99);
const fieldsByTopic = {
  "zero-index": ["target"], read: ["index"], overwrite: ["index", "value"], "last-index": [], empty: [],
  "loop-bound": [], traversal: ["index"], "first-match": ["target"], comparisons: ["target"],
  "early-stop": ["target"], "absent-target": ["target"], append: ["value"], insert: ["index", "value"],
  delete: ["index"], growth: ["value"], cost: ["index", "size"],
} as const satisfies Record<typeof arrayLabTopics[number], readonly string[]>;

export const arrayLabSchema = z.strictObject({
  v: z.literal(1),
  lang: z.enum(["en", "fa"]),
  title: z.string().trim().min(1).max(72),
  kind: z.literal("array-lab"),
  topic: z.enum(arrayLabTopics),
  mode: z.enum(["guided", "transfer"]),
  values: z.array(integer).max(8),
  capacity: z.number().int().min(0).max(16).optional(),
  index: z.number().int().min(0).max(7).optional(),
  target: integer.optional(),
  value: integer.optional(),
  size: z.number().int().min(1).max(8).optional(),
  prompt: z.string().trim().min(1).max(140).optional(),
}).refine(({ topic, values, capacity = values.length + Number(topic === "cost"), index, target, value, size }) => {
  const length = values.length;
  const fields: Record<string, number | undefined> = { index, target, value, size };
  const expectedFields: readonly string[] = fieldsByTopic[topic];
  if (capacity < length || !Object.entries(fields).every(([field, amount]) => (amount !== undefined) === expectedFields.includes(field))) return false;
  if (topic === "empty") return length === 0;
  if (topic === "append") return capacity > length;
  if (topic === "loop-bound") return true;
  if (!length || (index !== undefined && index >= length)) return false;
  const match = target === undefined ? -1 : values.indexOf(target);
  switch (topic) {
    case "zero-index": return match >= 0 && match === values.lastIndexOf(target!);
    case "first-match": return match >= 0;
    case "early-stop": return match >= 0 && match < length - 1;
    case "absent-target": return match === -1;
    case "insert": return index! > 0 && capacity > length;
    case "delete": return index! > 0 && index! < length - 1;
    case "growth": return capacity === length;
    case "cost": return index! > 0 && capacity > length && size! > length;
    default: return true;
  }
}, "Supply the inputs for the selected array topic, reachable indices, and enough initial capacity.");

export type ArrayLabRecipe = z.infer<typeof arrayLabSchema>;
type Event = "start" | "visit" | "read" | "write" | "limit" | "empty" | "compare" | "match" | "miss" |
  "append" | "shift" | "remove" | "allocate" | "copy" | "larger";

type Frame = {
  cells: (number | null)[];
  length: number;
  event: Event;
  active?: number;
  from?: number;
  count?: number;
  pastCount?: number;
  old?: number[];
};

export type ArrayLabModel = {
  expected: string;
  answerKind: "cell" | "number" | "choice";
  choices: string[];
  frames: Frame[];
};

const slots = (values: number[], capacity: number): (number | null)[] =>
  Array.from({ length: capacity }, (_, index) => values[index] ?? null);

function numberChoices(expected: number, related: number[]) {
  return [...new Set([expected, ...related, Math.max(0, expected - 1), expected + 1, expected + 2, expected + 3])]
    .slice(0, 4).sort((a, b) => a - b).map(String);
}

// A single model drives validation, the learner-visible trace and the answer key.
export function deriveArrayLab(recipe: ArrayLabRecipe): ArrayLabModel {
  const { topic, values, capacity = values.length + Number(topic === "cost") } = recipe;
  const length = values.length;
  // Topic-specific fields have already been checked by arrayLabSchema.
  const index = recipe.index ?? 0;
  const target = recipe.target ?? 0;
  const value = recipe.value ?? 0;
  const size = recipe.size ?? length;
  const cells = slots(values, capacity);
  const frames: Frame[] = [{ cells: cells.slice(), length, event: "start" }];
  const add = (event: Event, step: Partial<Frame> = {}) => frames.push({
    cells: cells.slice(), length, event, ...step,
  });
  const result = (answer: number | "none", answerKind: ArrayLabModel["answerKind"], related: number[] = []): ArrayLabModel => ({
    expected: String(answer),
    answerKind,
    choices: answerKind === "cell" ? Array.from({ length: topic === "append" ? capacity : length }, (_, n) => String(n))
      : answerKind === "choice" ? [...related.map(String), "none"] : numberChoices(Number(answer), related),
    frames,
  });
  const scan = () => {
    const array = values;
    const stageCells = cells.slice();
    const matchedAt = array.indexOf(target);
    const count = matchedAt === -1 ? array.length : matchedAt + 1;
    for (let position = 0; position < count; position++) {
      add(position === matchedAt ? "match" : "compare", {
        cells: stageCells, active: position, count: position + 1,
      });
    }
    if (matchedAt === -1) add("miss", { cells: stageCells, count });
    return { matchedAt, count };
  };

  const shiftRight = (board: (number | null)[], length: number, pastCount?: number) => {
    for (let from = length - 1; from >= index; from--) {
      board[from + 1] = board[from];
      board[from] = null;
      add("shift", { cells: board.slice(), length, active: from + 1, from, count: length - from, pastCount });
    }
  };

  switch (topic) {
    case "zero-index": {
      const match = values.indexOf(target);
      add("read", { active: match });
      return result(match, "cell");
    }
    case "read":
      add("read", { active: index });
      return result(values[index], "number", values.filter((_, n) => n !== index));
    case "overwrite":
      cells[index] = value;
      add("write", { active: index });
      return result(index, "cell");
    case "last-index":
      add("read", { active: length - 1 });
      return result(length - 1, "cell");
    case "empty":
      add("empty");
      return result("none", "choice", [0]);
    case "loop-bound":
      values.forEach((_, active) => add("visit", { active, count: active + 1 }));
      add("limit", { count: length });
      return result(length, "number", [0, Math.max(0, length - 1)]);
    case "traversal":
      for (let active = 0; active <= index; active++) add("visit", { active, count: active + 1 });
      return result(index, "cell");
    case "first-match":
    case "comparisons":
    case "early-stop":
    case "absent-target": {
      const { matchedAt, count } = scan();
      if (topic === "comparisons") return result(count, "number", [0, length, count - 1]);
      return matchedAt < 0 ? result("none", "choice", [0, length - 1].filter((n, i) => i === 0 || n > 0))
        : result(matchedAt, "cell");
    }
    case "append":
      cells[length] = value;
      add("append", { active: length, length: length + 1 });
      return result(length, "cell");
    case "insert": {
      shiftRight(cells, length);
      cells[index] = value;
      add("write", { active: index, length: length + 1, count: length - index });
      return recipe.mode === "guided" ? result(length - 1, "cell") : result(length - index, "number", [0, length]);
    }
    case "delete": {
      cells[index] = null;
      add("remove", { active: index, count: 0 });
      for (let from = index + 1; from < length; from++) {
        cells[from - 1] = cells[from];
        cells[from] = null;
        add("shift", { active: from - 1, from, count: from - index, length: from === length - 1 ? length - 1 : length });
      }
      return recipe.mode === "guided" ? result(index + 1, "cell") : result(length - index - 1, "number", [0, length - index, length]);
    }
    case "growth": {
      const nextCapacity = capacity * 2;
      const next = slots([], nextCapacity);
      add("allocate", { cells: next.slice(), old: values });
      values.forEach((item, active) => {
        next[active] = item;
        add("copy", { cells: next.slice(), active, from: active, count: active + 1, old: values });
      });
      next[length] = value;
      add("append", { cells: next, active: length, length: length + 1, count: length });
      return result(nextCapacity, "number", [capacity, capacity + 1, length + 1]);
    }
    case "cost": {
      shiftRight(cells, length);
      const first = length - index;
      const larger = slots([...values, ...Array.from({ length: size - length }, () => values[0])], size + 1);
      add("larger", { cells: larger.slice(), length: size, count: 0, pastCount: first });
      shiftRight(larger, size, first);
      return result(size - index, "number", [first, size - length, size]);
    }
  }
}
