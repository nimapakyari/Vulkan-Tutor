import { compileSceneRecipe } from "../../server/modules/practice/recipe.mjs";
import { demoProgrammingChapters } from "./programming-courses.mjs";
import { showcaseScenes } from "./showcase.mjs";
import { arrayChapterLessons } from "../../server/modules/subjects/programming/arrayChapter.mjs";
import { compileSceneArtifact } from "../../server/modules/practice/scene/artifact.mjs";
import { guitarLessons, languageLessons, spatialLessons } from "./extra-courses.mjs";

const englishLessons = [
  {
    title: "Ask for a return ticket",
    objective: "Ask politely for a ticket there and back.",
    body: "At a ticket window, **Could I have …?** makes a polite request. A **return ticket** covers both directions. In US English, you may hear **round-trip ticket**.\n\nSay the ticket first and the destination next: *Could I have a return ticket to York, please?* To travel in one direction only, ask for a **single ticket**. The clerk may then ask when you plan to come back.",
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
    body: "When a notice says **instead of**, the number before it is the new information. In *Platform 4 instead of Platform 2*, go to Platform 4.\n\nCheck the time separately. **Still scheduled** tells you that the original departure time stands. If you have only a minute, find those two details first: where to go and when the train leaves.",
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
    body: "For timetables, use the present simple. After **does**, use the base form: *What time does the train leave?*\n\nAsk *When does the next train leave?* if you do not know which service to take. To check a specific time, ask *Does it leave at ten fifteen?*",
    recipes: [{ kind: "language-lab", title: "Recall the departure question", exampleLang: "en",
      situation: "You know the platform and need the departure time.",
      turns: [{ target: "Departure time", mode: "retrieve", task: "Ask what time the train leaves.",
        accept: ["What time does the train leave?", "When does the train leave?"],
        sample: "What time does the train leave?", note: "Does carries the tense, so use leave rather than leaves." }] }],
  },
  {
    title: "Confirm the new platform",
    objective: "Check the platform in one polite question.",
    body: "Repeat a key detail as a question to confirm what you heard. *Does it leave from Platform 4?* checks the location with the clerk.\n\nRepeat only the detail you want to confirm. If the answer surprises you, *Sorry, did you say Platform 4?* gives the other person a chance to repeat it.",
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
  {
    title: "Ask for an alternative",
    objective: "Ask for a specific alternative when a plan changes.",
    body: "A delay can mean missing a connection or arriving after a hotel desk closes. Start with the problem in one sentence, then ask for the alternative you need.\n\n**Could I take the next train instead?** gives the agent a clear decision to make. With a friend, *Can we take the next one?* works because you already share the context.",
    recipes: [{ kind: "register-shift", title: "Change the plan for two listeners", exampleLang: "en",
      situation: "A delayed train", intent: "Ask to take a later service.",
      contexts: [
        { person: "Travel companion", relationship: "You are making the plan together", cue: "We’re going to miss the connection.",
          sample: "Can we take the next one?", why: "You both know which service you mean." },
        { person: "Station agent", relationship: "The agent needs to check your ticket", cue: "Your train has just left.",
          sample: "Could I take the next train with this ticket?", why: "Name the service and the ticket so the agent can check both." },
      ] }],
  },
  {
    title: "Write a short delay update",
    objective: "Give someone a useful arrival update.",
    body: "When someone is waiting for you, tell them what changed and when you expect to arrive. **My train is delayed. I should be there by six.** gives them enough information to plan.\n\n**By** means no later than that time. Use *around six* when the estimate is less certain. If you cannot estimate the time, say *I’ll let you know when I’m on the next train.*",
    recipes: [{ kind: "gap-lab", title: "Set a clear expectation", prompt: "Say you expect to arrive no later than six.",
      rounds: [{ before: "I should be there", after: "six.", choices: ["by", "since", "for"], accept: ["by"],
        hint: "Which word sets the latest time?", reason: "By six means no later than six." }] }],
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

const scienceLessons = [
  { title: "Compare planetary years", objective: "Use orbital radius to compare the length of a year.",
    body: "An orbit at a greater radius takes longer to complete around the same star. A planet twice as far out takes more than twice as long to go around. Change the radius, play the orbit, and read how the period changes in the model.",
    scene: "orbital-period" },
  { title: "Follow a ray through glass", objective: "Find the angle at which a ray can no longer leave the glass.",
    body: "Light from a distant object changes direction when it crosses a boundary. A ray traveling from glass into air bends away from the normal. Increase the incidence angle until the transmitted ray disappears. At that point the ray reflects inside the glass.",
    scene: "refraction" },
  { title: "Compare observation times", objective: "See how an extreme measurement moves the mean and median.",
    body: "Repeated measurements sometimes include one unusually long time. Drag the final observation to the right. Watch how the mean responds to the new distance while the median depends on the order of the times. Which would you report as typical?",
    scene: "mean-and-median" },
].map(({ scene, ...lesson }) => ({ ...lesson, recipes: [showcaseScenes.find(({ slug }) => slug === scene).recipe] }));

function sampleCourse({ id, title, subject, subjectModule, goal, chapters, parentCourseId, updated }) {
  let number = 0;
  const built = chapters.flatMap(({ title: chapterTitle, objective: chapterObjective, lessons }, chapterIndex) =>
    lessons.map(({ title, objective, body, recipes = [], scenes = [] }, index) => {
      const lessonId = id + "-" + (++number);
      const activities = [
        ...recipes.map(recipe => compileSceneRecipe({ v: 1, lang: "en", ...recipe })),
        ...scenes.map(spec => compileSceneArtifact(spec)),
      ];
      return {
        id: lessonId, courseId: id, title, question: objective, objective,
        body: body.includes("<!-- any:practice") ? body : [body, ...activities.map((_, slot) => "<!-- any:practice " + (slot + 1) + " -->")].join("\n\n"),
        questions: [], completed: false,
        chapter: { id: id + ":" + (chapterIndex + 1), title: chapterTitle, objective: chapterObjective, count: lessons.length, position: index + 1 },
        activities: activities.map((activity, slot) => ({
          ...activity, id: lessonId + "-lab-" + (slot + 1),
          validation: { state: "verified", keyCheck: "offline-fixture" },
        })),
      };
    }));
  return { course: { id, title, goal, subject, subjectModule, parentCourseId, teachingLanguage: "en", buildState: "complete",
    lessonCount: built.length, completedLessonCount: 0, latestLessonId: built.at(-1).id, resumeLessonId: built[0].id,
    resumeTitle: built[0].title, resumeLessonNumber: 1, nextStep: null, updated }, lessons: built };
}

export function offlineCourses() {
  const readValue = arrayChapterLessons("en").lessons[1];
  return [
    sampleCourse({
      id: "demo-english", title: "English for a Train Journey", subject: "language", updated: 3,
      subjectModule: { id: "english", version: 1, track: "general", targetLanguage: "en" },
      goal: "Buy a ticket, interpret station notices, and explain travel changes clearly.",
      chapters: [
        { title: "At the station", objective: "Handle a short exchange and act on a station notice.", lessons: englishLessons.slice(0, 3) },
        { title: "When plans change", objective: "Confirm the change and tell others what to expect.", lessons: englishLessons.slice(3) },
      ],
    }),
    sampleCourse({
      id: "demo-programming", title: "Practical Programming", subject: "computing", updated: 2, parentCourseId: "demo-english",
      subjectModule: { id: "programming", version: 1, track: "general" },
      goal: "Build a system diagram, run JavaScript, and work through data structures and models.",
      chapters: demoProgrammingChapters({ ...readValue, body: readValue.body + "\n\n## Try it in JavaScript\n\n" + javascriptPractice }),
    }),
    sampleCourse({
      id: "demo-general", title: "How We Observe the Sky", subject: "astronomy", updated: 1, parentCourseId: "demo-programming",
      goal: "Explore orbits, light, and ways to interpret measurements.",
      chapters: [{ title: "Motion, light, and measurements", objective: "Use three models to understand observations.", lessons: scienceLessons },
        { title: "Investigate the Moon", objective: "Connect lunar position with the phase visible from Earth.", lessons: [
          { title: "Find first quarter", objective: "Move the Moon until half of its Earth-facing disc is lit.",
            body: "Sunlight comes from the left in this model. At first quarter, half of the disc facing Earth is lit. Drag the Moon or use the position slider until the reading reaches 50% on the waxing side, then check the phase.",
            recipes: [{ kind: "phase-lab", title: "Compare the orbit and the view from Earth",
              prompt: "Move the Moon to first quarter.", start: 0, target: "first-quarter" }] },
        ] }],
    }),
    sampleCourse({
      id: "demo-guitar", title: "First Steps on Guitar", subject: "music", updated: 4,
      goal: "Play a guitar phrase, match a pitch across strings, and count a rest.",
      chapters: [{ title: "Notes and rhythm", objective: "Read, play, and count a short phrase.", lessons: guitarLessons }],
    }),
    sampleCourse({
      id: "demo-physics-3d", title: "Explore Solids in 3D", subject: "physics", updated: 0,
      goal: "Use interactive three-dimensional models to explore cross-sections and hinged nets.",
      chapters: [{ title: "Inside a solid", objective: "Compare a solid with a slice and a net.", lessons: spatialLessons }],
    }),
    sampleCourse({
      id: "demo-english-conversation", title: "English When Plans Change", subject: "language", updated: -1,
      subjectModule: { id: "english", version: 1, track: "general", targetLanguage: "en" },
      goal: "Ask for another route, understand a booking message, and listen for details in an announcement.",
      chapters: [{ title: "Find another way", objective: "Use speaking, reading, and listening to respond to a disruption.", lessons: languageLessons }],
    }),
  ];
}
