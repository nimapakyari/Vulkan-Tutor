import { z } from "zod";

const text = (max: number) => z.string().trim().min(1).max(max);
const fraction = z.number().min(0).max(1);
const whole = (min: number, max: number) => z.number().int().min(min).max(max);
const word = z.string().regex(/^[A-Za-z][A-Za-z0-9._-]{0,39}$/u);
const ordered = (values: number[]) => values.every((value, i) => i === 0 || value > values[i - 1]);
const strategies = z.enum(["lexical", "semantic", "hybrid"]);
const embedding = z.array(z.number().min(-10).max(10)).min(2).max(6).refine(values => Math.hypot(...values) > 0);

export const retrievalExperimentSchema = z.strictObject({
  type: z.literal("retrieval-experiment"),
  query: text(100),
  terms: z.array(text(26)).min(1).max(8),
  queryVector: embedding,
  documents: z.array(z.strictObject({
    title: text(42), excerpt: text(135), terms: z.array(text(26)).min(1).max(8),
    vector: embedding, relevant: z.boolean(), tokens: whole(4, 500),
  })).min(3).max(7),
  strategies: z.array(strategies).min(2).max(3),
  depths: z.array(whole(1, 7)).min(2).max(5).refine(ordered),
  goal: z.strictObject({ minRecall: fraction.positive(), maxTokens: whole(4, 1500) }).optional(),
});

const scoreGroup = z.strictObject({
  label: text(24), score: fraction, positive: z.boolean(),
});
export const evaluationExperimentSchema = z.strictObject({
  type: z.literal("evaluation-experiment"),
  examples: z.array(scoreGroup).min(4).max(14),
  thresholds: z.array(fraction).min(2).max(8).refine(ordered),
  goal: z.strictObject({ minRecall: fraction.positive(), maxFalsePositives: whole(0, 12) }).optional(),
});

export const groundingExperimentSchema = z.strictObject({
  type: z.literal("grounding-experiment"),
  question: text(100),
  sources: z.array(z.strictObject({ title: text(42), excerpt: text(145) })).min(2).max(5),
  requiredFacts: z.array(text(75)).min(2).max(5),
  answers: z.array(z.strictObject({
    label: text(28),
    claims: z.array(z.strictObject({
      text: text(100), citation: whole(0, 4).optional(), supported: z.boolean(), fact: whole(0, 4).optional(),
    })).min(1).max(5),
  })).min(2).max(4),
  goal: z.strictObject({ minSupport: fraction.positive(), minCoverage: fraction.positive() }).optional(),
});

const example = z.tuple([z.number().min(-2).max(2), z.number().min(-12).max(12)]);
export const trainingExperimentSchema = z.strictObject({
  type: z.literal("training-experiment"),
  train: z.array(example).min(3).max(9),
  validation: z.array(example).min(2).max(7),
  rates: z.array(z.number().min(.01).max(.45)).min(2).max(5).refine(ordered),
  steps: whole(3, 10),
  goal: z.strictObject({ maxValidationLoss: z.number().positive().max(200), maxSteps: whole(1, 10) }).optional(),
});

const primitive = z.enum(["resource", "prompt", "tool"]);
const resourceUri = z.string().max(100).regex(/^[a-z][a-z0-9+.-]*:\/\/[^\s]+$/u);
export const protocolExperimentSchema = z.strictObject({
  type: z.literal("mcp-experiment"),
  resource: z.strictObject({ uri: resourceUri, title: text(45), text: text(145) }),
  prompt: z.strictObject({ name: word, title: text(45), text: text(145) }),
  tool: z.strictObject({ name: word, title: text(45), operation: z.enum(["sum", "mean"]), inputs: z.array(z.number().min(-100).max(100)).min(2).max(6) }),
  target: primitive.optional(),
});

type Localize = (en: string, fa: string) => string;
type Metric = { label: string; value: number; percent?: boolean };
type Point = { at: number; values: number[] };
type Chart = { label: string; axes: [string, string]; series: string[]; points: Point[]; xDomain?: [number, number]; yDomain?: [number, number] };
type Ranking = { title: string; excerpt: string; score: number; tokens: number; relevant: boolean };
type Packet = { name: string; from: "host" | "client" | "server"; to: "host" | "client" | "server"; payload?: string; detail: string };
type Classification = { label: string; positive: boolean; score: number };
type ClaimEvidence = { text: string; source?: { title: string; excerpt: string }; supported: boolean; fact?: string };
type Trial = { metrics: Metric[]; goalMet?: boolean; note: string; packets?: Packet[]; claims?: ClaimEvidence[] };
type Run = { trials: Trial[]; chart?: Chart; ranking?: Ranking[] };
export type ExperimentView = {
  view: "experiment";
  selector: { label: string; options: string[] };
  stepper?: { label: string; options: string[]; when?: number[] };
  context?: string;
  objective?: string;
  trials: Run[];
  classifications?: Classification[];
};

const rateOf = (n: number, total: number) => total ? n / total : 0;
const closeEnough = (rating: number, target: number) => rating + Number.EPSILON >= target;
const percent = (label: string, value: number): Metric => ({ label, value, percent: true });
const stable = (n: number) => Math.round(n * 10_000) / 10_000;
const t = (lang: string): Localize => (en, fa) => lang === "fa" ? fa : en;
const percentLabel = (lang: string) => new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 1 });

export function retrievalExperiment(model: z.infer<typeof retrievalExperimentSchema>, lang: string): ExperimentView {
  const local = t(lang);
  const { documents, queryVector, depths, strategies, goal } = model;
  const totalRelevant = documents.filter(doc => doc.relevant).length;
  if (!totalRelevant || totalRelevant === documents.length || depths.at(-1)! > documents.length ||
      new Set(strategies).size !== strategies.length || new Set(documents.map(doc => doc.title)).size !== documents.length ||
      documents.some(doc => doc.vector.length !== queryVector.length)) {
    throw new Error("Provide unique strategies and documents, relevant and off-topic sources, valid depths, and vectors with matching sizes.");
  }
  const normalized = (values: string[]) => new Set(values.map(value => value.normalize("NFKC").toLowerCase()));
  const terms = normalized(model.terms);
  const formatter = percentLabel(lang);
  const queryLength = Math.hypot(...queryVector);
  const labels = {
    lexical: local("Term overlap", "هم‌پوشانی واژه"),
    semantic: local("Cosine similarity", "شباهت کسینوسی"),
    hybrid: local("Hybrid", "ترکیبی"),
  };
  const ranked = documents.map(doc => {
    const docTerms = normalized(doc.terms);
    const lexical = [...terms].filter(term => docTerms.has(term)).length / terms.size;
    const cosine = queryVector.reduce((sum, component, i) => sum + component * doc.vector[i], 0) / (queryLength * Math.hypot(...doc.vector));
    // Both signals must share a range before averaging in this illustrative hybrid.
    const semantic = (Math.max(-1, Math.min(1, cosine)) + 1) / 2;
    return { doc, scores: { lexical, semantic, hybrid: (lexical + semantic) / 2 } };
  });
  return {
    view: "experiment",
    selector: { label: local("Ranking signal", "سیگنال رتبه‌بندی"), options: strategies.map(strategy => labels[strategy]) },
    stepper: { label: local("Sources to include", "تعداد منبع در بافت"), options: depths.map(String) },
    context: model.query,
    objective: goal && local(`Retrieve at least ${formatter.format(goal.minRecall)} of relevant sources in ${goal.maxTokens} tokens or fewer.`,
      `دست‌کم ${formatter.format(goal.minRecall)} منابع مرتبط را در ${goal.maxTokens} توکن یا کمتر بازیابی کن.`),
    trials: strategies.map(strategy => {
      const ranking = ranked.map(({ doc, scores }) => ({ title: doc.title, excerpt: doc.excerpt,
        score: scores[strategy], relevant: doc.relevant, tokens: doc.tokens })).sort((a, b) => b.score - a.score);
      return { ranking, trials: depths.map(depth => {
        const chosen = ranking.slice(0, depth);
        const relevant = chosen.filter(source => source.relevant).length;
        const recall = rateOf(relevant, totalRelevant);
        const tokenCount = chosen.reduce((sum, source) => sum + source.tokens, 0);
        const goalMet = goal && closeEnough(recall, goal.minRecall) && tokenCount <= goal.maxTokens;
        return { metrics: [percent(local("Recall", "بازخوانی"), recall), percent(local("Precision", "دقت"), rateOf(relevant, depth)),
          { label: local("Context tokens", "توکن‌های بافت"), value: tokenCount }], goalMet,
        note: local("Recall uses the labeled corpus. Token costs are estimates for these chunks.",
          "بازخوانی با برچسب‌های مجموعه محاسبه می‌شود. تعداد توکن‌ها برای این قطعه‌ها تخمینی است.") };
      }) };
    }),
  };
}

export function evaluationExperiment(model: z.infer<typeof evaluationExperimentSchema>, lang: string): ExperimentView {
  const local = t(lang);
  const formatter = percentLabel(lang);
  const { examples, thresholds, goal } = model;
  const positives = examples.filter(item => item.positive).length;
  if (!positives || positives === examples.length || new Set(examples.map(item => item.label)).size !== examples.length) {
    throw new Error("Use unique examples with both positive and negative ground-truth labels.");
  }
  const statistics = thresholds.map(threshold => {
    const predicted = examples.filter(item => item.score >= threshold);
    const tp = predicted.filter(item => item.positive).length;
    const fp = predicted.length - tp;
    const fn = positives - tp;
    const tn = examples.length - positives - fp;
    const recall = rateOf(tp, positives);
    const precision = rateOf(tp, predicted.length);
    return { tp, fp, fn, tn, precision, recall };
  });
  const metricNames = [local("Precision", "دقت"), local("Recall", "بازخوانی")];
  const chart: Chart = { label: local("Precision and recall by threshold", "دقت و بازخوانی در آستانه‌های مختلف"),
    axes: [local("Threshold", "آستانه"), local("Rate", "نرخ")], series: metricNames, xDomain: [0, 1], yDomain: [0, 1],
    points: statistics.map(({ precision, recall }, i) => ({ at: thresholds[i], values: [precision, recall] })) };
  return {
    view: "experiment",
    selector: { label: local("Decision threshold", "آستانهٔ تصمیم"), options: thresholds.map(String) },
    classifications: [...examples].sort((a, b) => b.score - a.score),
    objective: goal && local(`Reach at least ${formatter.format(goal.minRecall)} recall with at most ${goal.maxFalsePositives} false positives.`,
      `به بازخوانی دست‌کم ${formatter.format(goal.minRecall)} با حداکثر ${goal.maxFalsePositives} مثبت کاذب برس.`),
    trials: statistics.map(({ tp, fp, fn, tn, precision, recall }) => ({ chart, trials: [{
      metrics: [percent(metricNames[0], precision), percent(metricNames[1], recall),
        { label: local("True positive", "مثبت درست"), value: tp }, { label: local("False positive", "مثبت کاذب"), value: fp },
        { label: local("False negative", "منفی کاذب"), value: fn }, { label: local("True negative", "منفی درست"), value: tn }],
      goalMet: goal && closeEnough(recall, goal.minRecall) && fp <= goal.maxFalsePositives,
      note: local("Scores at or above the threshold count as positive. With no predicted positives, this lab shows precision as zero.",
        "امتیازهای برابر آستانه یا بالاتر مثبت شمرده می‌شوند. اگر هیچ مثبت پیش‌بینی نشود، این تمرین دقت را صفر نمایش می‌دهد."),
    }] })),
  };
}

export function groundingExperiment(model: z.infer<typeof groundingExperimentSchema>, lang: string): ExperimentView {
  const local = t(lang);
  const { answers, requiredFacts, sources, goal } = model;
  if (new Set(requiredFacts).size !== requiredFacts.length ||
      new Set(answers.map(answer => answer.label)).size !== answers.length ||
      new Set(sources.map(source => source.title)).size !== sources.length ||
      answers.some(answer => answer.claims.some(({ citation, fact, supported }) =>
        ((supported || citation !== undefined) && !sources[citation ?? -1]) ||
        (fact !== undefined && (!supported || !requiredFacts[fact]))))) {
    throw new Error("Provide unique candidates, sources, and required facts. Supported claims need a valid citation; credited facts need support.");
  }
  const formatter = percentLabel(lang);
  return {
    view: "experiment",
    selector: { label: local("Candidate response", "پاسخ پیشنهادی"), options: answers.map(answer => answer.label) },
    context: model.question,
    objective: goal && local(`Choose an answer with at least ${formatter.format(goal.minSupport)} supported claims and ${formatter.format(goal.minCoverage)} fact coverage.`,
      `پاسخی با حداقل ${formatter.format(goal.minSupport)} ادعای مستند و ${formatter.format(goal.minCoverage)} پوشش نکته‌ها انتخاب کن.`),
    trials: answers.map(({ claims }) => {
      const support = rateOf(claims.filter(claim => claim.supported).length, claims.length);
      const coverage = rateOf(new Set(claims.flatMap(claim => claim.fact === undefined ? [] : [claim.fact])).size, requiredFacts.length);
      return { trials: [{
        metrics: [percent(local("Supported claims", "ادعاهای مستند"), support), percent(local("Required facts covered", "نکته‌های لازم پوشش‌داده‌شده"), coverage)],
        claims: claims.map(({ text, citation, supported, fact }) => ({
          text, source: citation === undefined ? undefined : sources[citation], supported, fact: fact === undefined ? undefined : requiredFacts[fact],
        })),
        goalMet: goal && closeEnough(support, goal.minSupport) && closeEnough(coverage, goal.minCoverage),
        note: local("An annotated claim can have a citation that does not support it. Each required fact counts once.",
          "ادعای دارای ارجاع ممکن است از همان منبع پشتیبانی نشود. هر نکتهٔ لازم یک‌بار شمرده می‌شود."),
      }] };
    }),
  };
}

export function trainingExperiment(model: z.infer<typeof trainingExperimentSchema>, lang: string): ExperimentView {
  const local = t(lang);
  const { train, validation, rates, steps, goal } = model;
  const trainingInputs = new Set(train.map(([x]) => x));
  if (trainingInputs.size < 2 || validation.some(([x]) => trainingInputs.has(x)) || goal && goal.maxSteps > steps) {
    throw new Error("Use distinct training and validation inputs and a step budget within the trace.");
  }
  const names = [local("Training MSE", "میانگین مربعات خطای آموزش"), local("Validation MSE", "میانگین مربعات خطای اعتبارسنجی")];
  const simulation = rates.map(rate => {
    let slope = 0;
    let intercept = 0;
    const loss = (data: typeof train) => data.reduce((sum, [x, y]) => sum + (slope * x + intercept - y) ** 2, 0) / data.length;
    return Array.from({ length: steps + 1 }, (_, step) => {
      const current = { slope, intercept, losses: [loss(train), loss(validation)] };
      if (step < steps) {
        const [slopeGradient, interceptGradient] = train.reduce(([weight, bias], [x, y]) => {
          const error = slope * x + intercept - y;
          return [weight + error * x, bias + error];
        }, [0, 0]);
        slope -= rate * 2 * slopeGradient / train.length;
        intercept -= rate * 2 * interceptGradient / train.length;
      }
      return current;
    });
  });
  const yMax = Math.max(...simulation.flatMap(run => run.flatMap(({ losses }) => losses)), 1);
  return {
    view: "experiment",
    selector: { label: local("Learning rate", "نرخ یادگیری"), options: rates.map(String) },
    stepper: { label: local("Gradient updates", "به‌روزرسانی‌های گرادیان"), options: Array.from({ length: steps + 1 }, (_, i) => String(i)) },
    objective: goal && local(`Get validation MSE to ${goal.maxValidationLoss} or lower in at most ${goal.maxSteps} updates.`,
      `خطای اعتبارسنجی را با حداکثر ${goal.maxSteps} به‌روزرسانی به ${goal.maxValidationLoss} یا کمتر برسان.`),
    trials: simulation.map(run => ({
      chart: { label: local("Training and validation error by update", "خطای آموزش و اعتبارسنجی به‌ازای به‌روزرسانی"),
        axes: [local("Update", "به‌روزرسانی"), "MSE"], series: names, yDomain: [0, yMax],
        points: run.map(({ losses }, at) => ({ at, values: losses })) },
      trials: run.map(({ slope, intercept, losses }, step) => ({
        metrics: [{ label: names[0], value: losses[0] }, { label: names[1], value: losses[1] },
          { label: local("Slope", "شیب"), value: slope }, { label: local("Intercept", "عرض از مبدأ"), value: intercept }],
        goalMet: goal && losses[1] <= goal.maxValidationLoss && step <= goal.maxSteps,
        note: local("Each update uses the training set. Validation values only measure the current model.",
          "هر به‌روزرسانی از مجموعهٔ آموزش استفاده می‌کند. مقدارهای اعتبارسنجی فقط مدل فعلی را می‌سنجند."),
      })),
    })),
  };
}

export function protocolExperiment(model: z.infer<typeof protocolExperimentSchema>, lang: string): ExperimentView {
  const local = t(lang);
  const options = [local("Resource", "منبع"), local("Prompt", "پرامپت"), local("Tool", "ابزار")];
  const { resource, prompt, tool, target } = model;
  const metadata = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} };
  const methods = ["resources/read", "prompts/get", "tools/call"];
  const total = tool.inputs.reduce((sum, value) => sum + value, 0);
  const output = tool.operation === "mean" ? stable(total / tool.inputs.length) : stable(total);
  const argumentsList = [{ uri: resource.uri }, { name: prompt.name }, { name: tool.name, arguments: { values: tool.inputs } }];
  const outputList = [
    { contents: [{ uri: resource.uri, mimeType: "text/plain", text: resource.text }] },
    { messages: [{ role: "user", content: { type: "text", text: prompt.text } }] },
    { resultType: "complete", content: [{ type: "text", text: String(output) }], isError: false },
  ];
  const render = (value: object) => JSON.stringify(value, null, 2);
  return {
    view: "experiment",
    selector: { label: local("Server capability", "قابلیت سرور"), options },
    stepper: { label: local("Host consent", "رضایت در میزبان"), options: [local("Pending", "در انتظار"), local("Approved", "تأییدشده")], when: [2] },
    trials: [resource, prompt, tool].map((item, index) => ({
      trials: (index === 2 ? [false, true] : [false]).map(approved => {
        const blocked = index === 2 && !approved;
        const packets: Packet[] = [{
          name: item.title, from: "host", to: "client",
          detail: index === 2 ? local("This host asks for consent before dispatching a tool call.", "این میزبان پیش از ارسال فراخوانی ابزار، رضایت می‌گیرد.") :
            local("The host asks its client to retrieve the selected artifact.", "میزبان از کلاینت می‌خواهد مورد انتخاب‌شده را بازیابی کند."),
        }];
        if (!blocked) {
          packets.push({
            name: methods[index], from: "client", to: "server",
            payload: render({ jsonrpc: "2.0", id: 1, method: methods[index], params: { ...argumentsList[index], _meta: metadata } }),
            detail: local("The client includes the protocol version and declared capabilities on the request.",
              "کلاینت نسخهٔ پروتکل و قابلیت‌های اعلام‌شده را روی درخواست می‌فرستد."),
          }, {
            name: local("Response", "پاسخ"), from: "server", to: "client",
            payload: render({ jsonrpc: "2.0", id: 1, result: outputList[index] }),
            detail: local("The response uses the same JSON-RPC request ID.", "پاسخ از همان شناسهٔ درخواست JSON-RPC استفاده می‌کند."),
          });
        }
        const goalMet = target === undefined ? undefined : index === primitive.options.indexOf(target) && !blocked;
        return { metrics: [{ label: local("Server requests", "درخواست‌های سرور"), value: Number(!blocked) }], packets, goalMet,
          note: blocked ? local("The host is waiting for consent. No tool request was sent.", "میزبان منتظر رضایت است. درخواست ابزار ارسال نشد.") :
            local("Simulated exchange using MCP 2026-07-28.", "تبادل شبیه‌سازی‌شده بر پایهٔ نسخهٔ ۲۰۲۶-۰۷-۲۸ پروتکل MCP.") };
      }),
    })),
  };
}
