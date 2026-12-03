import { actionButton, html } from "./recipeVisuals.mjs";
import { compileExpression } from "./sceneExpressions.mjs";
import { applyAction, applyDerived, evaluateExpression, initialState, movePad, padDirection, readCurve, readPose } from "../../../shared/practice/composedMath.mjs";

import { sceneDimensions } from "../../../shared/practice/composedProjection.mjs";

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
      if (control.type === "range" && (control.min >= control.max || control.start < control.min || control.start > control.max ||
          [control.start, control.max].some(value => Math.abs((value - control.min) / control.step -
            Math.round((value - control.min) / control.step)) > 1e-7))) {
        fail("Range start and maximum must be reachable from the minimum by whole steps.");
      }
    }
  }
  if (recipe.controls.filter(control => control.type === "pad").length > 1) fail("Use one position pad per scene.");
  if (recipe.backdrop && recipe.view !== "flat") fail("Use a flat view for image annotation.");
  const derived = (recipe.derived ?? []).map(([name, expression]) => {
    const compiled = compileExpression(expression, names);
    addName(name);
    return [name, compiled];
  });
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
    rig = { at: vector(source.at ?? zero), scale: source.scale, color: source.color, drive: source.drive, links, measures,
      frames: frames ?? [Object.fromEntries(Object.entries(points).map(([name, position]) => [name, vector(position)]))] };
    for (const { id } of measures) addName(id);
  }
  const markIds = new Set();
  const marks = recipe.marks.map(mark => {
    if (markIds.has(mark.id) || (mark.parent && !markIds.has(mark.parent))) fail("Use unique marks and declare each parent before its children.");
    if (mark.joint && (mark.parent || !Object.hasOwn(rig?.frames[0] ?? {}, mark.joint))) fail("Attach a top-level mark to an existing joint.");
    if (mark.shape === "path" && Boolean(mark.points) === Boolean(mark.curve)) fail("Use points or a sampled curve for a path.");
    if (mark.curve && (mark.shape !== "path" || names.has(mark.curve.parameter) || mark.curve.from >= mark.curve.to)) {
      fail("Use a new parameter, ascending limits, and a path for a sampled curve.");
    }
    if (mark.shape === "polygon" && (mark.points?.length ?? 0) < 3) fail("A polygon needs at least three points.");
    if (mark.shape === "label" && !mark.label) fail("A label needs text.");
    markIds.add(mark.id);
    const curve = mark.curve && { ...mark.curve, at: mark.curve.at.map(value =>
      compileExpression(value, new Set([...names, mark.curve.parameter]))) };
    return { ...mark, at: vector(mark.at ?? zero), size: vector(mark.size ?? one),
      rotate: vector(mark.rotate ?? zero), points: mark.points?.map(vector), curve, show: expr(mark.show ?? 1) };
  });
  const targets = new Set();
  for (const control of recipe.controls) {
    if (control.type === "pad" && control.side && (!control.trace || !names.has(control.side))) {
      fail("Bind a trace side to an existing value.");
    }
    if (control.type === "choice") for (const { target } of control.options) {
      if (!target) continue;
      if (!markIds.has(target) || targets.has(target)) fail("Each pick target must name one distinct mark.");
      targets.add(target);
    }
  }

  const writable = new Set(localState.map(([key]) => key));
  const controls = recipe.controls.map(control => {
    if (control.type !== "action") return control;
    if (new Set(control.set.map(([key]) => key)).size !== control.set.length ||
        control.set.some(([key]) => !writable.has(key))) fail("Each action may update distinct values declared in state.");
    return { ...control, set: control.set.map(([key, formula]) => [key, expr(formula)]) };
  });
  const readings = recipe.readings.map(reading => ({ ...reading, value: expr(reading.value) }));
  const goal = recipe.goal && { ...recipe.goal, when: expr(recipe.goal.when) };
  const state = initialState(controls, localState);
  const format = (reading, value) => (Math.abs(value) < .5 * 10 ** -reading.precision ? 0 : value).toFixed(reading.precision);
  const finite = value => Number.isFinite(value) && Math.abs(value) <= 1e7;
  const inspect = () => {
    applyDerived(state.values, derived);
    readPose(rig, state.values);
    const formulae = [...marks.flatMap(mark => [...mark.at, ...mark.rotate, ...mark.size, mark.show, ...(mark.points ?? []).flat()]),
      ...(rig ? [...rig.at, ...rig.frames.flatMap(frame => Object.values(frame).flat())] : []),
      ...readings.map(reading => reading.value), ...(goal ? [goal.when] : [])];
    if (marks.some(mark => mark.shape === "polygon" && mark.points.some(point =>
        evaluateExpression(point[2], state.values) !== evaluateExpression(mark.points[0][2], state.values)))) {
      fail("Draw polygons in a local XY plane, then rotate the mark for a different orientation.");
    }
    if (formulae.some(formula => !finite(evaluateExpression(formula, state.values))) ||
        Object.values(state.values).some(value => !finite(value)) ||
        marks.some(mark => mark.curve && readCurve(mark.curve, state.values).flat().some(value => !finite(value)))) {
      fail("A scene formula produces an invalid or out-of-range value.");
    }
  };
  const initial = { ...state.values };
  const expressionValues = items => items.map(item => evaluateExpression(item, state.values));
  function visibleState() {
    const pose = readPose(rig, state.values);
    const geometry = marks.map(mark => evaluateExpression(mark.show, state.values) ?
      [...expressionValues([...mark.at, ...mark.rotate, ...mark.size, ...(mark.points ?? []).flat()]),
        ...(mark.curve ? readCurve(mark.curve, state.values).flat() : [])] : null);
    const choices = recipe.controls.flatMap(control => control.type === "choice"
      ? control.options.filter(option => option.value === state.values[control.id]).map(option => option.target) : []);
    return JSON.stringify([geometry, pose?.joints, [...state.trails].map(([key, points]) => [key, state.values[key + "X"], state.values[key + "Y"], points]), choices]);
  }
  inspect();
  const originalVisual = visibleState();
  for (const control of recipe.controls) {
    if (control.type === "pad" || control.type === "action") continue;
    const cases = control.type === "choice" ? control.options.map(option => option.value) :
      [control.min, control.min + Math.round((control.max - control.min) / control.step / 2) * control.step, control.max];
    for (const value of cases) {
      state.values[control.id] = value;
      inspect();
    }
    state.values[control.id] = initial[control.id];
  }
  inspect();
  let changed = false;
  const steps = recipe.tests.map((test, index) => {
    const input = controls.find(item => item.id === test.control);
    const reading = readings[test.reading];
    if (!input || !reading) fail("Use an existing test control and reading.");
    const before = format(reading, evaluateExpression(reading.value, state.values));
    const control = "composition-" + input.id;
    let action;
    if (input.type === "range" && ["min", "max"].includes(test.action)) {
      state.values[input.id] = input[test.action];
      action = { action: "key", control, key: test.action === "min" ? "Home" : "End" };
    } else if (input.type === "choice" && test.action === "option" && input.options[test.option]) {
      state.values[input.id] = input.options[test.option].value;
      action = { action: "select", control, value: String(test.option) };
    } else if (input.type === "pad" && Object.hasOwn(arrows, test.action)) {
      const [x, y] = padDirection[test.action];
      movePad(state, input, state.values[input.id + "X"] + x * input.step, state.values[input.id + "Y"] + y * input.step, recipe.extent);
      action = { action: "key", control: "composition-plane", key: arrows[test.action] };
    } else if (input.type === "action" && test.action === "press") {
      if (!applyAction(state.values, input.set)) fail("This action produces an invalid scene value.");
      action = { action: "click", control };
    } else fail("Use an action for the declared control type.");
    inspect();
    changed ||= originalVisual !== visibleState();
    const expected = format(reading, test.expect);
    if (format(reading, evaluateExpression(reading.value, state.values)) !== expected) {
      fail("Test " + (index + 1) + " expects " + expected + " but the formula computes " +
        format(reading, evaluateExpression(reading.value, state.values)) + ".");
    }
    if (index === 0 && before === expected) fail("The first test must change a visible reading.");
    return { ...action, verify: [{ target: "composition-reading-" + test.reading, expected }] };
  });
  if (!changed) fail("A test must noticeably change a visible object, pose, selection or drawn path.");
  return { marks, rig, readings, derived, goal, steps, controls, localState };
}

function mountComposition(scene) {
  window.AnyComposition.mount(scene);
}

export function composedScene(recipe) {
  const { steps, controls, ...compiled } = compileComposition(recipe);
  const { view, extent, grid, backdrop } = recipe;
  const control = item => {
    if (item.type === "pad") return "";
    const id = "composition-" + item.id;
    if (item.type === "action") return '<button type="button" class="scene-action" id="' + id + '">' + html(item.label) + '</button>';
    const input = item.type === "range"
      ? '<input id="' + id + '" type="range" dir="ltr" min="' + item.min + '" max="' + item.max + '" step="' + item.step + '" value="' + item.start + '">'
      : '<select id="' + id + '">' + item.options.map(({ label }, i) => '<option value="' + i + '"' +
        (i === item.start ? " selected" : "") + '>' + html(label) + '</option>').join("") + '</select>';
    return '<label class="composition-control" for="' + id + '"><span>' + html(item.label) +
      (item.type === "range" ? '<b id="' + id + '-value">' + item.start + '</b>' : "") + '</span>' + input + '</label>';
  };
  const pad = controls.find(item => item.type === "pad");
  const camera = view !== "flat" ?
    '<div class="scene-actions composition-views" aria-label="View" role="group">' +
    ["Front", "Side", "Top", view === "3d" ? "Orbit" : "Angled"].map((label, index) => '<button type="button" data-composition-camera="' + index +
      '" aria-pressed="' + (index === 3) + '">' + label + '</button>').join("") + '</div>' : "";
  return {
    figure: '<figcaption>' + html(recipe.prompt) + '</figcaption><div class="composition-stage" data-any-object>' +
      '<svg id="composition-plane" viewBox="0 0 ' + sceneDimensions.width + ' ' + sceneDimensions.height + '" ' +
      (pad || view !== "flat" ? 'tabindex="0" role="group"' : 'role="img"') + ' aria-label="' +
      html(pad ? pad.label + ". Drag or use arrow keys." : recipe.title + (view !== "flat" ? ". Drag or use arrow keys to change the view." : "")) +
      '"><g id="composition-grid"></g><g id="composition-art"></g></svg><div id="composition-canvas" hidden></div></div>' + camera +
      (backdrop ? '<small class="composition-credit">Vincent van Gogh, The Bedroom (1889). Art Institute of Chicago.</small>' : ""),
    controls: '<div class="composition-controls">' + controls.map(control).join("") + '</div>' +
      '<div class="scene-actions scene-actions--end">' + actionButton("composition-reset", "Reset", "reset") +
      (compiled.goal ? actionButton("composition-check", "Check", "check", { primary: true }) : "") + '</div>',
    result: '<dl class="composition-readings">' + compiled.readings.map(({ label, unit }, i) =>
      '<div><dt>' + html(label) + '</dt><dd><strong id="composition-reading-' + i + '"></strong>' +
      (unit ? ' <span>' + html(unit) + '</span>' : "") + '</dd></div>').join("") +
      '</dl><p id="composition-feedback" hidden></p>',
    style: compositionStyle, steps, mount: mountComposition,
    libraries: ["composed", ...(view === "3d" ? ["three"] : []), ...(backdrop ? ["art"] : [])],
    data: { ...compiled, controls, view, extent, grid, backdrop },
  };
}

const compositionStyle = `
.recipe[data-scene-kind=composed-scene] > [data-any-figure] { display:grid; gap:var(--space-2); padding:0; border-radius:0; background:none; overflow:visible }
.recipe[data-scene-kind=composed-scene] figcaption { margin:0; font-size:.875rem; color:var(--body-ink) }
.recipe .composition-stage { position:relative; border-radius:var(--radius-control); overflow:hidden; background:var(--stage);
  isolation:isolate; min-inline-size:0; aspect-ratio:${sceneDimensions.width}/${sceneDimensions.height} }
.recipe :is(#composition-plane,#composition-canvas) { display:block; width:100%; height:100% }
.recipe #composition-plane[tabindex],.recipe #composition-canvas { touch-action:none; cursor:grab }
.recipe #composition-plane[tabindex]:focus-visible,.recipe #composition-canvas:focus-visible { outline-offset:-3px }
.recipe #composition-canvas { position:absolute; inset:0 }
.recipe #composition-canvas canvas { width:100%; height:100%; display:block }
.recipe #composition-plane[data-native] { position:absolute; inset:0; z-index:1; pointer-events:none }
.recipe .composition-stage { --composition-blue:var(--primary); --composition-teal:#397e73; --composition-amber:#ad7139;
  --composition-violet:#78639a; --composition-rose:#ac6175; --composition-slate:var(--muted) }
.recipe .composition-stage [data-color=blue] { color:var(--composition-blue) }
.recipe .composition-stage [data-color=teal] { color:var(--composition-teal) }
.recipe .composition-stage [data-color=amber] { color:var(--composition-amber) }
.recipe .composition-stage [data-color=violet] { color:var(--composition-violet) }
.recipe .composition-stage [data-color=rose] { color:var(--composition-rose) }
.recipe .composition-stage [data-color=slate] { color:var(--composition-slate) }
.recipe [data-pickable] { cursor:pointer }
.recipe [data-selected] :is(.composition-fill,.composition-joint) { fill-opacity:.55; stroke-width:2.8 }
.recipe [data-selected] :is(.composition-line,.composition-ring) { stroke-width:6 }
.recipe .composition-grid-line { fill:none; stroke:var(--soft-line); stroke-width:1 }
.recipe .composition-axis { stroke:var(--line); stroke-width:1.75 }
.recipe .composition-fill { fill:currentColor; fill-opacity:.24; stroke:currentColor; stroke-width:1.6 }
.recipe .composition-facet { fill:currentColor; fill-opacity:.15; stroke:currentColor; stroke-width:.45 }
.recipe :is(.composition-line,.composition-bone,.composition-ring,.composition-trace) { fill:none; stroke:currentColor;
  stroke-linejoin:round; stroke-linecap:round }
.recipe .composition-line { stroke-width:3 }
.recipe .composition-trace,.recipe .composition-ring { stroke-width:5 }
.recipe .composition-bone { stroke-width:6; opacity:.72 }
.recipe .composition-joint { fill:currentColor; stroke:var(--paper); stroke-width:1.4 }
.recipe .composition-label { font:600 19px Any Latin,system-ui,sans-serif; fill:var(--ink); stroke:var(--paper);
  stroke-width:3.2px; paint-order:stroke; stroke-linejoin:round }

.recipe .composition-credit { font-size:.75rem; color:var(--muted) }
.recipe .composition-views { justify-content:center }
.recipe .composition-controls { display:grid; inline-size:100%; grid-template-columns:repeat(auto-fit,minmax(min(100%,11rem),1fr));
  align-items:end; gap:var(--space-3) }
.recipe .composition-controls:empty { display:none }
.recipe .composition-control { display:grid; gap:.25rem; min-inline-size:0; font-size:.84rem }
.recipe .composition-control > span { display:flex; justify-content:space-between; gap:var(--space-2) }
.recipe .composition-control :is(input,select) { inline-size:100%; min-block-size:var(--control-size); margin:0; accent-color:var(--focus) }
.recipe .composition-readings { display:flex; gap:var(--space-2) var(--space-5); flex-wrap:wrap; margin:0 }
.recipe .composition-readings dt { font-size:.79rem; color:var(--muted) }
.recipe .composition-readings dd { margin:0; font-variant-numeric:tabular-nums }
.recipe #composition-feedback { margin:.3rem 0 0; font-size:.85rem }
`;
