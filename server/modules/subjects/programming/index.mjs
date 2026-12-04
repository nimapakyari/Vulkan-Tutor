import { programmingEvidence, programmingReferences } from "./learningContext.mjs";

const guidance = {
  plan: "Sequence concrete programming decisions and name their prerequisites. Plan one measurable skill per lesson. Introduce the model, then provide guided practice and transfer with a fresh input. For a requested fixed length, narrow the scope to the strongest useful progression. Start with behavior and state before syntax or engineering tradeoffs. Scope security courses to defensive design, secure coding, monitoring and verification of controls.",
  write: "Open with one concrete input and decision. Explain the behavior in short prose. Give guided practice with feedback and independent transfer with new inputs or a new boundary case. Name the observable state change and the success criterion. Use editable code and executable cases when the learner needs to implement or debug and the lesson runner supports the language. When execution is unavailable, trace the program or model its behavior, and describe exactly what the learner can verify. For architecture, state workload assumptions and let learners inspect consequences. For security, use fictional systems and focus on defensive reasoning, safe configuration, and verifying controls.",
  review: "Start from the learner's submitted action, code, tests or artifact. Identify the first meaningful mismatch or tradeoff and support it with the observed result. Accept equivalent correct choices. Suggest one retry or test without revealing a solution before an attempt. Distinguish model feedback from the result of a deterministic check.",
};

const generalTools = ["computing-workbench", "programming-lab", "code-trace", "algorithm-sort", "binary-search", "buffer-trace",
  "event-lab", "classifier", "canvas", "composed-scene", "diagram", "chart", "plot-lab", "step-motion", "decision-lab", "sequence-lab", "distribution",
  "parameter-lab", "inspect-lab", "focus-order", "palette-audit", "ux-scale"];

const domainTools = [
  [/\b(?:retrieval[- ]augmented generation|RAG|MCP|model context protocol|embeddings?|vector search|model (?:training|evaluation)|decision thresholds?|confusion matrices?|evals?)\b|جستجوی برداری|پروتکل بافت مدل|ارزیابی مدل|آستانه[\s‌]+تصمیم/iu,
    ["computing-workbench", "code-trace", "chart", "plot-lab", "decision-lab"]],
  [/\b(?:machine learning|neural|classifier|classification|regression|loss|model fitting|artificial intelligence|ai|ml)\b|یادگیری[\s‌]+ماشین|هوش[\s‌]+مصنوعی|رگرسیون|طبقه[\s‌]*بندی|خطای[\s‌]+مدل/iu,
    ["programming-lab", "classifier", "plot-lab", "chart"]],
  [/\b(?:backend|back-end|api|distributed|systems? design|queues?|backpressure|latency|observability|service)\b|بک[\s‌-]*اند|(?<![\p{L}\p{M}])صف(?![\p{L}\p{M}])|طراحی[\s‌]+سیستم|سامانه[\s‌]+توزیع|تأخیر|تاخیر/iu,
    ["programming-lab", "canvas", "event-lab", "buffer-trace", "chart"]],
  [/\b(?:frontend|front-end|html|css|layout|breakpoints?|responsive|accessibility|components?|design tokens?)\b|فرانت[\s‌-]*اند|رابط[\s‌]+کاربری|چیدمان|واکنش[\s‌]*گرا|دسترس[\s‌]*پذیری/iu,
    ["programming-lab", "composed-scene", "focus-order", "palette-audit", "ux-scale", "inspect-lab"]],
  [/\b(?:hardware|embedded|firmware|microcontrollers?|registers?|bit[- ]?mask|bitwise|assembly|logic gates?)\b|سخت[\s‌-]*افزار|میکروکنترلر|رجیستر|ثبات[\s‌]+پردازنده|ماسک[\s‌]+بیتی|اسمبلی/iu,
    ["programming-lab", "code-trace", "canvas", "diagram", "rc", "step-motion"]],
];

const authoring = {
  path: "Group micro-lessons around a practical chapter outcome. Give each lesson one observable decision or operation. Plan separate lessons for prerequisites or operations the learner needs to practise independently, within the requested chapter and course sizes. Progress from observing state to making predictions, applying the skill, and checking it on an unfamiliar case. Choose the simplest available tool that gives evidence of understanding. Reuse an effective interaction when fresh inputs test the same skill.",
  activities: [
    "Start with what the learner will do and what result they can inspect. Use a short check for one output, an editable code task for implementation, a trace for changing execution state, a chart for comparing measurements, or a canvas for changing relationships. Use numbered spots for two distinct activities when the learner benefits from both. The guided and independent cases need distinct inputs and a meaningful prediction or action.",
    "For arrays, array-lab covers indexed access, traversal, search, shifts and growth. Use algorithm-sort or binary-search when the learner should step through and inspect which elements moved or which search interval remains. Compare operation counts under a named workload and unit.",
    "For ML, use classifier for a single threshold question and computing-workbench evaluation-experiment to choose an operating point under a recall and false-positive constraint. Use a split independent of training when tuning. Use training-experiment to compare learning rates and choose when to stop on validation error, and training-trace to follow hidden-layer training. Label synthetic data. Treat an isolated trace as evidence for that case and metric.",
    "For RAG, use retrieval-experiment to compare lexical and semantic rankers and see which chunks enter the context. Give the corpus explicit relevance labels and illustrative embedding inputs. Teach rank, recall, precision and context cost on one shared query. Use grounding-experiment in a later lesson to compare cited support and coverage per answer on an annotated query. Include accurate but incomplete and plausible but unsupported answers.",
    "For MCP, use the reference revision in the source and focus the lesson on one capability or message path. Use mcp-experiment for a local simulation of choosing resources, prompts or tools and inspecting requests, response IDs and host consent. Explain which steps are host policy and which are protocol requirements. Use fictional input and a harmless read or calculation. Compare legacy initialization with current per-request negotiation only in explicitly versioned lessons.",
    "For backend and architecture, use programming-lab service-queue for comparing backlog after a burst, event-lab for replay and idempotency, code-trace for a specific request branch, and canvas for connecting service components. State how requests arrive and how service happens before asking the learner to choose a capacity.",
    "For frontend, use programming-lab responsive-grid for a concrete CSS breakpoint, focus-order for keyboard traversal, palette-audit for contrast, and a code task or composed-scene when changes to behavior or layout are the learning action. Supply the actual markup, CSS rule or focus order the learner will inspect.",
    "For hardware and low-level work, use programming-lab bit-mask to predict a single flag update, a trace for register or instruction effects, and canvas or a circuit scene for physical connections and signals. Mark idealized models and name a bit number, unit or timing assumption where it affects the result.",
    "Choose the representation after writing the learner action and the result a learner can inspect. Consider the full available tools menu for each lesson. Domain examples are starting points: a canvas can map recursion or signal dependencies; a state machine can test a tokenizer, an interface, an authorization policy, or a scheduler; a comparison can expose a cache or optimization tradeoff. Use several tools across a chapter when the evidence changes. Reuse an effective tool when a fresh input or constraint deepens the skill.",
    "For spatial evidence use a general 3D scene or composed-scene when depth, layering, orientation, occlusion, or a slice changes what the learner can infer. Use a labeled approximation for abstract models, start in a useful view, and connect motion or layer changes to measured evidence. Example uses include access across tensor axes, modeled cache tiles, and layered network topology. A flat trace or graph is suitable when the same evidence is fully visible in two dimensions.",
    "Choose computing-workbench by the decision in the lesson: shortest-path for choosing a route, decision-path for following a threshold tree, a state machine for testing reactions to events, a trace model for predicting the next state or following a pipeline, and a grid model for computing bits or a matrix entry. Use a demonstration when the learner should follow it, and an exercise when they should submit an answer. Keep the model and evidence consistent across the lesson and activity.",
  ].join("\n"),
  layout: "Aim for 60–110 words of teaching prose per micro-lesson, excluding code, data, and exercise instructions. Use one concrete worked input and a short takeaway. Put cues beside the relevant controls. Ask for a decision on a fresh input before revealing the independent attempt's result. For a large design problem, divide the work across lessons by decision or measurement.",
};

export const programmingSubject = {
  authoring: stage => authoring[stage],
  toolKinds(profile, focus = "") {
    const relevant = domainTools.flatMap(([cue, tools]) => cue.test(focus) ? tools : []);
    const arrays = profile.track === "arrays" ? ["array-lab"] : [];
    return [...new Set([...arrays, ...relevant, ...generalTools])];
  },
  learnerContext: programmingEvidence,
  references: (_profile, focus) => programmingReferences(focus),
  guidance(stage, _profile, evidence = []) {
    return guidance[stage] + (evidence.length ? "\nRelevant observations from programming practice: " + JSON.stringify(evidence) +
      " Use them for a fresh prerequisite check or to choose feedback. Treat a single attempt as one observation." : "");
  },
};
