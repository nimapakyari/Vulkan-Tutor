import { actionButton, html, playbackButton } from "./recipeVisuals.mjs";
import { compileExpression } from "./sceneExpressions.mjs";
import { applyAction, evaluateExpression, initialState, isSceneNumber, movePad, padDirection } from "../../../shared/practice/composedMath.mjs";
import { resolveSceneGeometry, toWorld } from "../../../shared/practice/composedGeometry.mjs";
import { resolvePlaybackCues } from "../../../shared/practice/composedScore.mjs";
import { choiceTargetKey, scaleValue } from "../../../shared/practice/composedScales.mjs";
import { compositionScaleTickLimit, compositionTextScale } from "../../../shared/contracts/composedScene.ts";
import { polygonPlane, solidShapes } from "../../../shared/practice/composedSurfaces.mjs";
import { compactSceneHeight, inferOpaqueLayers, sceneDimensions, supportsCompactScene, visitMarkPoints } from "../../../shared/practice/composedProjection.mjs";

const humanPoints = {
  head: [0, 3.1, 0], neck: [0, 2.45, 0], chest: [0, 1.65, 0], hip: [0, .35, 0],
  shoulderL: [.8, 2.15, 0], elbowL: [1.35, 1.15, .12], handL: [1.55, .28, .2],
  shoulderR: [-.8, 2.15, 0], elbowR: [-1.35, 1.15, .12], handR: [-1.55, .28, .2],
  hipL: [.45, .35, 0], kneeL: [.57, -1.05, .13], footL: [.64, -2.35, .43],
  hipR: [-.45, .35, 0], kneeR: [-.57, -1.05, .13], footR: [-.64, -2.35, .43],
};
const humanLinks = [
  ["head", "neck"], ["neck", "chest"], ["chest", "hip"],
  ["neck", "shoulderL"], ["shoulderL", "elbowL"], ["elbowL", "handL"],
  ["neck", "shoulderR"], ["shoulderR", "elbowR"], ["elbowR", "handR"],
  ["hip", "hipL"], ["hipL", "kneeL"], ["kneeL", "footL"],
  ["hip", "hipR"], ["hipR", "kneeR"], ["kneeR", "footR"],
];
const zero = [0, 0, 0];
const one = [1, 1, 1];
const arrows = { left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp", down: "ArrowDown" };
const fail = message => { throw new Error(message); };
const segmentChoice = control => control.type === "choice" && (control.numericOptions ||
  control.options.length <= 3 && control.options.every(option => option.label.length <= 25 && !Array.isArray(option.target)));

function presentRange(control, playback) {
  const increments = Math.round((control.max - control.min) / control.step);
  if (increments < 1 || increments > 4 || playback?.control === control.id || control.handle) return control;
  const start = Math.round((control.start - control.min) / control.step);
  const options = Array.from({ length: increments + 1 }, (_, index) => {
    const value = index === 0 ? control.min : index === increments ? control.max : index === start ? control.start :
      Number((control.min + index * control.step).toPrecision(14));
    return { label: String(value), value };
  });
  return { ...control, type: "choice", numericOptions: true, options, start };
}

function compileCue(expression, names) {
  try { return compileExpression(expression, names); }
  catch (error) { fail("Audio cue: " + error.message); }
}

function usesOnly(expression, names) {
  if (!Array.isArray(expression)) return true;
  const [op, ...inputs] = expression;
  return op === "read" ? names.has(inputs[0]) : inputs.every(input => usesOnly(input, names));
}
function validateGoalDomain(goal, controls, initial, scene) {
  const { measures } = scene;
  if ((!goal && !measures.length) || controls.some(item => item.type === "action" || item.type === "pad")) return;
  const entries = [];
  let cases = 1;
  for (const control of controls) {
    const count = control.type === "choice" ? control.options.length : Math.round((control.max - control.min) / control.step) + 1;
    cases *= count;
    if (cases > 64) return;
    const values = control.type === "choice" ? control.options.map(option => option.value) :
      Array.from({ length: count }, (_, index) => Number((control.min + index * control.step).toPrecision(14)));
    entries.push([control.id, values]);
  }
  const outcomes = new Set();
  const state = Object.assign(Object.create(null), initial);
  function visit(index) {
    if (outcomes.size === 2 && !measures.length) return;
    if (index === entries.length) {
      resolveSceneGeometry(scene, state, false);
      validateMeasureValues(measures, state);
      if (goal) {
        const value = evaluateExpression(goal.when, state);
        if (Number.isFinite(value)) outcomes.add(Boolean(value));
      }
      return;
    }
    const [name, values] = entries[index];
    for (const value of values) {
      state[name] = value;
      visit(index + 1);
    }
  }
  visit(0);
  if (goal && outcomes.size < 2) fail("The goal must be able to pass and fail using the available controls.");
}

function validateMeasureValues(measures, values) {
  const invalidMeasure = measures.find(({ id }) => !isSceneNumber(values[id]));
  if (invalidMeasure) fail("Measurement " + invalidMeasure.id + " is undefined or out of range at an allowed setting.");
}

export function compileComposition(recipe) {
  const names = new Set(["pi"]);
  const controlIds = new Set();
  const addName = key => {
    if (names.has(key)) fail("Scene value " + key + " is declared more than once.");
    names.add(key);
  };
  const localState = recipe.state ?? [];
  for (const [name] of localState) addName(name);
  for (const control of recipe.controls) {
    if (controlIds.has(control.id)) fail("Control ids must be unique.");
    controlIds.add(control.id);
    if (control.type === "action") continue;
    if (control.type === "pad") {
      if (recipe.view !== "flat") fail("Use a flat view for drawing or position pads.");
      if (control.start.some(value => Math.abs(value) > recipe.extent || Math.abs(value / control.step - Math.round(value / control.step)) > 1e-8)) {
        fail("Start a pad at a reachable grid point within the scene extent.");
      }
      for (const suffix of ["X", "Y", "Steps", "Length"]) addName(control.id + suffix);
    } else {
      addName(control.id);
      if (control.type === "choice" && (!control.options[control.start] ||
          new Set(control.options.map(option => option.value)).size !== control.options.length)) {
        fail("Use distinct choice values and an existing start index.");
      }
      if (control.type === "choice" && control.options.length > 7 && !control.options.every(option => Array.isArray(option.target))) {
        fail("Use up to seven ordinary choices or twelve selectable ticks.");
      }
      if (control.type === "range" && (control.min >= control.max || control.start < control.min || control.start > control.max ||
          [control.start, control.max].some(value => Math.abs((value - control.min) / control.step -
            Math.round((value - control.min) / control.step)) > 1e-7))) {
        fail("Range start and maximum must be reachable from the minimum by whole steps.");
      }
    }
  }
  if (recipe.controls.filter(control => control.type === "pad").length > 1) fail("Use one position pad per scene.");
  const playRange = recipe.controls.find(control => control.id === recipe.playback?.control && control.type === "range");
  if (recipe.playback && !playRange) {
    fail("Bind playback to a range control.");
  }
  if (recipe.backdrop && recipe.view !== "flat") fail("Use a flat view for image annotation.");
  const cueNames = recipe.playback?.cues && new Set(names);
  cueNames?.delete(playRange?.id);
  const derived = (recipe.derived ?? []).map(([name, expression]) => {
    const compiled = compileExpression(expression, names);
    if (cueNames && usesOnly(compiled, cueNames)) cueNames.add(name);
    addName(name);
    return [name, compiled];
  });
  const playback = cueNames ? { ...recipe.playback, cues: recipe.playback.cues.map(({ at, midi }) =>
    ({ at: compileCue(at, cueNames), midi: compileCue(midi, cueNames) })) } : recipe.playback;
  const expr = source => compileExpression(source, names);
  const vector = values => values.map(expr);
  let rig;
  if (recipe.rig) {
    const source = recipe.rig;
    const points = { ...(source.preset === "human" && humanPoints), ...source.joints };
    const links = source.links ?? (source.preset === "human" ? humanLinks : []);
    if (Object.keys(points).length < 2 || Object.keys(points).length > 24 || !links.length ||
        links.some(([a, b]) => a === b || !Object.hasOwn(points, a) || !Object.hasOwn(points, b))) {
      fail("Connect two or more known joints with valid links.");
    }
    if (source.frames && (!source.drive || !names.has(source.drive))) fail("Bind poses to an existing numeric value.");
    const frames = source.frames?.map(({ pose }) => {
      if (Object.keys(pose).some(key => !Object.hasOwn(points, key))) fail("A pose refers to an unknown joint.");
      return Object.fromEntries(Object.entries({ ...points, ...pose }).map(([name, position]) => [name, vector(position)]));
    });
    const measures = source.measures ?? [];
    for (const measure of measures) {
      if (new Set(measure.joints).size !== measure.joints.length ||
          measure.joints.some(joint => !Object.hasOwn(points, joint))) fail("Use distinct existing joints for each measurement.");
    }
    if (source.widths && source.widths.length !== links.length) fail("Supply one diameter for each rig link.");
    const style = source.style ?? (source.preset === "human" || source.widths ? "solid" : "skeleton");
    const widths = source.widths ?? links.map(([a, b]) => {
      if (source.preset !== "human") return .22;
      if (b === "head" || a === "head") return .43;
      if (a === "chest") return .86;
      if (b === "chest") return 1.03;
      if (/^(shoulder|hip)/.test(b)) return .40;
      if (/^(elbow|knee)/.test(b)) return .36;
      return .26;
    });
    rig = { at: vector(source.at ?? zero), scale: source.scale, color: source.color, drive: source.drive, links, measures, style, widths,
      frames: frames ?? [Object.fromEntries(Object.entries(points).map(([name, position]) => [name, vector(position)]))] };
    for (const { id } of measures) addName(id);
  }
  const markIds = new Set();
  const marks = recipe.marks.map(mark => {
    if (markIds.has(mark.id) || (mark.parent && !markIds.has(mark.parent))) fail("Use unique marks and declare each parent before its children.");
    if (mark.joint && (mark.parent || !Object.hasOwn(rig?.frames[0] ?? {}, mark.joint))) fail("Attach a top-level mark to an existing joint.");
    if (mark.along && (mark.parent || mark.joint || mark.along[0] === mark.along[1] ||
        mark.along.some(joint => !Object.hasOwn(rig?.frames[0] ?? {}, joint)))) {
      fail("Anchor a top-level mark along two distinct existing joints.");
    }
    if (["path", "tube"].includes(mark.shape) && Boolean(mark.points) === Boolean(mark.curve)) fail("Use points or a sampled curve for a path or tube.");
    if (mark.shape === "lathe" && !mark.points) fail("A lathe needs profile points [radius, height, 0].");
    if (mark.shape === "tube" && mark.radius === undefined) fail("A tube needs a radius.");
    if (mark.shape === "extrude" && ((mark.points?.length ?? 0) < 3 || mark.depth === undefined)) {
      fail("Extrude a contour of at least three points with a positive depth.");
    }
    if (mark.curve && (!["path", "tube"].includes(mark.shape) || names.has(mark.curve.parameter) || mark.curve.from >= mark.curve.to)) {
      fail("Use a new parameter, ascending limits, and a path for a sampled curve.");
    }
    if (mark.shape === "polygon" && (mark.points?.length ?? 0) < 3) fail("A polygon needs at least three points.");
    if (mark.shape === "label" && !mark.label) fail("A label needs text.");
    if (mark.textScale !== undefined && mark.shape !== "label") fail("Use textScale only on a label.");
    if ((mark.shape === "scale") !== Boolean(mark.scale) || mark.scale && (mark.points || mark.curve)) {
      fail("A scale needs its own scale definition in place of points or a curve.");
    }
    markIds.add(mark.id);
    const curve = mark.curve && { ...mark.curve, at: mark.curve.at.map(value =>
      compileExpression(value, new Set([...names, mark.curve.parameter]))) };
    let scale;
    if (mark.scale) {
      const source = mark.scale;
      const ratio = Math.abs(source.to - source.from) / source.step;
      const divisions = Math.round(ratio);
      const full = source.kind === "radial" && Math.abs(source.sweep) === 360;
      const count = divisions + Number(!full);
      if (divisions < 1 || Math.abs(ratio - divisions) > 1e-7 || count > compositionScaleTickLimit ||
          source.kind === "radial" && Math.abs(source.sweep) < 1e-3) {
        fail("Use distinct scale endpoints, an evenly dividing step and up to " + compositionScaleTickLimit + " ticks.");
      }
      scale = { ...source, divisions, count, ...(source.kind === "linear"
        ? { start: vector(source.start), end: vector(source.end) } : { radius: expr(source.radius) }) };
    }
    return { ...mark, scale, opacity: mark.opacity === undefined ? undefined : expr(mark.opacity),
      textScale: mark.textScale === undefined ? undefined : expr(mark.textScale),
      radius: expr(mark.radius ?? 1), endRadius: expr(mark.endRadius ?? mark.radius ?? 1), depth: expr(mark.depth ?? 1),
      at: vector(mark.at ?? zero), size: vector(mark.size ?? one),
      rotate: vector(mark.rotate ?? zero), points: mark.points?.map(vector), curve, show: expr(mark.show ?? 1) };
  });
  const byId = new Map(marks.map(mark => [mark.id, mark]));
  if (marks.reduce((total, mark) => total + (mark.scale?.count ?? 0), 0) > 288) {
    fail("Use up to 288 ticks across all scales.");
  }
  const geometryNames = new Set(names);
  const measures = (recipe.measures ?? []).map(measure => {
    addName(measure.id);
    if (measure.mark) {
      const shape = byId.get(measure.mark)?.shape;
      if (measure.kind === "area" ? shape !== "polygon" : shape !== "path" && shape !== "tube") {
        fail("Measure area on a polygon or length on a path or tube.");
      }
      return measure;
    }
    const anchors = measure.anchors.map(anchor => {
      const mark = byId.get(typeof anchor === "string" ? anchor : anchor[0]);
      const indexed = Array.isArray(anchor) && anchor.length === 2;
      const pointCount = mark?.points?.length ?? mark?.curve?.samples ?? mark?.scale?.count ?? 0;
      if (!mark || indexed && (!pointCount || typeof anchor[1] === "number" && anchor[1] >= pointCount)) {
        fail("Anchor each measurement to an existing mark or vertex.");
      }
      return indexed ? [anchor[0], compileExpression(anchor[1], geometryNames)] : anchor;
    });
    return { ...measure, anchors };
  });
  const scene = { derived, rig, marks, measures, material: recipe.material };
  const authoredControls = recipe.controls.map(control => {
    if (control.type === "range") return presentRange(control, recipe.playback);
    if (control.type !== "tick") return control;
    const scale = byId.get(control.scale)?.scale;
    if (!scale) fail("A tick control must name a scale.");
    const { first, stride } = control;
    const last = control.last ?? scale.count - 1;
    const count = Math.floor((last - first) / stride) + 1;
    const start = ((control.start ?? first) - first) / stride;
    if (last >= scale.count || count < 2 || count > 12 || !Number.isInteger(start) || start < 0 || start >= count) {
      fail("Choose two to twelve existing ticks and a reachable starting index.");
    }
    const options = Array.from({ length: count }, (_, index) => {
      const tick = first + index * stride;
      return { label: "Tick " + scaleValue(scale, tick), value: tick, target: [control.scale, tick] };
    });
    return { type: "choice", id: control.id, label: control.label, options, start };
  });
  const targets = new Set();
  for (const control of authoredControls) {
    if (control.type === "pad" && control.side && (!control.trace || !names.has(control.side))) {
      fail("Bind a trace side to an existing value.");
    }
    if (control.handle) {
      const { mark, stops } = control.handle;
      if (!byId.has(mark) || targets.has(mark)) fail("Give each handle a distinct existing mark or group.");
      if (stops?.some(({ at }, i) => {
        const n = (at - control.min) / control.step;
        return at < control.min || at > control.max || (i > 0 && at <= stops[i - 1].at) || Math.abs(n - Math.round(n)) > 1e-7;
      })) fail("Put handle stops in increasing order on reachable steps of the same range.");
      targets.add(mark);
    }
    if (control.type === "choice") for (const { target } of control.options) {
      if (!target) continue;
      const key = choiceTargetKey(target);
      const mark = byId.get(Array.isArray(target) ? target[0] : target);
      const valid = Array.isArray(target) ? mark?.scale && target[1] < mark.scale.count : mark;
      if (!valid || targets.has(key)) fail("Each pick target must name one distinct existing mark or scale tick.");
      targets.add(key);
    }
  }

  const writable = new Set(localState.map(([key]) => key));
  const controls = authoredControls.map(control => {
    if (control.type !== "action") return control;
    if (new Set(control.set.map(([key]) => key)).size !== control.set.length ||
        control.set.some(([key]) => !writable.has(key))) fail("Each action may update distinct values declared in state.");
    return { ...control, set: control.set.map(([key, formula]) => [key, expr(formula)]) };
  });
  const readings = recipe.readings.map(reading => ({ ...reading, value: expr(reading.value) }));
  const goal = recipe.goal && { ...recipe.goal, when: expr(recipe.goal.when) };
  const state = initialState(controls, localState);
  const format = (reading, value) => (Math.abs(value) < .5 * 10 ** -reading.precision ? 0 : value).toFixed(reading.precision);
  const fit = !recipe.backdrop && !controls.some(control => control.type === "pad");
  const inferMaterials = recipe.view === "flat" && !recipe.backdrop && !recipe.material;
  const opaque = new Set();
  const lows = [Infinity, Infinity, Infinity], highs = [-Infinity, -Infinity, -Infinity];
  const formulae = [...(rig ? [...rig.at, ...rig.frames.flatMap(frame => Object.values(frame).flat())] : []),
    ...readings.map(reading => reading.value), ...(goal ? [goal.when] : [])];
  function include(point) {
    point.forEach((value, i) => {
      lows[i] = Math.min(lows[i], value);
      highs[i] = Math.max(highs[i], value);
    });
  }
  function inspect() {
    const geometry = resolveSceneGeometry(scene, state.values);
    if (rig && !geometry.person) fail("A rig pose produces an invalid or out-of-range value.");
    for (const mark of geometry.figures) {
      if (mark.shape === "scale" && !mark.scale) fail("A scale must stay on a plane with a positive length or radius.");
      if (!mark.valid) fail("A scene formula produces an invalid or out-of-range value.");
      if (mark.opacity !== undefined && !(mark.opacity >= .15 && mark.opacity <= 1)) {
        fail("Keep mark opacity between 0.15 and 1. Use show for visibility.");
      }
      if (mark.textScale !== undefined && !(mark.textScale >= compositionTextScale.min && mark.textScale <= compositionTextScale.max)) {
        fail(`Keep textScale between ${compositionTextScale.min} and ${compositionTextScale.max}.`);
      }
      if (["polygon", "lathe", "extrude"].includes(mark.shape)) {
        const planar = mark.shape === "polygon" ? polygonPlane(mark.points).planar : mark.points.every(([, , z]) => z === 0);
        if (!planar) fail(mark.shape === "polygon" ? "Keep each polygon in one plane." : "Use local XY profile coordinates for a lathe or extrusion.");
      }
      if (solidShapes.has(mark.shape)) {
        if (mark.shape === "lathe" && (mark.points.some(([r]) => r < 0) || !mark.points.some(([r]) => r > 0))) {
          fail("A lathe profile needs non-negative radii and at least one positive radius.");
        }
        if (mark.shape === "tube" && !(mark.radius > 0 && mark.endRadius > 0)) fail("Tube radii must be positive.");
        if (mark.shape === "extrude" && !(mark.depth > 0)) fail("Extrude with positive depth.");
      }
    }
    validateMeasureValues(measures, state.values);
    if (playback?.cues) {
      const { issue } = resolvePlaybackCues(playback, playRange, state.values);
      if (issue) fail(issue);
    }
    if (formulae.some(formula => !isSceneNumber(evaluateExpression(formula, state.values))) ||
        Object.values(state.values).some(value => !isSceneNumber(value))) {
      fail("A scene formula produces an invalid or out-of-range value.");
    }
    if (fit) {
      for (const mark of geometry.figures) visitMarkPoints(mark, include);
      if (geometry.person) Object.values(geometry.person.joints).forEach(include);
      for (const guide of geometry.guides) {
        guide.points.forEach(include);
        guide.arc.forEach(include);
      }
    }
    if (inferMaterials) inferOpaqueLayers(geometry.figures, opaque);
    return geometry;
  }
  const initial = { ...state.values };
  function visibleState({ figures, person, guides }) {
    const geometry = figures.map(mark => mark.show ?
      [mark.at, mark.rotate, mark.size, mark.radius, mark.endRadius, mark.depth, mark.opacity, mark.points, mark.textScale] : null);
    const choices = controls.flatMap(control => control.type === "choice"
      ? control.options.filter(option => option.value === state.values[control.id]).map(option => option.target) : []);
    return JSON.stringify([geometry, person?.joints, guides, [...state.trails].map(([key, points]) =>
      [state.values[key + "X"], state.values[key + "Y"], points]), choices]);
  }
  const originalVisual = visibleState(inspect());
  for (const control of controls) {
    if (control.type === "pad" || control.type === "action") continue;
    const cases = control.type === "choice" && !control.numericOptions ? control.options.map(option => option.value) :
      [control.min, control.min + Math.round((control.max - control.min) / control.step / 2) * control.step, control.max];
    const handlePoints = [];
    if (control.handle) {
      // A rotating part can reach its widest point between the endpoints.
      // Check reachable intermediate poses and each authored explanation.
      const count = Math.round((control.max - control.min) / control.step);
      for (let i = 1; i < 8; i++) {
        const n = Math.round(count * i / 8);
        if (n > 0 && n < count) cases.push(Number((control.min + n * control.step).toPrecision(14)));
      }
      for (const stop of control.handle.stops ?? []) cases.push(stop.at);
    }
    for (const value of new Set(cases)) {
      state.values[control.id] = value;
      const { figures } = inspect();
      if (control.handle) {
        const { mark, anchor = zero } = control.handle;
        const part = figures.find(figure => figure.id === mark);
        if (!part.show) fail("Keep the draggable part visible throughout its own range.");
        const point = toWorld(part, anchor);
        if (!point.every(isSceneNumber)) fail("Keep the handle on the visible part of the model.");
        handlePoints.push(recipe.view === "flat" ? point.slice(0, 2) : point);
        if (fit) include(point);
      }
    }
    if (control.handle && handlePoints.every(point => point.every((x, i) => Math.abs(x - handlePoints[0][i]) < 1e-7))) {
      fail("Move the handle with its range. Choose a local anchor away from the pivot for rotation.");
    }
    state.values[control.id] = initial[control.id];
  }
  inspect();
  validateGoalDomain(goal, controls, initial, scene);
  const initialGoal = goal && Boolean(evaluateExpression(goal.when, state.values));
  const checkedGoals = new Set();
  const goalCheck = passes => ({ action: "click", control: "composition-check",
    verify: [{ target: "composition-feedback", expected: passes ? goal.success : goal.hint }] });
  let changed = false;
  const steps = recipe.tests.flatMap((test, index) => {
    const input = controls.find(item => item.id === test.control);
    const reading = readings[test.reading];
    if (!input || !reading) fail("Use an existing test control and reading.");
    const before = format(reading, evaluateExpression(reading.value, state.values));
    const control = "composition-" + input.id;
    const range = input.type === "range" || input.numericOptions;
    let action;
    if (range && ["min", "max"].includes(test.action)) {
      state.values[input.id] = input[test.action];
      action = { action: "key", control, key: test.action === "min" ? "Home" : "End" };
    } else if (range && Object.hasOwn(arrows, test.action)) {
      const direction = ["right", "up"].includes(test.action) ? 1 : -1;
      state.values[input.id] = Number(Math.max(input.min, Math.min(input.max, state.values[input.id] + direction * input.step)).toFixed(8));
      action = { action: "key", control, key: arrows[test.action] };
    } else if (range && test.action === "value") {
      const from = state.values[input.id];
      const next = test.value;
      const offset = (next - from) / input.step;
      if (next === undefined || next < input.min || next > input.max || Math.abs(offset - Math.round(offset)) > 1e-7) {
        fail("Test a reachable range value.");
      }
      state.values[input.id] = next;
      const key = offset < 0 ? "ArrowLeft" : "ArrowRight";
      const count = Math.abs(Math.round(offset));
      action = next === input.min || next === input.max ? { action: "key", control, key: next === input.min ? "Home" : "End" } :
        count >= 1 && count <= 12 ? { action: "key", control, key, count } :
          { action: "input", control, value: String(next) };
    } else if (input.type === "choice" && test.action === "option" && input.options[test.option]) {
      state.values[input.id] = input.options[test.option].value;
      action = segmentChoice(input) ? { action: "click", control: control + "-option-" + test.option }
        : { action: "select", control, value: String(test.option) };
    } else if (input.type === "pad" && Object.hasOwn(arrows, test.action)) {
      const [x, y] = padDirection[test.action];
      movePad(state, input, state.values[input.id + "X"] + x * input.step, state.values[input.id + "Y"] + y * input.step, recipe.extent);
      action = { action: "key", control: "composition-plane", key: arrows[test.action] };
    } else if (input.type === "action" && test.action === "press") {
      if (!applyAction(state.values, input.set)) fail("This action produces an invalid scene value.");
      action = { action: "click", control };
    } else fail("Use an action for the declared control type.");
    if (input.numericOptions) {
      const option = Math.round((state.values[input.id] - input.min) / input.step);
      state.values[input.id] = input.options[option].value;
      action = { action: "click", control: control + "-option-" + option };
    }
    const geometry = inspect();
    changed ||= originalVisual !== visibleState(geometry);
    const expected = format(reading, test.expect);
    const observed = format(reading, evaluateExpression(reading.value, state.values));
    if (observed !== expected) {
      const inputs = controls.flatMap(({ id, type }) => type === "action" ? [] : type === "pad"
        ? [id + "=(" + state.values[id + "X"] + ", " + state.values[id + "Y"] + ")"]
        : [id + "=" + state.values[id]]);
      fail(`Test ${index + 1} expects ${expected} but the formula computes ${observed} with ${inputs.join(", ")}. Earlier test actions persist.`);
    }
    if (index === 0 && before === expected) fail("The first test must change a visible reading.");
    const steps = [{ ...action, verify: [{ target: "composition-reading-" + test.reading, expected }] }];
    const passes = goal && Boolean(evaluateExpression(goal.when, state.values));
    if (test.passes !== undefined && (!goal || passes !== test.passes)) {
      fail("The goal must agree with the declared test outcome.");
    }
    if (goal && (test.passes !== undefined || !checkedGoals.has(passes))) {
      steps.push(goalCheck(passes));
      checkedGoals.add(passes);
    }
    return steps;
  });
  if (goal && !checkedGoals.has(initialGoal) && steps.length <= 6) {
    const reset = initialState(controls, localState).values;
    resolveSceneGeometry(scene, reset, false);
    steps.push({ action: "click", control: "composition-reset",
      verify: [{ target: "composition-reading-0", expected: format(readings[0], evaluateExpression(readings[0].value, reset)) }] },
    goalCheck(initialGoal));
  }
  if (!changed) fail("A test must noticeably change a visible object, pose, selection or drawn path.");
  for (const mark of marks) {
    if (!mark.material && opaque.has(mark.id)) mark.material = "solid";
  }
  let framing;
  let viewportHeight = sceneDimensions.height;
  if (fit && lows.every(Number.isFinite) && highs.every(Number.isFinite)) {
    const center = lows.map((value, i) => (value + highs[i]) / 2);
    const spans = highs.map((value, i) => value - lows[i]);
    const scale = recipe.view === "flat" ?
      Math.min(484 / Math.max(spans[0], .01), 260 / Math.max(spans[1], .01), 285 / recipe.extent) :
      Math.min(244 / Math.max(Math.hypot(...spans), .01), 270 / recipe.extent);
    framing = { center, scale };
    if (recipe.view !== "flat" && controls.some(control => control.handle)) framing.spans = spans;
    if (supportsCompactScene(recipe)) viewportHeight = compactSceneHeight(spans[1], scale);
  }
  return { ...scene, readings, goal, steps, controls, localState, framing, viewportHeight, playback };
}

function mountComposition(scene) {
  window.AnyComposition.mount(scene);
}

function viewButton(name, i) {
  const faces = ["M3 7l9 5v10l-9-5z", "M12 12l9-5v10l-9 5z", "M3 7l9-5 9 5-9 5z"];
  const paths = i < 3 ? '<path d="M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10"/><path fill="currentColor" d="' + faces[i] + '"/>' :
    i === 3 ? '<circle cx="12" cy="12" r="6"/><path d="M18 5c2-.5 3.2-.5 3.7.4 1.1 2-2.4 6.4-7.8 9.8S3.1 20 2.2 18.1c-.6-1.1.1-2.8 1.8-4.9"/>' :
      '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/><circle cx="12" cy="12" r="3"/>';
  const target = i === 4 ? 'id="composition-focus"' : 'data-composition-camera="' + i + '"';
  return '<button type="button" ' + target + ' aria-label="' + name + '" title="' + name + '" aria-pressed="' + (i === 3) + '">' +
    '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths + '</svg></button>';
}

export function composedScene(recipe) {
  const { steps, controls, viewportHeight, playback, ...compiled } = compileComposition(recipe);
  const { view, extent, grid, backdrop } = recipe;
  const t = (en, fa) => recipe.lang === "fa" ? fa : en;
  const guides = new Set(compiled.measures.filter(measure => measure.guide).map(measure => measure.id));
  const control = item => {
    if (item.type === "pad") return "";
    const id = "composition-" + item.id;
    if (item.type === "action") return '<button type="button" class="scene-action" id="' + id + '">' + html(item.label) + '</button>';
    if (segmentChoice(item)) {
      return '<div class="composition-control"><span id="' + id + '-label">' + html(item.label) + '</span>' +
        '<div class="composition-segments" id="' + id + '" role="radiogroup" aria-labelledby="' + id + '-label"' +
        (item.numericOptions ? ' data-numeric-options style="--option-count:' + item.options.length + '"' : '') + '>' +
        item.options.map(({ label }, i) => '<button type="button" role="radio" id="' + id + '-option-' + i +
          '" data-choice-index="' + i + '" aria-checked="' + (i === item.start) +
          '" tabindex="' + (i === item.start ? 0 : -1) + '">' + html(label) + '</button>').join("") + '</div></div>';
    }
    const input = item.type === "range"
      ? '<input id="' + id + '" type="range" dir="ltr"' + (item.handle ? ' data-keep-range' : '') +
        ' min="' + item.min + '" max="' + item.max + '" step="' + item.step + '" value="' + item.start + '">'
      : '<select id="' + id + '">' + item.options.map(({ label }, i) => '<option value="' + i + '"' +
        (i === item.start ? " selected" : "") + '>' + html(label) + '</option>').join("") + '</select>';
    return '<label class="composition-control" for="' + id + '"><span>' + html(item.label) +
      (item.type === "range" ? '<b id="' + id + '-value">' + item.start + '</b>' : "") + '</span>' + input + '</label>';
  };
  const pad = controls.find(item => item.type === "pad");
  const handles = controls.some(control => control.handle);
  const details = controls.some(control => control.handle?.detail || control.handle?.stops || control.options?.some(option => option.note));
  const modelHint = handles ? t(". Drag a grip or use the sliders. Tap a grip to switch ends.", "، دستگیره را بکش یا از لغزنده‌ها استفاده کن. برای جابه‌جایی تا انتها روی دستگیره بزن.") : "";
  const compactChoices = controls.length === 1 && segmentChoice(controls[0]);
  const denseControls = controls.filter(item => item.type !== "pad").length >= 4;
  const reset = actionButton("composition-reset", t("Reset", "بازنشانی"), "reset", { iconOnly: true });
  const check = compiled.goal ? actionButton("composition-check", t("Check", "بررسی"), "check", { primary: true }) : "";
  const compareLabel = t("Pin readings to compare", "ثابت کردن مقدارها برای مقایسه");
  const compare = '<button type="button" id="composition-pin" aria-pressed="false" aria-label="' + compareLabel + '" title="' + compareLabel + '">' +
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3l6 6-2 1-4 4-1 5-9-9 5-1 4-4zM9.5 14.5 3 21"/></svg></button>';
  const camera = view !== "flat" ?
    '<span class="composition-views" aria-label="' + t("View", "نما") + '" role="group">' +
    [t("Front", "روبه‌رو"), t("Side", "کنار"), t("Top", "بالا"), view === "3d" ? t("Orbit", "چرخش") : t("Angled", "مایل"),
      t("Focus on model", "تمرکز روی مدل")].map(viewButton).join("") + '</span>' : "";
  return {
    figure: '<figcaption><span>' + html(recipe.prompt) + '</span>' + camera + '</figcaption><div class="composition-stage" data-composition-layout="adaptive-controls"' +
      ' data-composition-frame="adaptive" data-view="' + view + '" style="--composition-height:' + viewportHeight + '" data-any-object' + (handles ? ' data-has-handles' : '') + '>' +
      '<svg id="composition-plane" viewBox="0 ' + (sceneDimensions.height - viewportHeight) / 2 + ' ' + sceneDimensions.width + ' ' + viewportHeight + '" ' +
      (pad || view !== "flat" ? 'tabindex="0" role="group"' : 'role="img"') + ' aria-label="' +
      html((pad ? pad.label + t(". Drag or use arrow keys.", "، بکش یا از کلیدهای جهت استفاده کن.") : recipe.title + (view !== "flat" ? t(". Drag or use arrow keys to change the view.", "، برای تغییر نما بکش یا از کلیدهای جهت استفاده کن.") : "")) + modelHint) +
      '"><g id="composition-grid"></g><g id="composition-art"></g></svg><div id="composition-canvas" hidden></div></div>' +
      (backdrop ? '<small class="composition-credit">Vincent van Gogh, The Bedroom (1889). Art Institute of Chicago.</small>' : ""),
    controls: '<div class="composition-controls"' + (denseControls ? ' data-compact-controls' : '') + '>' + controls.map(control).join("") + '</div>' +
      '<div class="scene-actions' + (compactChoices ? ' composition-choice-actions' : ' scene-actions--end') + '">' +
      (playback ? playbackButton("composition-play", playback.cues ? t("Play sequence", "پخش توالی") : t("Play", "پخش")) : "") +
      (compactChoices ? check + reset : reset + check) + '</div>' +
      (playback?.cues ? '<p id="composition-audio-status" role="status" hidden></p>' : ''),
    result: '<dl class="composition-readings">' + compiled.readings.map(({ label, unit, value }, i) =>
      '<div' + (Array.isArray(value) && value[0] === "read" && guides.has(value[1]) ? ' class="composition-reading--measure"' : '') +
      '><dt>' + html(label) + (i === 0 ? compare : "") + '</dt><dd><span class="composition-pinned" id="composition-pinned-' + i +
      '" dir="ltr" hidden></span><strong id="composition-reading-' + i + '"></strong>' +
      (unit ? ' <span>' + html(unit) + '</span>' : "") + '</dd></div>').join("") +
      '</dl>' + (details ? '<div data-practice-disclosure inert><div><p data-composition-detail dir="auto"></p></div></div>' : '') +
      '<div data-practice-disclosure inert><div><p id="composition-feedback"></p></div></div>',
    style: compositionStyle, steps, mount: mountComposition,
    libraries: ["composed", ...(view === "3d" ? ["three"] : []), ...(backdrop ? ["art"] : [])],
    data: { ...compiled, controls, view, extent, grid, backdrop, playback, lang: recipe.lang, prompt: recipe.prompt },
  };
}

const compositionStyle = `
.recipe[data-scene-kind=composed-scene] > [data-any-figure] { display:grid; gap:var(--space-2); padding:0; border-radius:0; background:none; overflow:visible }
.recipe[data-scene-kind=composed-scene] figcaption { margin:0; font-size:.875rem; color:var(--body-ink) }
.recipe .composition-stage { position:relative; border-radius:var(--radius-control); overflow:hidden;
  background:color-mix(in srgb,var(--paper) 78%,var(--stage));
  isolation:isolate; min-inline-size:0; inline-size:100%;
  aspect-ratio:${sceneDimensions.width}/var(--composition-height,${sceneDimensions.height}) }
.recipe :is(#composition-plane,#composition-canvas) { display:block; width:100%; height:100% }
.recipe #composition-plane[tabindex],.recipe #composition-canvas { touch-action:none; cursor:grab }
.recipe #composition-plane[tabindex]:focus-visible,.recipe #composition-canvas:focus-visible { outline-offset:-3px }
.recipe #composition-canvas { position:absolute; inset:0 }
.recipe #composition-canvas canvas { width:100%; height:100%; display:block }
.recipe #composition-plane[data-native] { position:absolute; inset:0; z-index:1; pointer-events:none }
.recipe .composition-stage[data-has-handles] #composition-plane { touch-action:none }
.recipe .composition-stage [data-draggable] { cursor:grab }
.recipe .composition-stage[data-handling] :is(#composition-plane,#composition-canvas,[data-draggable]) { cursor:grabbing }
.recipe .composition-handles { pointer-events:none }
.recipe .composition-handles polyline { fill:none; stroke:var(--ink); stroke-width:1.55; stroke-dasharray:3 6; stroke-linecap:round; opacity:.72 }
.recipe .composition-handles [data-handle] circle:first-child { fill:var(--paper); stroke:var(--ink); stroke-width:1.5 }
.recipe .composition-handles [data-handle] circle:last-child { fill:var(--primary) }
.recipe .composition-stops circle { fill:var(--primary); stroke:var(--paper); stroke-width:1.5 }
.recipe .composition-handles [data-engaged] circle:first-child { r:14; stroke:var(--primary); stroke-width:2.4 }
.recipe [data-composition-detail] { margin:0; color:var(--body-ink); font-size:.89rem; line-height:1.5 }
@media(prefers-reduced-motion:no-preference) {
  html:not([data-practice-motion=reduced]) .recipe .composition-handles circle { transition:r .24s var(--ease-spring),stroke .18s ease }
}
.recipe[data-scene-kind=composed-scene] { --composition-blue:var(--primary); --composition-teal:#397e73; --composition-amber:#ad7139;
  --composition-violet:#78639a; --composition-rose:#ac6175; --composition-slate:var(--muted) }
.recipe .composition-stage [data-color=blue] { color:var(--composition-blue) }
.recipe .composition-stage [data-color=teal] { color:var(--composition-teal) }
.recipe .composition-stage [data-color=amber] { color:var(--composition-amber) }
.recipe .composition-stage [data-color=violet] { color:var(--composition-violet) }
.recipe .composition-stage [data-color=rose] { color:var(--composition-rose) }
.recipe .composition-stage [data-color=slate] { color:var(--composition-slate) }
.recipe [data-pickable] { cursor:pointer }
@media (hover:hover) and (pointer:fine) {
  .recipe [data-mark][data-pickable]:hover :is(.composition-line,.composition-ring) { stroke-width:5 }
  .recipe [data-mark][data-pickable]:hover :is(.composition-fill,.composition-joint) { stroke-width:2.5 }
}
.recipe [data-selected] :is(.composition-fill,.composition-joint) { fill-opacity:.55; stroke-width:2.8 }
.recipe [data-selected] :is(.composition-line,.composition-ring) { stroke-width:6 }
.recipe .composition-grid-line { fill:none; stroke:var(--soft-line); stroke-opacity:.68; stroke-width:1 }
.recipe .composition-axis { stroke:var(--line); stroke-width:1.75 }
.recipe .composition-fill { fill:currentColor; fill-opacity:.24; stroke:currentColor; stroke-width:1.6 }
.recipe .composition-solid { fill:currentColor; stroke:currentColor; stroke-width:.35 }
.recipe .composition-facet { fill:currentColor; fill-opacity:.15; stroke:currentColor; stroke-width:.45 }
.recipe [data-material=solid] :is(.composition-fill,.composition-facet) {
  fill:color-mix(in srgb,currentColor 54%,var(--stage)); fill-opacity:1 }
.recipe [data-material=glass] :is(.composition-fill,.composition-facet,.composition-solid) { fill-opacity:.42 }
.recipe :is(.composition-line,.composition-bone,.composition-ring,.composition-trace) { fill:none; stroke:currentColor;
  stroke-linejoin:round; stroke-linecap:round }
.recipe .composition-line { stroke-width:3 }
.recipe .composition-profile { fill:currentColor; fill-opacity:.17; pointer-events:none }
.recipe .composition-profile + .composition-line { stroke-width:3.75 }
.recipe .composition-trace,.recipe .composition-ring { stroke-width:5 }
.recipe .composition-bone { stroke-width:6; opacity:.72 }
.recipe .composition-limb { fill:none; stroke:currentColor; stroke-linecap:round; opacity:.88 }
.recipe .composition-joint { fill:currentColor; stroke:var(--paper); stroke-width:1.4 }
.recipe .composition-measure { color:var(--composition-teal); pointer-events:none }
.recipe .composition-measure-line { fill:none; stroke:currentColor; stroke-width:2.4; stroke-dasharray:6 5; stroke-linecap:round }
.recipe .composition-measure-arc { fill:none; stroke:currentColor; stroke-width:2.6; stroke-linecap:round }
.recipe .composition-measure-point { fill:var(--paper); stroke:currentColor; stroke-width:2.4 }
.recipe .composition-label { font:600 19px Any Latin,system-ui,sans-serif; fill:var(--ink); stroke:var(--paper);
  stroke-width:3.2px; paint-order:stroke; stroke-linejoin:round }
.recipe .composition-type { font-weight:650; stroke:none }
.recipe .composition-scale-base,.recipe .composition-scale-tick { fill:none; stroke:currentColor; stroke-width:1;
  stroke-linecap:round; vector-effect:non-scaling-stroke; pointer-events:none }
.recipe .composition-scale-base { opacity:.62 }
.recipe .composition-scale-tick { opacity:.67 }
.recipe .composition-scale-tick[data-major=true] { opacity:1; stroke-width:1.55 }
.recipe .composition-scale-hit { fill:none; stroke:transparent; stroke-width:24; stroke-linecap:round; pointer-events:stroke }
.recipe [data-tick]:is([data-selected],:hover[data-pickable]) .composition-scale-tick,
.recipe [data-mark][data-selected] > :is(.composition-scale-base,.composition-scale-tick) {
  stroke:var(--focus); stroke-width:2.6; opacity:1 }
.recipe .composition-scale-label { fill:var(--ink); stroke:var(--stage); stroke-width:2px; paint-order:stroke; font-family:Any Latin,system-ui,sans-serif;
  font-weight:600; font-variant-numeric:tabular-nums; pointer-events:none }

.recipe .composition-credit { font-size:.75rem; color:var(--muted) }
.recipe[data-scene-kind=composed-scene] figcaption:has(.composition-views) { display:flex; flex-wrap:wrap; align-items:center; gap:.3rem .6rem }
.recipe[data-scene-kind=composed-scene] figcaption > span:first-child { flex:1 1 14rem; min-width:0 }
.recipe .composition-views { display:inline-flex; justify-content:center; flex-wrap:wrap; margin-inline-start:auto; gap:2px }
html .recipe .composition-views button {
  display:inline-grid; place-items:center; inline-size:2.25rem; min-inline-size:0; min-block-size:2.25rem; padding:0;
  background:transparent; color:var(--muted); border:0; border-radius:.65rem; box-shadow:none
}
html .recipe .composition-views button:is([aria-pressed=true],:hover) { background:var(--interaction-selection); color:var(--primary) }
.recipe .composition-views svg { width:1.08rem; fill:none; stroke:currentColor; stroke-width:1.65; stroke-linecap:round; stroke-linejoin:round }
@media(pointer:coarse) {
  html .recipe .composition-views button { inline-size:2.75rem; min-block-size:2.75rem }
}
.recipe .composition-controls { display:grid; inline-size:100%; grid-template-columns:repeat(auto-fit,minmax(min(100%,11rem),1fr));
  align-items:end; gap:var(--space-3) }
.recipe .composition-controls:empty { display:none }
.recipe #composition-audio-status { margin:0; color:var(--muted); font-size:.8rem }
.recipe .composition-controls[data-compact-controls] {
  grid-template-columns:repeat(auto-fit,minmax(min(100%,9.5rem),1fr));
  align-items:stretch; gap:var(--space-2) var(--space-3)
}
.recipe .composition-controls[data-compact-controls] > :is(:has(select,.composition-segments),button) { grid-column:1/-1 }
.recipe .composition-controls[data-compact-controls] > button { justify-self:start; text-align:start; line-height:1.3 }
.recipe .composition-control { display:grid; gap:.28rem; min-inline-size:0; font-size:.84rem }
.recipe .composition-control > span { display:flex; justify-content:space-between; gap:var(--space-2) }
.recipe .composition-control > span b { flex-shrink:0; font-variant-numeric:tabular-nums }
.recipe .composition-control :is(input,select) { inline-size:100%; min-block-size:var(--control-size); margin:0; accent-color:var(--focus) }
.recipe .composition-segments { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,7rem),1fr));
  gap:var(--space-2); min-inline-size:0 }
.recipe .composition-segments button { display:flex; align-items:center; gap:var(--space-2); text-align:start;
  padding:var(--space-2) var(--space-3); line-height:1.3; white-space:normal;
  overflow-wrap:anywhere; background:var(--paper); color:var(--body-ink); border-color:var(--soft-line); min-inline-size:0 }
.recipe .composition-segments button::before { content:""; inline-size:.75rem; block-size:.75rem; border-radius:50%;
  border:1px solid var(--line); background:transparent; flex:none }
.recipe .composition-segments button:hover { background:var(--surface-bright) }
.recipe .composition-segments button[aria-checked=true] {
  color:var(--on-accent); background:var(--accent); border-color:var(--accent-line); font-weight:650 }
.recipe .composition-segments button[aria-checked=true]::before { background:var(--primary); border:3px solid var(--paper);
  box-shadow:0 0 0 1px var(--primary) }
.recipe .composition-segments[data-numeric-options] { grid-template-columns:repeat(var(--option-count),minmax(0,1fr)) }
.recipe .composition-segments[data-numeric-options] button {
  justify-content:center; text-align:center; font-variant-numeric:tabular-nums; padding-inline:var(--space-1)
}
.recipe .composition-segments[data-numeric-options] button::before { display:none }
.recipe .composition-choice-actions { justify-content:flex-start }
.recipe .composition-choice-actions > .scene-action-icon-only { background:transparent; border-color:transparent }
.recipe .composition-choice-actions > .scene-action-icon-only:hover { background:var(--paper); border-color:var(--soft-line) }
.recipe[data-figure-panel] > [data-any-controls] { display:grid; gap:var(--space-2) }
@media (min-width:720px) {
  .recipe[data-figure-panel] .composition-stage[data-view=flat] { max-block-size:22rem }
  .recipe[data-figure-panel] .composition-controls:not([data-compact-controls]) { grid-template-columns:minmax(0,1fr) }
  .recipe[data-figure-panel]:has([data-compact-controls]) {
    grid-template-areas:"figure controls" "result controls";
    grid-template-rows:auto auto;
  }
}
@media (min-width: 440px) and (max-width: 719px) {
  .recipe[data-figure-panel]:has(.composition-choice-actions) {
    grid-template-columns: minmax(0, 3fr) minmax(9.75rem, 2fr);
    grid-template-areas: "figure controls" "figure result";
    column-gap:var(--space-3);
    align-items:start;
  }
  .recipe[data-figure-panel]:has(.composition-choice-actions) > [data-any-figure] { grid-area:figure; }
  .recipe[data-figure-panel]:has(.composition-choice-actions) > [data-any-controls] { grid-area:controls; }
  .recipe[data-figure-panel]:has(.composition-choice-actions) > [data-any-result] { grid-area:result; }
}
.recipe[data-figure-panel] > [data-any-result]:has(.composition-readings) {
  padding:0; background:transparent; color:var(--ink);
}
.recipe .composition-readings { display:grid; gap:var(--space-1); margin:0; min-inline-size:0 }
.recipe .composition-readings > div { display:flex; justify-content:space-between; align-items:baseline; gap:var(--space-2) }
.recipe .composition-readings > div:first-child {
  align-items:center; min-block-size:2.4rem; margin-block-end:var(--space-1)
}
.recipe .composition-readings > div:first-child strong { font-size:1.4rem; letter-spacing:-.025em }
.recipe .composition-readings dt { font-size:.79rem; color:var(--muted); overflow-wrap:anywhere }
.recipe .composition-reading--measure dt::before { content:""; display:inline-block; inline-size:.9em; margin-inline-end:.42em;
  border-block-start:2px dashed var(--composition-teal); vertical-align:.2em }
.recipe .composition-readings dd { margin:0; max-inline-size:58%; font-variant-numeric:tabular-nums; text-align:end; overflow-wrap:anywhere }
.recipe .composition-readings dd strong { white-space:nowrap }
.recipe #composition-pin {
  display:inline-grid; place-items:center; inline-size:2.25rem; min-inline-size:0; min-block-size:2.25rem;
  margin-inline-start:.2rem; padding:0; border:0; border-radius:50%; background:transparent; color:var(--muted); vertical-align:middle;
}
.recipe #composition-pin:is([aria-pressed="true"],:hover) { background:var(--stage); color:var(--focus) }
.recipe #composition-pin svg { width:1rem; fill:none; stroke:currentColor; stroke-width:1.65; stroke-linecap:round; stroke-linejoin:round }
.recipe #composition-pin[aria-pressed="true"] svg { fill:currentColor }
.recipe .composition-pinned { color:var(--muted); font-size:.9rem; margin-inline-end:.4rem; font-variant-numeric:tabular-nums }
@media (prefers-reduced-motion:no-preference) {
  .recipe .composition-pinned:not([hidden]) { display:inline-block; animation:composition-pin-in 180ms ease-out }
  @keyframes composition-pin-in { from { opacity:0; transform:translateX(.4rem) } }
}
.recipe #composition-feedback { margin:var(--space-3) 0 0; font-size:.85rem; border-radius:var(--radius-control);
  padding:var(--space-2) var(--space-3) }
.recipe #composition-feedback[data-tone=success],.recipe [data-tone=success] > #composition-feedback { background:var(--success-fill); color:var(--success-ink) }
.recipe #composition-feedback[data-tone=hint],.recipe [data-tone=hint] > #composition-feedback { background:var(--notice-fill); color:var(--notice-ink) }
`;
