// A planning budget is advice. Explicit lesson counts and teaching language are
// still governed by the common course contract, including chapter expansion.
export function languageProgression(stage, profile) {
  const exam = profile.track === "ielts-academic" || profile.examVariant;
  const wants = skill => !profile.skills?.length || profile.skills.includes(skill);
  const writing = exam && wants("writing");
  const reading = exam && wants("reading");
  if (stage === "review") return [
    "Separate what the learner independently expressed from what the prompt supplied. Give one specific next attempt that changes the context. For a fragment assess only the skill it shows.",
    writing && "Identify the highest-impact gap using the applicable Writing criteria. If the idea is weak, ask for the missing mechanism or an example before polishing grammar. For a revision, check whether the original issue actually changed. For a complete response at a Band 7 target, check coverage, a clear overview or a maintained position, logical development, precise word combinations and recurring grammar problems. Explain what is already effective and which edit to practise on a parallel task. A short drill cannot establish a band.",
  ].filter(Boolean).join("\n");
  if (stage === "plan") return [
    "Estimate reading, attempts and revisions against the learner’s actual time budget. A short session needs one clear gain. For a long path first test a representative skill, then revisit it on parallel material. Allocate more time to generating and repairing language than to reading instructions.",
    "When understanding outpaces use, start with the first sentence the learner cannot yet produce. Put 2–4 useful word combinations in learning.languageTargets when relevant. Count distinct forms once, plan a later recallFrom in a new situation and revisit weak forms before expanding the set. Protect requested vocabulary coverage.",
    "Make independent use change a real decision. A different time reference may change the verb, a different reader may change the register. A new name alone changes neither.",
    writing && "For a hesitant writer start with a supported paragraph. Choose scenePlan.kind writing and describe the joined sentence drills in action. Follow with an unprompted paragraph requiring a different reason. Across longer paths teach idea generation, organization, reference, collocation and grammar through revisions before a timed response. When both tasks are requested leave more practice for Task 2.",
    reading && "Budget work on paraphrase, location, scope and distractors before timed mixed reading. Reuse new reading expressions in a short original answer when production is in scope.",
  ].filter(Boolean).join("\n");
  if (stage !== "write") return "";
  return [
    "Use short, natural sentences. Open with a real intention, show which words carry it and explain why. Teach choices as changes in meaning.",
    (!profile.targetLanguage || profile.targetLanguage === "en") && "For example, ‘The total for both branches is up.’ Use ‘is’ because the subject is ‘the total’. A later exercise could ask about two separate totals.",
    "Keep every required fact visible. Supply unfamiliar forms, flag invented details as optional and give a fallback if a previous draft might be missing. Give hints that direct attention to the clue. Explain one effect of the answer in feedback. Only exact-check a clearly bounded phrase with natural variants.",
    "In language-lab a short sequence can shift from retrieval to a new reply or rewrite in one setting. Each task should fit on one line. Use patterns only while guiding. Keep independent prompts free of starters and include their hidden sample. Use a reply only for an actual conversation.",
    writing && "Model one decision on a separate excerpt. Verify each figure against labels, units and dates. For processes and maps distinguish stable features from changes. Keep full models behind the sample reveal.",
    writing && "Teach idea generation concretely. For Task 2 take one clear position, give a reason, trace its effect on a specific person or group and test it with a relevant example or exception. Show a weak line and one purposeful edit. Vary question types. For the guided paragraph use a writing scene with format paragraph, joinDrills:true and three connected drills (claim, mechanism, example). Each drill asks for one complete sentence. Give one short reusable English opener or collocation in pattern. Sample sentences must combine into a coherent paragraph. Avoid joinDrills and supplied answers on independent tasks. The learner assembles their own sentences, then edits for flow. Follow with a fresh unaided paragraph before an essay. Use short self-checks for coverage, paragraph purpose, word combinations and sentence control. Give a rewrite target after comparison.",
    writing && !profile.examVariant && "When available, use trend-lab to separate biggest change from highest final value before an independent report. For Academic Task 1, read units and dates, choose the broad pattern and a meaningful exception, group relevant comparisons, then select figures to support them. Contrast 'rose by' with 'rose to' only when warranted. Teach a separate route for maps and processes. Keep unsupported causes out.",
    reading && "Model one search by following a paraphrase to its evidence, explaining why a tempting keyword fails. Contrast missing evidence with contradiction. Teach headings by paragraph purpose. For completion, predict part of speech, check the word limit and verify against the source. Use unseen text for the learner's attempt.",
    wants("speaking") && "Where speaking is requested, rehearse a short natural answer, change one fact, then respond aloud to a new follow-up without looking. Assess only what the interface can observe.",
  ].filter(Boolean).join("\n");
}

// Supply earlier targets even beyond the rolling chapter window. Select across
// increasing distances and prefer unrehearsed lessons. This is exposure, not a
// claim that someone has already mastered the material.
export function recallCandidates(lessons, before) {
  const used = new Set(lessons.slice(0, before).map(lesson => lesson.learning?.recallFrom));
  const selected = [];
  const forms = new Set();
  for (const [min, max] of [[2, 5], [6, 14], [15, 34], [35, before]]) {
    for (const seen of [false, true]) {
      let found = false;
      for (let distance = min; distance <= Math.min(max, before); distance++) {
        const number = before - distance + 1;
        const lesson = lessons[number - 1];
        if (lesson.deferred || used.has(number) !== seen) continue;
        const fresh = lesson.learning?.languageTargets?.filter(term => !forms.has(term.toLowerCase())).slice(0, 4);
        if (!fresh?.length) continue;
        fresh.forEach(term => forms.add(term.toLowerCase()));
        selected.push({ number, forms:fresh });
        found = true;
        break;
      }
      if (found) break;
    }
  }
  return selected;
}
