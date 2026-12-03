import { expect, it } from "vitest";
import { createStore } from "../server/adapters/sqlite/store.mjs";
import { demoWordLesson, demoWords } from "../server/adapters/ai/demoWords.mjs";
import { demoRecipe } from "../server/adapters/ai/demoRecipes.mjs";
import { previewCourseSection, readCourseLessonBlocks, readSceneRecipeLine } from "../server/modules/generation/prompts.mjs";
import { createPracticeBuilder } from "../server/modules/practice/builder.mjs";
import { lessonPracticeParts, numberedSceneAnchors, singleSceneAnchor } from "../shared/practice/slots.ts";
import { lessonLayout, lessonSections } from "../shared/practice/lessonSections.ts";
import { compileSceneRecipe } from "../server/modules/practice/recipe.mjs";

it("preserves compact activity slots and keeps literal layout syntax inside fenced examples", () => {
  const markdown = [
    "## Example", "```html", "<!-- any:columns -->", "<!-- any:practice 9 compact -->", "```", "",
    "<!-- any:columns -->", "### First", "A statement.", "<!-- any:column -->", "### Second",
    "<!-- any:practice 1 compact -->", "<!-- /any:columns -->", "",
    "## Continue", "<!-- any:practice 2 -->",
  ].join("\n");
  expect(lessonSections(markdown).map(({ title }) => title)).toEqual(["Example", "Continue"]);
  const [prefix, comparison] = lessonLayout(lessonSections(markdown)[0].body);
  expect(prefix.body).toContain("<!-- any:practice 9 compact -->");
  expect(lessonPracticeParts(comparison.columns[1]).at(-1)).toEqual({ practiceIndex: 0, compact: true });
  expect(numberedSceneAnchors(markdown, 2)).toBe(markdown);
  expect(singleSceneAnchor("Opening.\n<!-- any:practice 1 compact -->\nFinish."))
    .toBe("Opening.\n<!-- any:practice compact -->\nFinish.");
  expect(lessonLayout("Start\n<!-- any:columns -->\nStill visible.")).toEqual([
    { body: "Start\nStill visible." },
  ]);
});

const lessonForWords = () => readCourseLessonBlocks(demoWordLesson(1, "en")).get(1);

it("recovers an unquoted composed-scene formula while keeping actions and prose as data", () => {
  const source = `{"v":1,"kind":"composed-scene","lang":"en","title":"Compare two routes","prompt":"Look at the spacing.",
    "controls":[{"type":"choice","id":"route","label":"Route","options":[{"label":"A","value":0},{"label":"B","value":1}]}],
    "derived":[["gain",20],["run",40+60*route]],
    "marks":[{"id":"path","shape":"path","points":[[0,0,0],[4,0,0]],"opacity":route ? 1 : .4}],
    "readings":[{"label":"Run","value":"run"}],
    "tests":[{"control":"route","action":"option","option":1,"reading":0,"expect":100}]}`;
  const recipe = readSceneRecipeLine(":::scene " + source);
  expect(recipe.derived).toEqual([["gain", 20], ["run", "40+60*route"]]);
  expect(compileSceneRecipe(recipe).title).toBe("Compare two routes");
  expect(readSceneRecipeLine(":::scene " + source.replace('"title":"Compare two routes"', '"title":route'))).toBeUndefined();
  expect(readSceneRecipeLine(":::scene " + source.replace('"gain",20', '"gain",20, ...more'))).toBeUndefined();
});

it("keeps 20 positions distinct, rejecting duplicates without exposing private recipe payloads", () => {
  const full = demoWordLesson(1, "en");
  const duplicate = full.match(/^:::scene 7 .+$/m)[0];
  const mixed = full.replace("\n:::end", "\n" + duplicate + "\n:::scene 21 {}\n:::end");
  const { body, scenes } = readCourseLessonBlocks(mixed).get(1);
  expect(scenes.size).toBe(19);
  expect(scenes.has(7)).toBe(false);
  expect(scenes.get(20).term).toBe("receipt");
  expect(body).not.toContain(":::scene");
  expect(previewCourseSection(mixed, 1)).not.toContain("May I have a receipt?");
  const repaired = numberedSceneAnchors(body.replace("<!-- any:practice 8 -->", "<!-- any:practice 7 -->"), 20);
  const positions = lessonPracticeParts(repaired).flatMap((part) => "practiceIndex" in part ? [part.practiceIndex + 1] : []);
  expect(positions).toHaveLength(20);
  expect(new Set(positions).size).toBe(20);
  expect(positions.at(-1)).toBe(8);
});

it("repairs missing slots in one call and revises a single scene without replacing its neighbors", async () => {
  const store = createStore(":memory:");
  const { body, scenes } = lessonForWords();
  const repairs = [];
  const applied = [];
  const lessonId = "first-train-lesson";
  const options = { courseId: "travel", id: lessonId, title: "Train travel", objective: "Use each word in a sentence", question: "Twenty words" };
  try {
    store.saveLesson({ ...options, activities: [], body,
      scenePlan: { count: 20, kind: "word", language: "en", items: demoWords, action: "Compare two sentences", observation: "Observe how the word is used",
        recipes: demoWords.map((_, index) => index === 6 ? null : scenes.get(index + 1)) } });
    const prepare = createPracticeBuilder({ store, practices: new Map(), validator: { async validate(scene) {
      applied.push(scene.title);
      return { state: "verified", keyCheck: "scene" };
    } }, registry: { selectionFor: () => ({}), async generate(_model, task, prompt) {
      expect(task).toBe("repair");
      const slots = JSON.parse(prompt.split("\nRequested slots: ")[1].split("\n")[0]);
      repairs.push(slots.map(({ number }) => number));
      return slots.map(({ number }) => {
        const source = structuredClone(scenes.get(number));
        if (number === 12) source.examples[1].gloss = "Ask for a window seat using this phrase.";
        return `:::scene ${number} ${JSON.stringify(source)}`;
      }).join("\n");
    } } });

    const first = await prepare(store.read(lessonId));
    expect(first).toHaveLength(20);
    expect(first.map(({ title }) => title)).toEqual(demoWords);
    const updated = await prepare(store.read(lessonId), { instructions: "Use a clearer second example", sceneIndex: 11 });
    expect(repairs).toEqual([[7], [12]]);
    expect(applied).toHaveLength(21);
    expect(updated[11].id).not.toBe(first[11].id);
    expect(updated.filter((_, index) => index !== 11).map(({ id }) => id)).toEqual(first.filter((_, index) => index !== 11).map(({ id }) => id));
    expect(store.read(lessonId).activities).toEqual(updated);
    expect(store.read(lessonId).scenePlan.recipes[11].examples[1].gloss).toContain("window seat");
  } finally { store.close(); }
});

it("renders two different scene kinds in their authored positions without a model call", async () => {
  const store = createStore(":memory:");
  try {
    const word = lessonForWords().scenes.get(1);
    const focus = demoRecipe("focus", "Move only in an English sentence", "en");
    const id = "two-scene-lesson";
    store.saveLesson({ id, courseId: id, title: "Word usage", question: "English", activities: [],
      body: "Look at the word in context.\n\n<!-- any:practice 1 -->\n\nNow move the adverb.\n\n<!-- any:practice 2 -->",
      scenePlan: { count: 2, language: "en", recipes: [word, focus] } });
    const prepare = createPracticeBuilder({ store, practices: new Map(), validator: { async validate() {
      return { state: "verified", keyCheck: "scene" };
    } }, registry: { async generate() { throw new Error("An authored sequence needs no model call."); } } });
    const activities = await prepare(store.read(id), { requireVerified: true });
    expect(activities.map(({ recipe }) => recipe.kind)).toEqual(["word", "focus"]);
  } finally { store.close(); }
});

it("repairs one invalid field in a numbered scene without rebuilding its neighbor", async () => {
  const store = createStore(":memory:");
  try {
    const { body, scenes } = lessonForWords();
    const id = "targeted-repair";
    const original = structuredClone(scenes.get(2));
    original.examples[1].gloss = "";
    const text = [":::lesson 1", "Practise the two words below.", ":::scene 2 " + JSON.stringify(original), ":::end"].join("\n");
    const { sceneDrafts, sceneIssues } = readCourseLessonBlocks(text).get(1);
    expect(sceneDrafts.get(2)).toEqual(original);
    expect(sceneIssues.get(2)).toContain("examples.1.gloss");
    store.saveLesson({ id, courseId: id, title: "Two useful words", question: "Learn the words", activities: [], body,
      scenePlan: { count: 2, kind: "word", language: "en", recipes: [scenes.get(1), null],
        repairHints: Object.fromEntries(sceneIssues), repairDrafts: Object.fromEntries(sceneDrafts) } });
    const checked = [];
    let calls = 0;
    const prepare = createPracticeBuilder({ store, practices: new Map(), validator: { async validate(scene) {
      checked.push(scene.title);
      return { state: "verified", keyCheck: "scene" };
    } }, registry: { selectionFor: () => ({}), async generate(_model, task, prompt) {
      calls++;
      expect(task).toBe("repair");
      const [slot] = JSON.parse(prompt.split("\nRequested slots: ")[1].split("\n")[0]);
      expect(slot.number).toBe(2);
      expect(slot.original).toEqual(original);
      expect(slot.reason).toContain("examples.1.gloss");
      expect(prompt).not.toContain(" - word —");
      return ':::scene 2 {"patch":[{"op":"set","path":["examples",1,"gloss"],"value":"Use the word to find the platform."}]}';
    } } });
    const activities = await prepare(store.read(id), { requireVerified: true });
    const saved = store.read(id).scenePlan;
    expect(activities).toHaveLength(2);
    expect(calls).toBe(1);
    expect(checked).toEqual([scenes.get(1).title, original.title]);
    expect(saved.recipes[0]).toEqual(scenes.get(1));
    expect(saved.recipes[1].examples[1].gloss).toContain("platform");
    expect(saved.repairDrafts).toBeUndefined();
  } finally { store.close(); }
});

it("validates the resulting recipe and rejects patches to protected or unowned paths", () => {
  const source = lessonForWords().scenes.get(1);
  const edit = (path, value) => readSceneRecipeLine(JSON.stringify({ patch: [{ op: "set", path, value }] }), source);
  expect(edit(["examples", 1, "gloss"], "Read the second sign.").examples[1].gloss).toBe("Read the second sign.");
  for (const [path, value] of [
    [["lang"], "fr"], [["kind"], "canvas"], [["constructor", "name"], "Blocked"],
    [["__proto__", "label"], "Blocked"], [["examples", 8], {}], [["examples", 0, "line"], ""],
    [["notARecipeField"], "An ignored property"],
  ]) expect(edit(path, value)).toBeUndefined();
  expect(source.examples[1].gloss).not.toBe("Read the second sign.");
});
