import { inferCourseSubject } from "../../../shared/practice/courseSubject.ts";
import { interactionModuleEnabled } from "../practice/interactionAvailability.mjs";

const profiles = {
  computing: {
    plan: "Sequence one runnable example, a trace or small repair, boundary cases, and an independent build. For a bounded implement-or-debug lesson in Python or JavaScript, set learning.runnableExercise to python or javascript. Put the editor and tests in a task block. Use canvas for a data path the learner can change; use algorithm-sort, binary-search or code-trace for changing state or cost. Give an early runnable investigation using deterministic inputs or local stubs when behavior can be reproduced. State the runtime and include a boundary case.",
    write: "Trace actual values on a named input, explain the decision that moves the state, then let the learner edit or debug a different case. Put the main editable Python/JavaScript exercise and its tests in a task block even if an older plan also specifies a scene. Give normal, boundary and counterexample cases where meaningful. Explain complexity and runtime assumptions when they affect the lesson’s decision or are a learning goal.",
    review: "Test one concrete input mentally against the submitted code, identify the first wrong state or missing guarantee, and suggest a small edit or test. Distinguish observed output from inferred behavior.",
  },
  ai: {
    plan: "Start with a concrete prediction or generation task, data and a baseline. Move through training or prompting, evaluation on new cases, error analysis and a tradeoff. Include a measured deliverable such as a confusion matrix or a reproducible evaluation set. Use editable task blocks in the lesson body for implementation and tests; use a scene only for a separate visual model or investigation.",
    write: "Give a small inspectable dataset or examples with a declared split. Work one metric or prediction by hand, change one variable, and ask what the metric misses. Contrast training performance and held-out behavior and state assumptions of every reported number.",
    review: "Check data leakage, baseline, metric denominator and the user's interpretation of errors wherever relevant. Ask for a targeted evaluation that would test a claim.",
  },
  language: {
    plan: "Start from a communicative outcome and the target register, level and variety. Teach useful chunks in context. Group words and collocations by everyday situation. Space retrieval across lessons with a new cue or context, then have the learner use the form in their own sentence or response. For substantive writing plan 6–10 useful forms, with at least three sentence patterns serving different jobs. For a broad IELTS course identify the Academic or General Training variant and plan Listening, Reading, Writing and Speaking, with guided and independent work in each. For a focused request stay on the selected skill. In Listening separate gist, a changed detail, and note completion; in Reading use decisions with evidence. Practise parts independently before combining them. Use short Task 1 drills for evidence selection, overview and numerical comparison before a full report where in scope.",
    write: "Teach a useful pattern in two or more natural contexts before asking the learner to use it. Show what changing a word, grammar choice or register does to the listener. Include plausible near misses and independent retries with different contexts. Use language-lab retrieve for bounded phrases with natural variants, write/rewrite/speak for open production, and bring one earlier phrase back with a fresh cue. Use listening-set for several decisions from one recording, with a precise spoken clue for each answer. For IELTS Task 1 teach key-feature selection as well as comparisons; align axes, units and figures with every claim. For Task 2 connect a position, reason and concrete support, including concessions only when useful. Distinguish a short personal answer, a sustained Part 2 response and a reasoned Part 3 response if teaching Speaking. Contrast a common wording error with a precise revision. Keep the examples in the target language.",
    review: "Respond in the teaching language. Quote the learner's wording, preserve their meaning, and distinguish grammar, natural usage, register and task achievement. In a chart response verify the claim against the visible figures before polishing it. For open language consider valid alternatives.",
  },
  mathematics: {
    plan: "Order representation, worked example, invariant or proof, then unseen transfer. Choose a diagram, movable construction or spatial model based on the invariant the learner needs to test. Include the prerequisite that enables each formal step and one case where an assumption matters.",
    write: "Start with a numerical, visual or geometric example, then translate it to symbols. Explain why each pivotal step follows. Give a boundary or counterexample and a fresh problem. State domains and equality conditions explicitly.",
    review: "Find the first unjustified step, check the domain and whether the answer satisfies the original conditions. Give a cue the learner can use to finish.",
  },
  physics: {
    plan: "Move from an observable phenomenon to an idealized model, changing a single parameter, checking a limiting case and applying the same law in a new situation.",
    write: "Choose a system and sign convention before computing. Sketch or annotate what changes, state units and assumptions, check limiting behavior, then connect the number to the phenomenon.",
    review: "Check sign, dimensions and assumptions before interpreting the result. Point to a measurable prediction or counterexample.",
  },
  engineering: {
    plan: "Anchor the course in a design brief with requirements, constraints, modelling, measurement, failure and a justified iteration. Use low-risk simulation when useful.",
    write: "Use a concrete design decision, an annotated schematic or system diagram and a prediction. Compare measured or simulated outputs in units, explain tolerance, tradeoffs and model limits, and ask for a redesign under a changed constraint.",
    review: "Check the requirement, the model or measurement and the tradeoff that supports the design decision. Identify one test that would disconfirm it.",
  },
  astronomy: {
    plan: "Start with an observation, identify the relevant scale and reference frame, infer a model, then test it on a second observable or a different system.",
    write: "Use labelled scale and time units. Separate what can be observed from what is inferred; distinguish a geometric diagram from a time simulation. Give a prediction and a realistic uncertainty or model limit.",
    review: "Check the frame, scale and observables. Distinguish geometric reasoning from dynamical claims and name a measurement that would discriminate.",
  },
  music: {
    plan: "Connect listening to notation and a reachable performance. Plan a usable first action on the instrument, then a short pattern, one technique and an independent variation. Match the visual to the actual playing surface or gesture and use clear reference tones, notation or timing.",
    write: "Pair one thing to listen for with one thing to play. Give an audible or notated model, explicit counting/fingering where relevant, then invite a comparison or fresh phrase. On a guitar score connect the selected note to its duration, string and fret. Rehearse slowly, then look away and reproduce a changed pattern. Give a check for timing or pitch, plus a smaller retry. Identify staff, TAB strings, tuning and sounding pitch when applicable.",
    review: "Use the notes, notation or stated performance evidence available. Give one concrete adjustment to timing, fingering, pitch or phrasing without claiming to have heard a recording.",
  },
  arts: {
    plan: "Organize around a brief, a comparison of alternatives and an original revision or audit. For UX/HCI, include a user task, accessibility and evaluation with evidence. Use canvas in layout mode when learners should move elements to compare alignment or grouping, or choose scale, palette, focus order or feedback for a focused tradeoff.",
    write: "Use a real composition, mock interface or brief. Change one visual or interaction variable at a time, compare consequences, and invite a defence or redesign. Separate measured contrast or reading order from a hypothesis about users. Name the evidence and the scope of any standard.",
    review: "Tie the critique to the brief, audience and a visible choice. Ask for one specific revision and a way to compare it against the original.",
  },
  humanities: {
    plan: "Sequence a concrete question, primary evidence, interpretation, a plausible counterinterpretation and a supported independent argument. Include source context, vocabulary and disciplinary method.",
    write: "Make a short evidence-led case. State whose perspective or assumptions are represented, separate a documented fact from an interpretation, and present a serious alternative. Use dates and quotations only when supported. Ask for a claim backed by a specific passage or example.",
    review: "Check the link between claim and evidence, whether the source supports the inference, and the strongest plausible objection. Do not invent a source or quotation.",
  },
};

const general = {
  plan: "Choose the subject's own methods, prerequisites and evidence. Plan an observable application that users of this subject would recognize.",
  write: "Use a worked example and an independent application from this subject. Explain why the method works, where the evidence comes from and when it stops applying.",
  review: "Use the supplied task, evidence and the subject's own standards. Identify one actionable next step.",
};

export function pedagogy(stage, title, goal, subject) {
  const inferred = inferCourseSubject(title, goal, subject);
  const specialist = inferred === "ai" ? "computing" : inferred;
  if (["language", "music", "computing"].includes(specialist) && !interactionModuleEnabled(specialist)) return general[stage];
  const profile = profiles[inferred] ?? general;
  return profile[stage];
}
