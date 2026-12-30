import { programmingEvidence, programmingReferences } from "./learningContext.mjs";

const guidance = {
  plan: `Start from what the learner can already do. For beginners, show a tiny program and the visible effect of one line before setup, abstractions or jargon. For experienced learners use a real bug, ambiguity or design decision. For a build, work backwards from an artifact that runs in a clean folder. Plan a working increment per chapter, keep names stable, include debugging, integration, tradeoffs and an independent rebuild under a changed requirement.
When the learner wants to write code, schedule actual implementations. For bounded Python, JavaScript or SQLite edits and debugging set learning.runnableExercise to python, javascript or sql. Isolate a pure decision for backend, framework or ML exercises. Start with a guided edit before a blank editor unless explicitly challenged. Plan tests that catch a plausible wrong solution. Teach the needed syntax and result format before the independent task. In a short sequence change one constraint. Keep security courses defensive.`,
  write: `Show a real input, the effect of one operation and why it happens. Explain each unfamiliar term where needed. For a model, work one value by hand and say where it came from. For architecture name the workload and show a consequence. Keep security work defensive, using fictional systems.
A guided edit has one missing decision. An independent implementation gets the contract and tests without the algorithm. In a local project name the file, exact change, command, expected effect and one diagnostic. Distinguish simulated behavior from what the learner actually runs. Never assume files or editor state persist.
For a scene let the learner act on actual inputs. In a trace reveal a state change, including relevant code lines and focusLine when supported. Hide the predicted outcome until commitment. Avoid arbitrary logs, status labels and story puzzles.`,
  review: "Start from the learner's submitted action, code, tests or artifact. Identify the first meaningful mismatch or tradeoff and support it with the observed result. Accept equivalent correct choices. Suggest one retry or test without revealing a solution before an attempt. Distinguish model feedback from the result of a deterministic check.",
};

const generalTools = ["cascade-lab", "computing-workbench", "programming-lab", "code-trace", "algorithm-sort", "binary-search", "buffer-trace",
  "cohort-lab", "pipeline-lab", "stack-lab", "coverage-lab", "window-lab", "grid-lab", "compare-lab", "schedule-lab",
  "event-lab", "classifier", "canvas", "composed-scene", "diagram", "chart", "plot-lab", "step-motion", "decision-lab", "sequence-lab", "distribution",
  "parameter-lab", "inspect-lab", "focus-order", "palette-audit", "ux-scale", "transition-lab", "table-lab"];

// Keep the full tool menu available. Only inject worked guidance for matching domains.
const domainTools = [
  [/\b(?:swiftui|swift|uikit|ios|xcode|watchos|macos|android|jetpack compose|react native|flutter)\b|سوئیفت|سویفت|اندروید|آی[ ‌]?او[ ‌]?اس/iu,
    ["transition-lab", "code-trace", "canvas", "focus-order", "schedule-lab"],
    "For app development, show a visible screen and the event that changes it. Let the learner trace state ownership and rendering, catch a stale asynchronous update, then implement a small feature with a local preview and a UI test. Use the requested platform's idioms. For SwiftUI connect an actual view, a source of truth and a binding. Use task-code with language: swift for edits and verify in Xcode. Do not claim Swift runs inside the lesson."],
  [/\b(?:causal chain|propagat\w*|rounding|unit conversion|nested transformations?|batch sizing|throughput stages?)\b/iu,
    ["cascade-lab", "parameter-lab"],
    "For linked transformations let the learner predict the last value, inspect where the change propagates and try another input. State units and rounding."],

  [/\b(?:sql|sqlite|postgres(?:ql)?|relational databases?|joins?|group by|window functions?)\b|پایگاه داده رابطه|اس کیو ال/iu,
    ["trend-lab", "coverage-lab", "compare-lab", "diagram"],
    "For SQL define one row, keys and the intended result before syntax. Set learning.runnableExercise to sql for hands-on SQLite queries (task-sql with tests). Omit duplicate scenes. In a full interview path build a reporting project through filters and NULL, join cardinality, grouping, HAVING, CTEs, windows, constraints, transactions and index plans. Move from predicting rows to repairing a wrong aggregate to writing a fresh query and defending edge cases. Clearly separate non-SQLite dialects."],
  [/\b(?:next[- ](?:token|character|word)|conditional probability|bigrams?|error rates?|conversion rates?)\b/i,
    ["cohort-lab", "chart"],
    "For a conditional share use cohort-lab. Select all observations with one prefix or group and watch the fraction change. Example rows: [cat,sat], [dog,sat], [cat,ran], [cat,sat]. Ask which rows count after cat."],
  [/\b(?:pipelines?|workflow|data leakage|preprocessing|prerequisites|build order|deployment|compilation|dependencies|training loop|transactions?|initialization)\b/iu,
    ["pipeline-lab", "event-lab", "canvas"],
    "Use pipeline-lab when doing a step too early breaks something. Examples: fit a scaler on training rows before transforming validation rows, compile before linking, or confirm a durable write before acknowledging a message. Explain the consequence of a broken dependency. Independent stages may swap."],
  [/\b(?:llms?|large language models?|transformers?|attention|tokeni[sz]\w*|decoding|logits?|pytorch|neural networks?)\b|مدل[ ‌]زبانی|ترنسفورمر|توکنایزر/iu,
    ["computing-workbench", "plot-lab", "chart", "code-trace"],
    "For LLMs, choose a computing-workbench model matching the operation. Follow merges with token-trace, inspect a causal attention row with attention-trace, adjust sampling probabilities with temperature-parameter or trace an illustrative decoder step with decoder-trace. Use neuron-parameter or network-parameter to vary one bias and inspect its downstream effect. In scenePlan.kind use computing-workbench and describe the model in action. For beginners building a model, connect a visible completion to an inspectable baseline. Separate raw scores, probabilities, loss and optimization into teachable steps before combining them. Show one tensor shape with actual values before using symbolic axes. For local training, plan a reproducible small run, held-out comparison and a second build on different data. Establish prediction and error before asking how training updates a model."],
  [/\b(?:data science|data analysis|pandas|numpy|outliers?|quartiles?|median|variance|sampling)\b|علم داده|علوم داده|داده پرت|میانه/iu,
    ["distribution", "plot-lab", "chart", "computing-workbench"],
    "For data science let the learner move an outlier in distribution and compare mean and median, read a pair in plot-lab or compute a matrix entry in computing-workbench. Label units. For library code requiring unavailable dependencies, trace the supplied rows or give an equivalent small standard-library computation."],
  [/\b(?:react|jsx|useState|useEffect|reducers?|javascript|typescript|closures?|python|rust|ownership|borrowing)\b|ری[ ‌]?اکت|جاوا[ ‌]?اسکریپت|پایتون/iu,
    ["code-trace", "stack-lab", "coverage-lab", "computing-workbench"],
    "For React, map user events to state with computing-workbench transition-trace or trace render snapshots. Test a pure reducer in JavaScript, never claim the runner mounts JSX. For Python mutation, JS closures or Rust moves and borrows, inspect which binding changes or becomes unusable. Identify compile errors separately from runtime results."],
  [/\b(?:leet[ -]?code|coding interview|dynamic programming|complexity|invariant|sliding window|algorithms?|data structures?|backtracking|two pointers|test cases?)\b|لیت[ ‌]?کد|مصاحبه فنی|برنامه نویسی پویا/iu,
    ["window-lab", "coverage-lab", "grid-lab", "stack-lab", "compare-lab", "schedule-lab"],
    "For a budget or distinct-count constraint use window-lab within-budget or distinct-limit. Keep the exact objective in the interaction. For algorithm and interview practice, use stack-lab to trace calls and shared data, coverage-lab to design minimal counterexamples, window-lab to test a contiguous range, grid-lab to compute a path or cost recurrence, compare-lab for a budget tradeoff, and schedule-lab for dependencies or concurrency. Use these when the mechanism fits, across topics. For coding from memory, prioritize the editable task and runnable cases. Never give away the independent solution in nearby text."],
  [/\b(?:MCP|model context protocol)\b|پروتکل بافت مدل/iu,
    ["computing-workbench", "code-trace"],
    "For MCP, use the reference revision in the source and focus the lesson on one capability or message path. Use mcp-experiment for a local simulation of choosing resources, prompts or tools and inspecting requests, response IDs and host consent. Explain which steps are host policy and which are protocol requirements. Use fictional input and a harmless read or calculation. Compare legacy initialization with current per-request negotiation only in explicitly versioned lessons."],
  [/\b(?:retrieval[- ]augmented generation|RAG|embeddings?|vector search)\b|جستجوی برداری/iu,
    ["computing-workbench", "code-trace", "chart", "plot-lab", "decision-lab"],
    "For RAG, use retrieval-experiment to compare lexical and semantic rankers and see which chunks enter the context. Give the corpus explicit relevance labels and illustrative embedding inputs. Teach rank, recall, precision and context cost on one shared query. Use grounding-experiment in a later lesson to compare cited support and coverage per answer on an annotated query. Include accurate but incomplete and plausible but unsupported answers."],
  [/\b(?:machine learning|neural|classifier|classification|regression|loss|model (?:training|evaluation|fitting)|decision thresholds?|confusion matr(?:ix|ices)|evals?|artificial intelligence|ai|ml)\b|یادگیری[\s‌]+ماشین|ارزیابی مدل|هوش[\s‌]+مصنوعی|رگرسیون|طبقه[\s‌]*بندی|خطای[\s‌]+مدل/iu,
    ["programming-lab", "classifier", "plot-lab", "chart"],
    "For ML, use classifier for a single threshold question and computing-workbench evaluation-experiment to choose an operating point under a recall and false-positive constraint. Use a split independent of training when tuning. Use training-experiment to compare learning rates and choose when to stop on validation error, and training-trace to follow hidden-layer training. Label synthetic data. Treat an isolated trace as evidence for that case and metric."],
  [/\b(?:backend|back-end|api|distributed|systems? design|queues?|backpressure|latency|observability|service)\b|بک[\s‌-]*اند|(?<![\p{L}\p{M}])صف(?![\p{L}\p{M}])|طراحی[\s‌]+سیستم|سامانه[\s‌]+توزیع|تأخیر|تاخیر/iu,
    ["programming-lab", "canvas", "event-lab", "buffer-trace", "chart"],
    "For backend and architecture, use programming-lab service-queue for comparing backlog after a burst, event-lab for replay and idempotency, code-trace for a specific request branch, and canvas for connecting service components. Use demonstrate to follow a route and exercise for a verifiable edit. Limit editable parts to the decision. For an engineering constraint with a budget, use compare-lab or schedule-lab to make a tradeoff measurable. State how requests arrive and how service happens before asking the learner to choose a capacity."],
  [/\b(?:frontend|front-end|html|css|layout|breakpoints?|responsive|accessibility|components?|design tokens?)\b|فرانت[\s‌-]*اند|رابط[\s‌]+کاربری|چیدمان|واکنش[\s‌]*گرا|دسترس[\s‌]*پذیری/iu,
    ["programming-lab", "composed-scene", "focus-order", "palette-audit", "ux-scale", "inspect-lab"],
    "For frontend, use programming-lab responsive-grid for a concrete CSS breakpoint, focus-order for keyboard traversal, palette-audit for contrast, and a code task or composed-scene when changes to behavior or layout are the learning action. Supply the actual markup, CSS rule or focus order the learner will inspect."],
  [/\b(?:hardware|embedded|firmware|microcontrollers?|registers?|bit[- ]?mask|bitwise|assembly|logic gates?)\b|سخت[\s‌-]*افزار|میکروکنترلر|رجیستر|ثبات[\s‌]+پردازنده|ماسک[\s‌]+بیتی|اسمبلی/iu,
    ["programming-lab", "code-trace", "canvas", "diagram", "rc", "step-motion"],
    "For hardware and low-level work, use programming-lab bit-mask to predict a single flag update, a trace for register or instruction effects, and canvas or a circuit scene for physical connections and signals. Mark idealized models and name a bit number, unit or timing assumption where it affects the result."],
  [/\b(?:linux|unix|bash|shell|command line|git|docker|kubernetes|devops)\b|لینوکس|داکر/iu,
    ["transition-lab", "pipeline-lab", "code-trace", "decision-lab"],
    "For command-line work provide a copyable, read-only experiment on literal input. Show the exact lines entering and leaving each stage. Predict what breaks if two commands swap, then have the learner reproduce it locally with changed data. For Git use transition-lab to track working tree, index and commit separately. Never present a browser simulation as a real shell."],
  [/\b(?:state|reducer|promises?|async|race condition|react|queue|cache|traversal|scheduler|protocol|retry|retries)\b/iu,
    ["transition-lab", "event-lab", "code-trace"],
    "For a small evolving state use transition-lab to have learners apply events to fields. Give initial values and the update rule before play. Make one event intentionally leave a field unchanged. For a race, identify the winning request by start order before replaying arrivals. Use a trace instead for passive inspection."],
  [/\b(?:datasets?|data science|analytics|aggregation|grouping|group by|pandas|dataframe|reporting|grouped|metrics)\b/iu,
    ["table-lab", "cohort-lab", "trend-lab"],
    "Use table-lab to construct a grouped count, sum, mean or extremum from raw rows, optionally narrowing to one category. State what one row represents and the unit. For rates with unequal denominators count the right observations in cohort-lab or compute from totals in code. Never average group percentages by default."],
];

const authoring = {
  path: "Group decisions around a chapter result. Allocate extra steps to hard prerequisites, not familiar syntax. Follow constraints with a baseline, a failure case and an independent check. Keep explicit lengths.",
  activities: `Use the smallest tool that exposes the likely error. A tested code task needs no scene unless a distinct visual decision is essential. Trace state that changes. Connect nodes when topology matters. Let students vary a workload when comparing designs. Use depth for a spatial question (e.g. slicing a tensor). A sharp example alone beats a decorative chart or a slider that copies a number. Repeat a tool when a new constraint changes the reasoning. Honor text-only requests.`,
  layout: "Show one state change in a tiny trace or a runnable line. Put the exact contract in the editor. A tested function is the exercise. No redundant choice, recap or extra writing task.",
};

export const programmingSubject = {
  authoring(stage, profile, focus = "") {
    if (stage !== "activities") return authoring[stage];
    const examples = domainTools.filter(([cue]) => cue.test(focus)).map(([, , example]) => example);
    if (profile?.track === "arrays") examples.unshift("For arrays, array-lab covers indexed access, traversal, search, shifts and growth. Use algorithm-sort or binary-search when the learner should step through and inspect which elements moved or which search interval remains. Compare operation counts under a named workload and unit.");
    if (/\b(?:interviews?|leet[ -]?code|competitive programming)\b|مصاحبه|لیت[ ‌]?کد/iu.test(focus)) {
      examples.unshift("Use original problems. Move from a diagnostic to a baseline, a counterexample and an invariant. Require a fresh implementation, a learner-invented edge case and a time/space argument. Later mix patterns without naming the method. For system design change a workload and ask the learner to defend a tradeoff.");
    }
    return [authoring.activities, ...examples].join("\n");
  },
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
