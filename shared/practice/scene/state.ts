import { z } from "zod";
import { Euler, Matrix4, Vector3 } from "three";
import { compileSceneExpression, defaultSceneStepMs, predictionStrokeSchema, sceneActionSchema, sceneConnectionKey, sceneEndpointKey, sceneSpecSchema,
  type PredictionPoint, type SceneConnection, type SceneExpression, type SceneNode, type SceneSpecInput, type SceneStateAction, type SceneSurface } from "../../contracts/sceneSpec.ts";
// @ts-expect-error The legacy expression evaluator is implemented in JavaScript.
import { evaluateExpression } from "../composedMath.mjs";

const NUMBER_LIMIT = 1_000_000_000;
const HISTORY_LIMIT = 60;
const CONNECTION_LIMIT = 80;
const STROKE_LIMIT = 12;
const axes = { x: 0, y: 1, z: 2 } as const;
export type Point3 = [number, number, number];
const savedCoordinate = z.number().min(-1_000_000).max(1_000_000);

export type SceneSnapshot = Readonly<{
  values: Readonly<Record<string, number>>;
  selected: string | null;
  connections: readonly Readonly<{ from: Readonly<SceneConnection["from"]>; to: Readonly<SceneConnection["to"]> }>[];
  step: number;
  formulas: Readonly<Record<string, string>>;
  ruler?: readonly Readonly<Point3>[];
  rulerScale?: number;
  prediction?: Readonly<{ strokes: readonly (readonly PredictionPoint[])[]; revealed: boolean }>;
  compare?: number;
  layers?: Readonly<Record<string, boolean>>;
  trials?: readonly number[];
  branchReference?: number;
  moments?: readonly Readonly<{ step: number; offset: number }>[];
  chartRanges?: Readonly<Record<string, readonly [number, number]>>;
}>;

const savedStateSchema = z.object({
  values: z.record(z.string(), z.number().finite()).optional(),
  formulas: z.record(z.string(), z.string()).optional(),
  selected: z.string().nullable().optional(),
  connections: z.array(z.object({ from: z.object({ node: z.string(), anchor: z.string() }),
    to: z.object({ node: z.string(), anchor: z.string() }) })).max(CONNECTION_LIMIT).optional(),
  step: z.number().int().optional(),
  ruler: z.array(z.tuple([savedCoordinate, savedCoordinate, savedCoordinate])).max(2).optional().catch(undefined),
  rulerScale: z.number().min(.000001).max(1_000_000).optional().catch(undefined),
  prediction: z.object({ strokes: z.array(predictionStrokeSchema).max(STROKE_LIMIT), revealed: z.boolean() }).optional().catch(undefined),
  compare: z.number().min(0).max(100).optional().catch(undefined),
  layers: z.record(z.string(), z.boolean()).optional().catch(undefined),
  trials: z.array(z.number().min(-NUMBER_LIMIT).max(NUMBER_LIMIT)).max(20).optional().catch(undefined),
  branchReference: z.number().finite().optional().catch(undefined),
  moments: z.array(z.object({ step: z.number().int().min(0).max(23), offset: z.number().int().min(0).max(30_000) })).max(12).optional().catch(undefined),
  chartRanges: z.record(z.string(), z.tuple([savedCoordinate, savedCoordinate])).optional().catch(undefined),
});

function freezeSnapshot(snapshot: SceneSnapshot): SceneSnapshot {
  Object.freeze(snapshot.values);
  Object.freeze(snapshot.formulas);
  for (const connection of snapshot.connections) {
    Object.freeze(connection.from);
    Object.freeze(connection.to);
    Object.freeze(connection);
  }
  Object.freeze(snapshot.connections);
  if (snapshot.ruler) {
    for (const point of snapshot.ruler) Object.freeze(point);
    Object.freeze(snapshot.ruler);
  }
  if (snapshot.prediction) {
    for (const stroke of snapshot.prediction.strokes) {
      for (const point of stroke) Object.freeze(point);
      Object.freeze(stroke);
    }
    Object.freeze(snapshot.prediction.strokes);
    Object.freeze(snapshot.prediction);
  }
  if (snapshot.layers) Object.freeze(snapshot.layers);
  if (snapshot.trials) Object.freeze(snapshot.trials);
  if (snapshot.moments) {
    snapshot.moments.forEach(Object.freeze);
    Object.freeze(snapshot.moments);
  }
  if (snapshot.chartRanges) {
    for (const range of Object.values(snapshot.chartRanges)) Object.freeze(range);
    Object.freeze(snapshot.chartRanges);
  }
  return Object.freeze(snapshot);
}

function finiteResult(result: number) {
  return Number.isFinite(result) && Math.abs(result) <= NUMBER_LIMIT;
}

export function sampleSceneSurface(node: SceneSurface, evaluateSurface: (nodeId: string, u: number, v: number) => Point3) {
  const [uSegments, vSegments] = node.segments;
  const columns = uSegments + 1;
  const count = columns * (vSegments + 1);
  const positions = new Float32Array(count * 3);
  const valid = new Uint8Array(count);
  const sample = ([min, max]: [number, number], index: number, segments: number) =>
    index === segments ? max : min + (max - min) * index / segments;
  let first = -1;
  for (let row = 0; row <= vSegments; row++) {
    const v = sample(node.vDomain, row, vSegments);
    for (let column = 0; column <= uSegments; column++) {
      const u = sample(node.uDomain, column, uSegments);
      const index = row * columns + column;
      const point = evaluateSurface(node.id, u, v);
      if (!point.every(finiteResult)) continue;
      positions.set(point, index * 3);
      valid[index] = 1;
      if (first < 0) first = index;
    }
  }
  if (first >= 0) {
    const replacement = positions.subarray(first * 3, first * 3 + 3);
    for (let index = 0; index < count; index++) {
      if (!valid[index]) positions.set(replacement, index * 3);
    }
  }
  const indices: number[] = [];
  function triangle(a: number, b: number, c: number) {
    if (valid[a] && valid[b] && valid[c]) indices.push(a, b, c);
  }
  for (let row = 0; row < vSegments; row++) {
    for (let column = 0; column < uSegments; column++) {
      const a = row * columns + column;
      const b = a + columns;
      triangle(a, b, a + 1);
      triangle(a + 1, b, b + 1);
    }
  }
  return { positions, indices: Uint16Array.from(indices) };
}

type CompiledExpression = ReturnType<typeof compileSceneExpression>;

export function createSceneState(input: SceneSpecInput, saved?: unknown) {
  const spec = sceneSpecSchema.parse(input);
  const nodes = new Map(spec.nodes.map(node => [node.id, node]));
  const selectable = new Set(nodes.keys());
  const graphs = new Map(spec.nodes.flatMap(node => node.kind === "graph" ? [[node.id, node] as const] : []));
  const charts = new Map(spec.nodes.flatMap(node => node.kind === "data-chart" && node.brush ? [[node.id, node] as const] : []));
  for (const node of spec.nodes) {
    if ("parts" in node) node.parts?.forEach(part => selectable.add(part.id));
  }
  const parameters = new Map(spec.parameters.map(parameter => [parameter.id, parameter]));
  const signals = spec.connectionSignals;
  const fixedConductors = new Map<string, string>();
  for (const [first, ...others] of spec.conductorGroups) {
    const group = sceneEndpointKey(first);
    for (const endpoint of others) fixedConductors.set(sceneEndpointKey(endpoint), group);
  }
  const names = new Set([...parameters.keys(), ...signals.map(signal => signal.id)]);
  const transforms = new Map<string, { parent?: string; position?: CompiledExpression[]; rotation?: CompiledExpression[] }>();
  function rememberTransform(id: string) {
    if (transforms.has(id)) return;
    const node = nodes.get(id)!;
    const compile = (values: SceneNode["position"]) => values?.map(value => compileSceneExpression(value, names));
    transforms.set(id, { parent: node.parent, position: compile(node.position), rotation: compile(node.rotation) });
    if (node.parent) rememberTransform(node.parent);
  }
  for (const { from, to } of spec.distances) {
    rememberTransform(from.node);
    rememberTransform(to.node);
  }
  for (const { id } of spec.distances) names.add(id);
  const derived = spec.derived.map(({ id, expression }) => {
    const compiled = compileSceneExpression(expression, names);
    names.add(id);
    return { id, compiled };
  });
  const goalCondition = spec.goal?.when === undefined ? undefined : compileSceneExpression(spec.goal.when, names);
  const graphNames = new Set([...names, "x"]);
  const surfaceNames = new Set([...names, "u", "v"]);
  const surfaces = new Map(spec.nodes.flatMap(node => node.kind === "surface" ? [[node.id, {
    uDomain: node.uDomain, vDomain: node.vDomain,
    components: node.sample.map(value => compileSceneExpression(value, surfaceNames)),
  }] as const] : []));
  const compiledValues = new Map<string, CompiledExpression>();
  const compiledGraphs = new Map<string, CompiledExpression>();
  const allowedConnections = spec.allowedConnections && new Set(spec.allowedConnections.map(sceneConnectionKey));
  const subscribers = new Set<(next: SceneSnapshot) => void>();
  const history: SceneSnapshot[] = [];

  function read(compiled: CompiledExpression, values: SceneSnapshot["values"]): number {
    const value = evaluateExpression(compiled, values);
    return finiteResult(value) ? value : NaN;
  }

  function getCompiled(expression: string, graph = false) {
    const cache = graph ? compiledGraphs : compiledValues;
    const previous = cache.get(expression);
    if (previous !== undefined) return previous;
    try {
      const compiled = compileSceneExpression(expression, graph ? graphNames : names);
      if (cache.size < 512) cache.set(expression, compiled);
      return compiled;
    } catch { return undefined; }
  }

  function evaluateIn(expression: SceneExpression, values: SceneSnapshot["values"]) {
    if (typeof expression === "number") return expression;
    const compiled = getCompiled(expression);
    return compiled === undefined ? NaN : read(compiled, values);
  }

  function evaluateGraph(graph: string, x: number) {
    const node = graphs.get(graph);
    if (!finiteResult(x) || !node) return NaN;
    if (node.binding) return evaluateBoundGraph(node.binding, x, snapshot.values);
    const compiled = getCompiled(snapshot.formulas[graph], true);
    return compiled === undefined ? NaN : read(compiled, { ...snapshot.values, x });
  }

  function evaluateBoundGraph(binding: { input: string; value: string }, x: number, values: SceneSnapshot["values"]) {
    const sample = { ...values, [binding.input]: x };
    if (!addDistances(sample)) return NaN;
    if (spec.distances.some(({ id }) => id === binding.value)) return sample[binding.value];
    for (const { id, compiled } of derived) {
      const result = read(compiled, sample);
      if (id === binding.value) return result;
      sample[id] = result;
    }
    return NaN;
  }

  function evaluateSurface(nodeId: string, u: number, v: number): Point3 {
    const surface = surfaces.get(nodeId);
    if (!surface || !finiteResult(u) || !finiteResult(v) || u < surface.uDomain[0] || u > surface.uDomain[1]
        || v < surface.vDomain[0] || v > surface.vDomain[1]) return [NaN, NaN, NaN];
    const values = { ...snapshot.values, u, v };
    const [x, y, z] = surface.components;
    return [read(x, values), read(y, values), read(z, values)];
  }

  function signalValues(connections: SceneSnapshot["connections"]) {
    if (!fixedConductors.size) {
      const active = new Set(connections.map(sceneConnectionKey));
      return signals.map(({ id, edges }) => [id, Number(edges.every(edge => active.has(sceneConnectionKey(edge))))] as const);
    }

    const parents = new Map(fixedConductors);
    function find(key: string) {
      let root = key;
      for (let parent = parents.get(root); parent !== undefined; parent = parents.get(root)) root = parent;
      while (key !== root) {
        const next = parents.get(key)!;
        parents.set(key, root);
        key = next;
      }
      return root;
    }
    function terminalGroup(endpoint: SceneConnection["from"]) { return find(sceneEndpointKey(endpoint)); }
    for (const { from, to } of connections) {
      const source = terminalGroup(from);
      const target = terminalGroup(to);
      if (source !== target) parents.set(source, target);
    }
    return signals.map(({ id, edges }) => [id, Number(edges.every(({ from, to }) => terminalGroup(from) === terminalGroup(to)))] as const);
  }

  function derive(values: SceneSnapshot["values"], connections: SceneSnapshot["connections"]) {
    const next = Object.assign(Object.create(null), values) as Record<string, number>;
    if (signals.length) for (const [id, value] of signalValues(connections)) next[id] = value;
    if (!addDistances(next)) return null;
    for (const { id, compiled } of derived) {
      const result = read(compiled, next);
      if (!Number.isFinite(result)) return null;
      next[id] = result;
    }
    return next;
  }

  function addDistances(values: Record<string, number>) {
    if (!spec.distances.length) return true;
    const matrices = new Map<string, Matrix4>();
    function world(id: string): Matrix4 {
      const previous = matrices.get(id);
      if (previous) return previous;
      const { position, rotation, parent } = transforms.get(id)!;
      const [x, y, z] = position?.map(value => read(value, values)) ?? [0, 0, 0];
      const [rx, ry, rz] = rotation?.map(value => read(value, values)) ?? [0, 0, 0];
      const degrees = Math.PI / 180;
      const matrix = new Matrix4().makeRotationFromEuler(new Euler(rx * degrees, ry * degrees, rz * degrees)).setPosition(x, y, z);
      if (parent) matrix.premultiply(world(parent));
      matrices.set(id, matrix);
      return matrix;
    }
    for (const { id, from, to } of spec.distances) {
      const a = new Vector3(...(from.point ?? [0, 0, 0])).applyMatrix4(world(from.node));
      const b = new Vector3(...(to.point ?? [0, 0, 0])).applyMatrix4(world(to.node));
      const distance = a.distanceTo(b);
      if (!finiteResult(distance)) return false;
      values[id] = distance;
    }
    return true;
  }

  function usableGraph(graphId: string, expression: string, values: SceneSnapshot["values"]) {
    const graph = graphs.get(graphId);
    const compiled = getCompiled(expression, true);
    if (!graph || graph.binding || compiled === undefined) return false;
    const [start, end] = graph.xDomain;
    return Array.from({ length: 33 }, (_, index) => start + (end - start) * index / 32)
      .some(x => Number.isFinite(read(compiled, { ...values, x })));
  }

  function validConnection(connection: SceneConnection) {
    const { from, to } = connection;
    return !(from.node === to.node && from.anchor === to.anchor)
      && nodes.get(from.node)?.anchors?.some(anchor => anchor.id === from.anchor) === true
      && nodes.get(to.node)?.anchors?.some(anchor => anchor.id === to.anchor) === true
      && (!allowedConnections || allowedConnections.has(sceneConnectionKey(connection)));
  }

  function changeValues(state: SceneSnapshot, inputs: SceneSnapshot["values"], connections = state.connections) {
    const values = derive(inputs, connections);
    if (!values || Object.entries(state.formulas).some(([graph, expression]) => !usableGraph(graph, expression, values))) return null;
    return { ...state, values, connections };
  }

  function setValue(state: SceneSnapshot, id: string, value: number, clamp = false): SceneSnapshot | null {
    const parameter = parameters.get(id);
    if (!parameter || !Number.isFinite(value)) return null;
    const { min, max, step } = parameter;
    if (!clamp && (value < min || value > max)) return null;
    let bounded = Math.max(min, Math.min(max, value));
    if (step && bounded !== max) {
      const snapped = min + Math.round((bounded - min) / step) * step;
      bounded = Math.max(min, Math.min(max, Number(snapped.toPrecision(14))));
    }
    if (state.values[id] === bounded) return state;
    return changeValues(state, { ...state.values, [id]: bounded });
  }

  function apply(state: SceneSnapshot, action: SceneStateAction): SceneSnapshot | null {
    switch (action.type) {
      case "set": return setValue(state, action.parameter, action.value);
      case "drag": {
        const drag = nodes.get(action.node)?.drag;
        if (!drag) return null;
        const scale = evaluateIn(drag.scale ?? 1, state.values);
        if (scale === 0) return null;
        const value = action.position[axes[drag.axis]] * scale + evaluateIn(drag.offset ?? 0, state.values);
        return setValue(state, drag.parameter, value, true);
      }
      case "select":
        if (action.node !== null && !selectable.has(action.node)) return null;
        return state.selected === action.node ? state : { ...state, selected: action.node };
      case "connect": case "disconnect": {
        if (!validConnection(action)) return null;
        const key = sceneConnectionKey(action);
        const index = state.connections.findIndex(edge => sceneConnectionKey(edge) === key);
        if (action.type === "disconnect") {
          return index < 0 ? state : changeValues(state, state.values, state.connections.filter((_, position) => position !== index));
        }
        if (index >= 0) return state;
        if (state.connections.length >= CONNECTION_LIMIT) return null;
        return changeValues(state, state.values, [...state.connections, { from: action.from, to: action.to }]);
      }
      case "set-formula":
        if (!usableGraph(action.graph, action.expression, state.values)) return null;
        return state.formulas[action.graph] === action.expression ? state : {
          ...state, formulas: { ...state.formulas, [action.graph]: action.expression },
        };
    }
  }

  const initialValues = derive(Object.fromEntries(spec.parameters.map(parameter => [parameter.id, parameter.initial])), spec.connections);
  if (!initialValues) throw new Error("Derived scene values must be finite in the initial state.");
  const initialFormulas = Object.fromEntries([...graphs].flatMap(([id, graph]) => graph.expression ? [[id, graph.expression]] : []));
  for (const [graph, formula] of Object.entries(initialFormulas)) {
    if (!usableGraph(graph, formula, initialValues)) throw new Error(`Graph ${graph} has no finite initial values in its domain.`);
  }
  const { ruler, prediction, compare, layers, trials, moments, branches } = spec.interactions ?? {};
  const branchParameter = branches && parameters.get(branches.parameter);
  const preserveToolState = Boolean(ruler || prediction || compare || layers || trials || moments || branches || charts.size);
  const layerDefaults = layers && Object.fromEntries(layers.map(({ id, initial }) => [id, initial ?? true]));
  const rulerDistance = (points: SceneSnapshot["ruler"]) => points?.length === 2 ?
    Math.hypot(...points[0].map((value, dimension) => value - points[1][dimension])) : null;
  const initialRanges = Object.fromEntries([...charts].map(([id, chart]) => [id, chart.brush?.initial ?? chart.xDomain]));
  const initial = freezeSnapshot({ values: initialValues, selected: null, formulas: initialFormulas, connections: spec.connections,
    step: -1, ...(ruler && { ruler: [] }), ...(ruler?.calibration !== undefined && { rulerScale: ruler.scale ?? 1 }),
    ...(prediction && { prediction: { strokes: [], revealed: false } }), ...(compare && { compare: compare.initial ?? 50 }),
    ...(layerDefaults && { layers: layerDefaults }), ...(trials && { trials: [] }), ...(moments && { moments: [] }),
    ...(branches && { branchReference: initialValues[branches.parameter] }),
    ...(charts.size && { chartRanges: initialRanges }) });

  const frames: SceneSnapshot[] = [];
  let frame = initial;
  for (const [step, entry] of spec.timeline.entries()) {
    for (const [index, action] of entry.actions.entries()) {
      const next = apply(frame, action);
      if (!next) throw new Error(`Timeline step ${step + 1}, action ${index + 1} cannot run.`);
      frame = next;
    }
    frame = freezeSnapshot({ ...frame, step });
    frames.push(frame);
  }

  function restore(value: unknown): SceneSnapshot {
    const parsed = savedStateSchema.safeParse(value);
    if (!parsed.success) return initial;
    const { step = -1, selected, values, formulas, connections, ruler: savedPoints, rulerScale, prediction: savedPrediction,
      compare: savedCompare, layers: savedLayers, trials: savedTrials, moments: savedMoments, chartRanges, branchReference } = parsed.data;
    const base = step < 0 ? initial : (frames[step] ?? initial);
    const inputValues = Object.fromEntries(spec.parameters.map(parameter => {
      const value = values && Object.hasOwn(values, parameter.id) ? values[parameter.id] : undefined;
      return [parameter.id, value !== undefined && value >= parameter.min && value <= parameter.max ? value : base.values[parameter.id]];
    }));
    const restoredConnections = new Map<string, SceneConnection>();
    for (const item of connections ?? base.connections) {
      if (validConnection(item)) restoredConnections.set(sceneConnectionKey(item), item);
    }
    const activeConnections = [...restoredConnections.values()];
    const restoredValues = derive(inputValues, activeConnections);
    if (!restoredValues) return base;
    const restoredFormulas = Object.fromEntries(Object.keys(initialFormulas).map(graph => {
      const candidate = formulas && Object.hasOwn(formulas, graph) ? formulas[graph] : undefined;
      return [graph, candidate && candidate.length <= 160 && usableGraph(graph, candidate, restoredValues) ? candidate : base.formulas[graph]];
    }));
    if (Object.entries(restoredFormulas).some(([graph, expression]) => !usableGraph(graph, expression, restoredValues))) return base;
    const restoredRanges = Object.fromEntries([...charts].map(([id, chart]) => {
      const saved = chartRanges && Object.hasOwn(chartRanges, id) ? chartRanges[id] : undefined;
      const [min, max] = chart.xDomain;
      return [id, saved && saved[0] >= min && saved[0] <= saved[1] && saved[1] <= max ? saved : initialRanges[id]];
    }));
    return freezeSnapshot({ values: restoredValues, selected: selected === null || (selected && selectable.has(selected)) ? selected : base.selected,
      formulas: restoredFormulas, connections: activeConnections, step: base.step, ...(ruler && { ruler: savedPoints ?? [] }),
      ...(ruler?.calibration !== undefined && { rulerScale: rulerScale ?? ruler.scale ?? 1 }),
      ...(prediction && { prediction: savedPrediction?.strokes.length ? savedPrediction : initial.prediction }),
      ...(compare && { compare: savedCompare ?? initial.compare }),
      ...(layers && { layers: Object.fromEntries(layers.map(({ id, initial }) =>
        [id, savedLayers && Object.hasOwn(savedLayers, id) ? savedLayers[id] : initial ?? true])) }),
      ...(trials && { trials: savedTrials?.slice(0, trials.limit ?? 8) ?? [] }),
      ...(branchParameter && { branchReference: branchReference !== undefined && branchReference >= branchParameter.min &&
        branchReference <= branchParameter.max ? branchReference : initial.branchReference }),
      ...(moments && { moments: savedMoments?.filter(({ step, offset }) => spec.timeline[step] && offset <= (spec.timeline[step].durationMs ?? defaultSceneStepMs)) ?? [] }),
      ...(charts.size && { chartRanges: restoredRanges }) });
  }

  let snapshot = restore(saved);

  function update(next: SceneSnapshot, record = true) {
    if (snapshot === next) return true;
    if (record) {
      history.push(snapshot);
      if (history.length > HISTORY_LIMIT) history.shift();
    }
    snapshot = freezeSnapshot(next);
    for (const listener of subscribers) listener(snapshot);
    return true;
  }

  function seek(step: number) {
    if (step < -1 || step >= frames.length) return false;
    const frame = step === -1 ? initial : frames[step];
    if (!preserveToolState) return update(frame);
    return update({ ...snapshot, values: frame.values, selected: frame.selected, formulas: frame.formulas, connections: frame.connections, step });
  }

  function reset() {
    history.length = 0;
    return update(initial, false);
  }

  function dispatch(input: unknown) {
    const parsed = sceneActionSchema.safeParse(input);
    if (!parsed.success) return false;
    const { data: action } = parsed;
    switch (action.type) {
      case "reset": return reset();
      case "next": return seek(snapshot.step + 1);
      case "back": return seek(snapshot.step - 1);
      case "seek": return seek(action.step);
      case "ruler-point":
        if (!snapshot.ruler) return false;
        return update({ ...snapshot, ruler: snapshot.ruler.length === 1 ? [...snapshot.ruler, action.point] : [action.point] });
      case "calibrate-ruler": {
        const distance = rulerDistance(snapshot.ruler);
        const scale = distance && ruler?.calibration !== undefined ? ruler.calibration / distance : NaN;
        if (!(scale >= .000001 && scale <= 1_000_000)) return false;
        return update({ ...snapshot, rulerScale: scale, ruler: [] });
      }
      case "prediction-draw": {
        const draft = snapshot.prediction;
        if (!draft || draft.revealed || draft.strokes.length >= STROKE_LIMIT ||
            !action.points.some(([x, y]) => x !== action.points[0][0] || y !== action.points[0][1])) return false;
        return update({ ...snapshot, prediction: { ...draft, strokes: [...draft.strokes, action.points] } });
      }
      case "prediction-reveal":
        if (!snapshot.prediction?.strokes.length || snapshot.prediction.revealed) return false;
        return update({ ...snapshot, prediction: { ...snapshot.prediction, revealed: true } });
      case "set-compare":
        if (!compare) return false;
        return snapshot.compare === action.value || update({ ...snapshot, compare: action.value });
      case "set-layer":
        if (!snapshot.layers || !Object.hasOwn(snapshot.layers, action.layer)) return false;
        return snapshot.layers[action.layer] === action.visible || update({ ...snapshot, layers: { ...snapshot.layers, [action.layer]: action.visible } });
      case "run-trial": {
        if (!trials || !snapshot.trials || snapshot.trials.length >= (trials.limit ?? 8)) return false;
        const sampled = trials.sample ? setValue(snapshot, trials.sample, parameters.get(trials.sample)!.min + snapshot.trials.length) : snapshot;
        if (!sampled) return false;
        const value = evaluateIn(trials.value, sampled.values);
        if (!finiteResult(value)) return false;
        return update({ ...sampled, trials: [...snapshot.trials, value] });
      }
      case "pin-branch": {
        if (!branches) return false;
        const branchReference = snapshot.values[branches.parameter];
        return snapshot.branchReference === branchReference || update({ ...snapshot, branchReference });
      }
      case "mark-moment": {
        if (!snapshot.moments || snapshot.moments.length >= 12 || snapshot.step < 0) return false;
        const offset = Math.min(action.offset, spec.timeline[snapshot.step].durationMs ?? defaultSceneStepMs);
        if (snapshot.moments.some(mark => mark.step === snapshot.step && mark.offset === offset)) return true;
        return update({ ...snapshot, moments: [...snapshot.moments, { step: snapshot.step, offset }] });
      }
      case "chart-range": {
        const chart = charts.get(action.chart);
        if (!chart) return false;
        const [min, max] = chart.xDomain;
        const [low, high] = action.from <= action.to ? [action.from, action.to] : [action.to, action.from];
        if (low < min || high > max) return false;
        const current = snapshot.chartRanges![action.chart];
        if (low === current[0] && high === current[1]) return true;
        const chartRanges = { ...snapshot.chartRanges, [action.chart]: [low, high] as const };
        return update({ ...snapshot, chartRanges }, !action.preview);
      }
      case "undo": {
        const previous = history.pop();
        return previous ? update(previous, false) : false;
      }
      default: {
        const next = apply(snapshot, action);
        return next ? update(next) : false;
      }
    }
  }

  return {
    getState: () => snapshot, dispatch, reset, canUndo: () => history.length > 0,
    evaluate: (expression: SceneExpression) => evaluateIn(expression, snapshot.values), evaluateGraph, evaluateSurface,
    rulerValue() {
      const current = rulerDistance(snapshot.ruler);
      return current === null ? null : current * (snapshot.rulerScale ?? ruler?.scale ?? 1);
    },
    branchReadings() {
      if (!branches || snapshot.branchReference === undefined) return [];
      const inputs = snapshot.values;
      const reference = inputs[branches.parameter] === snapshot.branchReference ? inputs :
        derive({ ...inputs, [branches.parameter]: snapshot.branchReference }, snapshot.connections);
      return branches.outcomes.map(({ value }) => {
        const pinned = reference ? evaluateIn(value, reference) : NaN;
        const current = evaluateIn(value, inputs);
        return [finiteResult(pinned) ? pinned : null, finiteResult(current) ? current : null] as const;
      });
    },
    chartStats(chartId: string) {
      const chart = charts.get(chartId);
      if (!chart) return [];
      const [from, to] = snapshot.chartRanges![chartId];
      return chart.series.flatMap(series => {
        if (series.visible !== undefined && !evaluateIn(series.visible, snapshot.values)) return [];
        const values = series.points.filter(([x]) => x >= from && x <= to)
          .map(([, y]) => evaluateIn(y, snapshot.values)).filter(Number.isFinite);
        const { id, label } = series;
        const count = values.length;
        return [{ id, label, count, min: count ? Math.min(...values) : null, max: count ? Math.max(...values) : null,
          mean: count ? values.reduce((total, value) => total + value, 0) / count : null }];
      });
    },
    goalMet: () => Boolean(spec.goal && (goalCondition === undefined || read(goalCondition, snapshot.values)) &&
      (!spec.goal.selected || spec.goal.selected === snapshot.selected)),
    subscribe(listener: (next: SceneSnapshot) => void) {
      subscribers.add(listener);
      return () => { subscribers.delete(listener); };
    },
  };
}
