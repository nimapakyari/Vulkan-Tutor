import { z } from "zod";
// @ts-expect-error The shared legacy expression compiler is implemented in JavaScript.
import { compileExpression } from "../../server/modules/practice/sceneExpressions.mjs";

const label = (max: number) => z.string().trim().min(1).max(max);
const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,47}$/);
const identifier = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,30}$/);
const variable = identifier.refine(name => !["x", "u", "v", "pi", "constructor", "prototype"].includes(name), "Use a non-reserved variable name.");
const number = z.number().min(-1_000_000).max(1_000_000);
const positive = z.number().min(.000001).max(1_000_000);
const surfaceSegments = z.number().int().min(4).max(64);
const surfaceVertexLimit = 12_000;
export const revolutionSegments = 56;
export const tubeSegments = 48;
export const tubeSides = 12;
export const defaultSceneStepMs = 1400;
export const maxHistogramBins = 32;
const expression = label(160);
const scalar = z.union([number, expression]);
const vector = z.tuple([scalar, scalar, scalar]);
const xyz = z.tuple([number, number, number]);
const sketchCoordinate = z.number().min(0).max(1);
const sketchPoint = z.tuple([sketchCoordinate, sketchCoordinate]);
export const predictionStrokeSchema = z.array(sketchPoint).min(2).max(160);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const domain = z.tuple([number, number]).refine(([min, max]) => min < max, "Domain values must be increasing.");

const endpoint = z.strictObject({ node: id, anchor: id });
const connection = z.strictObject({ from: endpoint, to: endpoint });
const probePoint = z.strictObject({ node: id, point: xyz.optional() });

const asset = z.strictObject({ kind: z.enum(["image", "model"]), id, alt: label(180).optional(), credit: label(240).optional() });
const parameter = z.strictObject({ id: variable, label: label(56), initial: number, min: number, max: number,
  step: positive.optional(), unit: label(20).optional() }).refine(({ min, max, initial }) =>
  min < max && min <= initial && initial <= max, { path: ["initial"], message: "Set an initial value inside increasing bounds." });

const node = {
  id, parent: id.optional(), position: vector.optional(), size: vector.optional(), rotation: vector.optional(),
  color: color.optional(), opacity: scalar.optional(), visible: scalar.optional(), label: label(80).optional(), showLabel: z.boolean().optional(),
  description: label(300).optional(), material: z.enum(["matte", "metal", "glass", "emissive"]).optional(),
  selectable: z.boolean().optional(),
  anchors: z.array(z.strictObject({ id, position: vector })).max(40).optional(),
  drag: z.strictObject({ parameter: variable, axis: z.enum(["x", "y", "z"]), scale: scalar.optional(), offset: scalar.optional() }).optional(),
};

const line = { points: z.array(vector).min(2).max(160), closed: z.boolean().optional(), lineWidth: positive.optional() };
const plotAxes = { xDomain: domain, yDomain: domain, xLabel: label(32).optional(), yLabel: label(32).optional() };

const sceneNode = z.discriminatedUnion("kind", [
  z.strictObject({ ...node, kind: z.literal("box"), bevel: z.number().min(.01).max(.24).optional() }),
  z.strictObject({ ...node, kind: z.literal("unfold-box"), parameter: variable,
    faceColors: z.tuple([color, color, color, color, color, color]).optional() }),
  z.strictObject({ ...node, kind: z.enum(["sphere", "cylinder", "cone", "torus", "plane", "group"]) }),
  z.strictObject({ ...node, kind: z.literal("revolve"), profile: z.array(z.tuple([scalar, scalar])).min(2).max(28),
    sweep: scalar.optional() }),
  z.strictObject({ ...node, kind: z.literal("tube"), points: z.array(vector).min(2).max(20), radius: scalar,
    closed: z.boolean().optional() }),
  z.strictObject({ ...node, ...line, kind: z.literal("path") }),
  z.strictObject({ ...node, ...line, kind: z.literal("polygon"), points: line.points.min(3) }),
  z.strictObject({ ...node, kind: z.literal("text"), text: label(160), fontSize: positive.optional() }),
  z.strictObject({ ...node, ...plotAxes, kind: z.literal("graph"), expression: expression.optional(),
    binding: z.strictObject({ value: variable, input: variable }).optional(),
    cursor: z.strictObject({ parameter: variable, draggable: z.boolean().optional() }).optional() }),
  z.strictObject({ ...node, ...plotAxes, kind: z.literal("data-chart"), mark: z.enum(["line", "bar", "point"]),
    categories: z.array(z.strictObject({ at: number, label: label(24) })).min(1).max(10).optional(),
    brush: z.strictObject({ label: label(42).optional(), unit: label(24).optional(), initial: z.tuple([number, number]).optional() }).optional(),
    inspection: z.strictObject({ label: label(32).optional(), unit: label(24).optional(),
      notes: z.array(z.strictObject({ at: number, text: label(165) })).max(10).optional() }).optional(),
    series: z.array(z.strictObject({ id, label: label(42), color: color.optional(), visible: scalar.optional(), mark: z.enum(["line", "point"]).optional(),
      points: z.array(z.tuple([number, scalar])).min(1).max(120) })).max(6).default([]),
    histogram: z.strictObject({ binWidth: z.union([positive, variable]), unit: label(24).optional(), summary: z.literal(true).optional(),
      groups: z.array(z.strictObject({ id, label: label(42), color: color.optional(),
        values: z.array(scalar).min(1).max(80) })).min(1).max(3) }).optional() }),
  z.strictObject({ ...node, kind: z.literal("surface"), uDomain: domain, vDomain: domain,
    segments: z.tuple([surfaceSegments, surfaceSegments]), sample: vector }),
  z.strictObject({ ...node, kind: z.literal("image"), asset: id }),
  z.strictObject({ ...node, kind: z.literal("model"), asset: id,
    parts: z.array(z.strictObject({ id, name: label(96), label: label(80).optional() })).max(40).optional() }),
  z.strictObject({ ...node, kind: z.literal("globe"), grid: z.boolean().optional(),
    parts: z.array(z.strictObject({ id, label: label(60), description: label(230),
      latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) })).max(24).optional() }),
  z.strictObject({ ...node, kind: z.literal("light"), lightType: z.enum(["point", "directional"]).optional(),
    intensity: scalar.optional(), castShadow: z.boolean().optional() }),
]);

const stateAction = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("set"), parameter: variable, value: number }),
  z.strictObject({ type: z.literal("drag"), node: id, position: xyz }),
  z.strictObject({ type: z.literal("select"), node: id.nullable() }),
  connection.extend({ type: z.enum(["connect", "disconnect"]) }),
  z.strictObject({ type: z.literal("set-formula"), graph: id, expression }),
]);

export const sceneActionSchema = z.union([
  stateAction,
  z.strictObject({ type: z.literal("ruler-point"), point: xyz }),
  z.strictObject({ type: z.literal("calibrate-ruler") }),
  z.strictObject({ type: z.literal("prediction-draw"), points: predictionStrokeSchema }),
  z.strictObject({ type: z.literal("prediction-reveal") }),
  z.strictObject({ type: z.literal("set-compare"), value: z.number().min(0).max(100) }),
  z.strictObject({ type: z.literal("set-layer"), layer: id, visible: z.boolean() }),
  z.strictObject({ type: z.literal("run-trial") }),
  z.strictObject({ type: z.literal("pin-branch") }),
  z.strictObject({ type: z.literal("mark-moment"), offset: z.number().int().min(0).max(30_000) }),
  z.strictObject({ type: z.literal("chart-range"), chart: id, from: number, to: number, preview: z.boolean().optional() }),
  z.strictObject({ type: z.literal("seek"), step: z.number().int().min(-1).max(23) }),
  z.strictObject({ type: z.enum(["next", "back", "reset", "undo"]) }),
]);

export type SceneExpression = z.infer<typeof scalar>;
export type SceneVector = z.infer<typeof vector>;
export type SceneAction = z.infer<typeof sceneActionSchema>;
export type SceneStateAction = z.infer<typeof stateAction>;
export type SceneNode = z.infer<typeof sceneNode>;
export type SceneSurface = Extract<SceneNode, { kind: "surface" }>;
export type PredictionPoint = z.infer<typeof sketchPoint>;
export type ScenePlot = Extract<SceneNode, { kind: "graph" | "data-chart" }>;
export type SceneEndpoint = z.infer<typeof endpoint>;
export type SceneConnection = z.infer<typeof connection>;

export function isScenePlot(node: SceneNode): node is ScenePlot {
  return node.kind === "graph" || node.kind === "data-chart";
}

export function sceneDragParameter(node: SceneNode) {
  return node.kind === "graph" && node.cursor?.draggable ? node.cursor.parameter : node.drag?.parameter;
}

type CompiledExpression = number | [string, ...CompiledExpression[]] | ["read", string];
export function compileSceneExpression(source: SceneExpression, names: ReadonlySet<string>): CompiledExpression {
  return compileExpression(typeof source === "string" ? source.replaceAll("^", "**") : source, names);
}

export const sceneEndpointKey = ({ node, anchor }: SceneEndpoint) => `${node}:${anchor}`;

export function sceneConnectionKey({ from, to }: SceneConnection) {
  return [sceneEndpointKey(from), sceneEndpointKey(to)].sort().join("/");
}

export const sceneSpecSchema = z.strictObject({
  v: z.literal(1), title: label(100), description: label(400).optional(),
  presentation: z.strictObject({
    mode: z.enum(["2d", "3d"]), theme: z.enum(["technical", "glass"]).optional(),
    viewBox: z.tuple([number, number, positive, positive]).optional(),
    camera: z.strictObject({ position: xyz, target: xyz, fov: z.number().min(25).max(62).optional(),
      fit: z.boolean().optional() }).optional(),
    frameBounds: z.strictObject({ min: xyz, max: xyz }).refine(({ min, max }) => min.every((value, i) => value <= max[i]),
      "Give the lower and upper world coordinates in order.").optional(),
    view: z.enum(["three-quarter", "front", "side", "top"]).optional(),
    lighting: z.enum(["studio", "scene"]).optional(),
    cameraInteraction: z.enum(["fixed", "orbit"]).optional(),
    cameraControls: z.literal("buttons").optional(),
    groundGrid: z.boolean().optional(),
    connectionStyle: z.literal("wire").optional(),
    fallback: z.enum(["projection", "none"]).optional(),
  }),
  assets: z.array(asset).max(12).default([]), nodes: z.array(sceneNode).min(1).max(120),
  interactions: z.strictObject({ connect: z.boolean().optional(),
    ruler: z.strictObject({ unit: label(20).optional(), scale: positive.optional(),
      decimals: z.number().int().min(0).max(4).optional(), calibration: positive.optional() }).optional(),
    prediction: z.strictObject({ prompt: label(140), reference: predictionStrokeSchema, result: label(160) }).optional(),
    compare: z.strictObject({ before: z.strictObject({ label: label(42), nodes: z.array(id).min(1).max(24) }),
      after: z.strictObject({ label: label(42), nodes: z.array(id).min(1).max(24) }), initial: z.number().min(0).max(100).optional() }).optional(),
    layers: z.array(z.strictObject({ id, label: label(42), nodes: z.array(id).min(1).max(32), initial: z.boolean().optional() })).min(1).max(8).optional(),
    magnifier: z.strictObject({ zoom: z.number().min(1.5).max(5).optional() }).optional(),
    trials: z.strictObject({ label: label(45), value: scalar, unit: label(20).optional(),
      sample: variable.optional(), limit: z.number().int().min(3).max(20).optional() }).optional(),
    moments: z.strictObject({ label: label(45).optional() }).optional(),
    allocation: z.strictObject({ parameter: variable, total: positive, labels: z.tuple([label(32), label(32)]), unit: label(20).optional() }).optional(),
    branches: z.strictObject({ parameter: variable, labels: z.tuple([label(32), label(32)]),
      outcomes: z.array(z.strictObject({ label: label(40), value: scalar, unit: label(20).optional() })).min(1).max(3) }).optional(),
    crossSection: z.strictObject({ parameter: variable, axis: z.enum(["x", "y", "z"]), targets: z.array(id).min(1).max(20),
      keep: z.enum(["lower", "upper"]).optional(), color: color.optional() }).optional(),
  }).optional(),
  parameters: z.array(parameter).max(24).default([]),
  derived: z.array(z.strictObject({ id: variable, expression })).max(24).default([]),
  measurements: z.array(z.strictObject({ id, label: label(45), value: scalar, unit: label(20).optional(),
    decimals: z.number().int().min(0).max(4).optional() })).max(6).default([]),
  controls: z.array(z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.enum(["range", "number"]), parameter: variable }),
    z.strictObject({ kind: z.literal("formula"), graph: id, label: label(56).optional() }),
  ])).max(24).default([]),
  connections: z.array(connection).max(80).default([]),
  allowedConnections: z.array(connection).max(80).optional(),
  conductorGroups: z.array(z.array(endpoint).min(2).max(64)).max(100).default([]),
  connectionSignals: z.array(z.strictObject({ id: variable, edges: z.array(connection).min(1).max(24) })).max(16).default([]),
  distances: z.array(z.strictObject({ id: variable, from: probePoint, to: probePoint })).max(8).default([]),
  goal: z.strictObject({ prompt: label(200), success: label(180), hint: label(180), when: scalar.optional(), selected: id.optional(),
    solution: z.array(stateAction).min(1).max(16).optional() }).refine(
      goal => goal.when !== undefined || goal.selected !== undefined, "Define a state condition or the part to identify.").optional(),
  timeline: z.array(z.strictObject({ title: label(100), description: label(400).optional(),
    durationMs: z.number().int().min(100).max(30_000).optional(),
    actions: z.array(stateAction).max(24).default([]),
  })).max(24).default([]),
}).superRefine((spec, ctx) => {
  const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });

  function unique(items: readonly { id: string }[], path: (string | number)[], present = new Set<string>()) {
    items.forEach((item, index) => {
      if (present.has(item.id)) issue([...path, index, "id"], `Duplicate ID ${item.id}.`);
      present.add(item.id);
    });
    return present;
  }

  const ids = unique(spec.nodes, ["nodes"]);
  const assets = new Map(spec.assets.map(item => [item.id, item]));
  unique(spec.assets, ["assets"]);
  const inputNames = unique(spec.parameters, ["parameters"]);
  const allNames = new Set(inputNames);
  unique(spec.connectionSignals, ["connectionSignals"], allNames);
  const transformNames = new Set(allNames);
  unique(spec.distances, ["distances"], allNames);
  const nodes = new Map(spec.nodes.map(item => [item.id, item]));
  const graphNames = new Set(spec.nodes.filter(item => item.kind === "graph" && item.expression).map(item => item.id));

  const { prediction, compare, layers, magnifier, crossSection, ruler, trials, moments, allocation, branches } = spec.interactions ?? {};
  for (const [name, feature] of Object.entries({ prediction, compare, layers, magnifier })) {
    if (feature && spec.presentation.mode !== "2d") issue(["interactions", name], "Use a 2D scene for this interaction.");
  }
  if (prediction && !prediction.reference.some(([x, y]) => x !== prediction.reference[0][0] || y !== prediction.reference[0][1])) {
    issue(["interactions", "prediction", "reference"], "Use distinct points to draw a reference path.");
  }
  if (ruler?.calibration !== undefined && !ruler.unit) issue(["interactions", "ruler", "unit"], "Declare the unit for the reference length.");
  if (compare) {
    const sideByNode = new Map<string, string>();
    for (const key of ["before", "after"] as const) {
      for (const target of compare[key].nodes) {
        if (!ids.has(target) || sideByNode.has(target)) issue(["interactions", "compare", key, "nodes"], "Use distinct existing node IDs for the two sides.");
        sideByNode.set(target, key);
      }
    }
    if (compare.before.label === compare.after.label) issue(["interactions", "compare"], "Give the two views distinct labels.");
    for (const [target, key] of sideByNode) {
      const visited = new Set([target]);
      for (let parent = nodes.get(target)?.parent; parent && !visited.has(parent); parent = nodes.get(parent)?.parent) {
        if (sideByNode.has(parent) && sideByNode.get(parent) !== key) issue(["interactions", "compare", key, "nodes"], "Keep a node and its comparison ancestors on the same side.");
        visited.add(parent);
      }
    }
  }
  if (layers) {
    unique(layers, ["interactions", "layers"]);
    layers.forEach((layer, index) => {
      if (layer.nodes.some(target => !ids.has(target)) || new Set(layer.nodes).size !== layer.nodes.length) {
        issue(["interactions", "layers", index, "nodes"], "Use distinct node IDs from this scene.");
      }
    });
  }
  const rangeControls = new Set(spec.controls.flatMap(control => control.kind === "range" ? [control.parameter] : []));
  if (branches) {
    if (!rangeControls.has(branches.parameter)) issue(["interactions", "branches", "parameter"], "Provide a range for the decision that differs between paths.");
    if (branches.labels[0] === branches.labels[1]) issue(["interactions", "branches", "labels"], "Give the reference and the alternative distinct names.");
  }
  if (moments && !spec.timeline.length) issue(["interactions", "moments"], "Use a timeline with a meaningful event to mark.");
  if (trials?.sample) {
    const sample = spec.parameters.find(parameter => parameter.id === trials.sample);
    if (!sample || !Number.isInteger(sample.min) || sample.step !== 1 || sample.max < sample.min + (trials.limit ?? 8) - 1) {
      issue(["interactions", "trials", "sample"], "Use an integer sample input with step 1 and enough values for every trial.");
    }
  }
  if (allocation) {
    const input = spec.parameters.find(parameter => parameter.id === allocation.parameter);
    if (!input || input.min < 0 || input.max > allocation.total || !rangeControls.has(allocation.parameter)) {
      issue(["interactions", "allocation", "parameter"], "Use one named range inside the fixed total.");
    }
    if (allocation.labels[0] === allocation.labels[1]) issue(["interactions", "allocation", "labels"], "Label the two shares distinctly.");
  }
  if (crossSection) {
    if (spec.presentation.mode !== "3d") issue(["interactions", "crossSection"], "A spatial cross-section needs native 3D.");
    if (!rangeControls.has(crossSection.parameter)) issue(["interactions", "crossSection", "parameter"], "Provide a range control for the cutting plane.");
    if (new Set(crossSection.targets).size !== crossSection.targets.length || crossSection.targets.some(target =>
      !["box", "sphere", "cylinder", "cone", "torus", "revolve", "tube", "surface", "model"].includes(nodes.get(target)?.kind ?? ""))) {
      issue(["interactions", "crossSection", "targets"], "Use distinct IDs of solid 3D objects to cut.");
    }
  }
  spec.nodes.forEach((item, index) => {
    if (item.kind !== "unfold-box") return;
    const input = spec.parameters.find(parameter => parameter.id === item.parameter);
    if (spec.presentation.mode !== "3d" || !input || input.min !== 0 || input.max !== 1 || !rangeControls.has(item.parameter)) {
      issue(["nodes", index, "parameter"], "Unfold a box in native 3D using a range control from 0 to 1.");
    }
  });

  function validateExpression(source: SceneExpression, path: (string | number)[], names = allNames) {
    try { compileSceneExpression(source, names); }
    catch (error) { issue(path, error instanceof Error ? error.message : "Invalid numeric expression."); }
  }

  spec.distances.forEach(({ from, to }, index) => {
    for (const [side, endpoint] of [["from", from], ["to", to]] as const) {
      const path = ["distances", index, side];
      if (!nodes.has(endpoint.node)) { issue([...path, "node"], "Use a node in the scene."); continue; }
      const visited = new Set<string>();
      for (let node = nodes.get(endpoint.node); node && !visited.has(node.id); node = nodes.get(node.parent ?? "")) {
        visited.add(node.id);
        for (const vector of [node.position, node.rotation]) {
          vector?.forEach(value => validateExpression(value, [...path, "node"], transformNames));
        }
      }
    }
  });

  spec.derived.forEach((item, index) => {
    validateExpression(item.expression, ["derived", index, "expression"]);
    if (allNames.has(item.id)) issue(["derived", index, "id"], `Duplicate ID ${item.id}.`);
    allNames.add(item.id);
  });
  if (trials) validateExpression(trials.value, ["interactions", "trials", "value"]);
  branches?.outcomes.forEach(({ value }, index) => validateExpression(value, ["interactions", "branches", "outcomes", index, "value"]));
  if (spec.goal?.when !== undefined) validateExpression(spec.goal.when, ["goal", "when"]);
  if (spec.goal?.selected && !spec.nodes.some(node =>
    (node.id === spec.goal?.selected && node.selectable) || ("parts" in node && node.parts?.some(part => part.id === spec.goal?.selected)))) {
    issue(["goal", "selected"], "Use a selectable object or named part.");
  }
  const graphVariables = new Set([...allNames, "x"]);
  unique(spec.measurements, ["measurements"]);
  spec.measurements.forEach((item, index) => validateExpression(item.value, ["measurements", index, "value"]));
  const surfaceVariables = new Set([...allNames, "u", "v"]);
  let surfaceVertices = 0, solidVertices = 0;
  let shadowLights = 0;

  function validateVector(value: SceneVector | undefined, path: (string | number)[]) {
    value?.forEach((item, index) => validateExpression(item, [...path, index]));
  }

  spec.nodes.forEach((item, index) => {
    const path = ["nodes", index];
    const ancestors = new Set([item.id]);
    for (let parent = item.parent; parent; parent = nodes.get(parent)?.parent) {
      if (!nodes.has(parent) || ancestors.has(parent)) {
        issue([...path, "parent"], "Use an existing parent outside this node's subtree.");
        break;
      }
      ancestors.add(parent);
    }
    if (item.drag && !inputNames.has(item.drag.parameter)) issue([...path, "drag", "parameter"], "Use a declared input parameter.");
    if (item.drag?.scale === 0) issue([...path, "drag", "scale"], "Use a nonzero scale.");
    if (item.drag?.scale !== undefined) validateExpression(item.drag.scale, [...path, "drag", "scale"]);
    if (item.drag?.offset !== undefined) validateExpression(item.drag.offset, [...path, "drag", "offset"]);
    if ((item.kind === "image" || item.kind === "model") && assets.get(item.asset)?.kind !== item.kind) {
      issue([...path, "asset"], "Use a declared asset of the matching kind.");
    }
    if ("parts" in item) unique(item.parts ?? [], [...path, "parts"], ids);
    if (["globe", "revolve", "tube"].includes(item.kind) && spec.presentation.mode !== "3d") {
      issue(path, `Render ${item.kind} in a native 3D view.`);
    }
    validateVector(item.position, [...path, "position"]);
    validateVector(item.size, [...path, "size"]);
    validateVector(item.rotation, [...path, "rotation"]);
    if (item.opacity !== undefined) validateExpression(item.opacity, [...path, "opacity"]);
    if (item.visible !== undefined) validateExpression(item.visible, [...path, "visible"]);
    if (item.kind === "light") {
      if (item.intensity !== undefined) validateExpression(item.intensity, [...path, "intensity"]);
      if (item.castShadow && ++shadowLights > 1) issue([...path, "castShadow"], "Use one shadow-casting light per scene.");
    }
    if (item.kind === "path" || item.kind === "polygon") item.points.forEach((point, pointIndex) => validateVector(point, [...path, "points", pointIndex]));
    if (item.kind === "revolve") {
      solidVertices += item.profile.length * (revolutionSegments + 1);
      item.profile.forEach(([radius, elevation], i) => {
        if (typeof radius === "number" && radius < 0) issue([...path, "profile", i, 0], "Use a nonnegative radius.");
        validateExpression(radius, [...path, "profile", i, 0]);
        validateExpression(elevation, [...path, "profile", i, 1]);
      });
      if (item.sweep !== undefined) {
        if (typeof item.sweep === "number" && (item.sweep <= 0 || item.sweep > 360)) issue([...path, "sweep"], "Use an angle above zero and at most 360 degrees.");
        validateExpression(item.sweep, [...path, "sweep"]);
      }
    }
    if (item.kind === "tube") {
      solidVertices += (tubeSegments + 1) * (tubeSides + 1);
      item.points.forEach((point, i) => validateVector(point, [...path, "points", i]));
      if (typeof item.radius === "number" && item.radius <= 0) issue([...path, "radius"], "Use a positive tube radius.");
      validateExpression(item.radius, [...path, "radius"]);
    }
    if (solidVertices > 20_000 && (item.kind === "revolve" || item.kind === "tube")) issue(path, "Limit profiles and tubes to 20,000 generated vertices.");
    if (item.kind === "graph") {
      if (Boolean(item.expression) === Boolean(item.binding)) issue(path, "Define a graph with one formula or one derived-value binding.");
      if (item.expression) validateExpression(item.expression, [...path, "expression"], graphVariables);
      if (item.binding) {
        const { input, value } = item.binding;
        if (!inputNames.has(input) || ![...spec.derived, ...spec.distances].some(item => item.id === value)) {
          issue([...path, "binding"], "Bind the plot to a named measurement calculation and one input parameter.");
        }
        if (item.cursor && item.cursor.parameter !== input) issue([...path, "cursor"], "Use the varied input as the graph's cursor.");
      }
      if (item.cursor) {
        const parameter = spec.parameters.find(({ id }) => id === item.cursor?.parameter);
        if (!parameter || parameter.min < item.xDomain[0] || parameter.max > item.xDomain[1]) {
          issue([...path, "cursor", "parameter"], "Use a declared parameter whose range fits on the graph's x-axis.");
        }
      }
    }
    if (item.kind === "data-chart") {
      if (item.mark === "bar" && (item.yDomain[0] > 0 || item.yDomain[1] < 0)) issue([...path, "yDomain"], "Include zero on the y-axis for bars.");
      if (item.histogram) {
        const histogramPath = [...path, "histogram"];
        const { binWidth, groups } = item.histogram;
        const [low, high] = item.xDomain;
        const span = high - low;
        const width = typeof binWidth === "string" ? spec.parameters.find(parameter => parameter.id === binWidth) :
          { min: binWidth, max: binWidth };
        if (item.mark !== "bar" || item.series.length || item.categories || item.brush || item.inspection) {
          issue(histogramPath, "Use a bar chart with histogram data and its built-in bin inspector.");
        }
        if (item.yDomain[0] !== 0 || item.yDomain[1] < 1) issue([...path, "yDomain"], "Use a count axis starting at zero.");
        if (!width || width.min < span / maxHistogramBins || width.max > span) {
          issue([...histogramPath, "binWidth"], `Use widths within the domain that create at most ${maxHistogramBins} bins.`);
        } else if (typeof binWidth === "string" && !rangeControls.has(binWidth)) {
          issue([...histogramPath, "binWidth"], "Give the learner a range control for bin width.");
        }
        unique(groups, [...histogramPath, "groups"]);
        groups.forEach((group, groupIndex) => group.values.forEach((value, valueIndex) => {
          const valuePath = [...histogramPath, "groups", groupIndex, "values", valueIndex];
          validateExpression(value, valuePath);
          const input = typeof value === "number" ? { min: value, max: value } :
            spec.parameters.find(parameter => parameter.id === value);
          if (input && (input.min < low || input.max > high)) issue(valuePath, "Include the full range of this reading on the x-axis.");
        }));
      } else if (!item.series.length) {
        issue([...path, "series"], "Provide at least one series for this chart.");
      }
      const interval = item.brush?.initial;
      if (interval && (interval[0] < item.xDomain[0] || interval[1] > item.xDomain[1] || interval[0] > interval[1])) {
        issue([...path, "brush", "initial"], "Use an ordered interval inside the x-axis.");
      }
      const positions = new Set<number>();
      item.categories?.forEach(({ at }, i) => {
        if (positions.has(at) || at < item.xDomain[0] || at > item.xDomain[1]) issue([...path, "categories", i], "Use one distinct category position within the x-axis.");
        positions.add(at);
      });
      unique(item.series, [...path, "series"]);
      item.series.forEach((series, i) => {
        const seriesPath = [...path, "series", i];
        if (series.mark && item.mark === "bar") issue([...seriesPath, "mark"], "Mix points and lines on a line or point chart.");
        if (series.visible !== undefined) validateExpression(series.visible, [...seriesPath, "visible"]);
        series.points.forEach(([x, y], j) => {
          if (x < item.xDomain[0] || x > item.xDomain[1] || (positions.size > 0 && !positions.has(x))) {
            issue([...seriesPath, "points", j, 0], "Use a value in the x-axis or an existing category.");
          }
          validateExpression(y, [...seriesPath, "points", j, 1]);
        });
      });
    }
    if (item.kind === "surface") {
      surfaceVertices += (item.segments[0] + 1) * (item.segments[1] + 1);
      if (surfaceVertices > surfaceVertexLimit) issue([...path, "segments"], `Limit all surfaces to ${surfaceVertexLimit} sampled vertices.`);
      item.sample.forEach((value, dimension) => validateExpression(value, [...path, "sample", dimension], surfaceVariables));
    }
    unique(item.anchors ?? [], [...path, "anchors"]);
    item.anchors?.forEach((anchor, anchorIndex) => validateVector(anchor.position, [...path, "anchors", anchorIndex, "position"]));
  });

  spec.controls.forEach((control, index) => {
    if (control.kind === "formula") {
      if (!graphNames.has(control.graph)) issue(["controls", index, "graph"], "Use a declared graph.");
    } else if (!inputNames.has(control.parameter)) issue(["controls", index, "parameter"], "Use a declared input parameter.");
  });

  function validateEndpoint({ node, anchor }: SceneEndpoint, path: (string | number)[]) {
    if (!nodes.get(node)?.anchors?.some(entry => entry.id === anchor)) issue(path, "Use an existing node and anchor.");
  }

  function validateConnection(item: SceneConnection, path: (string | number)[]) {
    for (const side of ["from", "to"] as const) validateEndpoint(item[side], [...path, side]);
    if (item.from.node === item.to.node && item.from.anchor === item.to.anchor) issue(path, "Use two distinct endpoints.");
  }

  const allowed = spec.allowedConnections && new Set<string>();
  spec.allowedConnections?.forEach((item, index) => {
    validateConnection(item, ["allowedConnections", index]);
    const key = sceneConnectionKey(item);
    if (allowed?.has(key)) issue(["allowedConnections", index], "The connection is already declared.");
    allowed?.add(key);
  });
  const initialConnections = new Set<string>();
  spec.connections.forEach((item, index) => {
    validateConnection(item, ["connections", index]);
    const key = sceneConnectionKey(item);
    if (initialConnections.has(key)) issue(["connections", index], "The connection is already declared.");
    if (allowed && !allowed.has(key)) issue(["connections", index], "The connection is outside the allowed set.");
    initialConnections.add(key);
  });
  const groupedEndpoints = new Set<string>();
  spec.conductorGroups.forEach((group, index) => group.forEach((item, endpointIndex) => {
    const path = ["conductorGroups", index, endpointIndex];
    validateEndpoint(item, path);
    const key = sceneEndpointKey(item);
    if (groupedEndpoints.has(key)) issue(path, "Use each terminal in one conductor group only.");
    groupedEndpoints.add(key);
  }));
  if (groupedEndpoints.size > 800) issue(["conductorGroups"], "Use at most 800 terminals across conductor groups.");
  spec.connectionSignals.forEach((signal, index) => {
    signal.edges.forEach((edge, edgeIndex) => {
      const path = ["connectionSignals", index, "edges", edgeIndex];
      validateConnection(edge, path);
      const hasCatalogConductors = spec.nodes.some(node => node.kind === "model" && node.asset === "breadboard-18");
      if (!spec.conductorGroups.length && !hasCatalogConductors && allowed && !allowed.has(sceneConnectionKey(edge))) {
        issue(path, "The connection is outside the allowed set.");
      }
    });
  });

  spec.timeline.forEach((step, index) => step.actions.forEach((action, actionIndex) => {
    const path = ["timeline", index, "actions", actionIndex];
    switch (action.type) {
      case "connect": case "disconnect":
        validateConnection(action, path);
        if (allowed && !allowed.has(sceneConnectionKey(action))) issue(path, "The connection is outside the allowed set.");
        break;
      case "select":
        if (action.node !== null && !ids.has(action.node)) issue([...path, "node"], "Use a declared node or part.");
        break;
      case "set": {
        const parameter = spec.parameters.find(item => item.id === action.parameter);
        if (!parameter) issue([...path, "parameter"], "Use a declared input parameter.");
        else if (action.value < parameter.min || action.value > parameter.max) issue([...path, "value"], "Keep the value inside the parameter's bounds.");
        break;
      }
      case "drag":
        if (!nodes.get(action.node)?.drag) issue([...path, "node"], "Use a node linked to an input parameter.");
        break;
      case "set-formula":
        if (!graphNames.has(action.graph)) issue([...path, "graph"], "Use a declared graph.");
        validateExpression(action.expression, [...path, "expression"], graphVariables);
        break;
    }
  }));
  if (spec.presentation.camera && spec.presentation.camera.position.every((value, index) => value === spec.presentation.camera?.target[index])) {
    issue(["presentation", "camera", "position"], "Position the camera away from its target.");
  }
  if (spec.presentation.cameraInteraction === "fixed" && spec.presentation.cameraControls) {
    issue(["presentation", "cameraControls"], "A fixed camera does not use view controls.");
  }
});

export type SceneSpec = z.infer<typeof sceneSpecSchema>;
export type SceneSpecInput = z.input<typeof sceneSpecSchema>;
