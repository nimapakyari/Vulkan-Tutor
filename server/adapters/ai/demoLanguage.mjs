const groups = [
  {
    title: "Clarify a meeting", situation: "Your team has ten minutes before launch.",
    turns: [
      ["Could you…?", "write", "Send a polite request for the file.", "The file is on my laptop.", "Could you send me the file before we start?", "Sure, I'll forward it now."],
      ["Do you mean…?", "speak", "Ask which deadline they mean.", "Let's finish it by noon.", "Do you mean noon today or tomorrow?", "Today, if possible."],
      ["Could we…?", "write", "Ask to move the test by one day.", "The test is booked for Tuesday.", "Could we move the test to Wednesday?", "Wednesday works for me."],
      ["I’d suggest…", "speak", "Make a gentle suggestion about the agenda.", "We have three topics and ten minutes.", "I'd suggest discussing only the launch risks today.", "Good idea. Let's start there."],
      ["If we…, we can…", "write", "Show one condition that makes a decision possible.", "We're still waiting for the costs.", "If we get the costs today, we can decide tomorrow.", "I'll ask for an estimate."],
    ],
  },
  {
    title: "Explain a change", situation: "You are updating a team after a deadline slipped.",
    turns: [
      ["because", "rewrite", "Join the delay and its real cause.", "We paused the test. A safety check was missing.", "We paused the test because a safety check was missing."],
      ["so", "rewrite", "Put the consequence after the cause.", "The venue closed early. We moved the rehearsal.", "The venue closed early, so we moved the rehearsal."],
      ["although", "rewrite", "Show why the result is surprising.", "The screen was small. Everyone could read the chart.", "Although the screen was small, everyone could read the chart."],
      ["yet", "rewrite", "Make clear that you still expect the file.", "I haven't received the file.", "I haven't received the file yet."],
      ["already", "rewrite", "Say the check happened earlier than expected.", "We have checked the audio.", "We've already checked the audio."],
    ],
  },
  {
    title: "Get what you need", situation: "You are at a hotel with a tight travel schedule.",
    turns: [
      ["I'd like…", "speak", "Ask for a room away from the lift.", "What kind of room would you like?", "I'd like a room away from the lift, please.", "There's a quiet room on the third floor."],
      ["Is it possible…?", "speak", "Ask whether you can leave your bags early.", "Your room won't be ready until three.", "Is it possible to leave our bags here until then?", "Yes, you can leave them with me."],
      ["without", "write", "Order tea and say what to leave out.", "Would you like anything with your tea?", "I'd like tea without sugar, please.", "Of course."],
      ["instead of", "write", "Replace one part of your breakfast order.", "Breakfast comes with orange juice.", "Could I have water instead of orange juice?", "Certainly."],
      ["Can you tell me…?", "speak", "Ask when the next airport bus leaves.", "Is there anything else I can help you with?", "Can you tell me when the next airport bus leaves?", "It leaves at half past eight."],
    ],
  },
  {
    title: "Write a better brief", situation: "You are making a short brief for a colleague.",
    turns: [
      ["in plain language", "write", "Request an explanation that a beginner can follow.", "The report explains variance and outliers.", "Explain variance in plain language, using one simple example."],
      ["for example", "rewrite", "Give one concrete example of a vague requirement.", "Use evidence from the feedback.", "Use evidence from the feedback, for example the number of people who mentioned delays."],
      ["keep it under…", "write", "Ask for a short summary with a measurable limit.", "I can write a page for you.", "Please summarize the risks and keep it under 100 words."],
      ["rather than", "rewrite", "Change what the reader should do with the examples.", "List the examples.", "Compare two examples rather than listing all of them."],
      ["check whether", "write", "Ask for an explicit verification step.", "I've drafted the chart caption.", "Check whether the caption names the unit and the time period."],
    ],
  },
];

export const demoLanguageGroups = groups.map(({ turns }) => turns.map(([target]) => target));
export function demoGroupedLanguage(index, lang) {

  const group = groups[index];
  return { v: 1, kind: "language-lab", lang, exampleLang: "en", title: group.title, situation: group.situation,
    turns: group.turns.map(([target, mode, task, cue, sample, reply]) => ({
      target, mode, task, cue, sample, reply, ...(mode === "speak" && { seconds: 35 }),
      note: "Reread your version and check whether your intent comes across clearly.",
    })) };
}

const passage = [
  ["The East Quay library began lending repair tools in 2023.", "Members may borrow one tool for up to seven days without paying a fee.",
    "The service was originally offered on Wednesdays only."],
  ["After six months, the library added a Saturday session.", "Staff repair returned tools before they go back on the shelves.",
    "The project publishes the number of items borrowed but does not identify individual borrowers."],
];
const reading = [
  ["Members can borrow a tool for a week for free.", "true", [1], "Up to seven days means a week, and the text says no fee."],
  ["From the start, the service was offered on Saturdays.", "false", [2, 3], "The service began on Wednesdays only. Saturdays were added six months later."],
  ["Most of the original tools were donated by local businesses.", "not-given", [], "The text says when lending began. It doesn't say where the original tools came from."],
];
export function demoReadingRecipe(lang) {
  return { v: 1, kind: "reading-evidence", lang, passageLang: "en",
    title: "Find the sentence that proves it",
    passage, items: reading.map(([claim, verdict, evidence, en]) => ({ claim, verdict, evidence, reason: en })) };
}

export function demoReadingLesson(lang) {
  return [
    "A passage says the library is closed on Mondays. That directly contradicts the statement that it opens on Mondays. For a different day the text never discusses, leave the claim undecided. Look for a line that can settle each claim below.",
    "Try a fresh case. The notice says a class runs on Fridays. It says nothing about the fee. How would you mark the claim that the class is free, and what fact would settle it?",
  ];
}

export function demoHeadingsRecipe(lang) {

  return {
    v: 1, kind: "reading-headings", lang, passageLang: "en",
    title: "Find the whole-paragraph heading",
    headings: [
      "Measuring nighttime noise with sensors", "Redesigning streets to keep trees alive",
      "Why shade makes streets easier to walk along", "An ideal air temperature for walking", "Choosing better trees at a nursery",
    ],
    paragraphs: [
      {
        sentences: [
          "To see whether shaded streets changed how people walked, a town compared two routes on equally hot afternoons.",
          "Sensors logged air temperature and nighttime noise, while volunteers recorded where pedestrians paused to rest.",
          "On the shaded route, walkers rarely stopped for breaks, even when air temperature was similar on both streets.",
          "The researchers concluded that direct sun mattered more for a comfortable walk than the air temperature alone.",
        ],
        heading: 2, clue: 3, distractor: 0,
        reason: "The route comparison shows how shade makes walking easier even when the air temperature is nearly the same.",
        contrast: "Nighttime noise is one measurement. The researchers draw their conclusion about walking comfort.",
      },
      {
        sentences: [
          "The same town struggled to keep its new street trees alive after planting.",
          "Staff tried different species from a local nursery, but the space beneath the pavement still left little room for roots.",
          "The council widened planting strips and used paving that let rain reach the soil.",
          "Survival improved along the redesigned streets even when crews planted the same tree species as before.",
        ],
        heading: 1, clue: 3, distractor: 4,
        reason: "Changing the street gave the roots more space and water. Even the original tree species survived better.",
        contrast: "The nursery trial was an early attempt. The final comparison is about the redesigned street.",
      },
    ],
  };
}

export function demoHeadingsLesson(lang) {
  return [
    "A paragraph explains why birds returned to a wetland and briefly describes the color of their wings. Your heading should cover **the point the paragraph makes**. Read each paragraph below and put its main idea into a few words before you choose.",
    "Try a fresh case. A bakery first checked flour prices, then cut its energy use by changing when it baked. Write a heading for that paragraph and name the detail you left out.",
  ];
}

export function demoIeltsProduction(kind, lang) {

  const turn = (target, mode, task, cue, sample, note, optional) => ({
    target, mode, task, cue, sample, note: note,
  });
  if (kind === "ielts-speaking") return {
    v: 1, kind: "language-lab", lang, exampleLang: "en", title: "Three kinds of speaking",
    situation: "You are talking about learning a new skill.",
    turns: [
      { ...turn("Part 1", "speak", "Give a direct answer and a short reason.",
        "Do you enjoy learning new skills?", "Yes, especially practical ones. I like seeing a clear result after a few tries.",
        "Answer first, then make the reason personal."), seconds: 25 },
      { ...turn("Part 2", "speak", "Use one minute to plan, then tell the story aloud.",
        "Describe a skill you learned. Say what it was, how you learned it and what changed after you learned it.",
        "Last year I learned to repair a punctured bike tyre. I watched a short demonstration, then tried the steps in my garage.",
        "This excerpt sets up the story. Add the difficulty and what changed."), prepare: 60, seconds: 120 },
      { ...turn("Part 3", "speak", "Give a reasoned answer and qualify it with an example.",
        "Should schools teach practical skills alongside academic subjects?",
        "Yes, because students can use both kinds of knowledge together. For instance, a budgeting project makes percentages less abstract.",
        "The example explains how the two kinds of learning support each other."), seconds: 45 },
    ],
  };
  return {
    v: 1, kind: "language-lab", lang, exampleLang: "en", title: "Build a Task 2 argument",
    situation: "Should public transport be free?",
    turns: [
      { ...turn("Position", "write", "State your position in one qualified sentence.",
        "Some people think public transport should be free for everyone. To what extent do you agree?",
        "I support free public transport for low-income passengers, while fares can fund reliable services elsewhere.",
        "A qualified position can still answer the question directly."), patterns: ["I would prioritize …", "fare revenue"] },
      { ...turn("Support", "rewrite", "Turn the vague reason into a causal chain and a concrete example.",
        "Free public transport is good because it helps people.",
        "Removing fares can make job interviews affordable. Someone who works irregular shifts could then accept a shift without paying half their earnings for the trip.",
        "The example shows how the policy leads to the outcome."), patterns: ["make … affordable", "remove a barrier to …"] },
      { ...turn("Concession", "write", "Acknowledge the funding concern and add a condition to your proposal.",
        "The city might lose the fare revenue that keeps buses running.",
        "Although losing fare revenue could cut services, that would apply only if the city failed to replace it.",
        "The concession names a real cost. The condition tells the reader when it matters."),
        patterns: ["although …", "that would apply only if …"] },
      turn("Full response", "essay", "Write your own Task 2 answer of at least 250 words.",
        "Some people think public transport should be free for everyone. To what extent do you agree?",
        "Free travel can widen access to work, but removing all fares also leaves a funding question. I would make essential trips affordable first and use the remaining fare revenue to improve reliability.",
        "This is an opening excerpt. Develop your reasons and examples in your own full answer."),
    ],
  };
}
const presentSimple = [
  ["Describe a routine", "Use the present simple for a habit. *I take the train at seven* describes my usual day.",
    "We", "dinner at seven on weekdays.", "eat", ["are eating", "eats"], "Use the base form with *we* to describe a routine."],
  ["Add an ending for she", "With **he**, **she**, or **it**, an ordinary present-simple verb usually takes **-s**.",
    "Nora", "her bike to work most mornings.", "rides", ["ride", "is ride"], "One named person takes *rides*."],
  ["Use -es and -ies", "The spelling changes after some endings. *Watch* becomes *watches*. A consonant before **y** makes *study* become *studies*.",
    "Her brother", "architecture every Tuesday.", "studies", ["studys", "study"], "Change the consonant plus *y* to *-ies*."],
  ["Make a negative", "To say a routine does not happen, use **don't** or **doesn't** and then the base verb.",
    "The café", "serve breakfast on Sundays.", "doesn't", ["don't", "isn't"], "The café is singular. *Doesn't* carries the present tense."],
  ["Ask a yes-or-no question", "Start with **Do** or **Does**. Give the main verb its base form.",
    "Does Ana", "the first train every day?", "take", ["takes", "taking"], "After *does*, the main verb is *take*."],
  ["Ask for a detail", "Put the question word first: **where + does + subject + base verb**.",
    "Where", "the airport bus leave from?", "does", ["do", "is"], "Use *does* for the singular subject *the airport bus*."],
  ["Place a frequency word", "In an ordinary statement, **usually** goes before the main verb: *I usually walk*. With *be*, say *I am usually early*.",
    "I", "take my lunch to work.", "usually", ["now", "yesterday"], "*Usually* tells how often the routine happens."],
  ["Use be without do", "*Be* forms its own questions. Move **am**, **is**, or **are** before the subject.",
    "Are they", "at the office on Mondays?", "usually", ["do", "does"], "*Are* already makes this the question. *Usually* adds frequency."],
  ["Read a timetable", "The present simple can tell you when a scheduled event happens, including a future departure.",
    "The bus", "at 8:20 tomorrow morning, according to the timetable.", "departs", ["depart", "is depart"], "The fixed schedule licenses *departs* for tomorrow."],
  ["Check a new routine", "An interview answer can combine a routine and a follow-up question. Listen for which word carries the present tense.",
    "What time does your shift", "on Fridays?", "start", ["starts", "starting"], "*Does* marks the question, so use the base form *start*."],
];

export function demoPresentSimple(index) {
  const [name, explanation, before, after, key, wrong, reason] = presentSimple[index % presentSimple.length];
  const title = index < presentSimple.length ? name : `${name} in a recap ${index + 1}`;
  const choices = [...wrong];
  choices.splice(index % 3, 0, key);
  return { title, explanation, recipe: { v: 1, lang: "en", kind: "gap-lab", title,
    prompt: "Complete the sentence in natural English.", rounds: [{ before, after, choices, accept: [key], reason: reason.replace(/\*([^*]+)\*/g, "“$1”"),
      hint: "Check the subject, the auxiliary, and what the sentence describes." }] } };
}

export function demoListening(index) {
  const place = ["community garden", "repair café", "book exchange"][index % 3];
  const [day, number, item] = [["Thursday", "six", "gloves"], ["Monday", "eight", "labels"],
    ["Saturday", "five", "bags"]][index % 3];
  const title = `Listen for the details at the ${place}`;
  const script = `Thanks for signing up for the ${place}. We had planned to meet on Tuesday, but the first session is on ${day} instead. The bus drops you across the street. Meet at gate ${number}, and bring your own ${item}. You can leave coats inside the office.`;
  return { v: 1, lang: "en", kind: "listening-set", title, context: `Listen to a volunteer coordinator explain changes to the first ${place} session.`,
    audioLanguage: "en-GB", script, questions: [
      { prompt: "What day is the first session?", choices: ["Tuesday", day, "Friday"], accept: [day],
        evidence: `the first session is on ${day} instead.`, reason: "The coordinator replaces the original day." },
      { prompt: "Which gate is the meeting point?", accept: [number, String([6, 8, 5][index % 3])],
        evidence: `Meet at gate ${number}`, reason: "The gate number follows the instruction to meet." },
      { prompt: "What should volunteers bring?", accept: [item], evidence: `bring your own ${item}.`,
        reason: "Coats can stay in the office, but this item is requested." },
    ] };
}
