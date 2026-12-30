import { expect, test } from "vitest";
import { learningSceneSchema } from "../shared/contracts/study.ts";
import { readCourseLessonBlocks } from "../server/modules/generation/prompts.mjs";
import { checkTeachingScene } from "../server/modules/practice/artifact.mjs";
import { compileSceneRecipe } from "../server/modules/practice/recipe.mjs";
import { compileComposition } from "../server/modules/practice/recipeComposed.mjs";
import { compileExpression } from "../server/modules/practice/sceneExpressions.mjs";
import { evaluateExpression, initialState, jointFrame, movePad, rotateByQuaternion } from "../shared/practice/composedMath.mjs";
import { resolveSceneGeometry } from "../shared/practice/composedGeometry.mjs";
import { handleDetail, handleTrack, handleValue } from "../shared/practice/composedHandles.mjs";
import { cameraFrame, cameraViews, sceneDimensions, visitMarkPoints } from "../shared/practice/composedProjection.mjs";
import { composedExamples } from "../previews/storybook/stories/composedExamples.mjs";
import { composedSceneSchema } from "../shared/contracts/composedScene.ts";

import { polygonPlane } from "../shared/practice/composedSurfaces.mjs";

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

const measurementScene = {
  v: 1, kind: "composed-scene", lang: "en", title: "Measure a transformed outline", prompt: "Extend its horizontal side.",
  controls: [{ type: "range", id: "reach", label: "Reach", min: 1, max: 2, start: 1 }],
  marks: [
    { id: "assembly", shape: "group", at: [4, 1, 1], size: [2, 3, 1], rotate: [0, 0, 90] },
    { id: "edge", parent: "assembly", shape: "path", points: [[0, 0, 0], ["reach", 0, 0], ["reach", 1, 0]] },
    { id: "panel", parent: "assembly", shape: "polygon", points: [[0, 0, 0], ["reach", 0, 0], ["reach", 1, 0], [0, 1, 0]] },
  ],
  measures: [
    { id: "span", kind: "distance", anchors: [["edge", 0], ["edge", 1]], guide: true },
    { id: "rise", kind: "delta", axis: "y", anchors: ["assembly", ["edge", 2]] },
    { id: "corner", kind: "angle", anchors: [["edge", 0], ["edge", 1], ["edge", 2]] },
    { id: "pathLength", kind: "length", mark: "edge" }, { id: "area", kind: "area", mark: "panel" },
  ],
  readings: [{ label: "Span", value: "span", precision: 0 }],
  goal: { when: "abs(span - 4) < 0.001", success: "The span is 4.", hint: "Extend the outline." },
  tests: [{ control: "reach", action: "max", reading: 0, expect: 4, passes: true }],
};

const movingCover = {
  v:1, kind:"composed-scene", lang:"en", title:"Lift a cover", prompt:"Pull the end of the cover upward.", view:"3d",
  controls:[{ type:"range", id:"tilt", label:"Hinge angle", min:0, max:90, step:5, start:0,
    handle:{ mark:"lid", anchor:[2,0,0], detail:"The cover rests on the housing.",
      stops:[{ at:30, note:"The opening admits light." }, { at:90, note:"The cover is upright." }] } }],
  marks:[
    { id:"case", shape:"box", size:[4,1,1], at:[1,-.5,0] },
    { id:"lid", shape:"group", rotate:[0,0,"tilt"] },
    { id:"panel", shape:"box", parent:"lid", at:[1,.05,0], size:[2,.1,1] },
  ],
  measures:[{ id:"rise", kind:"delta", axis:"y", anchors:["lid",["lid",2,0,0]] }],
  readings:[{ label:"Tip height", value:"rise", precision:2 }],
  tests:[{ control:"tilt", action:"max", reading:0, expect:2 }],
};

test("projects a physical handle from the hierarchy and maps a drag back to the same measured angle", () => {
  const scene = compileComposition(composedSceneSchema.parse(movingCover));
  const control = scene.controls[0], { values } = initialState(scene.controls);
  const camera = cameraFrame(cameraViews[3], 8);
  const track = handleTrack(scene, control, values, camera);
  const [x,y] = camera.project([Math.SQRT2, Math.SQRT2, 0]);
  expect(values.tilt).toBe(0);
  expect(handleValue(track, control, x, y, 0)).toBe(45);
  values.tilt = 45;
  resolveSceneGeometry(scene, values);
  expect(values.rise).toBeCloseTo(Math.SQRT2);
  expect(handleDetail(control.handle, 0)).toContain("rests");
  expect(handleDetail(control.handle, 30)).toContain("light");
  expect(handleDetail(control.handle, 45)).toContain("light");
  expect(handleDetail(control.handle, 90)).toContain("upright");
});

test("preserves keyboard sliders for short ranges, reports invalid handles and honors occluded projections", () => {
  const draft = structuredClone(movingCover);
  const control = draft.controls[0];
  control.step = 30;
  const scene = compileSceneRecipe(draft);
  expect(scene.html).toContain('id="composition-tilt" type="range"');
  expect(scene.interaction.steps[0]).toMatchObject({ action:"key", key:"End" });
  checkTeachingScene(scene);
  control.handle.stops[0].at = 1;
  expect(() => compileSceneRecipe(draft)).toThrow(/reachable steps/);
  control.handle = { mark:"lid" };
  expect(() => compileSceneRecipe(draft)).toThrow(/pivot/);
  control.handle = { mark:"missing" };
  expect(() => compileSceneRecipe(draft)).toThrow(/existing mark/);
  control.handle = { mark:"lid", anchor:[2,0,0] };
  draft.controls.push({ type:"choice", id:"pick", label:"Inspect", options:[
    { label:"Lid", value:0, target:"lid" }, { label:"Case", value:1, target:"case" },
  ] });
  expect(() => compileSceneRecipe(draft)).toThrow(/distinct/);
  const sliding = structuredClone(movingCover);
  sliding.marks[1] = { id:"lid", shape:"group", at:[0,0,"tilt"] };
  sliding.measures[0].anchors = ["case", "lid"];
  sliding.measures[0].axis = "z";
  sliding.tests[0].expect = 90;
  const compiled = compileComposition(composedSceneSchema.parse(sliding));
  const { values } = initialState(compiled.controls);
  expect(handleTrack(compiled, compiled.controls[0], values, cameraFrame(cameraViews[0],8))).toEqual([]);
  expect(handleTrack(compiled, compiled.controls[0], values, cameraFrame(cameraViews[1],8)).length).toBeGreaterThan(1);
});

test("the heat sink, board and movable parts stay visible across all named views and focus settings", () => {
  const recipe = composedExamples.find(item => item.view === "3d");
  const scene = compileComposition(composedSceneSchema.parse(recipe));
  const { values } = initialState(scene.controls);
  const { width, height } = sceneDimensions;
  for (const pose of cameraViews) for (const zoom of [0,1]) {
    const camera = cameraFrame(pose, recipe.extent, { ...scene.framing, zoom });
    const points = [];
    for (const gap of [0, .9, 1.8]) {
      const { figures } = resolveSceneGeometry(scene, { ...values, gap });
      for (const part of figures) visitMarkPoints(part, point => points.push(camera.project(point)));
    }
    expect(points.every(([x,y]) => x >= 0 && x <= width && y >= 0 && y <= height)).toBe(true);
    if (pose === cameraViews[3]) {
      const xs = points.map(([x]) => x);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(width * .65);
    }
  }
  for (const example of composedExamples) checkTeachingScene(compileSceneRecipe(example));
});

test("keeps descriptive measurement controls and a bounded compound goal in the authored scene", () => {
  const scene = {
    ...measurementScene,
    controls: [
      { ...measurementScene.controls[0], label: "Extend the working edge along the horizontal" },
      { type: "choice", id: "reference", label: "Select the edge used as the reference",
        options: [{ label: "Outer edge", value: 0 }, { label: "Inner edge", value: 1 }] },
      { type: "choice", id: "alignment", label: "Set the alignment of the reference panel",
        options: [{ label: "Align to the corner", value: 0 }, { label: "Align to the center", value: 1 }] },
    ],
    readings: [
      { label: "Working edge span after the adjustment", value: "span", precision: 0 },
      { label: "Difference from the requested geometry", value: "area - 12", precision: 0 },
    ],
    goal: {
      when: "reference === 0 && alignment === 0 && abs(span - 4) <= 0.001 && abs(area - 12) <= 0.001 && abs(pathLength - 7) <= 0.001 && abs(corner - 90) <= 0.001",
      success: measurementScene.goal.success,
      hint: "Align the reference panel to the corner, then extend the working edge. Compare the span and area against their targets before you check the outline again.",
    },
  };
  const source = [":::lesson 1", "Compare the measurements before checking the outline.", ":::scene 1 " + JSON.stringify(scene), ":::end"].join("\n");
  const draft = readCourseLessonBlocks(source).get(1).scenes.get(1);
  const activity = compileSceneRecipe(draft);
  expect(() => checkTeachingScene(activity)).not.toThrow();
  expect(activity.interaction.steps.filter(step => step.control === "composition-check").map(step => step.verify[0].expected))
    .toEqual([scene.goal.success, scene.goal.hint]);
  expect(() => checkTeachingScene({ ...activity, recipe: undefined })).toThrow(/36 words/);
});

test("the compiler and runtime measure transformed anchors and contours from identical shape data", () => {
  const compiled = compileComposition(composedSceneSchema.parse(measurementScene));
  const { values } = initialState(compiled.controls, compiled.localState);
  values.reach = 2;
  const { guides } = resolveSceneGeometry(compiled, values);
  for (const [key, expected] of Object.entries({ span: 4, rise: 4, corner: 90, pathLength: 7, area: 12 })) {
    expect(values[key]).toBeCloseTo(expected);
  }
  expect(guides[0].points[0]).toEqual([4, 1, 1]);
  expect(guides[0].points[1][1]).toBeCloseTo(5);
  expect(compiled.steps[0].verify[0].expected).toBe("4");
  expect(compiled.steps[1].verify[0].expected).toBe("The span is 4.");
  const directed = structuredClone(measurementScene);
  directed.measures[2].axis = "z";
  directed.measures[2].guide = true;
  const withArc = resolveSceneGeometry(compileComposition(composedSceneSchema.parse(directed)), values);
  expect(values.corner).toBeCloseTo(270);
  const { arc } = withArc.guides.find(guide => guide.id === "corner");
  expect(arc[0][1]).toBeLessThan(5);
  expect(arc.at(-1)[0]).toBeLessThan(4);
  expect(arc.at(-1)[1]).toBeCloseTo(5);
});

test("rejects unavailable measurement points and crossed outlines before publishing an activity", () => {
  const missing = structuredClone(measurementScene);
  missing.measures[0].anchors[0][1] = 4;
  expect(() => compileSceneRecipe(missing)).toThrow(/existing mark or vertex/);
  const crossing = structuredClone(measurementScene);
  crossing.marks[2].points = [[0, 0, 0], [2, 1, 0], [0, 1, 0], [2, 0, 0]];
  expect(() => compileSceneRecipe(crossing)).toThrow(/Measurement area is undefined/);
  const circular = structuredClone(measurementScene);
  circular.marks[1].points[1][0] = "span";
  expect(() => compileSceneRecipe(circular)).toThrow(/Unknown scene value: span/);
});

test("measures the last sample of a dense curve without resampling the authored geometry", () => {
  const compiled = compileComposition(composedSceneSchema.parse({
    v: 1, kind: "composed-scene", lang: "en", title: "Measure a sampled curve", prompt: "Change the gradient.",
    controls: [{ type: "range", id: "slope", label: "Gradient from the origin to the endpoint", start: 0, min: 0, max: 3 }],
    marks: [{ id: "line", shape: "path", curve: { parameter: "t", from: 0, to: 1, samples: 96, at: ["t", "t * slope", 0] } }],
    measures: [
      { id: "span", kind: "distance", anchors: [["line", 0], ["line", 95]] },
      { id: "length", kind: "length", mark: "line" },
    ],
    readings: [{ label: "Length", value: "length" }],
    tests: [{ control: "slope", action: "max", reading: 0, expect: 3.2 }],
  }));
  const { values } = initialState(compiled.controls, compiled.localState);
  values.slope = 3;
  resolveSceneGeometry(compiled, values);
  expect(values.span).toBeCloseTo(Math.sqrt(10));
  expect(values.length).toBeCloseTo(values.span);
});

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
  expect(() => compileSceneRecipe(mistaken)).toThrow(/formula computes 180 with pose=1. Earlier test actions persist/);
});

test("generates transformed scale anchors and omits the repeated tick on a circular dial", () => {
  const recipe = composedSceneSchema.parse({
    v: 1, kind: "composed-scene", lang: "en", title: "Calibrate two scales", prompt: "Move the calibrated row.",
    controls: [{ type: "range", id: "shift", label: "Shift", start: 0, min: 0, max: 2 }],
    marks: [
      { id: "origin", shape: "group", at: [3, 0, 0], rotate: [0, 0, 90] },
      { id: "row", shape: "scale", parent: "origin", at: ["shift", 0, 0],
        scale: { kind: "linear", from: 0, to: 10, step: 1, start: [0, 0, 0], end: [10, 0, 0] } },
      { id: "dial", shape: "scale", scale: { kind: "radial", from: 0, to: 360, step: 5, radius: 2 } },
    ],
    measures: [{ id: "position", kind: "delta", axis: "y", anchors: ["origin", ["row", 7]] }],
    readings: [{ label: "Position", value: "position", precision: 0 }],
    tests: [{ control: "shift", action: "max", reading: 0, expect: 9 }],
  });
  const compiled = compileComposition(recipe);
  const { values } = initialState(compiled.controls, compiled.localState);
  values.shift = 2;
  const { figures } = resolveSceneGeometry(compiled, values);
  expect(values.position).toBeCloseTo(9);
  expect(figures[1].scale.ticks[5]).toMatchObject({ label: "5", prominent: true });
  expect(figures[2].scale.ticks).toHaveLength(72);
  expect(figures[2].scale.ticks[0].point[1]).toBeCloseTo(2);
  expect(() => compileComposition({ ...recipe, measures: [{
    id: "position", kind: "distance", anchors: [["dial", 72], "origin"],
  }] })).toThrow(/existing mark or vertex/);
});

test("interprets math and limits it to declared data", () => {
  const state = Object.assign(Object.create(null), { load: 5, time: 4 });
  const names = new Set(Object.keys(state));
  expect(evaluateExpression(compileExpression("load > 1 ? hypot(3, 4) + time : 0", names), state)).toBe(9);
  expect(evaluateExpression(compileExpression("load == 5 && time != 5", names), state)).toBe(1);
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
  expect(compileSceneRecipe(shape).interaction.steps[0]).toMatchObject({ action: "click", control: "composition-line_slope-option-2" });
  expect(compileSceneRecipe({ ...shape, playback: { control: "line_slope" } }).interaction.steps[0])
    .toMatchObject({ action: "key", control: "composition-line_slope", key: "End" });
});

test("checks an interior range setting and triangulates a forward-facing plane in its own coordinates", () => {
  const planar = [[-1, 3, -1], [1, 3, -1], [1, 3, 1], [-1, 3, 1]];
  expect(polygonPlane(planar)).toEqual({ planar: true, coordinates: [[0, 0], [2, 0], [2, 2], [0, 2]] });
  expect(polygonPlane([...planar.slice(0, 3), [-1, 3.2, 1]]).planar).toBe(false);
  const scene = compileSceneRecipe({
    v: 1, kind: "composed-scene", lang: "en", title: "Position a plane", view: "3d", extent: 5,
    prompt: "Set the plane at height 3, then compare the neighboring height.",
    controls: [{ type: "range", id: "h", label: "Height", min: 0, max: 5, start: 2 }],
    marks: [{ id: "section", shape: "polygon", points: planar.map(([x, , z]) => [x, "h", z]) }],
    readings: [{ label: "Height", value: "h", precision: 0 }],
    goal: { when: "h == 3", success: "The plane reaches the target height.", hint: "Move the plane to the target." },
    tests: [
      { control: "h", action: "right", reading: 0, expect: 3, passes: true },
      { control: "h", action: "value", value: 1, reading: 0, expect: 1, passes: false },
    ],
  });
  expect(scene.interaction.steps).toMatchObject([
    { key: "ArrowRight" }, { control: "composition-check" }, { key: "ArrowLeft", count: 2 }, { control: "composition-check" },
  ]);
});

test("a rig anchor rotates its local axis along independently authored joints", () => {
  const frame = jointFrame([0, 0, 0], [2, 0, 0]);
  expect(frame.offset).toEqual([1, 0, 0]);
  const along = rotateByQuaternion([0, 1, 0], frame.quaternion);
  expect(along[0]).toBeCloseTo(1);
  expect(along[1]).toBeCloseTo(0);
  expect(jointFrame([0, 0, 0], [0, 0, 0])).toBeUndefined();
});

test("verifies the goal at more than two points without asking the model to rewrite a valid exercise", () => {
  const draft = structuredClone(model);
  draft.goal = { when: "angle >= 175", success: "The links line up.", hint: "Extend the moving link." };
  draft.tests = [
    { control: "pose", action: "max", reading: 0, expect: 180, passes: true },
    { control: "pose", action: "min", reading: 0, expect: 90, passes: false },
    { control: "pose", action: "value", value: .5, reading: 0, expect: 135, passes: false },
  ];
  const activity = compileSceneRecipe(draft);
  expect(activity.interaction.steps).toHaveLength(6);
  expect(learningSceneSchema.safeParse(activity.interaction).success).toBe(true);
  expect(activity.interaction.steps.filter(step => step.control === "composition-check")).toHaveLength(3);
  checkTeachingScene(activity);
});

test("uses a small physical scale and covers both sides of a goal through browser checks", () => {
  const draft = {
    v: 1, kind: "composed-scene", lang: "en", title: "Check a small gap", view: "3d", extent: .25,
    prompt: "Set the spacer so the measured gap is 20 mm.",
    controls: [{ type: "choice", id: "gap", label: "Spacing", options: [{ label: "15 mm", value: 15 }, { label: "20 mm", value: 20 }] }],
    marks: [{ id: "spacer", shape: "box", size: [.1, "gap / 1000", .1] }],
    readings: [{ label: "Gap", value: "gap", unit: "mm", precision: 0 }],
    goal: { when: "gap == 20", success: "The gap is 20 mm.", hint: "Change the spacing." },
    tests: [{ control: "gap", action: "option", option: 1, reading: 0, expect: 20 }],
  };
  const scene = compileSceneRecipe(draft);
  expect(scene.interaction.steps.map(step => step.control)).toEqual([
    "composition-gap-option-1", "composition-check", "composition-reset", "composition-check",
  ]);
  expect(scene.interaction.steps[0].action).toBe("click");
  expect(scene.interaction.steps[1].verify[0].expected).toBe(draft.goal.success);
  expect(scene.interaction.steps[3].verify[0].expected).toBe(draft.goal.hint);
  for (const when of ["gap > 0", "gap < 0"]) {
    expect(() => compileSceneRecipe({ ...draft, goal: { ...draft.goal, when } })).toThrow(/pass and fail/);
  }
});
