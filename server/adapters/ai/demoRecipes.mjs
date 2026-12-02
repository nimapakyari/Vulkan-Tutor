import { demoFocusLesson, demoFocusRecipe } from "./demoFocus.mjs";
import { demoComposeLesson, demoComposeRecipe } from "./demoCompose.mjs";
import { demoWritingLesson, demoWritingRecipe } from "./demoWriting.mjs";
import { demoGuitarLesson, demoGuitarRecipe } from "./demoGuitar.mjs";
import { demoColorContextLesson, demoColorContextRecipe } from "./demoColorContext.mjs";
import { demoHeadingsLesson, demoHeadingsRecipe, demoIeltsProduction, demoReadingLesson, demoReadingRecipe } from "./demoLanguage.mjs";
import { demoTenseTimeline, demoTenseTimelineLesson } from "./demoTenseTimeline.mjs";
import { demoVoiceShift, demoVoiceShiftLesson } from "./demoVoiceShift.mjs";
import { demoClauseScope, demoClauseScopeLesson } from "./demoClauseScope.mjs";

const refraction = {
  title: "Bend a beam", angle: "Angle in air", transmitted: "Angle in water", reflected: "Total internal reflection",
  from: { name: "Air", index: 1 }, to: { name: "Water", index: 1.33 },
};
const dialogue = {
  title: "Change the request", setup: "A window is open during a train ride.", exampleLang: "en",
  choices: [
    { label: "Direct", line: "Close the window.", reply: "Oh, okay.", note: "The speaker gives an instruction." },
    { label: "Polite request", line: "Could you close the window?", reply: "Of course. Are you cold?",
      note: "The question gives the other person room to respond." },
  ],
};
const orbit = {
  title: "Move the planet", radius: "Orbital radius", period: "Time per orbit", years: "yr",
  play: "Play orbit", pause: "Pause orbit", step: "Advance a quarter",
};
const rc = { title: "Follow the capacitor voltage", supplyV: 9, initialV: 1, sourceKOhm: 6, capacitanceMicroF: 10, loadsKOhm: [3, 6, 18] };
const worked = {
  title: "Find the unknown",
  steps: [
    { given: "$3x + 2 = 14$", question: "What will leave 3x on its own?", hint: "Undo the added 2.",
      answer: "3x = 12", why: "Subtract the same 2 on both sides to keep the equation balanced." },
    { given: "3x = 12", question: "How do you get one x?", hint: "Three equal shares make 12.",
      answer: "x = 4", why: "Dividing both sides by 3 gives the amount in one share." },
  ],
  transfer: { given: "Three tickets and a one-time $5 fee cost $26 altogether.",
    question: "What does one ticket cost? Show how you used the total.", answer: "$3x + 5 = 26$ → $3x = 21$ → $x = 7$. One ticket costs $7.",
    why: "Remove the single fee before splitting the remaining cost across the three tickets." },
};
const chart = { title: "Follow both cups", control: "Read at the same minute", graph: {
  type: "line", labels: ["0 min", "5 min", "10 min", "15 min"], unit: "°C",
  series: [{ name: "Plain cup", values: [68, 59, 51, 45] }, { name: "Insulated cup", values: [68, 64, 60, 56] }],
} };
const recipes = { refraction, dialogue, orbit, rc, worked, chart };

export function demoRecipe(kind, request, preferred) {
  const lang = "en";
  if (kind === "focus") return demoFocusRecipe(lang);
  if (kind === "tense-timeline") return demoTenseTimeline(lang);
  if (kind === "voice-shift") return demoVoiceShift(lang);
  if (kind === "clause-scope") return demoClauseScope(lang);
  if (kind === "compose") return demoComposeRecipe(lang);
  if (kind === "writing" || kind === "ielts-task1") return demoWritingRecipe(lang, kind === "ielts-task1");
  if (kind === "fretboard") return demoGuitarRecipe(lang);
  if (kind === "color-context") return demoColorContextRecipe(request, lang);
  if (kind === "reading-evidence") return demoReadingRecipe(lang);
  if (kind === "reading-headings") return demoHeadingsRecipe(lang);
  if (kind === "ielts-speaking" || kind === "ielts-task2") return demoIeltsProduction(kind, lang);
  const copy = recipes[kind];
  return copy ? { v: 1, kind, lang, ...copy } : undefined;
}

export function demoRecipeLesson({ kind, lang, exampleLang, mode, format, turns }) {

  if (kind === "focus") return demoFocusLesson();
  if (kind === "tense-timeline") return demoTenseTimelineLesson(lang);
  if (kind === "voice-shift") return demoVoiceShiftLesson(lang);
  if (kind === "clause-scope") return demoClauseScopeLesson(lang);
  if (kind === "compose") return demoComposeLesson(lang);
  if (kind === "writing") return demoWritingLesson(lang, format);
  if (kind === "fretboard") return demoGuitarLesson(lang);
  if (kind === "color-context") return demoColorContextLesson(lang, mode);
  if (kind === "reading-evidence") return demoReadingLesson(lang);
  if (kind === "reading-headings") return demoHeadingsLesson(lang);
  if (kind === "language-lab" && turns?.some(({ mode }) => mode === "essay")) return [
    "### From a stance to a paragraph\n\n- **State a priority:** *I would prioritize …* tells the reader what should come first. *Fare revenue* is the money collected from tickets. **I would prioritize reliable buses and use fare revenue to pay for them.**\n- **Name a consequence:** *make … affordable* describes a change in cost. *Remove a barrier to …* identifies an obstacle that goes away. **Cheaper fares can make evening classes affordable and remove a barrier to study.**\n- **Qualify the claim:** *Although …* introduces a genuine concern. *That would apply only if …* identifies the condition under which it matters. *Widen access to …* connects a policy to something people can now do. Practise each move before putting them together.",
    "Try the same moves in a new paragraph about charging drivers to enter a city centre. Give a position, one concrete consequence and a concern you can answer.",
  ];
  if (kind === "language-lab") return [
    "Start with what the listener or reader needs to understand. Give your own response before looking at a model.",
    "Choose a fresh topic and repeat the structure with a new reason or example.",
  ];
  if (kind === "chart") return [
    "Both cups start at 68°C. Five minutes later the insulated cup is at 64°C and the plain cup is at 59°C, so the gap is 64 − 59 = 5°C. Move to ten minutes and check whether the gap grows.",
    "**Compare the cups at the same minute.** A temperature of 56°C is a reading. A difference of 11°C is a gap. If they later read 50°C and 42°C, find the gap and say whether it grew or shrank.",
  ];
  if (kind === "rc") return [
    "Start with a 10 µF capacitor at 1 V. A 9 V source feeds it through 6 kΩ, with the load in parallel with the capacitor. Predict what happens to the final voltage and the time constant when the load goes from 6 kΩ to 18 kΩ. Switch the load, then go to τ.",
    "At 6 kΩ the final voltage is 4.5 V and τ is 30 ms. At 18 kΩ the divider raises the final voltage to 6.75 V and the equivalent resistance rises from 3 to 4.5 kΩ, so τ becomes 45 ms. **At one time constant the voltage has traveled about 63% of the gap from its initial to its final value.** Predict both readings at 3 kΩ before switching the load again.",
  ];
  if (kind === "orbit") return [
    "If a planet moves twice as far from the Sun, does its year double? Change the radius from 1 to 2 AU and compare a single orbit.",
    "**For a circular orbit around a one-solar-mass star, the period squared equals the radius cubed in years and AU.** At 2 AU, √8 is about 2.83 years. Predict the period at half an AU before moving the slider.",
  ];
  if (kind === "worked") return [
    "Start with 2x + 3 = 13. Subtract 3 from both sides to get 2x = 10, then divide both sides by 2 to get x = 5. Predict the steps of another equation, then try the ticket problem on your own.",
    "**Apply the same operation to both sides.** To check your result, substitute it into the original equation and see whether both sides match.",
  ];
  if (kind === "refraction") return [
    "What happens if a beam hits water at an angle? Drag the light source and compare the angles on both sides.",
    "**Light bends toward the normal as it enters water from air.** At zero degrees, the beam goes straight. Both angles are measured from the dashed line perpendicular to the surface.",
  ];
  return [
    "You’re on a train and the open window makes you cold. Try the sentence both ways and see how the other passenger responds.",
    "**Starting with *Could you …?* makes room for a response.** Try the same pattern when you ask for a glass of water.",
  ];
}
