import { z } from "zod";
import { teachingLanguageSchema } from "../course/teachingLanguage.ts";

const integer = (min: number, max: number) => z.number().int().min(min).max(max);
const alternatives = (min: number, max: number) => z.array(integer(min, max)).min(2).max(5)
  .refine(items => items.every((value, index) => !index || items[index - 1] < value), "List distinct choices in ascending order.");

const linearFit = z.strictObject({
  type: z.literal("linear-fit"),
  points: z.array(z.tuple([integer(-8, 8), integer(-40, 40)])).min(3).max(6)
    .refine(items => items.every(([x], index) => !index || items[index - 1][0] < x), "List points in increasing x order."),
  intercept: integer(-12, 12),
  slopes: alternatives(-6, 6),
});

const serviceQueue = z.strictObject({
  type: z.literal("service-queue"),
  arrivals: z.array(integer(0, 9)).min(3).max(8).refine(items => items.some(Boolean), "Include at least one request."),
  capacities: alternatives(1, 9),
});

const responsiveGrid = z.strictObject({
  type: z.literal("responsive-grid"),
  breakpoint: integer(240, 1_600),
  widths: alternatives(200, 1_700),
  cards: z.array(z.string().trim().min(1).max(24)).min(3).max(4)
    .refine(items => new Set(items).size === items.length, "Give the cards distinct names."),
});

const bitMask = z.strictObject({
  type: z.literal("bit-mask"),
  register: integer(0, 255),
  bit: integer(0, 7),
  operation: z.enum(["set", "clear", "toggle"]),
  masks: alternatives(1, 255),
});

const modelSchema = z.discriminatedUnion("type", [linearFit, serviceQueue, responsiveGrid, bitMask]);
type Model = z.infer<typeof modelSchema>;

function applyMask(register: number, mask: number, operation: z.infer<typeof bitMask>["operation"]) {
  switch (operation) {
    case "set": return register | mask;
    case "clear": return register & ~mask;
    case "toggle": return register ^ mask;
  }
}

export function deriveProgrammingLab(model: Model) {
  switch (model.type) {
    case "linear-fit": {
      const candidates = model.slopes.map(value => {
        const predictions = model.points.map(([x, actual]) => {
          const predicted = model.intercept + value * x;
          return { x, actual, predicted, residual: actual - predicted };
        });
        const sumSquaredError = predictions.reduce((sum, { residual }) => sum + residual ** 2, 0);
        return { value, predictions, sumSquaredError, reading: sumSquaredError / predictions.length };
      });
      const minimum = Math.min(...candidates.map(({ sumSquaredError }) => sumSquaredError));
      return { type: model.type, states: candidates.map(state => ({ ...state, correct: state.sumSquaredError === minimum })) };
    }
    case "service-queue": {
      const candidates = model.capacities.map(value => {
        let waiting = 0;
        const ticks = model.arrivals.map((arriving, index) => {
          waiting += arriving;
          const served = Math.min(value, waiting);
          waiting -= served;
          return { tick: index + 1, arriving, served, waiting };
        });
        return { value, ticks, reading: waiting };
      });
      const minimum = candidates.find(({ reading }) => reading === 0)?.value;
      return { type: model.type, states: candidates.map(state => ({ ...state, correct: state.value === minimum })) };
    }
    case "responsive-grid": {
      const minimum = model.widths.find(width => width >= model.breakpoint);
      return { type: model.type, states: model.widths.map(value => ({
        value, reading: value >= model.breakpoint ? 2 : 1, correct: value === minimum,
      })) };
    }
    case "bit-mask": {
      const desired = applyMask(model.register, 1 << model.bit, model.operation);
      return { type: model.type, states: model.masks.map(value => {
        const reading = applyMask(model.register, value, model.operation);
        return { value, reading, changed: model.register ^ reading, correct: reading === desired };
      }) };
    }
  }
}

export const programmingLabSchema = z.strictObject({
  kind: z.literal("programming-lab"),
  v: z.literal(1),
  lang: teachingLanguageSchema,
  title: z.string().trim().min(1).max(72),
  prompt: z.string().trim().min(1).max(140),
  mode: z.enum(["guided", "transfer"]).default("guided"),
  model: modelSchema,
}).superRefine(({ model }, ctx) => {
  const { states } = deriveProgrammingLab(model);
  if (!states.some(({ correct }) => correct) || !states.some(({ correct }) => !correct)) {
    ctx.addIssue({ code: "custom", path: ["model"], message: "Include at least one correct and one incorrect choice." });
  }
  if (new Set(states.map(({ reading }) => reading)).size < 2) {
    ctx.addIssue({ code: "custom", path: ["model"], message: "The choices should visibly change the measured result." });
  }
  if (model.type === "bit-mask") {
    const active = Boolean(model.register & (1 << model.bit));
    if ((model.operation === "set" && active) || (model.operation === "clear" && !active)) {
      ctx.addIssue({ code: "custom", path: ["model", "bit"], message: "The selected bit should change under the requested operation." });
    }
  }
});

export type ProgrammingLabRecipe = z.infer<typeof programmingLabSchema>;
