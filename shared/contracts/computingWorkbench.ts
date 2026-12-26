import { z } from "zod";
import { teachingLanguageSchema } from "../course/teachingLanguage.ts";
import {
  retrievalExperimentSchema, evaluationExperimentSchema, groundingExperimentSchema, trainingExperimentSchema, protocolExperimentSchema,
  retrievalExperiment, evaluationExperiment, groundingExperiment, trainingExperiment, protocolExperiment, type ExperimentView,
} from "./computingExperiments.ts";

const text = (max: number) => z.string().trim().min(1).max(max);
const integer = (min: number, max: number) => z.number().int().min(min).max(max);
const index = integer(0, 7);
const value = z.number().min(-10_000).max(10_000);
const node = z.tuple([text(23), integer(13, 87), integer(14, 86)]);
const nodes = z.array(node).min(3).max(8);
const graph = z.strictObject({
  type: z.literal("shortest-path"),
  nodes,
  edges: z.array(z.tuple([index, index, integer(1, 50)])).min(3).max(14),
  start: index,
  end: index,
  metric: z.enum(["weight", "hops"]),
});
const tree = z.strictObject({
  type: z.literal("decision-path"),
  nodes,
  features: z.array(z.tuple([text(22), value])).min(1).max(3),
  splits: z.array(z.tuple([index, integer(0, 2), value, index, index])).min(1).max(4),
  start: index,
});
const trace = z.strictObject({
  type: z.literal("state-trace"),
  fields: z.array(text(21)).min(1).max(5),
  frames: z.array(z.strictObject({
    label: text(32), note: text(110), values: z.array(text(26)).min(1).max(5),
    lines: z.array(z.string().max(92).regex(/^[^\r\n]*\S[^\r\n]*$/)).min(1).max(8).optional(),
    focusLine: index.optional(),
  }).refine(frame => frame.focusLine === undefined || frame.focusLine < (frame.lines?.length ?? 0),
    "Highlight a line present in this frame.")).min(2).max(8),
});
const transitions = z.strictObject({
  type: z.literal("transition-trace"),
  states: z.array(text(26)).min(2).max(8),
  events: z.array(text(26)).min(2).max(8),
  initial: index,
  inputs: z.array(index).min(1).max(7),
  rules: z.array(z.strictObject({ from: index, event: index, to: index, note: text(110) })).min(2).max(32),
});
const queue = z.strictObject({
  type: z.literal("queue-trace"), arrivals: z.array(integer(0, 30)).min(3).max(8), capacity: integer(1, 20),
});
const optimizer = z.strictObject({
  type: z.literal("descent-trace"), start: integer(-10, 10).refine(n => n !== 0),
  rate: z.number().min(0.05).max(1.25), steps: integer(3, 8),
});
const binary = z.strictObject({
  type: z.literal("binary-grid"), width: integer(3, 8), left: integer(0, 255), right: integer(0, 255),
  operation: z.enum(["add", "and", "or", "xor"]),
});
const vector = z.array(integer(-9, 9)).min(2).max(5);
const product = z.strictObject({
  type: z.literal("matrix-grid"), left: z.array(vector).min(2).max(4), right: z.array(vector).min(2).max(4),
  row: integer(0, 3), column: integer(0, 4),
});
const tokenBytes = z.string().regex(/^(?:[0-9A-F]{2}){1,8}$/u);
const tokenizer = z.strictObject({
  type: z.literal("token-trace"), source: z.string().min(1).max(18),
  merges: z.array(z.tuple([tokenBytes, tokenBytes])).max(4).default([]),
});
const attention = z.strictObject({
  type: z.literal("attention-trace"), query: integer(0, 3),
  tokens: z.array(z.strictObject({ label: text(14), q: vector, k: vector, v: vector })).min(2).max(4),
});
const interval = z.tuple([value, value]).refine(([low, high]) => low <= high, "Put the lower target first.");
const parameters = z.array(value).min(2).max(6).refine(values => values.every((number, i) => !i || number > values[i - 1]),
  "List distinct parameter values in increasing order.");
const neuron = z.strictObject({
  type: z.literal("neuron-parameter"), inputs: z.array(value).min(2).max(4), weights: z.array(value).min(2).max(4),
  biases: parameters, activation: z.enum(["relu", "sigmoid", "tanh"]), target: interval,
});
const activation = z.enum(["relu", "sigmoid", "tanh"]);
const network = z.strictObject({
  type: z.literal("network-parameter"), inputs: z.array(value).min(2).max(3),
  layers: z.array(z.strictObject({ activation, neurons: z.array(z.strictObject({ weights: z.array(value).min(1).max(3), bias: value })).min(1).max(3) })).length(2),
  change: z.tuple([integer(0, 1), integer(0, 2)]), output: integer(0, 2), biases: parameters, target: interval,
});
const trainingExample = z.tuple([z.number().min(-4).max(4), z.number().min(-4).max(4), z.union([z.literal(0), z.literal(1)])]);
const training = z.strictObject({
  type: z.literal("training-trace"), train: z.array(trainingExample).min(3).max(8), test: z.array(trainingExample).min(1).max(6),
  hidden: integer(2, 4), rate: z.number().min(0.05).max(1), epochs: integer(2, 7), seed: integer(0, 4_294_967_295),
});
const sampling = z.strictObject({
  type: z.literal("temperature-parameter"), tokens: z.array(z.tuple([text(14), z.number().min(-20).max(20)])).min(2).max(5),
  temperatures: parameters, token: integer(0, 4), target: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])
    .refine(([low, high]) => low <= high),
});
const decoder = z.strictObject({
  type: z.literal("decoder-trace"), prefix: z.array(integer(0, 4)).min(2).max(5),
  temperature: z.number().min(0.1).max(5), topK: integer(1, 5), seed: integer(0, 4_294_967_295),
});

const modelSchema = z.discriminatedUnion("type", [graph, tree, trace, transitions, queue, optimizer, binary, product, tokenizer,
  attention, neuron, network, training, sampling, decoder, retrievalExperimentSchema, evaluationExperimentSchema,
  groundingExperimentSchema, trainingExperimentSchema, protocolExperimentSchema]);
type Model = z.infer<typeof modelSchema>;
type Graph = z.infer<typeof graph>;
type Tree = z.infer<typeof tree>;
type Edge = { from: number; to: number; label: string; cost?: number; decision?: "pass" | "fail" };
type GraphView = { view: "graph"; nodes: Graph["nodes"]; edges: Edge[]; start: number; paths: number[][]; wrongPath: number[]; featureLabel?: string };
type MatrixPanel = { label: string; rows: string[][] };
type Frame = { lines?: string[]; focusLine?: number; label: string; note: string; values: string[]; matrix?: MatrixPanel; series?: Measure[] };
type TraceView = { view: "trace"; fields: string[]; frames: Frame[]; trend?: boolean };
type GridView = { view: "grid"; panels: MatrixPanel[]; field: string; answer: string;
  bits?: number; equation: string; note?: string };
type Measure = { label: string; value: number };
type ParameterView = { view: "parameter"; input: string; metric: string; target: [number, number];
  structure?: { nodes: Graph["nodes"]; edges: Edge[] };
  runs: { value: number; reading: number; measures: Measure[]; allowed: boolean; note: string; nodeValues?: string[] }[] };
type Workbench = GraphView | TraceView | GridView | ParameterView | ExperimentView;
type Locale = z.infer<typeof teachingLanguageSchema>;

function graphView(model: Graph): GraphView {
  const edges = model.edges.map(([from, to, cost]) => ({ from, to, label: String(cost), cost }));
  if (model.start === model.end || model.start >= model.nodes.length || model.end >= model.nodes.length ||
      edges.some(({ from, to }) => from === to || from >= model.nodes.length || to >= model.nodes.length) ||
      new Set(edges.map(({ from, to }) => from + ":" + to)).size !== edges.length) throw new Error("Use valid, distinct directed edges and endpoints.");

  const options: { path: number[]; score: number }[] = [];
  function visit(path: number[], score: number): void {
    const current = path.at(-1);
    if (current === model.end) {
      options.push({ path, score });
      return;
    }
    for (const edge of edges) {
      if (edge.from === current && !path.includes(edge.to)) visit([...path, edge.to], score + (model.metric === "hops" ? 1 : edge.cost));
    }
  }
  visit([model.start], 0);
  if (!options.length) throw new Error("The end must be reachable from the start.");
  const minimum = Math.min(...options.map(({ score }) => score));
  const paths = options.filter(({ score }) => score === minimum).map(({ path }) => path);
  const longer = options.find(({ score }) => score > minimum)?.path;
  return { view: "graph", nodes: model.nodes, edges, start: model.start, paths, wrongPath: longer ?? [model.start] };
}

function treeView(model: Tree, t: (en: string, fa: string) => string): GraphView {
  if (model.start >= model.nodes.length || new Set(model.splits.map(split => split[0])).size !== model.splits.length) {
    throw new Error("Use one split per node and a valid root.");
  }
  const parents = new Set<number>();
  const edges = model.splits.flatMap(([from, feature, threshold, pass, fail]): Edge[] => {
    if (!model.features[feature] || !model.nodes[from] || !model.nodes[pass] || !model.nodes[fail] ||
        pass === fail || pass === from || fail === from || pass === model.start || fail === model.start ||
        parents.has(pass) || parents.has(fail)) throw new Error("A split needs a valid feature and two distinct children with a single parent.");
    parents.add(pass);
    parents.add(fail);
    const label = model.features[feature][0];
    return [{ from, to: pass, label: label + " ≤ " + threshold, decision: "pass" },
      { from, to: fail, label: label + " > " + threshold, decision: "fail" }];
  });
  const reached = new Set<number>();
  function visit(vertex: number) {
    if (reached.has(vertex)) throw new Error("The decision tree contains a cycle.");
    reached.add(vertex);
    edges.filter(edge => edge.from === vertex).forEach(edge => visit(edge.to));
  }
  visit(model.start);
  const path = [model.start];
  const wrongPath = [model.start];
  while (true) {
    const split = model.splits.find(([from]) => from === path.at(-1));
    if (!split) break;
    const [, feature, threshold, pass, fail] = split;
    const meets = model.features[feature][1] <= threshold;
    if (path.length === 1) wrongPath.push(meets ? fail : pass);
    path.push(meets ? pass : fail);
  }
  if (reached.size !== model.nodes.length || path.length === 1) throw new Error("Connect every node to the decision root.");
  const featureLabel = model.features.map(([label, input]) => label + " = " + input).join(t(" · ", "، "));
  return { view: "graph", nodes: model.nodes, edges, start: model.start, paths: [path], wrongPath, featureLabel };
}

const decimal = (n: number) => String(Math.round(n * 10_000) / 10_000);
const dot = (a: number[], b: number[]) => a.reduce((sum, entry, i) => sum + entry * b[i], 0);
const vectorText = (values: number[]) => "[" + values.map(decimal).join(", ") + "]";

function softmax(logits: number[]) {
  const max = Math.max(...logits);
  const exponents = logits.map(value => Math.exp(value - max));
  const total = exponents.reduce((sum, value) => sum + value, 0);
  return exponents.map(value => value / total);
}

const activate = (kind: z.infer<typeof activation>, n: number) => kind === "relu" ? Math.max(0, n) : kind === "tanh" ? Math.tanh(n) : 1 / (1 + Math.exp(-n));

function networkView(model: z.infer<typeof network>, t: (en: string, fa: string) => string): ParameterView {
  const { inputs, layers, biases, target, change: [layer, neuron], output } = model;
  if (!layers[layer].neurons[neuron] || !layers[1].neurons[output] || layers.some((entry, i) =>
    entry.neurons.some(node => node.weights.length !== (i === 0 ? inputs.length : layers[i - 1].neurons.length)))) {
    throw new Error("Give each network connection a weight and use valid neuron positions.");
  }
  const counts = [inputs.length, ...layers.map(entry => entry.neurons.length)];
  const offsets = [0, counts[0], counts[0] + counts[1]];
  const nodes: Graph["nodes"] = counts.flatMap((count, column) => Array.from({ length: count }, (_value, index) => {
    const label = (column === 0 ? "x" : column === 1 ? "h" : "y") + (index + 1);
    return [label, [18, 50, 82][column], count === 1 ? 50 : 18 + index * 64 / (count - 1)];
  }));
  const edges = layers.flatMap(({ neurons }, i) => neurons.flatMap(({ weights }, j) => weights.map((weight, source) => ({
    from: offsets[i] + source, to: offsets[i + 1] + j, label: decimal(weight),
  })).filter((_, source) => weights[source] !== 0)));
  return { view: "parameter", structure: { nodes, edges }, input: t("Edited bias", "بایاس انتخابی"), metric: "y" + (output + 1), target,
    runs: biases.map(value => {
      const state = [inputs];
      layers.forEach(({ neurons, activation }, i) => state.push(neurons.map(({ weights, bias }, j) =>
        activate(activation, dot(state[i], weights) + (i === layer && j === neuron ? value : bias)))));
      const reading = state[2][output];
      const selected = layers[layer].neurons[neuron];
      const before = dot(state[layer], selected.weights) + value;
      const label = (layer === 0 ? "h" : "y") + (neuron + 1);
      return { value, reading, measures: state[2].length > 1 ? state[2].map((value, i) => ({ label: "y" + (i + 1), value })) : [],
        nodeValues: state.flatMap(column => column.map(decimal)), allowed: reading >= target[0] && reading <= target[1],
        note: label + " = " + layers[layer].activation + "(" + decimal(before) + ") = " + decimal(state[layer + 1][neuron]) };
    }) };
}

function trainingTrace(model: z.infer<typeof training>, t: (en: string, fa: string) => string): TraceView {
  const { train, test, hidden, rate, epochs } = model;
  const trainKeys = new Set(train.map(([x, y]) => JSON.stringify([x, y])));
  if (new Set(train.map(([, , target]) => target)).size < 2 || test.some(([x, y]) => trainKeys.has(JSON.stringify([x, y])))) {
    throw new Error("Use both labels in training and different inputs for the held-out examples.");
  }
  let seed = model.seed;
  const initialWeight = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4_294_967_296 - 0.5;
  };
  let weights = Array.from({ length: hidden }, () => [initialWeight(), initialWeight(), initialWeight()]);
  let readout = Array.from({ length: hidden + 1 }, initialWeight);
  const forward = (input: number[]) => {
    const activations = weights.map(row => Math.tanh(dot(row, input)));
    const logit = dot(readout, [...activations, 1]);
    return { activations, probability: activate("sigmoid", logit) };
  };
  const loss = (data: typeof train) => data.reduce((total, [x, y, target]) => {
    const probability = Math.max(1e-8, Math.min(1 - 1e-8, forward([x, y, 1]).probability));
    return total - Math.log(target === 1 ? probability : 1 - probability);
  }, 0) / data.length;
  const fields = [t("Training loss", "زیان آموزش"), t("Held-out loss", "زیان آزمون")];
  const frames: Frame[] = [];
  for (let epoch = 0; epoch <= epochs; epoch++) {
    const measures = [loss(train), loss(test)];
    frames.push({ label: t("Epoch ", "دور ") + epoch, note: epoch === 0 ? t("Read the seeded network before training.", "شبکهٔ مقداردهی‌شده را پیش از آموزش ببین.") :
      t("One full-batch gradient update used the training examples.", "یک به‌روزرسانی گرادیان با کل نمونه‌های آموزش انجام شد."),
      values: measures.map(decimal), series: fields.map((label, index) => ({ label, value: measures[index] })) });
    if (epoch === epochs) break;
    const hiddenGradients = weights.map(row => row.map(() => 0));
    const readoutGradients = readout.map(() => 0);
    for (const [x, y, target] of train) {
      const input = [x, y, 1];
      const { activations, probability } = forward(input);
      const error = probability - target;
      readoutGradients[hidden] += error;
      activations.forEach((value, i) => {
        readoutGradients[i] += error * value;
        const propagated = error * readout[i] * (1 - value ** 2);
        input.forEach((entry, j) => { hiddenGradients[i][j] += propagated * entry; });
      });
    }
    const step = rate / train.length;
    weights = weights.map((row, i) => row.map((entry, j) => entry - step * hiddenGradients[i][j]));
    readout = readout.map((value, i) => value - step * readoutGradients[i]);
  }
  return { view: "trace", fields, frames, trend: true };
}

function tokenTrace(model: z.infer<typeof tokenizer>, t: (en: string, fa: string) => string): TraceView {
  const bytes = [...new TextEncoder().encode(model.source)];
  if (bytes.length > 32) throw new Error("Use at most 32 UTF-8 bytes.");
  const hex = (byte: number) => byte.toString(16).toUpperCase().padStart(2, "0");
  let groups = bytes.map(hex);
  const frames: Frame[] = [];
  const fields = [t("Text", "متن"), t("Byte count", "تعداد بایت"), t("Token count", "تعداد توکن")];
  const frame = (label: string, note: string, pieces = groups) => ({
    label, note, values: [model.source, String(bytes.length), String(pieces.length)],
    matrix: { label: t("Token bytes in order", "بایت‌های توکن به‌ترتیب"), rows: [pieces] },
  });
  frames.push(frame(t("Encode UTF-8", "رمزگذاری UTF-8"), t("Start with one token for each byte.", "ابتدا هر بایت یک توکن است.")));
  const remaining = new Set(model.merges.map((_, i) => i));
  while (remaining.size) {
    const application = [...remaining].find(i => groups.some((group, at) => group === model.merges[i][0] && groups[at + 1] === model.merges[i][1]));
    if (application === undefined) break;
    remaining.delete(application);
    const [left, right] = model.merges[application];
    const next = [];
    for (let i = 0; i < groups.length; i++) {
      if (groups[i] === left && groups[i + 1] === right) { next.push(left + right); i++; }
      else next.push(groups[i]);
    }
    groups = next;
    frames.push(frame(t("Merge rank ", "رتبهٔ ادغام ") + (application + 1), left + " + " + right + " → " + left + right));
  }
  const decoded = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true }).decode(Uint8Array.from(groups.flatMap(group =>
    (group.match(/.{2}/gu) ?? []).map(byte => Number.parseInt(byte, 16)))));
  if (decoded !== model.source) throw new Error("Use well-formed Unicode text.");
  frames.push(frame(t("Decode", "بازسازی متن"), t("The groups decode to the original text.", "این گروه‌ها به متن اصلی برمی‌گردند.")));
  frames[frames.length - 1].values[0] = decoded;
  return { view: "trace", fields, frames };
}

const decoderTokens = ["we", "read", "code", "now", "."];
const embeddings = [[1, 0], [1, 1], [0, 2], [-1, 1], [-1, -1]];
const outputWeights = [[0.4, -0.5], [0.2, 0.1], [0.3, 0.8], [-0.5, 0.7], [-0.7, -0.4]];

function decoderTrace(model: z.infer<typeof decoder>, t: (en: string, fa: string) => string): TraceView {
  // Fixed example weights keep the entire one-block computation inspectable and repeatable.
  const prefix = model.prefix.map(id => decoderTokens[id]);
  const vectors = model.prefix.map((id, i) => [embeddings[id][0] + i / 8, embeddings[id][1] - i / 8]);
  const query = vectors[vectors.length - 1];
  const weights = softmax(vectors.map(key => dot(query, key) / Math.sqrt(query.length)));
  const context = query.map((entry, column) => entry + dot(weights, vectors.map(vector => vector[column])));
  const feedForward = [Math.max(0, 0.4 * context[0] - 0.2 * context[1]), Math.max(0, 0.2 * context[0] + 0.3 * context[1])];
  const hidden = context.map((entry, i) => entry + feedForward[i]);
  const logits = outputWeights.map(weights => dot(weights, hidden));
  const top = logits.map((logit, id) => ({ id, logit })).sort((a, b) => b.logit - a.logit || a.id - b.id).slice(0, model.topK);
  const distribution = softmax(top.map(({ logit }) => logit / model.temperature));
  const draw = ((Math.imul(model.seed, 1664525) + 1013904223) >>> 0) / 4_294_967_296;
  let cumulative = 0;
  const chosen = top.find((_, i) => (cumulative += distribution[i]) > draw) ?? top[top.length - 1];
  const fields = [t("Prefix", "پیشوند"), t("Reading", "نتیجهٔ محاسبه")];
  const row = (label: string, note: string, reading: string, matrix?: MatrixPanel, series?: Measure[]) => ({
    label, note, values: [prefix.join(" "), reading], matrix, series,
  });
  return { view: "trace", fields, frames: [
    row(t("Embed token IDs", "بردارسازی شناسهٔ توکن"), t("Add a fixed position offset to each example embedding.", "به بردار هر توکن یک مقدار ثابت وابسته به موقعیت اضافه می‌شود."), vectorText(query)),
    row(t("Read the prefix", "خواندن پیشوند"), t("Use causal attention at the last position, then a small feed-forward transform.", "در موقعیت آخر، توجه علّی و سپس یک تبدیل پیش‌خور کوچک اجرا می‌شود."), vectorText(hidden),
      { label: t("Attention at the last position", "وزن توجه در موقعیت آخر"), rows: [prefix, weights.map(decimal)] }),
    row("Logits", t("Score each candidate token with the fixed output projection.", "امتیاز هر توکن نامزد با وزن‌های ثابت خروجی محاسبه می‌شود."), vectorText(logits),
      { label: "Logits", rows: [decoderTokens, logits.map(decimal)] }),
    row(t("Scale and sample", "مقیاس‌دهی و نمونه‌گیری"), t("Apply temperature and top-k, then sample with the supplied seed.", "دما و top-k را اعمال کن و بعد با seed داده‌شده نمونه بگیر."), decimal(draw),
      { label: t("Eligible tokens and probabilities", "توکن‌های مجاز و احتمال‌ها"), rows: [top.map(({ id }) => decoderTokens[id]), distribution.map(decimal)] },
      top.map(({ id }, index) => ({ label: decoderTokens[id], value: distribution[index] }))),
    row(t("Append token", "افزودن توکن"), t("The sampled token becomes part of the next input.", "توکن نمونه‌گیری‌شده به ورودی گام بعد می‌پیوندد."), decoderTokens[chosen.id]),
  ] };
}

function attentionTrace(model: z.infer<typeof attention>, t: (en: string, fa: string) => string): TraceView {
  const { tokens, query } = model;
  const dim = tokens[0].q.length;
  const valueSize = tokens[0].v.length;
  if (!tokens[query] || tokens.some(token => token.q.length !== dim || token.k.length !== dim || token.v.length !== valueSize)) {
    throw new Error("Align query, key and value dimensions and select an existing position.");
  }
  const scores = tokens.map(({ q }) => tokens.map(({ k }) => dot(q, k) / Math.sqrt(dim)));
  const weights = scores.map((row, i) => softmax(row.slice(0, i + 1)).concat(row.slice(i + 1).map(() => 0)));
  const weight = weights[query];
  const output = Array.from({ length: valueSize }, (_, column) => dot(weight, tokens.map(({ v }) => v[column])));
  const matrix = (label: string, rows: (number | string)[][]): MatrixPanel => ({
    label, rows: rows.map(row => row.map(n => typeof n === "number" ? decimal(n) : n)),
  });
  const fields = [t("Query token", "توکن پرس‌وجو"), t("Output", "خروجی")];
  const label = tokens[query].label;
  return { view: "trace", fields, frames: [
    { label: "Q · K", note: t("Each query compares with every key. Scale by the square root of the key size.", "هر پرس‌وجو با همهٔ کلیدها مقایسه می‌شود. نتیجه بر ریشهٔ اندازهٔ کلید تقسیم می‌شود."),
      values: [label, "—"], matrix: matrix(t("Scaled scores", "امتیازهای مقیاس‌یافته"), scores) },
    { label: t("Mask future tokens", "ماسکِ توکن‌های آینده"), note: t("A position can only use itself and earlier tokens.", "هر موقعیت فقط از خودش و توکن‌های پیشین استفاده می‌کند."),
      values: [label, "—"], matrix: matrix(t("Masked scores", "امتیازهای ماسک‌شده"), scores.map((row, i) => row.map((n, j) => j > i ? "−∞" : n))) },
    { label: "Softmax", note: t("Each row sums to one. Future entries have weight zero.", "مجموع هر سطر یک است. وزن توکن‌های آینده صفر است."),
      values: [label, "—"], matrix: matrix(t("Attention weights", "وزن‌های توجه"), weights) },
    { label: t("Mix the values", "ترکیب بردارهای مقدار"), note: t("Multiply each value vector by its weight, then add the results.", "هر بردار مقدار را در وزنش ضرب کن و نتیجه‌ها را جمع کن."),
      values: [label, vectorText(output)], matrix: matrix(t("Weighted values", "بردارهای مقدار وزن‌دار"), tokens.map(({ v }, i) => v.map(n => n * weight[i]))) },
  ] };
}

export function deriveComputingWorkbench(model: Model, lang: Locale): Workbench {
  const t = (en: string, fa: string) => lang === "fa" ? fa : en;
  switch (model.type) {
    case "shortest-path": return graphView(model);
    case "decision-path": return treeView(model, t);
    case "retrieval-experiment": return retrievalExperiment(model, lang);
    case "evaluation-experiment": return evaluationExperiment(model, lang);
    case "grounding-experiment": return groundingExperiment(model, lang);
    case "training-experiment": return trainingExperiment(model, lang);
    case "mcp-experiment": return protocolExperiment(model, lang);
    case "state-trace":
      if (model.frames.some(frame => frame.values.length !== model.fields.length) ||
          model.frames.every(frame => frame.values.join("\n") === model.frames[0].values.join("\n"))) {
        throw new Error("A trace needs one value per field and an observable change.");
      }
      return { view: "trace", fields: model.fields, frames: model.frames };
    case "transition-trace": {
      const { states, events, initial, inputs, rules } = model;
      if (!states[initial] || inputs.some(event => !events[event]) ||
          new Set(states).size !== states.length || new Set(events).size !== events.length) {
        throw new Error("Use unique states and events with valid starting state and input indexes.");
      }
      const table = new Map(rules.map(rule => [rule.from + ":" + rule.event, rule]));
      if (table.size !== rules.length || rules.some(rule => !states[rule.from] || !events[rule.event] || !states[rule.to])) {
        throw new Error("Give each state and event pair a single transition with valid indexes.");
      }
      let state = initial;
      const frames: Frame[] = [{
        label: t("Initial state", "وضعیت آغازین"), note: t("The system is waiting for its first event.", "سامانه منتظر اولین رویداد است."),
        values: ["—", states[state]],
      }];
      for (const event of inputs) {
        const rule = table.get(state + ":" + event);
        if (!rule) throw new Error("Define the transition for each event in the authored trace, including ignored events.");
        state = rule.to;
        frames.push({ label: events[event], note: rule.note, values: [events[event], states[state]] });
      }
      if (frames.every(frame => frame.values[1] === states[initial])) throw new Error("Include an event that changes the state.");
      return { view: "trace", fields: [t("Event", "رویداد"), t("State", "وضعیت")], frames };
    }
    case "queue-trace": {
      let pending = 0;
      const fields = [t("Arrivals", "ورودی"), t("Served", "پردازش"), t("Waiting", "در صف")];
      return { view: "trace", fields, frames: model.arrivals.map((arrivals, i) => {
        pending += arrivals;
        const served = Math.min(model.capacity, pending);
        pending -= served;
        return { label: t("Tick " + (i + 1), "گام " + (i + 1)),
          note: t("Requests arrive first. The server processes up to " + model.capacity + ".", "درخواست‌ها اول وارد می‌شوند. ظرفیت پردازش " + model.capacity + " است."),
          values: [arrivals, served, pending].map(String) };
      }) };
    }
    case "descent-trace": {
      let position = model.start;
      const fields = ["x", t("Gradient", "گرادیان"), t("Loss", "زیان")];
      return { view: "trace", fields, frames: Array.from({ length: model.steps }, (_, i) => {
        const gradient = 2 * position;
        const values = [position, gradient, position ** 2].map(decimal);
        position -= model.rate * gradient;
        return { label: t("Step " + i, "گام " + i), note: "x ← x − " + model.rate + " × 2x", values };
      }) };
    }
    case "binary-grid": {
      const bound = 2 ** model.width;
      const max = bound - 1;
      if (model.left > max || model.right > max) throw new Error("Both operands must fit in the requested width.");
      const bits = (n: number) => n.toString(2).padStart(model.width, "0");
      const operation = { add: "+", and: "AND", or: "OR", xor: "XOR" }[model.operation];
      const result = model.operation === "add" ? (model.left + model.right) & max
        : model.operation === "and" ? model.left & model.right : model.operation === "or" ? model.left | model.right : model.left ^ model.right;
      const equation = bits(model.left) + " " + operation + " " + bits(model.right) + " = " + bits(result);
      let note;
      if (model.operation === "add") {
        const carry = Number(model.left + model.right >= bound);
        const overflow = Number(((model.left ^ result) & (model.right ^ result) & (bound >> 1)) !== 0);
        note = t("Carry ", "نقلی ") + carry + " · " + t("Signed overflow ", "سرریز علامت‌دار ") + overflow;
      }
      return { view: "grid", bits: model.width, answer: bits(result), field: t("Result bits", "بیت‌های نتیجه"), equation, note,
        panels: [{ label: t("Operands · " + operation, "عملوندها · " + operation), rows: [bits(model.left).split(""), bits(model.right).split("")] }] };
    }
    case "matrix-grid": {
      const rightWidth = model.right[0].length;
      if (model.left.some(row => row.length !== model.right.length) || model.right.some(row => row.length !== rightWidth) ||
          !model.left[model.row] || model.column >= rightWidth) throw new Error("Use compatible matrices and a valid output cell.");
      const products = model.left[model.row].map((x, i) => x * model.right[i][model.column]);
      const answer = String(products.reduce((sum, n) => sum + n, 0));
      return { view: "grid", answer, field: t("Value in the result cell", "مقدار خانهٔ حاصل"),
        equation: products.join(" + ") + " = " + answer,
        panels: [{ label: t("Left matrix", "ماتریس چپ"), rows: model.left.map(row => row.map(String)) },
          { label: t("Right matrix", "ماتریس راست"), rows: model.right.map(row => row.map(String)) }] };
    }
    case "token-trace": return tokenTrace(model, t);
    case "attention-trace": return attentionTrace(model, t);
    case "decoder-trace": return decoderTrace(model, t);
    case "neuron-parameter": {
      if (model.inputs.length !== model.weights.length) throw new Error("Provide a weight for each neuron input.");
      const { weights, inputs, target } = model;
      const input = t("Bias", "بایاس");
      const metric = t("Activation", "فعال‌سازی");
      return { view: "parameter", input, metric, target, runs: model.biases.map(bias => {
        const sum = dot(inputs, weights) + bias;
        const reading = activate(model.activation, sum);
        const measures = inputs.map((value, i) => ({ label: "x" + (i + 1) + " · w" + (i + 1), value: value * weights[i] }));
        return { value: bias, reading, measures: [...measures, { label: input, value: bias }, { label: metric, value: reading }],
          allowed: reading >= target[0] && reading <= target[1], note: model.activation + "(" + decimal(sum) + ") = " + decimal(reading) };
      }) };
    }
    case "network-parameter": return networkView(model, t);
    case "training-trace": return trainingTrace(model, t);
    case "temperature-parameter": {
      if (!model.tokens[model.token] || model.temperatures.some(n => n < 0.1 || n > 5) ||
          new Set(model.tokens.map(([label]) => label)).size !== model.tokens.length) throw new Error("Use distinct tokens, a valid target token, and temperatures from 0.1 to 5.");
      const target = model.target;
      return { view: "parameter", input: t("Temperature", "دما"), metric: model.tokens[model.token][0], target,
        runs: model.temperatures.map(value => {
          const distribution = softmax(model.tokens.map(([, logit]) => logit / value));
          const reading = distribution[model.token];
          return { value, reading, measures: model.tokens.map(([label], i) => ({ label, value: distribution[i] })),
            allowed: reading >= target[0] && reading <= target[1], note: "P(" + model.tokens[model.token][0] + ") = " + decimal(reading) };
        }) };
    }
  }
}

const prediction = z.strictObject({ frame: index, field: integer(0, 4), options: z.array(text(26)).min(2).max(5) });
export const computingWorkbenchSchema = z.strictObject({
  v: z.literal(1), kind: z.literal("computing-workbench"), lang: teachingLanguageSchema, title: text(72), prompt: text(165),
  mode: z.enum(["demonstrate", "exercise"]).default("exercise"), model: modelSchema, prediction: prediction.optional(),
}).superRefine(({ model, mode, prediction, lang }, context) => {
  try {
    const result = deriveComputingWorkbench(model, lang);
    if (result.view === "trace" && mode === "exercise") {
      const frame = prediction && result.frames[prediction.frame];
      const answer = frame && frame.values[prediction.field];
      if (!prediction || !answer || prediction.frame === 0 || !prediction.options.includes(answer) ||
          new Set(prediction.options).size !== prediction.options.length) {
        throw new Error("Predict a later, visible field and include its actual value among distinct options.");
      }
    } else if (prediction) {
      throw new Error("A prediction is only used in a trace exercise.");
    }
    if (mode === "exercise" && result.view === "parameter" && (!result.runs.some(run => run.allowed) || !result.runs.some(run => !run.allowed))) {
      throw new Error("Choose a target reached by only some of the available settings.");
    }
    if (mode === "exercise" && result.view === "experiment") {
      const outcomes = result.trials.flatMap(run => run.trials.map(trial => trial.goalMet));
      if (!outcomes.includes(true) || !outcomes.includes(false)) throw new Error("The experiment needs a reachable goal and a setting that fails it.");
    }
  } catch (error) {
    context.addIssue({ code: "custom", path: ["model"], message: error instanceof Error ? error.message : "Invalid workbench model." });
  }
});
