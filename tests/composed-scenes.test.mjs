import { expect, test } from "vitest";
import { readCourseLessonBlocks } from "../server/modules/generation/prompts.mjs";
import { checkTeachingScene } from "../server/modules/practice/artifact.mjs";
import { compileSceneRecipe } from "../server/modules/practice/recipe.mjs";
import { compileExpression } from "../server/modules/practice/sceneExpressions.mjs";
import { evaluateExpression, initialState, movePad } from "../shared/practice/composedMath.mjs";

const model = {
  v: 1, kind: "composed-scene", lang: "en", title: "Inspect a moving hinge",
  prompt: "Change the pose and inspect the angle between the two limbs.", view: "3d", extent: 4,
  controls: [{ type: "range", id: "pose", label: "Pose", min: 0, max: 1, start: 0, step: .1 }],
  rig: { joints: { base: [1, 0, 0], pivot: [0, 0, 0], tip: [0, 1, 0] },
    links: [["base", "pivot"], ["pivot", "tip"]], drive: "pose",
    frames: [{ pose: {} }, { pose: { tip: [-1, 0, 0] } }],
    measures: [{ id: "angle", joints: ["base", "pivot", "tip"] }] },
  marks: [
    { id: "assembly", shape: "group", rotate: [0, "pose * 90", 0] },
    { id: "reference", parent: "assembly", shape: "box", at: [2, -1, 0] },
  ],
  readings: [{ label: "Hinge angle", value: "angle", unit: "°", precision: 0 }],
  tests: [{ control: "pose", action: "max", reading: 0, expect: 180 }],
};

test("a composable recipe is accepted from a numbered lesson and measures a real rig angle", () => {
  const block = ":::lesson 1\nMove the hinge and compare the angle.\n:::scene 1 " + JSON.stringify(model) + "\n:::end";
  const recipe = readCourseLessonBlocks(block).get(1).scenes.get(1);
  const activity = compileSceneRecipe(recipe);
  checkTeachingScene(activity);
  expect(activity.libraries).toEqual(["composed", "three"]);
  expect(activity.interaction.steps[0]).toMatchObject({
    action: "key", control: "composition-pose", key: "End",
    verify: [{ target: "composition-reading-0", expected: "180" }],
  });
  const mistaken = structuredClone(model);
  mistaken.tests[0].expect = 135;
  expect(() => compileSceneRecipe(mistaken)).toThrow(/formula computes 180/);
});

test("interprets math and limits it to declared data", () => {
  const state = Object.assign(Object.create(null), { load: 5, time: 4 });
  const names = new Set(Object.keys(state));
  expect(evaluateExpression(compileExpression("load > 1 ? hypot(3, 4) + time : 0", names), state)).toBe(9);
  for (const expression of ["unknown + load", "load = 0", "Math.abs(load)", "time; load", "({x:load})",
    "sqrt(...[load])", "(() => load)()", "while (true) {}", "load.constructor", "load ** 2 ** 2 ** 2 ** 2 ** 2 ** 2 ** 2 ** 2 ** 2 ** 2 ** 2"]) {
    expect(() => compileExpression(expression, names)).toThrow();
  }
});

test("validates backward-only hierarchy and valid display fixtures", () => {
  const cycle = structuredClone(model);
  cycle.marks[0].parent = cycle.marks[1].id;
  expect(() => compileSceneRecipe(cycle)).toThrow(/before its children/);
  const missingJoint = structuredClone(model);
  missingJoint.rig.measures[0].joints[2] = "unknown";
  expect(() => compileSceneRecipe(missingJoint)).toThrow(/existing joints/);
  const unusable = structuredClone(model);
  unusable.readings[0].value = "angle / 0";
  expect(() => compileSceneRecipe(unusable)).toThrow(/invalid or out-of-range/);
});

test("position pads are snapped and trace length stays bounded", () => {
  const pad = { type: "pad", id: "thread", start: [0, 0], step: 1, trace: true };
  const state = initialState([pad]);
  movePad(state, pad, 3.2, 4.1, 5);
  expect(state.values).toMatchObject({ threadX: 3, threadY: 4, threadLength: 5, threadSteps: 1 });
  for (let i = 0; i < 100; i++) movePad(state, pad, i % 2, 0, 5);
  expect(state.trails.get("thread")).toHaveLength(65);
  expect(state.values.threadSteps).toBe(64);
});

test("authored buttons run atomic numeric actions on declared scene state", () => {
  const activity = {
    v: 1, kind: "composed-scene", lang: "en", title: "Swap two positions", prompt: "Swap the pieces to inspect the new arrangement.",
    view: "flat", state: [["left", -2], ["right", 2]],
    controls: [{ type: "action", id: "swap", label: "Swap", set: [["left", "right"], ["right", "left"]] }],
    marks: [{ id: "a", shape: "box", at: ["left", 0, 0] }, { id: "b", shape: "sphere", at: ["right", 0, 0] }],
    readings: [{ label: "Signed gap", value: "right - left", precision: 0 }],
    tests: [{ control: "swap", action: "press", reading: 0, expect: -4 }],
  };
  expect(compileSceneRecipe(activity).interaction.steps[0]).toMatchObject({ action: "click", control: "composition-swap" });
  activity.controls[0].set[0][0] = "unknown";
  expect(() => compileSceneRecipe(activity)).toThrow(/declared in state/);
});

test("flat SVG is the default and a formula can sample a path from local state", () => {
  const shape = {
    v: 1, kind: "composed-scene", lang: "en", title: "Graph a slope", prompt: "Change the slope of a plotted line.",
    controls: [{ type: "range", id: "slope", label: "Slope", min: 0, max: 2, start: 1 }],
    marks: [{ id: "line", shape: "path", curve: { parameter: "t", from: -2, to: 2, at: ["t", "t * slope", 0] } }],
    readings: [{ label: "At x = 2", value: "2 * slope", precision: 0 }],
    tests: [{ control: "slope", action: "max", reading: 0, expect: 4 }],
  };
  expect(compileSceneRecipe(shape).libraries).toEqual(["composed"]);
  expect(compileSceneRecipe({ ...model, view: "projection" }).libraries).toEqual(["composed"]);
  shape.marks[0].curve.at[1] = "t / (slope - 1)";
  expect(() => compileSceneRecipe(shape)).toThrow(/invalid or out-of-range/);
});

test("authored scene identifiers accept underscores and visual node ids accept hyphens", () => {
  const shape = {
    v: 1, kind: "composed-scene", lang: "en", title: "Graph a slope", prompt: "Change the slope of a plotted line.",
    controls: [{ type: "range", id: "line_slope", label: "Slope", min: 0, max: 2, start: 1 }],
    marks: [{ id: "line-guide_1", shape: "path", curve: { parameter: "t", from: -2, to: 2, at: ["t", "t * line_slope", 0] } }],
    readings: [{ label: "At x = 2", value: "2 * line_slope", precision: 0 }],
    tests: [{ control: "line_slope", action: "max", reading: 0, expect: 4 }],
  };
  expect(compileSceneRecipe(shape).interaction.steps[0].control).toBe("composition-line_slope");
});
