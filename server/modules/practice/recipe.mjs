import { lessonRole } from "./lessonRole.mjs";
import { sceneRecipeSchema } from "../../../shared/contracts/scene.ts";
import { englishProgressAttribute } from "../../../shared/subjectModules/english/study.ts";
import { recipeRegistry } from "./recipeRegistry.mjs";
import { recipeStyle } from "./recipeStyle.mjs";
import { html, recipeDirection } from "./recipeVisuals.mjs";
import { sceneBookmarks } from "./sceneBookmarks.mjs";

const serialized = (data) => JSON.stringify(data).replaceAll("<", "\\u003c");

export const hasFigurePanel = kind => recipeRegistry.get(kind)?.figurePanel === true;
export const isVisualRecipe = kind => recipeRegistry.get(kind)?.visual === true;
export const figurePanelAttribute = 'data-figure-panel="integrated-v2"';
const compactLabs = new Set(["code-trace", "algorithm-sort", "binary-search", "buffer-trace", "array-lab", "computing-workbench", "stack-lab", "coverage-lab", "compare-lab", "pipeline-lab", "cohort-lab"]);
export const labLayoutMarker = kind => compactLabs.has(kind) ? ' data-lab-revision="compact-1"' : "";
const englishProgressRecipes = new Set([
  "cascade-lab", "transition-lab",
  "recall-lab", "edit-lab", "trend-lab",
  "clause-scope", "compose", "dialogue", "focus", "gap-lab", "language-lab", "listening-set",
  "match-lab", "reading-evidence", "reading-headings", "register-shift", "tense-timeline",
  "voice-shift", "word", "writing",
]);
export const tracksEnglishProgress = kind => englishProgressRecipes.has(kind);

export function compileSceneRecipe(input, eventImages) {
  const tool = recipeRegistry.get(input?.kind);
  const recipe = (tool?.schema ?? sceneRecipeSchema).parse(input);
  const { design, render } = recipeRegistry.get(recipe.kind);
  const stage = render(recipe, eventImages);
  const bookmarks = sceneBookmarks(recipe);
  const task1 = recipe.kind === "writing" && recipe.format === "task1" && recipe.graph
    ? { prompt: recipe.prompt, chart: recipe.graph, criteria: [recipe.tip, ...(recipe.checks ?? [])] }
    : undefined;
  const visual = isVisualRecipe(recipe.kind) || recipe.kind === "writing" && Boolean(recipe.graph || recipe.illustration);
  const script = `(${stage.mount.toString()})(${serialized(stage.data ?? null)}${stage.helper ? "," + stage.helper.toString() : ""});`;
  const regions = design.slots.map(({ field, region, tag, marker }) => {
    const live = region === "feedback" ? ' id="scene-result" aria-live="polite"' : "";
    const actions = region === "actions" ? ` role="group" aria-label="${recipe.lang === "fa" ? "عملیات تمرین" : "Activity actions"}"` : "";
    return `<${tag}${live}${actions} ${marker} data-activity-region="${region}">${stage[field]}</${tag}>`;
  }).join("\n    ");
  return {
    title: recipe.title, skill: recipe.title, recipe: {
      kind: recipe.kind, version: recipe.v, ...(lessonRole(recipe) !== lessonRole({kind: recipe.kind}) && {role:lessonRole(recipe)}),
      ...(recipe.kind === "writing" && { review: { prompt: recipe.prompt, chart: recipe.graph,
        source: recipe.diagramText ?? recipe.illustration?.description, criteria: [recipe.tip, ...(recipe.checks ?? [])] } }), ...(recipe.kind === "word" ? { term: recipe.term } : {}),
      ...(visual && { visual: true }),
      ...(bookmarks && { bookmarks }),
      ...(task1 && { task1 }),
      ...(recipe.kind === "media" && recipe.moments && { moments: true }),
    },
    ...(recipe.kind === "media" && { mediaAsset: recipe.asset }),
    html: `<main class="recipe" data-any-scene data-activity-design="${design.version}" data-scene-kind="${recipe.kind}"${labLayoutMarker(recipe.kind)}${hasFigurePanel(recipe.kind) ? " " + figurePanelAttribute : ""}${tracksEnglishProgress(recipe.kind) ? " " + englishProgressAttribute : ""} lang="${recipe.lang}" dir="${recipeDirection(recipe.lang)}">
    <style>${stage.sharedStyle === false ? "" : recipeStyle}${stage.style ?? ""}</style>
    ${regions}
    <script>${script}</script>
    </main>`,
    interaction: { steps: stage.steps }, libraries: stage.libraries,
  };
}
