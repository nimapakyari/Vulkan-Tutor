import { demoRecipe } from "../../../server/adapters/ai/demoRecipes.mjs";
import { compileSceneRecipe } from "../../../server/modules/practice/recipe.mjs";
import { boardExamples } from "./boardExamples.mjs";
import { composedExamples } from "./composedExamples.mjs";

const common = { v: 1, lang: "en" };

const code = {
  ...common, kind: "code", title: "Convert hours to minutes",
  prompt: "Change the number of hours and run the conversion.",
  run: "Run code", output: "Output", error: "The code could not run.",
  source: "const hours = 2;\nconsole.log(hours * 60);",
  sample: "const hours = 3;\nconsole.log(hours * 60);",
};

const check = {
  ...common, kind: "quiz", title: "Compare waiting times",
  question: "The first bus takes 28 minutes and the second takes 19. How much time does the second bus save?",
  choices: [
    { label: "9 minutes", feedback: "Compare the times by subtracting 19 from 28." },
    { label: "19 minutes", feedback: "That is the time for the second trip. Find the gap between the two times." },
    { label: "47 minutes", feedback: "That is the total time if you take both trips." },
  ],
  correct: 0,
};

const volume = {
  ...common, kind: "composed-scene", title: "Explore the volume of a cube",
  prompt: "Double the side length and see how the volume changes.", view: "3d", extent: 5,
  controls: [{ type: "range", id: "side", label: "Side length (cm)", min: 1, max: 4, step: 1, start: 2 }],
  marks: [{ id: "cube", shape: "box", size: ["side", "side", "side"], color: "blue", material: "solid" }],
  readings: [{ label: "Volume", value: "side ** 3", unit: "cm³", precision: 0 }],
  tests: [{ control: "side", action: "max", reading: 0, expect: 64 }],
};

const playbackRecipe = {
  ...common, kind: "chart", title: "Inspect training and validation loss", playback: true,
  control: "Epoch", graph: { type: "line", unit: "Loss", labels: ["0", "1", "2", "3", "4", "5", "6"],
    series: [{ name: "Training", values: [.69, .6, .48, .37, .28, .22, .17] },
      { name: "Validation", values: [.71, .64, .54, .49, .48, .51, .58] }] },
};
export const playbackChart = compileSceneRecipe(playbackRecipe);

export const practiceGalleryActivities = [
  ["Predict batch cost", {
    ...common, kind:"cascade-lab", title:"One image over the limit",
    prompt:"How long does the new job take?", input:"Images", values:[8, 9, 17, 16, 24],
    steps:[{ label:"Batches", op:"ceilDiv", by:8 }, { label:"Seconds", op:"multiply", by:3 }],
    why:"Eight images fit in one batch. A single leftover image still costs a full three seconds.",
  }],
  ["Change the subject", {
    ...common, kind:"cascade-lab", title:"Meeting the team",
    prompt:"Which verb completes the sentence about being on time?", input:"Subject", values:["Mira", "The twins", "I", "Ben"],
    steps:[
      { label:"Pronoun", op:"map", pairs:[["Mira","she"],["The twins","they"],["I","I"],["Ben","he"]] },
      { label:"___ on time", op:"map", pairs:[["she","is"],["they","are"],["I","am"],["he","is"]] },
    ],
    why:"Replace the name with a pronoun first. Match be to the pronoun.",
  }],
  ["Compare a chart", demoRecipe("chart")],
  ["Play a chart", playbackRecipe],
  ["Adjust a diagram", demoRecipe("refraction")],
  ["Build a worked solution", demoRecipe("worked")],
  ["Explore a model", volume],
  ["Play a simulation", demoRecipe("rc")],
  ["Practice a skill", demoRecipe("fretboard")],
  ["Edit a program", code],
  ["Check your understanding", check],
  ...[...composedExamples,...boardExamples].map(recipe => [recipe.title, recipe]),
].map(([label, recipe]) => ({ label, activity: compileSceneRecipe(recipe) }));
