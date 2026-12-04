import { expect, it } from "vitest";
import { deriveProgrammingLab, programmingLabSchema } from "../shared/contracts/programmingLab.ts";
import { sceneRecipeSchema } from "../shared/contracts/scene.ts";
import { programmingRequest } from "../shared/subjectModules/programming.ts";
import { compileSceneRecipe } from "../server/modules/practice/recipe.mjs";
import { openingRecipeKinds } from "../server/modules/practice/recipePrompt.mjs";
import { programmingLabFixtures } from "../server/modules/subjects/programming/labFixtures.mjs";

it.each(["en", "fa"])("compiles %s activities for fitted error, service capacity, CSS breakpoints and bit masks", lang => {
  const recipes = programmingLabFixtures(lang).map(recipe => sceneRecipeSchema.parse(recipe));
  const [fit, queue, grid, register] = recipes.map(({ model }) => deriveProgrammingLab(model));
  expect(fit.states.map(({ reading, correct }) => [reading, correct])).toEqual([[2.2, false], [0.2, true], [2.2, false]]);
  expect(queue.states[1].ticks.map(({ waiting }) => waiting)).toEqual([3, 4, 3, 1, 0]);
  expect(queue.states.filter(state => state.correct).map(state => state.value)).toEqual([2]);
  expect(grid.states.map(({ reading, correct }) => [reading, correct])).toEqual([[1, false], [1, false], [2, true], [2, false]]);
  expect(register.states.filter(state => state.correct).map(state => [state.value, state.changed])).toEqual([[4, 4], [12, 4]]);

  for (const recipe of recipes) {
    const activity = compileSceneRecipe(recipe);
    expect(activity.html).toContain(`lang="${lang}" dir="${lang === "fa" ? "rtl" : "ltr"}"`);
    expect(activity.interaction.steps).toHaveLength(4);
    expect(activity.interaction.steps.flatMap(step => step.verify.map(({ expected }) => expected))).toEqual(
      expect.arrayContaining(["incorrect", "correct"]));
  }
});

it("rejects choices without a meaningful comparison or a reachable goal", () => {
  const [, queue, grid, register] = programmingLabFixtures();
  expect(programmingLabSchema.safeParse({ ...queue, model: { ...queue.model, arrivals: [9, 9, 9] } }).success).toBe(false);
  expect(programmingLabSchema.safeParse({ ...grid, model: { ...grid.model, widths: [300, 360] } }).success).toBe(false);
  expect(programmingLabSchema.safeParse({ ...register, model: { ...register.model, bit: 0 } }).success).toBe(false);
});

it("prioritizes relevant tools without requiring a different renderer for each lesson", () => {
  const profile = { id: "programming", version: 1, track: "general" };
  expect(openingRecipeKinds("ai", "Compare classifier precision and recall in a machine learning lesson", profile).slice(0, 4))
    .toEqual(["programming-lab", "classifier", "plot-lab", "chart"]);
  expect(openingRecipeKinds("computing", "Trace a backend request queue", profile).slice(0, 4))
    .toEqual(["programming-lab", "canvas", "event-lab", "buffer-trace"]);
  expect(openingRecipeKinds("computing", "بررسی چیدمان واکنش‌گرا در فرانت‌اند", profile).slice(0, 5))
    .toEqual(["programming-lab", "composed-scene", "focus-order", "palette-audit", "ux-scale"]);
  expect(openingRecipeKinds("engineering", "Clear a hardware register bit", profile).slice(0, 5))
    .toEqual(["programming-lab", "code-trace", "canvas", "diagram", "rc"]);
  expect(openingRecipeKinds("computing", "array traversal", { ...profile, track: "arrays" })[0]).toBe("array-lab");
});

it.each(["Learn frontend", "Learn AI", "Study register bits", "سخت‌افزار و منطق دیجیتال", "Learn Go from scratch", "آموزش زبان گو"])(
  "recognizes the computing goal %s",
  goal => expect(programmingRequest(goal)).toMatchObject({ id: "programming", track: "general" }),
);

it.each(["Learn the board game Go", "Where do trains go?", "The front end of a bridge"])(
  "leaves the unrelated goal %s in general study",
  goal => expect(programmingRequest(goal)).toBeUndefined(),
);
