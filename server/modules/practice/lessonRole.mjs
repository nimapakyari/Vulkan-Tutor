// A demonstration can change a readout without testing the learner's decision.
// A published exercise must offer either a real check or a draft for review.
const assessed = new Set([
  "rule-lab",
  "network-lab",
  "move-lab",
  "field-lab",
  "constraint-lab",
  "cascade-lab",
  "transition-lab",
  "trend-lab",
  "cohort-lab",
  "pipeline-lab",
  "stack-lab",
  "schedule-lab",
  "compare-lab",
  "coverage-lab",
  "window-lab",
  "grid-lab",
  "table-lab",
  "match-lab",
  "recall-lab",
  "edit-lab",
  "gap-lab",
  "listening-set",
  "sequence-lab",
  "computing-workbench",
  "programming-lab",
  "array-lab",
  "compose",
  "clause-scope",
  "reading-evidence",
  "reading-headings",
  "quiz",
]);

export function lessonRole(recipe) {
  if (recipe.kind === "writing") return "writing";
  if (
    assessed.has(recipe.kind) ||
    recipe.goal ||
    recipe.checkpoint ||
    (recipe.kind === "fretboard" && recipe.target) ||
    (recipe.kind === "phase-lab" && recipe.target) ||
    (recipe.kind === "language-lab" && recipe.turns?.length > 0 && recipe.turns.every(turn => turn.mode === "retrieve"))
  )
    return "exercise";
  return "demonstration";
}

export function publishedRole(activity) {
  if (activity.scene) return activity.scene.experience === "exercise" ? "exercise" : "demonstration";
  return activity.recipe?.role ?? (activity.recipe ? lessonRole(activity.recipe) : "demonstration");
}
