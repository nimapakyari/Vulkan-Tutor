import { parseFragment } from "parse5";
import { expect, it } from "vitest";
import { compileSceneRecipe } from "../server/modules/practice/recipe.mjs";
import { arrayChapterLessons } from "../server/modules/subjects/programming/arrayChapter.mjs";
import { arrayLabTopics, deriveArrayLab } from "../shared/contracts/arrayLab.ts";
import { outlineSchema } from "../shared/contracts/course.ts";
import { sceneRecipeSchema } from "../shared/contracts/scene.ts";
import { activityDesign } from "../shared/practice/activityDesign.ts";

const expectedAnswers = [
  ["2", "3"], ["14", "21"], ["2", "0"], ["4", "1"], ["none", "none"], ["3", "0"],
  ["2", "4"], ["1", "2"], ["3", "1"], ["2", "0"], ["none", "none"], ["3", "4"],
  ["3", "5"], ["3", "4"], ["4", "8"], ["5", "6"],
];

const numericInputs = ({ values, index, target, value, capacity, size }) => ({
  values, index, target, value, capacity, size,
});

it.each(["en", "fa"])("checks the sixteen array lessons and their thirty-two %s practice keys", (lang) => {
  const { title, goal, chapter, lessons } = arrayChapterLessons(lang);
  const outline = outlineSchema.parse({ title, goal, subject: "computing",
    chapters: [{ ...chapter, lessonCount: lessons.length }], lessons });
  expect(outline.lessons).toHaveLength(16);
  expect(new Set(lessons.map(({ skillId }) => skillId)).size).toBe(16);

  lessons.forEach(({ body, recipes }, index) => {
    expect([...body.matchAll(/<!-- any:practice ([12]) -->/g)].map(([, slot]) => slot)).toEqual(["1", "2"]);
    expect(recipes.map(({ topic, mode }) => [topic, mode])).toEqual([
      [arrayLabTopics[index], "guided"], [arrayLabTopics[index], "transfer"],
    ]);
    expect(numericInputs(recipes[0])).not.toEqual(numericInputs(recipes[1]));
    const models = recipes.map(recipe => {
      expect(recipe.lang).toBe(lang);
      return deriveArrayLab(sceneRecipeSchema.parse(recipe));
    });
    expect(models.map(({ expected }) => expected)).toEqual(expectedAnswers[index]);
    models.forEach(({ choices, expected }) => {
      expect(choices.filter(choice => choice === expected)).toEqual([expected]);
    });
  });
});

it("keeps state changes and cost comparisons reproducible from the taught operations", () => {
  const { lessons } = arrayChapterLessons("fa-IR");
  const transfer = topic => deriveArrayLab(lessons.find(({ recipes }) => recipes[1].topic === topic).recipes[1]);
  expect(transfer("loop-bound").frames.map(({ event }) => event)).toEqual(["start", "limit"]);
  expect(transfer("early-stop").frames.map(({ event }) => event)).toEqual(["start", "match"]);
  expect(transfer("overwrite").frames.at(-1).cells).toEqual([-2, 4, 17]);
  expect(transfer("append").frames.at(-1).cells).toEqual([0, 5, 2, 6, 0]);
  expect(transfer("insert").frames.filter(({ event }) => event === "shift").map(({ from }) => from))
    .toEqual([5, 4, 3, 2, 1]);
  expect(transfer("delete").frames.filter(({ event }) => event === "shift").map(({ from }) => from))
    .toEqual([2, 3, 4, 5]);
  const growth = transfer("growth").frames;
  expect(growth.filter(({ event }) => event === "copy").map(({ from }) => from)).toEqual([0, 1, 2, 3]);
  expect(growth.at(-1).cells).toEqual([16, 9, 0, 4, 6, null, null, null]);
  expect(transfer("cost").frames.at(-1)).toMatchObject({ pastCount: 3, count: 6 });
});

it.each([["en", "ltr", "a[0] = −2"], ["fa", "rtl", "a[0] = -2"]])(
  "uses the shared activity regions and isolates code within the %s array task",
  (lang, direction, expression) => {
    const { recipes } = arrayChapterLessons(lang).lessons[2];
    const transfer = recipes[1];
    const scene = parseFragment(compileSceneRecipe(transfer).html).childNodes.find(node => node.tagName === "main");
    const attr = (node, name) => node.attrs?.find(attribute => attribute.name === name)?.value;
    expect([attr(scene, "lang"), attr(scene, "dir"), attr(scene, "data-activity-design")]).toEqual([lang, direction, String(activityDesign.version)]);
    const regions = scene.childNodes.filter(node => attr(node, "data-activity-region"));
    expect(regions.map(node => attr(node, "data-activity-region"))).toEqual(["content", "actions", "feedback"]);
    expect(regions.map(node => node.tagName)).toEqual(["figure", "footer", "output"]);
    expect(attr(regions[1], "aria-label")).toBe(lang === "fa" ? "عملیات تمرین" : "Activity actions");
    const prompt = regions[0].childNodes.find(node => node.tagName === "figcaption");
    const code = prompt.childNodes.find(node => node.tagName === "code");
    expect([attr(code, "dir"), code.childNodes[0].value]).toEqual(["ltr", expression]);
    expect(prompt.childNodes.flatMap(node => node.tagName === "code" ? node.childNodes : node).map(node => node.value).join(""))
      .toBe(transfer.prompt);
  },
);
