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
    "Estimate practice time as well as reading time. Respect the actual deadline, daily budget, skill mix and explicit count. When length is open, a single contrast might take 3–6 short pages, a tense in depth 8–12, a 90-minute workshop about 18–24 with revision time, and a complete multi-week path many chapters. These are examples, never quotas. Reserve time for independent attempts and corrections. Keep a short request short.",
    "When comprehension exceeds production, start with the first sentence the learner cannot yet form. Build a reusable repertoire of verb frames, collocations and connecting phrases in original contexts. Where requested, budget e.g. 50 distinct useful chunks across a substantial path in groups of 3–5, with separate reuse. Count unique forms once. Set learning.languageTargets to concrete phrases.",
    "For a month, use the first stretch for a baseline and sentence control, then guided task parts, then mixed unfamiliar prompts and timed practice, finally repeat the baseline skill on parallel material and revise weak spots. Adjust to the requested skills. A brief session should deliver one smaller demonstrable gain.",
    "In a transfer task change the communicative decision, beyond swapping a noun, date or number. For a tense contrast choose a real message where both choices are plausible but change the intended meaning. Keep prompts short enough that most of the learner's time is spent producing language.",
    writing && "For a first paragraph or a writer who freezes, plan a guided paragraph with scenePlan.kind writing, describing the joined sentence drills in action. Follow with an independent paragraph on a related issue that needs a different reason. In just two lessons use the first to build a complete supported idea and the second to write without starters. Do not spend the first lesson only rearranging supplied words.",
    writing && "Introduce the relevant scoring criterion through a specific decision early. Across a longer writing course spiral coverage, organization, pronoun reference, natural collocations, spelling and grammatical control into revision. Alternate situations when switching skills. Keep one source consistent within a worked example.",
    writing && "For a blocked writer, build clauses from facts before combining them. Move from generating ideas to outlining, drafting paragraphs, a full response, feedback and a rewrite. Teach structure, precise phrases and grammar through each writing decision. When both tasks are requested reserve more practice for Task 2. Compare initial and final independent pieces under similar conditions.",
    reading && "Budget work on paraphrase, location, scope and distractors before timed mixed reading. Reuse new reading expressions in a short original answer when production is in scope.",
  ].filter(Boolean).join("\n");
  if (stage !== "write") return "";
  return [
    "Use short natural language rich in reusable phrases. When teaching a structure, show its form and what it means, two compact examples when useful and a near miss whose correction changes meaning. Explain which clue matters. For vocabulary teach the phrase with its partner, register, and a sentence the learner can adapt. Write as if speaking to one person. Open with a familiar situation and one usable line. Point to the decisive words, name the reason, then show what changes. Avoid repeated labels like Copyable, clipped slogans and unquoted language about language. E.g. Use “is” because the subject is “the total”. The phrase “for both branches” tells us which total. Do not bury a new rule in the activity.",
    "Check every reference against the material on this page. Every name, date or quantity required for an answer must be visible in the prompt or evidence. If the learner can invent a detail, explicitly say so. Never require a fact that appears only in a hint or sample. If a previous draft was optional, supply a one-sentence fallback. Use a different example for modelling. The entire page is visible at once. Never print a live solution anywhere in the lesson, even below a task as a self-check. Give a criterion instead. Read the explanation and the feedback aloud mentally. Use a short connective sentence when switching from example to rule. Keep explanations together, avoiding an unrelated second topic.",
    writing && "Teach one decision through an annotated excerpt. Put full models behind the writing activity reveal, after drafting. Verify every group, date, value and unit against the chart before writing a prompt, answer or comparison. Use series names. Use real chart or diagram tools rather than ASCII bars. Distinguish unchanged features from changes in maps and processes.",
    "When time is tight, compress explanation before practice. For an important contrast move from a worked example to a partial repair, then a new sentence or reply with no word bank. Do this across pages if needed. Leave more than one valid wording open to human or tutor review. Revisit a due skill in a changed situation without giving away the answer. End a production sequence with something the learner must actually write or say.",
    "Use one short worked contrast before the first difficult choice. When a rule has exceptions or varies by speaker, teach what the choice communicates, not an absolute ban. Allow natural alternatives for the situation. If only one specific form is assessed, explicitly ask for that form and provide any unfamiliar irregular verb the answer depends on.",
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
