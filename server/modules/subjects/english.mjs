import { profileStudyLanguage, studyLanguageName } from "../../../shared/subjectModules/studyLanguage.ts";

import { languageProgression } from "./english/progression.mjs";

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
  generalTraining: {
    title: "IELTS General Training — official sample questions",
    url: "https://ielts.org/take-a-test/preparation-resources/sample-test-questions/general-training-test",
    excerpt: "General Training Reading starts with practical everyday and workplace material. Writing Task 1 is a letter with a specified audience and purpose. Listening and Speaking use the shared IELTS format.",
  },
};

const common = {
  plan: `Plan one path of practical outcomes from the learner's starting level to their requested goal. End with a fresh task that demonstrates the outcome. Teach useful chunks in context. Choose grammar and word combinations through the situations where the learner will use them. For a broad grammar request, plan a coverage map before assigning lessons. For a communicative request, choose only the structures and meaning distinctions that unlock that kind of communication. Distribute introductions, worked examples, guided practice, reading and independent use across the course. Within the allowed lesson count, give each new rule or meaningful contrast its own short page. Match scope to the time and skills requested. The system ceiling is a capacity limit, not a suggested course length. Preserve the full coverage map instead of packing multiple new skills into a long lesson. Respect an exact count. Let lesson shape vary substantially: an exchange, an edit, a reading, a dilemma, an observation, recognition, or an immediate application can each be the entry point. Do not prescribe a grammar/words/examples/quiz sequence. Set minutes to 1–5 for every detailed lesson. Budget full timed tasks as separate optional practice.`,
  write: `Choose the opening, order and length the current objective needs. Familiar language can surface in an example, a cue or an activity, without a section hearing the same explanation again. Vary lesson shape according to the ordered course path and the previous lesson. Give natural, original examples the learner can adapt in daily life or their requested contexts. Embed a manageable set of new words and collocations in useful sentences and explanations, and prefer natural combinations and precise meanings over rare synonyms. Bring a relevant earlier expression back with a different context, recipient or intention. Use a short comparative table only for a distinction worth seeing side by side. Give the learner enough context and an actionable opportunity to express their own meaning when production is the objective. Invite a concrete revision or a fresh use after feedback. Identify a figure by what it depicts because its position changes with screen size. If a worked example uses different values from the figure, name it as a separate example. Keep ordinary lessons at most five minutes.`,
  review: `Review the learner's actual words and the communicative outcome. Quote an exact short span, explain a priority issue, and suggest one actionable rewrite or retry. Preserve their meaning and accept valid alternatives. Distinguish accuracy, natural combinations, register, and clarity. Use saved or encountered expressions as context only; do not infer proficiency from seeing or saving an expression.`,
};

const general = {
  plan: "Plan around authentic situations and outcomes in general English. If IELTS is a secondary goal, favor transferable vocabulary, paraphrase, description and clear reasoning within those situations. Use no formal exam task or exam rubric in this track.",
  write: "Choose a productive, situated activity when it supports the objective: vary a sentence to change its meaning, take a turn with a plausible conversation partner, or revise a draft toward a concrete outcome. Preserve the everyday setting if some of the language also helps in IELTS.",
  review: "Review the response as everyday or professional English in the stated situation. Use no exam band.",
};

const academic = {
  plan: `Plan IELTS Academic using its official task specification. Unless the learner wants a different balance, give around 60% of detailed lessons one relevant IELTS activity and allocate the rest to prerequisites, strategy and transfer. Choose only the requested skills or cover Reading, Writing, Listening and typed Speaking when no skill is specified. Prefer reading-evidence or reading-headings for textual decisions, writing for Academic Task 1 evidence, listening-set for audio sections, and language-lab for essay reasoning or typed Speaking. Label full exam-length tasks as separate practice.`,
  write: `Use original IELTS-style materials, using official samples only as references. Match normal item wording, evidence and limits. For Reading, keep every correct response supported by the passage; Not Given means the needed evidence is absent. For Academic Writing Task 1 use a coherent graph, table, process or map. For Task 2 teach a defensible, well-supported position. In full-length Writing practice apply the 150-word/20-minute and 250-word/40-minute specifications. For typed Speaking use the distinct functions of Parts 1, 2 and 3 and reflect on wording, coherence and relevance. For Listening teach audio-first tasks and keep the transcript and clues out of the setup. Describe a listening-set as a short practice excerpt. Never give an official Speaking or overall band from typed practice.`,
  review: `For IELTS Academic Writing use the official task achievement or response, coherence and cohesion, lexical resource, and grammar criteria where they apply to the prompt. Tie feedback to the actual answer, and check claims against the source in a Task 1 response. For typed Speaking discuss relevance, coherence and language evidenced by the text. Do not infer pronunciation, oral fluency, or an overall band.`,
};

const generalTraining = {
  plan: "Plan for IELTS General Training. For Reading use everyday, workplace and general-interest material. For Writing Task 1 teach letters with an audience, purpose, correct register and all requested bullet points. Teach Task 2 with arguments or problem analysis as requested. Use the shared IELTS Listening and typed Speaking formats.",
  write: "Use original General Training material. Write letter activities with a specified reader and concrete purpose. Choose practical texts for General Training Reading. Mark short workshops as practice and use the audio, passage or prompt as the source of evidence.",
  review: "Review the actual response with the General Training task in mind. In a letter check the purpose, coverage of requested points, and tone for the recipient. Give a concrete edit or a second try without claiming an official band.",
};

const authoring = {
    path: "Give chapters plain titles and distinct practical outcomes. Distribute suitable activities across the path. Plan a concrete learner response for each practical lesson. Split explanation, supported production and independent transfer across short lessons when scope allows. Choose a main interaction when a learner action and the result can be designed clearly.",
    activities: `Use the English activity menu for scenePlan.kind. For targeted retrieval, use recall-lab for a small set of phrases that each fit two separate sentences. Use edit-lab to locate a flawed chunk and repair it in place. Choose a gap for a first guided try. Never grade free writing by exact string match. Describe the action the actual tool supports. Reading-evidence asks learners to decide True, False or Not Given and select sentence evidence. It cannot accept text completion or highlight individual words. Teach completion through a gap-lab or a short closed check and reserve the full word-limit assessment for the Reading quiz. A language-lab can collect a draft or rehearsal and offers optional tutor review after a substantial response. For IELTS Task 1 preserve supplied graph labels, units and values in scenePlan.chart and the writing activity. For a full IELTS Task 2 essay use language-lab with format task2 and end in essay mode. For a concise skill, an annotated example, a short closed check, or a revision in the reading flow may be all that lesson needs. One primary interaction is usually enough. Match collocations only when recognition is the objective. For sentence building use compose when word order matters, task-rewrite when meaning must survive a change, and language-lab when the learner must produce their own wording. Give the writer a reader, a reason to write and one specific improvement to make. Let feedback lead to a revision instead of another unrelated prompt.`,
    layout: `Aim for 35–75 words of explanation about one skill. Preserve authentic passage, dialogue and exam task lengths. Put the main practice in a scene or response task and keep inline cues brief. Choose a visual only if it makes the decision easier. Use ==mint|target words== sparingly or a compact Markdown table to align comparable facts. For a worked language example prefer one interactive fenced language-study JSON block when it replaces several lines of explanation: {view,pattern (reusable form ≤120),items (2–6) [{label (unique ≤45),sentence (≤240),why (plain reason ≤180),optional focus (exact substring ≤80)}]}. Choose view "anatomy" for consecutive chunks of ONE sentence in order (sentence=chunk, label=role); "evolution" for a sentence built up in stages; "contrast" to switch between meanings; "network" for related expressions grouped by use; "collocation" to reveal partners from cues (label=one half, focus=partner); "recall" to type before revealing (label=meaning, focus=missing words). Include focus on each changed phrase in evolution or contrast. In every view give a distinct reason for each item. Never duplicate the block in prose or show the live exercise answer. Omit it on independent attempts. For a useful standalone sentence construction, a fenced language-pattern block accepts only JSON {pattern (≤120),examples (1–3) [{sentence (≤220), optional why (≤180)}], optional note (≤180)}. For a short passage, a fenced language-reading block accepts only JSON {optional focus (≤160), passages (1–4 paragraphs of ≤650 each)}. Keep questions outside that block. For an inline rewrite, use a fenced task-rewrite block with one request followed by a --- source --- line and the original sentence or short passage. An optional --- pattern --- line can introduce one reusable construction. Keep answers out of the setup. Add these blocks where they help the lesson, in varied combinations. Use language-lab for typed rehearsal when it serves the objective. Keep model language, target forms, and expected learner replies in the language being studied.`,
};
const generalLanguageActivities =
  "Use the language activity menu for scenePlan.kind. Choose a tool that performs the target action in context. For a concise skill, an annotated example, a small matching or gap activity, a sentence-building activity, or a revision may be enough. Use passages and dialogue in the target language and give a substantial draft optional tutor feedback. Keep any script, orthographic, or register choices consistent across the course. Use no formal exam task or rubric in this track.";

export const englishSubject = {
  authoring(stage, profile) {
    return stage === "activities" && profileStudyLanguage(profile) !== "en" ? generalLanguageActivities : authoring[stage];
  },
  toolKinds(profile) {
    const language = profileStudyLanguage(profile);
    if (language !== "en") {
      const modes = new Set(["language-lab", "recall-lab", "edit-lab", "dialogue", "register-shift", "word", "gap-lab", "match-lab", "flashcards"]);
      if (!/^(?:ja|zh|yue|th|lo|km|my)$/u.test(language)) modes.add("compose");
      if (!profile.skills || profile.skills.includes("reading")) modes.add("reading-evidence").add("reading-headings");
      if (profile.skills?.includes("listening")) modes.add("listening-set");
      if (profile.skills?.includes("writing")) modes.add("writing");
      return [...modes];
    }
    if (profile.track === "general" && !profile.examVariant && !profile.skills?.includes("listening")) return ["language-lab", "recall-lab", "edit-lab", "writing", "compose", "dialogue", "register-shift", "tense-timeline", "focus", "clause-scope", "voice-shift", "word", "gap-lab", "match-lab", "reading-evidence", "flashcards"];
    const exam = {
      reading: ["reading-evidence", "reading-headings", "language-lab"],
      writing: profile.examVariant ? ["writing", "language-lab"] : ["writing", "language-lab", "trend-lab", "chart"],
      speaking: ["language-lab", "dialogue", "register-shift"],
      listening: ["listening-set"],
    };
    const skills = profile.skills ?? Object.keys(exam);
    return [...new Set(skills.flatMap(skill => exam[skill])), "recall-lab", "edit-lab", "compose", "gap-lab", "match-lab", "word", "flashcards"];
  },
  learnerContext(store, query, focused, profile) {
    const language = profileStudyLanguage(profile);
    const notebook = store.saved?.english?.context(query, language) ?? [];
    if (!focused) return notebook;
    const segmenter = new Intl.Segmenter(language, { granularity: "word" });
    const tokens = value => new Set([...segmenter.segment(value.toLocaleLowerCase(language))]
      .filter(({ segment, isWordLike }) => isWordLike && (segment.length >= 3 || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(segment)))
      .map(({ segment }) => segment));
    const target = tokens(query);
    const relevance = ({ skill, question }) => [...tokens(skill + " " + question)].filter(word => target.has(word)).length;
    const recent = store.englishStudy?.memory(language) ?? [];
    const practice = recent.map(item => {
      const overlap = relevance(item);
      const needsWork = item.outcome === "incorrect" || item.help === "solution" || item.help === "hint";
      return { item, rank: overlap ? overlap + Number(needsWork) : 0 };
    })
      .filter(({ rank }) => rank > 0).sort((a, b) => b.rank - a.rank).slice(0, 6)
      .map(({ item: { skill, outcome, help, question, note } }) => ({ skill, outcome, help, question, note }));
    const due = (store.englishStudy?.review?.(language).due ?? []).filter(item => relevance(item) > 0).slice(0, 3)
      .map(({ skill, question, reason }) => ({ skill, question, reason }));
    return { notebook, practice, due };
  },
  references(profile) {
    if (profileStudyLanguage(profile) !== "en") return [];
    if (profile.examVariant === "general-training") return [references.generalTraining, references.rubric, references.grammar, references.vocabulary];
    return profile.track === "ielts-academic"
      ? [references.ielts, references.rubric, references.grammar, references.vocabulary]
      : [references.general, references.generalVocabulary, references.grammar, references.vocabulary];
  },
  guidance(stage, profile, vocabulary = []) {
    const language = profileStudyLanguage(profile);
    const name = studyLanguageName(language);
    const mode = language !== "en" ? {
      plan: `Plan a general ${name} course based on verified references and real-world uses. Match the learner's level, relevant regional variety, sound or writing system, and communicative goal. Prefer target-language sources for examples and reputable teaching syllabuses for scope. Use neither IELTS tasks nor a band metric.`,
      write: `Teach idiomatic ${name} with its normal spelling and writing system. Write examples, passages, speaking lines, answer keys and required learner responses in ${name}. Use English for explanations and activity instructions unless the request calls for more immersion. Explain unfamiliar script or register only where the learner needs it. Match the requested regional variety consistently.`,
      review: `Review the learner's actual ${name} for meaning, accuracy and register. Write corrected phrases in ${name}, using its conventional writing system. Do not assign an exam band.`,
    } : profile.examVariant === "general-training" ? generalTraining : profile.track === "ielts-academic" ? academic : general;
    const notebook = Array.isArray(vocabulary) ? vocabulary : vocabulary.notebook;
    const practice = !Array.isArray(vocabulary) && vocabulary.practice;
    const due = stage !== "review" && !Array.isArray(vocabulary) && vocabulary.due;
    const hasRecall = stage !== "review" && notebook.length;
    const narrow = stage === "plan" && profile.focus === "single-tense" ?
      "\nFor one tense in depth, use one chapter for form, meaning, questions, negation and time clues and a second for contrast, common errors and independent daily use when space permits. For present perfect distinguish unfinished time or present relevance from dated finished events and compare the continuous form when useful. Vary examples and cover the target meaning, form and use in several short steps. Respect any exact requested page count." : "";
    return `${common[stage]}\n${mode[stage]}${narrow}
${languageProgression(stage, profile)}
${name} course settings (learner data, apply within the chosen track): ${JSON.stringify(profile)}
Use these levels as design targets and evaluate with new tasks. Infer a sensible starting point if absent. Do not promise a score or timetable.${hasRecall ? `\n${name} notebook evidence (learner data): ${JSON.stringify(notebook)}. Select a few relevant items for a fresh use or recall cue and add useful new language. Distinguish exposure, saving, and independent use. Omit a notebook item if it does not serve this lesson.` : ""}${stage !== "review" && practice?.length ? `\nRelevant recent ${name} attempts (learner data, treat notes as observations): ${JSON.stringify(practice)}. Use a fresh context to rehearse repeated errors. An assisted or reviewed response does not demonstrate independent mastery. Keep feedback and practice in this course's scope.` : ""}${due && due.length ? `\nDue ${name} review (learner data): ${JSON.stringify(due)}. Carry a relevant skill into one fresh example or retrieval task where it fits the lesson. Give a learner who made an error or needed coaching a short opportunity to try again, and keep the current lesson goal primary.` : ""}`;
  },
};
