import { lessonPracticeParts } from "../../../shared/practice/slots.ts";
import { activityDesignGuidance } from "../../../shared/practice/activityDesign.ts";
import { availableInteractionKinds, isInteractionAvailable } from "./interactionAvailability.mjs";
import { availableMediaDirections, diagramObjects, mediaPlaybackDirections, recipeRegistry } from "./recipeRegistry.mjs";
import { subjectToolKinds } from "../subjects/index.mjs";
import { studyLanguageName } from "../../../shared/subjectModules/studyLanguage.ts";
import { boards, matchingBoards } from "./boards/catalog.mjs";

// Keep planning cheap: every topic sees the action menu; detailed schemas follow the selected kinds.
const actionMenu = [
  ...boards.map(({kind,action}) => [[kind],action]),
  [["cascade-lab"], "Predict a downstream change from one input through 2–4 linked steps, first guided then independently. Use arithmetic or categorical rules, e.g. batches → cost or subject → pronoun → verb"],
  [["transition-lab"], "Act out 2–6 events by updating a small set of live values. Carry each verified state forward, e.g. Git snapshots, batch updates, cache or traversal states"],
  [["trend-lab"], "Select evidence across two periods, distinguishing final levels from changes before writing a comparison"],
  [["recall-lab"], "Type useful phrases twice, first in context and later in new sentences from memory"],
  [["edit-lab"], "Locate the flawed chunk in a sentence, then replace it in place"],
  [["illustration"], "Make or inspect a recognizable object. Mix measured parts, drag precise curve handles, adjust a silhouette, or edit and replay poses"],
  [["composed-scene"], "Compose geometric marks, selectable targets and linked readings. Use depth when viewing another layer or orientation exposes the evidence"],
  [["table-lab"], "Filter records by tapping a value and choose a column and aggregation to produce a live grouped report"],
  [["plot-lab"], "Read scatter coordinates, rank values, compare intervals, or compare paired changes with slopes"],
  [["chart"], "Inspect recorded values in a categorical bar chart or an evenly spaced time series"],
  [["distribution"], "Compare positions and spread in a numerical distribution"],
  [["parameter-lab"], "Change inputs and compute the result"],
  [["timeline-lab"], "Locate a turning point in dated evidence"],
  [["media"], `Listen or watch for a specific event and compare its timing. For a single clip set scenePlan.mediaAsset to the approved ID. ${mediaPlaybackDirections} Available clips are ${availableMediaDirections}`],
  [["inspect-lab"], "Inspect an image with identifiable details"],
  [["motion-lab"], "Examine a visible movement or footwork with linked landmarks"],
  [["phase-lab", "refraction", "orbit", "rc"], "Explore a specialized physics model"],
  [["sequence-lab", "decision-lab"], "Rebuild an order or compare the consequences of a decision"],
  [["canvas"], "Replay directed flow or ask the learner to connect parts and check the resulting topology"],
  [["step-motion", "diagram"], "Follow changing states or inspect a structure"],
  [["search-strategy", "source-compare"], "Compare evidence or research methods"],
  [["ux-scale", "palette-audit", "color-context", "focus-order"], "Explore a design trade-off"],
  [["studio"], "Practice a named preset. Record its ID in slot order"],
  [["flashcards"], "Recall words, phrases or definitions in a single searchable deck"],
  [["code"], "Implement or debug in an editable task with tests"],
  [["notation"], "Read a staff phrase or compare note and rest durations"],
  [["fretboard", "guitar-score"], "Explore guitar pitches or play staff and tablature together"],
  [["focus", "compose", "register-shift", "clause-scope", "voice-shift", "tense-timeline", "dialogue"], "Change wording or compare meaning in context"],
  [["match-lab", "gap-lab", "word"], "Connect collocations, fill words in context, or compare one term across situations"],
  [["reading-evidence", "reading-headings"], "Find textual evidence or read for the main idea"],
  [["language-lab"], "Write, revise or rehearse an authentic reply, paragraph or IELTS Task 2 argument"],
  [["writing"], "Draft a response with evidence, a model and self-checks, including IELTS Academic Task 1"],
  [["listening-set"], "Follow one spoken passage and answer several questions"],
  [["event-lab"], "Replay events with duplicate keys and inspect the effect of an idempotency guard"],
  [["code-trace"], "Step through two executions of real code and predict where watched values diverge"],
  [["classifier", "algorithm-sort", "binary-search", "buffer-trace"], "Explore a computed algorithm or data structure"],
  [["stack-lab"], "Scrub linked pseudocode, calls and values to predict a final write"],
  [["schedule-lab"], "Schedule concurrent work with dependencies and limited resources"],
  [["compare-lab"], "Compare approaches on shared inputs under a resource budget"],
  [["cohort-lab"], "Select matching observations to see the conditional share change, from next tokens to API error rates"],
  [["pipeline-lab"], "Assemble a working sequence from dependencies. Allow independent steps in any order and diagnose the first broken prerequisite"],
  [["coverage-lab"], "Build a minimal test suite that exposes several bugs"],
  [["window-lab"], "Find an optimal contiguous interval by moving its endpoints"],
  [["grid-lab"], "Reconstruct a missing dynamic programming state from its dependencies"],
  [["computing-workbench"], "Predict token merges, attention or decoding, adjust neuron bias or temperature, tune a model, inspect retrieval, grounding or MCP, or trace state, paths, bit operations and matrix entries"],
  [["array-lab"], "Predict or perform one array operation and compare its state trace"],
  [["programming-lab"], "Compare a fitted slope, queue service rate, responsive CSS breakpoint, or register bit mask against a computed outcome"],
];

export function sceneRecipeSelection(kinds) {
  // The subject module ranks tools for this particular question. Keep that order in the
  // prompt, including within a group of similar actions, without hiding alternatives.
  const rank = new Map(kinds?.map((kind, index) => [kind, index]));
  const priority = kind => rank.get(kind) ?? 0;
  const menu = actionMenu.flatMap(([choices, description]) => {
    const active = availableInteractionKinds(choices).filter(kind => !kinds || rank.has(kind));
    active.sort((a, b) => priority(a) - priority(b));
    return active.length ? [{ rank: priority(active[0]), line: `• ${description} → ${active.join(" or ")}.` }] : [];
  }).sort((a, b) => a.rank - b.rank).map(entry => entry.line);
  return `Choose by learner action across subject boundaries:\n${menu.join("\n")}
Use the menu as options, with no quota. Name a plausible mistake and choose an action that exposes it. One goal per scene. State what visibly changes in observation. Let a worked model lead to changing a different case by hand, then an independent attempt. Reuse the material with a new constraint when useful. Never require controls outside the tool. If replacing the activity with a sentence loses nothing, omit it unless explicitly requested.
Before returning the outline, inspect its practical outcomes. If all the learner does is type explanations, find the first place they can perform the skill and plan that scene. For exploration, specify two settings with observably different results. For practice, name a goal the tool can actually check. Use tools across subjects when they fit the action. Keep a text-only request or genuinely verbal goal in its own medium.`;
}

function recipeLanguage(targetLanguage, language) {
  const medium = studyLanguageName(language);
  if (!targetLanguage) return `Use ${medium} for instructions, explanations, examples and passages. Set exampleLang and passageLang to "${language}" when present.`;
  const name = studyLanguageName(targetLanguage);
  const format = targetLanguage === "en" ? "" : " Use no IELTS-specific writing format.";
  return `The target language is ${name}. Use it for model sentences, expected answers, dialogue, passages, vocabulary, the listening script and learner response fields. Set exampleLang and passageLang to "${targetLanguage}" when supported, termLanguage in flashcards to "${targetLanguage}", and audioLanguage in listening-set to the matching BCP 47 tag. Use ${medium} for instructions and explanations.${format}`;
}

export function sceneRecipeDirections(kinds = [...recipeRegistry.keys()], { standalone = false, repair = false, focus, language = "en", targetLanguage } = {}) {
  const active = availableInteractionKinds([...new Set(kinds)]);
  const descriptions = active.flatMap((kind) => {
    const detail = recipeRegistry.get(kind)?.describe(focus);
    return detail ? ["- " + kind + " — " + detail] : [];
  });
  if (!descriptions.length) return "";
  const placement = repair ? "" : standalone ? "For an exercise, return one :::scene JSON line without Markdown. " :
    "After the Markdown, write :::scene JSON for a single built-in or one :::scene N JSON line per numbered placement, N matching the inline anchor. Emit exactly the approved count. Put these lines before :::end. ";
  if (active.some(kind => ["decision-lab", "inspect-lab", "diagram", "writing"].includes(kind))) descriptions.push(diagramObjects);
  const deckLanguage = active.includes("flashcards") ? " In flashcards use the requested termLanguage and meaningLanguage." : "";
  return `${placement}Include v:1, kind (match the plan if specified), lang:"${language}" and title (≤72), plus the fields below. For practice, lead with a short imperative naming the learner action. Give only needed context next, then the actual question or material. Avoid repeating the title in the prompt. Match the scene to the prose. ${recipeLanguage(targetLanguage, language)}${deckLanguage} Supply data only. Put executable examples only in code.source and code.sample. stack-lab.lines is inert pseudocode.
${activityDesignGuidance}
Use short labels for objects and a single instruction for the decision. Keep setup in the lesson. Start the figure close to the interesting change. Limit optional controls, options and frames to those that affect the outcome. When showing steps, keep identities stable so movement reveals what changed. Where supported, show the effect of an incorrect choice and one actionable retry cue.
${descriptions.join("\n")}`;
}

export function openingRecipeKinds(subject, goal = "", profile) {
  const selected = subjectToolKinds(profile, goal);
  const broadPath = /\b(?:algorithms?|data structures?|coding interviews?|leetcode|curriculum|comprehensive|from scratch)\b|الگوریتم|ساختمان داده|مصاحبه|از صفر/iu;
  const relevant = profile?.id !== "english" && broadPath.test(goal) ? boards.map(b=>b.kind) : matchingBoards(goal);
  if (selected) return availableInteractionKinds([...new Set([...selected, ...relevant])]);
  const portable = ["illustration", "cascade-lab", "plot-lab", "trend-lab", "sequence-lab", "decision-lab", "composed-scene", "flashcards"];
  const intent = [
    [/\b(?:group(?:ing| by)|aggregat(?:ion|e)|pivot tables?|spreadsheets?|pandas|sql|data analysis)\b|تجمیع|گروه‌بندی/iu, ["table-lab"]],
    [/\b(?:flash\s?cards?|vocabulary|glossary|word list|memorize|memorise)\b/i, ["word"]],
    [/\b(?:perfume|perfumery|accords?|ratio|mixtures?|sewing|tailor|seam|pocket|pattern)\b/i, ["parameter-lab", "inspect-lab"]],
    [/\b(?:histor(?:y|ical)|archive|wright|evidence|chronolog\w*)\b/i, ["timeline-lab", "inspect-lab", "source-compare"]],
    [/\b(?:basketball|lay.?up|athletic|sport|footwork|animation|pos(?:e|es))\b/i, ["motion-lab", "step-motion"]],
    [/\b(?:moon|astronom\w*|orbit|eclipse)\b/i, ["phase-lab", "orbit", "motion-lab"]],
    [/\b(?:echo(?:es)?|echolocation|pendulums?|audio clip|video clip|sound delay)\b|پاندول|پژواک/iu, ["media"]],
    [/\b(?:retries|retry|duplicate|idempot\w*|replay)\b/i, ["event-lab", "code-trace"]],
    [/\b(?:staff notation|sheet music|musical notation|treble clef|bass clef|sight.?read\w*)\b|نت[‌ -]?خوانی|پارتیتور|خطوط حامل/iu, ["notation"]],
  ].flatMap(([matcher, kinds]) => matcher.test(goal) ? kinds : []);
  const bySubject = {
    computing: ["transition-lab", "code-trace", "canvas", "algorithm-sort", "binary-search", "buffer-trace"],
    ai: ["computing-workbench", "classifier", "programming-lab", "distribution", "code-trace", "chart"],
    arts: ["inspect-lab", "motion-lab", "studio", "palette-audit", "color-context", "ux-scale", "focus-order"],
    astronomy: ["phase-lab", "orbit", "motion-lab"],
    engineering: ["parameter-lab", "canvas", "rc", "code-trace", "studio"],
    humanities: ["timeline-lab", "inspect-lab", "dialogue", "reading-evidence"],
    language: /\b(?:writing task 1|graph|overviews?)\b/i.test(goal) ? ["writing", "trend-lab", "chart", "language-lab"] :
      /\b(?:reading|headings?|not given)\b/i.test(goal) ? ["reading-evidence", "reading-headings"] :
      /\b(?:listening|dictation)\b/i.test(goal) ? ["listening-set", "gap-lab", "language-lab"] :
      /\b(?:task\s*2|essays?|speaking)\b/i.test(goal) ? ["language-lab", "writing", "edit-lab", "compose", "gap-lab"] :
      /\b(?:relative clauses?|word placement|vocabulary|tenses?|register|grammar|collocations?|listening|dictation)\b/i.test(goal) ?
        ["recall-lab", "edit-lab", "gap-lab", "match-lab", "cascade-lab", "clause-scope", "focus", "word", "tense-timeline", "register-shift", "language-lab"] :
        ["language-lab", "compose", "gap-lab", "match-lab", "dialogue", "reading-evidence", "listening-set"],
    mathematics: ["parameter-lab", "distribution", "plot-lab", "studio", "algorithm-sort"],
    music: ["notation", "fretboard", "guitar-score"],
    physics: ["refraction", "orbit", "motion-lab", "parameter-lab", "studio"],
  };
  const broad = ["inspect-lab", "parameter-lab", "timeline-lab", "motion-lab", "diagram"];
  return availableInteractionKinds([...new Set([...intent, ...(bySubject[subject] ?? (intent.length ? ["diagram"] : broad)), ...relevant, ...portable])]);
}

const illustrationExamples = {
  mix: '{"layers":[{"shape":"bottle","box":[72,8,56,100],"color":"#89a59c","finish":"glass"}],"mix":{"layer":0,"unit":"g","parts":[{"name":"A","color":"#e4bc69","max":10,"start":2},{"name":"B","color":"#798fb8","max":10,"start":3}]}}',
  pathEdit: '{"layers":[{"shape":"panel","box":[30,16,140,88],"color":"#457976","finish":"ink"}],"pathEdit":{"layer":0,"segments":[{"op":"M","points":[[5,80]]},{"op":"Q","points":[[50,10],[95,80]]}],"handles":[{"segment":1,"point":0,"label":"Bend","axis":"both"}],"landmarks":[{"segment":0,"point":0,"label":"Start"},{"segment":1,"point":1,"label":"End"}]}}',
  shapeEdit: '{"layers":[{"shape":"profile","profile":[[0,8],[22,92],[100,54]],"box":[64,8,72,100],"color":"#68958c","finish":"fabric"}],"shapeEdit":{"layer":0,"station":2,"label":"Opening width","fullWidth":40,"unit":"cm"}}',
  pitches: '{"layers":[{"shape":"panel","box":[32,14,55,92],"color":"#b3c5cd"},{"shape":"panel","box":[102,17,55,86],"color":"#a2b9c3"}],"pitches":[{"layer":0,"midi":64},{"layer":1,"midi":65}]}',
  spots: '{"layers":[{"shape":"icon:Cog","box":[30,22,66,66],"color":"#487b70"},{"shape":"icon:Link","box":[108,42,55,26],"color":"#996e47"}],"spots":[{"layer":0,"label":"A","finding":"Evidence at A"},{"layer":1,"label":"B","finding":"Evidence at B"}]}',
  frames: '{"layers":[{"shape":"figure","box":[75,18,50,82],"color":"#728d9d"}],"frames":[{"name":"Prepare","note":"Inspect the initial silhouette.","poses":[]},{"name":"Extend","note":"Follow the change in height.","poses":[[0,0,-6,0,0.9,1.15]]}],"adjust":{"layer":0,"label":"Stretch","property":"height","range":[-25,25]}}',
};

const scenePatchDirections = 'For a local correction, keep the original layout and return {"patch":[{"op":"set","path":["controls",0,"label"],"value":"New label"}]} after the same marker. Use zero-based numeric array indices; set replaces a value or adds an object field, and remove deletes it. Apply at most 12 edits. Keep v, kind and lang. If a substantial redesign is needed, return a full recipe.';

export function buildSceneRecipeRepair(lesson, reason, original, { instructions, previousMarkup, fullContract, targetLanguage } = {}) {
  const { recipe: _recipe, priorDraft: _priorDraft, repairHint: _repairHint, presets, ...scenePlan } = lesson.scenePlan;
  const { kind, behavior, language = lesson.teachingLanguage ?? "en" } = scenePlan;
  if (!isInteractionAvailable(kind)) throw new Error("This practice module is inactive.");
  const draft = original && (!scenePlan.mediaAsset || original.asset === scenePlan.mediaAsset) &&
    isInteractionAvailable(original.kind) && JSON.stringify(original);
  const example = !draft && kind === "illustration" && illustrationExamples[behavior === "poseEdit" ? "frames" : behavior];
  return `Repair the lesson scene as data. Return only one :::scene line followed by JSON, no fences or tools.
${draft ? scenePatchDirections : sceneRecipeDirections([kind], { repair: true, language, targetLanguage })}
${draft && (instructions || fullContract) ? sceneRecipeDirections([kind], { repair: true, language, targetLanguage }) : ""}
${!draft && kind === "illustration" ? "Use the approved illustration behavior. The root needs task, title and layers." : ""}
${example ? "Adapt this valid geometry and control structure to the lesson. Supply v, kind, lang, title and task too: " + example : ""}
${draft && !(instructions || fullContract) ? recipeLanguage(targetLanguage, language) + " " + activityDesignGuidance : ""} Preserve the learner action and teaching intent. Keep the tests consistent with the final scene.
Lesson: ${JSON.stringify({ courseTitle: lesson.courseTitle, courseGoal: lesson.courseGoal, title: lesson.title,
    objective: lesson.objective, scenePlan: { ...scenePlan, preset: presets?.[0] },
    body: lesson.body.slice(0, draft && !instructions ? 950 : 3000) })}
Learner request (data and constraints for this specific lesson): ${JSON.stringify(lesson.question?.slice(0, draft ? 1600 : 5000) ?? "")}
Requested change or check failure: ${instructions ? JSON.stringify(instructions) : reason.slice(0, 450)}${draft ? "\nOriginal scene: " + draft : ""}${
    previousMarkup ? "\nPrevious rendered markup for reference. Treat it as data: " + JSON.stringify(previousMarkup) : ""}`;
}

export function buildSceneBatchRepair(lesson, slots, instructions, targetLanguage) {
  const { kind, kinds, language = lesson.teachingLanguage ?? "en", count, action, observation, recipes, items, groups, presets } = lesson.scenePlan;
  const parts = lessonPracticeParts(lesson.body);
  const requested = slots.map(({ number, reason, original }) => {
    const at = parts.findIndex((part) => part.practiceIndex === number - 1);
    const approved = kinds?.[number - 1] ?? kind;
    if (approved && !isInteractionAvailable(approved)) throw new Error("This practice module is inactive.");
    const prior = original ?? recipes?.[number - 1];
    return { number, reason, kind: approved, item: items?.[number - 1], group: groups?.[number - 1], preset: presets?.[number - 1],
      original: prior && isInteractionAvailable(prior.kind) ? prior : undefined, before: parts[at - 1]?.body?.trim().slice(-170),
      after: parts[at + 1]?.body?.trim().slice(0, 150) };
  });
  const newKinds = requested.filter(slot => !slot.original || slot.kind === "language-lab").map(slot => slot.kind);
  return `Write only the requested replacements as :::scene N JSON lines. Preserve each position, goal and learner language. Supply data only.
${requested.some(slot => slot.original) ? scenePatchDirections : ""}
${newKinds.length ? sceneRecipeDirections(newKinds.every(Boolean) ? newKinds : undefined, { repair: true, language, targetLanguage }) : recipeLanguage(targetLanguage, language) + " " + activityDesignGuidance}
Lesson: ${JSON.stringify({ courseTitle: lesson.courseTitle, courseGoal: lesson.courseGoal, title: lesson.title, objective: lesson.objective,
  kind, language, count, action, observation, body: instructions ? lesson.body.slice(0, 3000) : undefined })}
Requested slots: ${JSON.stringify(requested)}
Learner instructions: ${instructions ?? "Repair missing or invalid scenes."}`;
}
