import { compileSceneRecipe } from "../../server/modules/practice/recipe.mjs";
import { arrayChapterLessons } from "../../server/modules/subjects/programming/arrayChapter.mjs";

const englishLessons = [
  {
    title: "Ask for a return ticket",
    objective: "Ask politely for a ticket there and back.",
    body: "At a ticket window, **Could I have …?** makes a polite request. A **return ticket** covers both directions. In US English, you may hear **round-trip ticket**.",
    recipes: [
      { kind: "gap-lab", title: "Choose the ticket", prompt: "Complete the request for a ticket there and back.",
        rounds: [{ before: "Could I have", after: "to York, please?", choices: ["a return ticket", "a single ticket", "a platform"],
          accept: ["a return ticket"], hint: "Which ticket includes the journey home?", reason: "A return ticket covers both the outward and the return journey." }] },
      { kind: "compose", title: "Ask at the ticket window", exampleLang: "en", icon: "ticket", incoming: "Hello. How can I help?",
        prompt: "Ask for a return ticket to York.", hint: "Put the polite request before the ticket and destination.", end: "?",
        tiles: ["to York", "Could I have", "a return ticket", "a single ticket"],
        answers: [{ order: [1, 2, 0], reply: "Of course. When are you coming back?", note: "The clerk knows the destination and that you need both journeys." }],
        repair: { order: [1, 3, 0], reply: "One way to York, is that right?", note: "A single ticket covers one direction. Choose the ticket that includes both." } },
    ],
  },
  {
    title: "Read a platform change",
    objective: "Find the current platform and time in a station notice.",
    body: "When a notice says **instead of**, the number before it is the new information. In *Platform 4 instead of Platform 2*, go to Platform 4.",
    recipes: [{ kind: "reading-evidence", title: "Interpret the station notice", passageLang: "en",
      passage: [["The York train will leave from Platform 4 instead of Platform 2.", "It is still scheduled to depart at 10:15."],
        ["Passengers with a valid ticket can take the train as usual.", "Ask at the information desk if you need help finding the platform."]],
      items: [
        { claim: "The York train will leave from Platform 4.", verdict: "true", evidence: [0], reason: "Platform 4 is the new departure platform." },
        { claim: "The departure time has changed.", verdict: "false", evidence: [1], reason: "Still scheduled means the train keeps its original departure time." },
        { claim: "The train has a café.", verdict: "not-given", evidence: [], reason: "The notice does not describe services on the train." },
      ] }],
  },
  {
    title: "Check when the train leaves",
    objective: "Ask a clear question about a scheduled departure.",
    body: "For timetables, use the present simple. After **does**, use the base form: *What time does the train leave?*",
    recipes: [{ kind: "language-lab", title: "Recall the departure question", exampleLang: "en",
      situation: "You know the platform and need the departure time.",
      turns: [{ target: "Departure time", mode: "retrieve", task: "Ask what time the train leaves.",
        accept: ["What time does the train leave?", "When does the train leave?"],
        sample: "What time does the train leave?", note: "Does carries the tense, so use leave rather than leaves." }] }],
  },
  {
    title: "Confirm the new platform",
    objective: "Check the platform in one polite question.",
    body: "Repeat a key detail as a question to confirm what you heard. *Does it leave from Platform 4?* checks the location with the clerk.",
    recipes: [{ kind: "compose", title: "Confirm before heading to the platform", exampleLang: "en", icon: "train",
      incoming: "The York train is leaving from a different platform today.",
      prompt: "Check whether the York train leaves from Platform 4.",
      hint: "Start with Does, use leave, then name the platform.", end: "?",
      tiles: ["from Platform 4", "it leave", "Does", "at Platform 4"],
      answers: [{ order: [2, 1, 0], reply: "Yes, that’s right. Follow the signs to Platform 4.",
        note: "Leave from names the departure point." }],
      repair: { order: [2, 1, 3], reply: "Are you asking which platform it departs from?",
        note: "Use from when you name the point of departure." } }],
  },
];

const javascriptPractice = [
  "```task-javascript", "Complete `readAt` so it returns the value at the supplied index.",
  "--- starter ---", "function readAt(values, index) {\n  return values[0];\n}", "--- cases ---",
  JSON.stringify([
    { name: "First position", check: "console.log(readAt([4, 8, 2], 0))", expected: "4" },
    { name: "Middle position", check: "console.log(readAt([4, 8, 2], 1))", expected: "8" },
    { name: "Last position", check: "console.log(readAt([9, 5], 1))", expected: "5" },
  ]),
  "```",
].join("\n");

function sampleCourse({ id, title, subject, subjectModule, goal, chapter, lessons, referenceChapter, updated }) {
  const built = lessons.map(({ title, objective, body, recipes }, index) => {
    const lessonId = id + "-" + (index + 1);
    return {
      id: lessonId, courseId: id, title, question: objective, objective, body, questions: [], completed: false,
      chapter: { id: id + ":1", ...chapter, count: lessons.length, position: index + 1 },
      activities: recipes.map((recipe, slot) => ({
        ...compileSceneRecipe({ v: 1, lang: "en", ...recipe }), id: lessonId + "-lab-" + (slot + 1),
        validation: { state: "verified", keyCheck: "offline-fixture" },
      })),
    };
  });
  return { course: { id, title, goal, subject, subjectModule, referenceChapter, teachingLanguage: "en", buildState: "complete",
    lessonCount: built.length, completedLessonCount: 0, latestLessonId: built.at(-1).id, resumeLessonId: built[0].id,
    resumeTitle: built[0].title, resumeLessonNumber: 1, nextStep: null, updated }, lessons: built };
}

export function offlineCourses() {
  const arrays = arrayChapterLessons("en");
  return [
    sampleCourse({
      id: "demo-english", title: "English for a Train Journey", subject: "language",
      subjectModule: { id: "english", version: 1, track: "general", targetLanguage: "en" },
      goal: "Buy the right ticket, read a timetable change, and confirm where your train leaves.",
      chapter: { title: "At the station", objective: "Handle a short exchange and act on a station notice." },
      updated: 2,
      lessons: englishLessons.map(lesson => ({ ...lesson,
        body: [lesson.body, ...lesson.recipes.map((_, slot) => "<!-- any:practice " + (slot + 1) + " -->")].join("\n\n") })),
    }),
    sampleCourse({
      ...arrays, id: "demo-programming", subject: "computing",
      subjectModule: { id: "programming", version: 1, track: "arrays" }, referenceChapter: "arrays-v1", updated: 1,
      lessons: arrays.lessons.map((lesson, index) => index === 1 ?
        { ...lesson, body: lesson.body + "\n\n## Try it in JavaScript\n\n" + javascriptPractice } : lesson),
    }),
  ];
}
