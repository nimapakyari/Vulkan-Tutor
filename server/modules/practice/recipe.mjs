import { sceneRecipeSchema } from "../../../shared/contracts/scene.ts";
import { recipeRegistry } from "./recipeRegistry.mjs";
import { recipeStyle } from "./recipeStyle.mjs";
import { html, recipeDirection } from "./recipeVisuals.mjs";
import { sceneBookmarks } from "./sceneBookmarks.mjs";

const serialized = (data) => JSON.stringify(data).replaceAll("<", "\\u003c");

export const hasFigurePanel = kind => recipeRegistry.get(kind)?.figurePanel === true;
export const isVisualRecipe = kind => recipeRegistry.get(kind)?.visual === true;
export const figurePanelAttribute = 'data-figure-panel="integrated-v2"';

export function compileSceneRecipe(input, eventImages) {
  const tool = recipeRegistry.get(input?.kind);
  const recipe = (tool?.schema ?? sceneRecipeSchema).parse(input);
  const stage = recipeRegistry.get(recipe.kind).render(recipe, eventImages);
  const bookmarks = sceneBookmarks(recipe);
  const task1 = recipe.kind === "writing" && recipe.format === "task1" && recipe.graph
    ? { prompt: recipe.prompt, chart: recipe.graph, criteria: [recipe.tip, ...(recipe.checks ?? [])] }
    : undefined;
  const visual = isVisualRecipe(recipe.kind) || recipe.kind === "writing" && Boolean(recipe.graph || recipe.illustration);
  const script = `(${stage.mount.toString()})(${serialized(stage.data ?? null)}${stage.helper ? "," + stage.helper.toString() : ""});`;
  return {
    title: recipe.title, skill: recipe.title, recipe: {
      kind: recipe.kind, version: recipe.v, ...(recipe.kind === "word" ? { term: recipe.term } : {}),
      ...(visual && { visual: true }),
      ...(bookmarks && { bookmarks }),
      ...(task1 && { task1 }),
      ...(recipe.kind === "media" && recipe.moments && { moments: true }),
    },
    ...(recipe.kind === "media" && { mediaAsset: recipe.asset }),
    html: `<main class="recipe" data-any-scene data-scene-kind="${recipe.kind}"${hasFigurePanel(recipe.kind) ? " " + figurePanelAttribute : ""} lang="${recipe.lang}" dir="${recipeDirection(recipe.lang)}">
    <style>${stage.sharedStyle === false ? "" : recipeStyle}${stage.style ?? ""}</style>
    <figure data-any-figure>${stage.figure}</figure>
    <div data-any-controls>${stage.controls}</div>
    <output id="scene-result" data-any-result aria-live="polite">${stage.result}</output>
    <script>${script}</script>
    </main>`,
    interaction: { steps: stage.steps }, libraries: stage.libraries,
  };
}
