import { expect, it } from "vitest";
import { createStore } from "../server/adapters/sqlite/store.mjs";
import { demoWordLesson, demoWords } from "../server/adapters/ai/demoWords.mjs";
import { demoRecipe } from "../server/adapters/ai/demoRecipes.mjs";
import { previewCourseSection, readCourseLessonBlocks } from "../server/modules/generation/prompts.mjs";
import { createPracticeBuilder } from "../server/modules/practice/builder.mjs";
import { lessonPracticeParts, numberedSceneAnchors, singleSceneAnchor } from "../shared/practice/slots.ts";
import { lessonLayout, lessonSections } from "../shared/practice/lessonSections.ts";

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
