import { z } from "zod";

// A model describes the geometry. The normal composed-scene renderer owns
// the slider, keyboard controls, expression evaluation and pass/fail check.
const coordinate = z.int().min(-8).max(8);
const point = z.tuple([coordinate, coordinate]);
const alignment = z
  .object({
    title: z.string().trim().min(1).max(80),
    prompt: z.string().trim().min(1).max(120),
    fixed: point,
    moving: point,
    target: point,
    start: coordinate,
  })
  .refine(
    ({ fixed, moving, target, start }) =>
      start !== target[0] && fixed[1] !== target[1] && moving[1] !== target[1] && fixed[0] !== moving[0],
  );

export const alignmentDirections =
  'For this drawing exercise return {"alignment":{"title":string,"prompt":string,"fixed":[x,y],"moving":[x,y],"target":[x,y],"start":x}}. A fixed and a movable line converge at one point on a horizontal guide. Choose NEW integer coordinates in [-8,8], positive y is up. Put the starts of the two lines apart and below the target. The adjustable endpoint starts away from the target. Ask the learner to align the moving line visually. Do not state its coordinate.';
export function alignmentBoard(input, language) {
  const result = alignment.safeParse(input);
  if (!result.success) return;
  const { title, prompt, fixed, moving, target, start } = result.data;
  const fa = language === "fa";
  const recipe = {
    kind: "composed-scene",
    v: 1,
    lang: fa ? "fa" : "en",
    title,
    prompt,
    view: "flat",
    extent: 10,
    controls: [{ id: "aim", type: "range", label: fa ? "محل انتهای خط" : "Endpoint", min: -8, max: 8, start, step: 1 }],
    marks: [
      {
        id: "guide",
        shape: "path",
        points: [
          [-9, target[1], 0],
          [9, target[1], 0],
        ],
        color: "slate",
      },
      {
        id: "fixed",
        shape: "path",
        points: [
          [...fixed, 0],
          [...target, 0],
        ],
        color: "teal",
      },
      {
        id: "moving",
        shape: "path",
        points: [
          [...moving, 0],
          ["aim", target[1], 0],
        ],
        color: "amber",
      },
      { id: "point", shape: "sphere", at: [...target, 0], size: [0.35, 0.35, 0.35], color: "teal" },
    ],
    readings: [{ label: fa ? "مکان" : "Position", value: "aim" }],
    goal: {
      when: "aim === " + target[0],
      success: fa ? "دو خط در یک نقطه به هم رسیدند." : "The two lines meet at the same point.",
      hint: fa ? "خط ثابت را تا محل برخورد با راهنما دنبال کن." : "Follow the fixed line to where it meets the guide.",
    },
    tests: [{ control: "aim", action: "value", value: target[0], reading: 0, expect: target[0], passes: true }],
  };
  return { kind: "activity", title, prompt, recipe };
}
