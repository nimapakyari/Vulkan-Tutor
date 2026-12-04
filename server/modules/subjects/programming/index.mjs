const guidance = {
  plan: "Sequence concrete programming decisions and name their prerequisites. Plan one measurable skill per lesson. Introduce the model, then provide guided practice and transfer with a fresh input. For a requested fixed length, narrow the scope to the strongest useful progression. Start with behavior and state before syntax or engineering tradeoffs. Scope security courses to defensive design, secure coding, monitoring and verification of controls.",
  write: "Open with one concrete input and decision. Explain the behavior in short prose. Give guided practice with feedback and independent transfer with new inputs or a new boundary case. Explain observable state changes, expected output and relevant invariants. Use runnable cases for implementation exercises supported by the lesson runner. For architecture, state workload assumptions and let learners inspect consequences. For security, use fictional systems and focus on defensive reasoning, safe configuration, and verifying controls.",
  review: "Start from the learner's submitted action, code, tests or artifact. Identify the first meaningful mismatch or tradeoff and support it with the observed result. Accept equivalent correct choices. Suggest one retry or test without revealing a solution before an attempt. Distinguish model feedback from the result of a deterministic check.",
};

const computingTools = ["code-trace", "algorithm-sort", "binary-search", "buffer-trace", "event-lab", "classifier",
  "canvas", "composed-scene", "diagram", "chart", "plot-lab", "step-motion"];

const authoring = {
  path: "Group micro-lessons into chapters with a practical outcome. Keep each page focused on one skill and sequence the decisions from prerequisites to transfer. Use visual placement, code tracing, testing, or observation when the skill benefits from seeing actual state.",
  activities: "Plan a guided attempt and a fresh independent attempt around the same skill. For an array concept supported by array-lab, use two numbered slots of the same kind and name the action and visible consequence. For other skills select suitable available computing tools, a runnable inline code task, or an evidence-based decision. Use bounded examples with predictable outputs.",
  layout: "Use a tight description, concrete worked input, and short task introductions. Put cues beside the relevant activity. Follow logical reading order and disclose a solution after the learner can try the fresh case.",
};

export const programmingSubject = {
  authoring: stage => authoring[stage],
  toolKinds(profile) {
    return profile.track === "arrays" ? ["array-lab", ...computingTools] : computingTools;
  },
  learnerContext: () => [],
  references: () => [],
  guidance: (stage) => guidance[stage],
};
