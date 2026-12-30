import { openingRecipeKinds } from "../practice/recipePrompt.mjs";
import { openingSceneRecipes, preserveAuthoredTool } from "../practice/scene/rollout.mjs";
import { hasAuthoredScene } from "../../../shared/practice/plannedScene.mjs";
import { matchingBoards } from "../practice/boards/catalog.mjs";

// The planner sees the full action menu. The writer only needs schemas for
// approved scenes. For an open slot, rank by the operation before subject.
const actions = [
  [/\b(?:flash[ -]?cards?|deck of cards)\b|فلش[ ‌]?کارت/iu, "flashcards"],
  [/\b(?:conjugat\w*|past perfect|present perfect|tense|timeline of verbs)\b/iu, "tense-timeline", "edit-lab"],
  [/\b(?:rewrite|revise|correct|repair|edit)\b.*\b(?:sentence|phrase|verb|agreement|paragraph|claim)\b/iu, "edit-lab", "language-lab"],
  [/\b(?:essay|academic writing|overview|recommendation|paragraph)\b/iu, "writing", "language-lab"],
  [/\b(?:spoken reply|build a reply|polite request|order the words|sentence order)\b/iu, "compose", "dialogue"],
  [/\b(?:collocations?|retrieve|recall|vocabulary)\b/iu, "recall-lab", "match-lab", "gap-lab"],
  [/\b(?:passage|evidence in the text|heading match)\b/iu, "reading-evidence", "reading-headings"],
  [/\b(?:dictation|listening comprehension)\b/iu, "listening-set"],
  [/\b(?:color|colour|swatch|perceived lightness|surround)\b/iu, "color-context", "palette-audit"],
  [/\b(?:guitar|fret|tablature)\b|گیتار/iu, "guitar-score", "fretboard"],
  [/\b(?:staff|rest durations?|sight[- ]?read|notation)\b/iu, "notation"],
  [/\b(?:spatial|3d|occlusion|rotate|cutaway|slice a tensor)\b/iu, "composed-scene"],
  [/\b(?:connect|topology|design a system|system design|dependencies|data flow)\b/iu, "canvas", "pipeline-lab"],
  [/\b(?:propagat\w*|stage by stage|cascade|chain of|successive transformations?)\b/iu, "cascade-lab"],
  [/\b(?:pivot|group by|aggregate|grouped|group rows|filter rows)\b/iu, "table-lab", "cohort-lab"],
  [/\b(?:scatter|coordinates|slope|plot|paired change)\b/iu, "plot-lab", "chart"],
  [/\b(?:probability|conditional|proportion|ratio|rate of)\b/iu, "cohort-lab", "parameter-lab"],
  [/\b(?:neurons?|tokens?|attention|embedding|retriev\w*|decision tree|register|bits?)\b/iu, "computing-workbench"],
  [/\b(?:sliding window|contiguous|two pointers)\b/iu, "window-lab"],
  [/\b(?:recurs\w*|call stack|stack frames?)\b/iu, "stack-lab", "code-trace"],
  [/\b(?:binary search|search interval|search (?:a )?sorted)\b/iu, "binary-search"],
  [/\b(?:sorting|sort|swap elements)\b/iu, "algorithm-sort"],
  [/\b(?:queue|fifo|lifo|drain|stack operations?)\b/iu, "buffer-trace"],
  [/\b(?:event order|state change|update state|state transition|reducer|swiftui)\b/iu, "transition-lab"],
  [/\b(?:branch coverage|test suite|test coverage|counterexamples?)\b/iu, "coverage-lab"],
  [/\b(?:trade.?offs?|resource budget|compare approaches)\b/iu, "compare-lab", "decision-lab"],
];

function suggestions(kinds, focus) {
  const hand = preserveAuthoredTool("composed-scene", undefined, focus) ? ["composed-scene"] : [];
  const preferred = [...hand, ...matchingBoards(focus), ...actions.flatMap(([match, ...tools]) => match.test(focus) ? tools : [])];
  const ranked = [...new Set([...preferred.filter(kind => kinds.includes(kind)), ...kinds])];
  return ranked.slice(0, 4);
}

export function firstPageTools(subject, question, profile) {
  return suggestions(openingSceneRecipes(openingRecipeKinds(subject, question, profile), profile, question), question);
}

export function lessonTools(subject, profile, lessons) {
  const kinds = new Set();
  const candidates = [];
  for (const { scenePlan: plan, learning, title, objective, practiceBrief } of lessons) {
    if (hasAuthoredScene(plan)) continue;
    if (plan?.kinds?.length || plan?.kind) {
      for (const kind of plan.kinds ?? [plan.kind]) kinds.add(kind);
      continue;
    }
    if (learning?.runnableExercise && (!plan || plan.form === "run" && (plan.count ?? 1) === 1)) continue;
    if (!plan && learning?.delivery === "explain") continue;
    const focus = [title, objective, practiceBrief, plan?.action, plan?.observation].filter(Boolean).join(" ");
    candidates.push(suggestions(openingRecipeKinds(subject, focus, profile), focus));
  }
  // Reserve schemas for explicit plans. Give every undecided lesson a first
  // choice before spending the remaining prompt budget on alternatives.
  let open = 0;
  for (let rank = 0; rank < 4 && open < 8; rank++) {
    for (const tools of candidates) {
      const kind = tools[rank];
      if (!kind || open >= 8 || kinds.has(kind)) continue;
      kinds.add(kind);
      open++;
    }
  }
  return [...kinds];
}
