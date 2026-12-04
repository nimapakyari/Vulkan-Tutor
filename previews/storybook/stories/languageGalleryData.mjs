import { demoRecipe } from "../../../server/adapters/ai/demoRecipes.mjs";
import { demoGroupedLanguage, demoListening, demoPresentSimple } from "../../../server/adapters/ai/demoLanguage.mjs";
import { demoWordLesson } from "../../../server/adapters/ai/demoWords.mjs";
import { compileSceneRecipe } from "../../../server/modules/practice/recipe.mjs";

const base = { v: 1, lang: "en" };
const word = JSON.parse(demoWordLesson(1, "en", { count: 1 }).split("\n").find(line => line.startsWith(":::scene 1 ")).slice(11));
const match = { ...base, kind: "match-lab", title: "Match the request to its purpose", prompt: "Connect each request to the action it asks for.", pairs: [
  { left: "Could you turn it down?", right: "Reduce the volume", reason: "Turn down asks for less sound." },
  { left: "Would you speak up?", right: "Speak more loudly", reason: "Speak up means raise the volume of your voice." },
  { left: "Could we pick this up tomorrow?", right: "Continue later", reason: "Pick this up refers to resuming the conversation." },
] };
const register = { ...base, kind: "register-shift", title: "Ask for an extra day", exampleLang: "en",
  situation: "You need one more day to send a draft.", intent: "Ask to send it on Friday.", contexts: [
    { person: "A teammate", relationship: "You work together every day", cue: "Are you sending the draft today?",
      sample: "Could I send it on Friday instead?", why: "A brief request works with someone who knows the project." },
    { person: "A client", relationship: "You agreed on a deadline", cue: "Will the draft arrive this afternoon?",
      sample: "Would it be possible to send the draft on Friday? I need more time to check the figures.",
      why: "Give the new date and a clear reason when changing an agreed deadline." },
  ] };
const cards = { ...base, kind: "flashcards", title: "Talk about project progress", termLanguage: "en", cards: [
  { term: "on track", meaning: "Likely to finish as planned", example: "The project is still on track for Friday." },
  { term: "run into", meaning: "Encounter a problem unexpectedly", example: "We ran into a problem with the test account." },
  { term: "follow up", meaning: "Contact someone again about a previous matter", example: "I’ll follow up with the supplier tomorrow." },
] };

export const galleryActivities = [
  ["Conversation", demoGroupedLanguage(1, "en")],
  ["Dialogue", demoRecipe("dialogue")],
  ["Sentence building", demoRecipe("compose")],
  ["Register", register],
  ["Tense", demoRecipe("tense-timeline")],
  ["Emphasis", demoRecipe("focus")],
  ["Clause scope", demoRecipe("clause-scope")],
  ["Voice", demoRecipe("voice-shift")],
  ["Word in context", word],
  ["Flashcards", cards],
  ["Gap fill", demoPresentSimple(0).recipe],
  ["Matching", match],
  ["Reading evidence", demoRecipe("reading-evidence")],
  ["Reading headings", demoRecipe("reading-headings")],
  ["Listening", demoListening(0)],
  ["Writing", demoRecipe("writing")],
  ["IELTS Writing Task 1", demoRecipe("ielts-task1")],
  ["IELTS Writing Task 2", demoRecipe("ielts-task2")],
  ["IELTS Speaking", demoRecipe("ielts-speaking")],
  ["Chart reading", demoRecipe("chart")],
].map(([label, recipe]) => ({
  label,
  activity: { ...compileSceneRecipe(recipe), validation: { state: "verified", keyCheck: "gallery-fixture" } },
}));
