const references = {
  grammar: {
    title: "Cambridge Grammar for IELTS — syllabus",
    url: "https://assets.cambridge.org/97805216/04628/frontmatter/9780521604628_frontmatter.pdf",
    excerpt: "A grammar syllabus ordered from time reference and noun phrases through modality, clause combinations, voice and reporting. Use its coverage to check gaps and author original teaching material.",
  },
  vocabulary: {
    title: "Cambridge Vocabulary for IELTS — syllabus",
    url: "https://assets.cambridge.org/97805217/09750/toc/9780521709750_toc.pdf",
    excerpt: "A topic-based vocabulary syllabus with everyday and academic contexts plus writing and language-building units. Use frequency and usefulness in the learner’s context when choosing phrases.",
  },
  general: {
    title: "British Council LearnEnglish — grammar and examples",
    url: "https://learnenglish.britishcouncil.org/free-resources/grammar",
    excerpt: "Level-organized grammar explanations and contextual practice from A1 through C1. Use as a scope reference for natural, productive examples.",
  },
  generalVocabulary: {
    title: "British Council LearnEnglish — vocabulary in context",
    url: "https://learnenglish.britishcouncil.org/free-resources/vocabulary/b1-b2",
    excerpt: "B1–B2 vocabulary activities organized by real topics and contexts. Use original examples to teach reusable combinations, everyday phrasing and precise differences in meaning.",
  },
  ielts: {
    title: "IELTS Academic — official sample questions",
    url: "https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test",
    excerpt: "Official Academic samples demonstrate Reading question types and wording, Writing Task 1 and Task 2, and the three Speaking parts. Link to the official material for reference or further practice. Create original passages, datasets and questions for Vulcan.",
  },
  rubric: {
    title: "IELTS — official scoring criteria",
    url: "https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail",
    excerpt: "Writing uses task achievement or response, coherence and cohesion, lexical resource, and grammatical range and accuracy. Speaking also requires oral fluency and pronunciation evidence. An overall IELTS score includes all four skills.",
  },
};

const common = {
  plan: `Plan one path of practical outcomes from the learner's starting level to their requested goal. End with a fresh task that demonstrates the outcome. Teach useful chunks in context. Choose grammar and word combinations through the situations where the learner will use them. For a broad grammar request, plan a coverage map before assigning lessons. For a communicative request, choose only the structures and meaning distinctions that unlock that kind of communication. Distribute introductions, worked examples, guided practice, reading and independent use across the course. Let lesson shape vary substantially: an exchange, an edit, a reading, a dilemma, an observation, recognition, or an immediate application can each be the entry point. Do not prescribe a grammar/words/examples/quiz sequence. Set minutes to 1–5 for every detailed lesson. Budget full timed tasks as separate optional practice.`,
  write: `Choose the opening, order and length the current objective needs. Familiar language can surface in an example, a cue or an activity, without a section hearing the same explanation again. Vary lesson shape according to the ordered course path and the previous lesson. Give natural, original examples the learner can adapt in daily life or their requested contexts. Embed a manageable set of new words and collocations in useful sentences and explanations, and prefer natural combinations and precise meanings over rare synonyms. Bring a relevant earlier expression back with a different context, recipient or intention. Use a short comparative table only for a distinction worth seeing side by side. Give the learner enough context and an actionable opportunity to express their own meaning when production is the objective. Invite a concrete revision or a fresh use after feedback. Identify a figure by what it depicts because its position changes with screen size. If a worked example uses different values from the figure, name it as a separate example. Keep ordinary lessons at most five minutes.`,
  review: `Review the learner's actual words and the communicative outcome. Quote an exact short span, explain a priority issue, and suggest one actionable rewrite or retry. Preserve their meaning and accept valid alternatives. Distinguish accuracy, natural combinations, register, and clarity. Use saved or encountered expressions as context only; do not infer proficiency from seeing or saving an expression.`,
};

const general = {
  plan: "Plan around authentic situations and outcomes in general English. If IELTS is a secondary goal, favor transferable vocabulary, paraphrase, description and clear reasoning within those situations. Use no formal exam task or exam rubric in this track.",
  write: "Choose a productive, situated activity when it supports the objective: vary a sentence to change its meaning, take a turn with a plausible conversation partner, or revise a draft toward a concrete outcome. Preserve the everyday setting if some of the language also helps in IELTS.",
  review: "Review the response as everyday or professional English in the stated situation. Use no exam band.",
};

const academic = {
  plan: `Plan IELTS Academic using its official task specification. Unless the learner wants a different balance, give around 60% of detailed lessons one relevant IELTS activity and allocate the rest to prerequisites, strategy and transfer. Choose only the requested skills or cover Reading, Writing and typed Speaking practice when no skill is specified. Prefer reading-evidence or reading-headings for textual decisions, writing for Academic Task 1 evidence, and language-lab for essay reasoning or typed Speaking. Label full exam-length tasks as separate practice.`,
  write: `Use original IELTS-style materials, using official samples only as references. Match normal item wording, evidence and limits. For Reading, keep every correct response supported by the passage; Not Given means the needed evidence is absent. For Academic Writing Task 1 use a coherent graph, table, process or map. For Task 2 teach a defensible, well-supported position. In full-length Writing practice apply the 150-word/20-minute and 250-word/40-minute specifications. For typed Speaking use the distinct functions of Parts 1, 2 and 3 and reflect on wording, coherence and relevance. Listening is outside this version's course track. Never give an official Speaking or overall band from typed practice.`,
  review: `For IELTS Academic Writing use the official task achievement or response, coherence and cohesion, lexical resource, and grammar criteria where they apply to the prompt. Tie feedback to the actual answer, and check claims against the source in a Task 1 response. For typed Speaking discuss relevance, coherence and language evidenced by the text. Do not infer pronunciation, oral fluency, or an overall band.`,
};

export const englishSubject = {
  authoring: {
    path: "Give chapters plain titles and distinct practical outcomes. Distribute suitable activities across the path. Choose a main interaction when a learner action and the result can be designed clearly.",
    activities: `Use the English activity menu for scenePlan.kind. Describe the action the actual tool supports. Reading-evidence asks learners to decide True, False or Not Given and select sentence evidence. It cannot accept text completion or highlight individual words. Teach completion through a gap-lab or a short closed check and reserve the full word-limit assessment for the Reading quiz. A language-lab can collect a draft or rehearsal and offers optional tutor review after a substantial response. For IELTS Task 1 preserve supplied graph labels, units and values in scenePlan.chart and the writing activity. For a full IELTS Task 2 essay use language-lab with format task2 and end in essay mode. For a concise skill, an annotated example, a short closed check, or a revision in the reading flow may be all that lesson needs. One primary interaction is usually enough.`,
    layout: `Use the available lesson formats in any order. For a useful standalone sentence construction, a fenced language-pattern block accepts only JSON {pattern (≤120),examples (1–3) [{sentence (≤220), optional why (≤180)}], optional note (≤180)}. For a short passage, a fenced language-reading block accepts only JSON {optional focus (≤160), passages (1–4 paragraphs of ≤650 each)}. Keep questions outside that block. For an inline rewrite, use a fenced task-rewrite block with one request followed by a --- source --- line and the original sentence or short passage. An optional --- pattern --- line can introduce one reusable construction. Keep answers out of the setup. Add these blocks where they help the lesson, in varied combinations. Reserve typed Speaking for the language-lab or a dedicated exam rehearsal. Keep examples and practice replies in English.`,
  },
  toolKinds(profile) {
    if (profile.track === "general") return ["language-lab", "compose", "dialogue", "register-shift", "tense-timeline", "focus", "clause-scope", "voice-shift", "word", "gap-lab", "match-lab", "reading-evidence", "flashcards"];
    const exam = {
      reading: ["reading-evidence", "reading-headings"],
      writing: ["writing", "language-lab", "chart"],
      speaking: ["language-lab", "dialogue", "register-shift"],
    };
    const skills = profile.skills ?? Object.keys(exam);
    return [...new Set(skills.flatMap(skill => exam[skill])), "compose", "gap-lab", "match-lab", "word", "flashcards"];
  },
  learnerContext(store, query) {
    return store.saved?.english?.context(query) ?? [];
  },
  references(profile) {
    return profile.track === "ielts-academic"
      ? [references.ielts, references.rubric, references.grammar, references.vocabulary]
      : [references.general, references.generalVocabulary, references.grammar, references.vocabulary];
  },
  guidance(stage, profile, vocabulary = []) {
    const hasRecall = stage !== "review" && vocabulary.length;
    return `${common[stage]}\n${(profile.track === "ielts-academic" ? academic : general)[stage]}
English course settings (learner data, apply within the chosen track): ${JSON.stringify(profile)}
Use these levels as design targets and evaluate with new tasks. Infer a sensible starting point if absent. Do not promise a score or timetable.${hasRecall ? `\nEnglish notebook evidence (learner data): ${JSON.stringify(vocabulary)}. Select a few relevant items for a fresh use or recall cue and add useful new language. Distinguish exposure, saving, and independent use. Omit a notebook item if it does not serve this lesson.` : ""}`;
  },
};
