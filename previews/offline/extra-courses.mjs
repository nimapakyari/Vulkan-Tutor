import { showcaseScenes } from "./showcase.mjs";

const risingPhrase = showcaseScenes.find(({ slug }) => slug === "guitar-score").recipe;
export const guitarLessons = [
  {
    title: "Play a four-beat guitar phrase",
    objective: "Read the string and fret in TAB and play two eighth notes in the time of one quarter note.",
    body: "Start on the open D string. The numbers on the TAB tell you the fret. A zero means play the open string. Tap the open note, fret 2, and fret 4 in that order.\n\nPlay the first bar and count **one, two-and, three, four**. The notes on **two-and** share one beat. The open G on beat three lasts for two beats. Lower the tempo and try it again.",
    recipes: [risingPhrase],
  },
  {
    title: "Find the same note on two strings",
    objective: "Use the fretboard to find a second way to play the reference pitch.",
    body: "A fret raises the pitch of a string by one semitone. Play the open D string and then compare it with the open A string. Start from A and move up one fret at a time until the pitches match.\n\nOn a real guitar, these two fingerings sound a little different even when they have the same pitch.",
    recipes: [{ kind: "fretboard", title: "Find another D", prompt: "Play the reference D, then find the same pitch on the A string.",
      reference: { string: 4, fret: 0 } }],
  },
  {
    title: "Hear the space a rest leaves",
    objective: "Count through a quarter rest without losing the pulse.",
    body: "A rest uses up time in the bar. Listen for the silent second beat in the first bar, then compare it with the second bar, which sounds on that beat. Count all four beats in both bars.",
    recipes: [{ kind: "notation", title: "Compare two bars with and without a rest", prompt: "Play both bars. Count through the silence on beat two.",
      clef: "treble", beats: 4, tempo: 76, measures: [
        [{ pitch: "C4", duration: "quarter" }, { pitch: null, duration: "quarter" }, { pitch: "E4", duration: "half" }],
        [{ pitch: "C4", duration: "quarter" }, { pitch: "D4", duration: "quarter" }, { pitch: "E4", duration: "half" }],
      ] }],
  },
];

export const languageLessons = [
  {
    title: "Repair a missed connection",
    objective: "Ask an agent how to reach your destination after a cancellation.",
    body: "Start with what you need now. **What’s the quickest way to …?** asks for a route. Adding **tonight** tells the agent that a service tomorrow won’t help. Build the question, then read the agent’s reply.",
    recipes: [{ kind: "compose", title: "Ask about another way to York", icon: "train", exampleLang: "en",
      incoming: "I’m afraid the last train has been cancelled.", prompt: "Ask for the quickest way to get to York tonight.",
      hint: "Name the destination and when you need to get there.", end: "?",
      tiles: ["to York tonight", "What’s the quickest way", "to get", "to York tomorrow"],
      answers: [{ order: [1, 2, 0], reply: "There’s a replacement bus at 10:20.", note: "Tonight rules out departures tomorrow." }],
      repair: { order: [1, 2, 3], reply: "Tomorrow? The first train leaves at six.", note: "Ask about tonight to hear about the replacement bus." } }],
  },
  {
    title: "Match the words in a booking message",
    objective: "Recognise four phrases that carry important travel information.",
    body: "If a service is **fully booked**, there are no places left. If a service is a **replacement**, it runs because the usual service cannot. Match each phrase to the information you would use to make a decision.",
    recipes: [{ kind: "match-lab", title: "Connect a travel phrase to its meaning", exampleLang: "en", prompt: "Match the phrase to what it tells a traveller.",
      pairs: [
        { left: "Fully booked", right: "No seats remain", reason: "Look for a different departure." },
        { left: "Replacement bus", right: "A bus runs in place of a train", reason: "Check where the bus picks up." },
        { left: "Valid until midnight", right: "You can use it before midnight", reason: "Until sets the end time." },
        { left: "At no extra charge", right: "You do not pay anything more", reason: "The original fare covers it." },
      ] }],
  },
  {
    title: "Listen for a change to your journey",
    objective: "Pick out the departure time, pickup location, and ticket rule in an announcement.",
    body: "Listen once for the overall change. On a second pass, listen for a number, a place name, and what passengers should do with their tickets. You can open the transcript when you want to check what you heard.",
    recipes: [{ kind: "listening-set", title: "Catch the replacement bus", audioLanguage: "en-GB",
      context: "You’re in the station when the next part of your journey changes.",
      script: "The next service to York will be a replacement bus. It leaves at ten twenty from the station’s north entrance. Keep your original train ticket and show it to the driver when you board.",
      questions: [
        { prompt: "When does the bus leave?", choices: ["10:10", "10:20", "10:40"], accept: ["10:20"],
          evidence: "It leaves at ten twenty", reason: "Ten twenty means 10:20." },
        { prompt: "Where do you catch it?", choices: ["North entrance", "South entrance", "Platform 3"], accept: ["North entrance"],
          evidence: "from the station’s north entrance", reason: "The bus leaves from an entrance." },
        { prompt: "What do you show when boarding?", choices: ["A new bus ticket", "Your original train ticket", "A reservation email"],
          accept: ["Your original train ticket"], evidence: "Keep your original train ticket and show it to the driver",
          reason: "Your existing ticket is accepted." },
      ] }],
  },
];

const spatialView = { mode: "3d", view: "three-quarter", cameraInteraction: "orbit", cameraControls: "buttons", groundGrid: true };

export const spatialLessons = [
  {
    title: "Take a slice through a sphere",
    objective: "Find the cut that produces the largest circular cross-section.",
    body: "A flat plane cuts a sphere in a circle. Starting near the top, slide the plane toward the center and watch the exposed circle grow. Rotate the model so you can see the cut face. Continue below the center and see what happens to its diameter.",
    scenes: [{ v: 1, title: "Slice through a sphere", presentation: spatialView,
      nodes: [{ id: "sphere", kind: "sphere", size: [2.6, 2.6, 2.6], color: "#78a7d8" }],
      parameters: [{ id: "cut", label: "Cut height", min: -1.25, max: 1.25, initial: .8, step: .05 }],
      controls: [{ kind: "range", parameter: "cut" }],
      interactions: { crossSection: { parameter: "cut", axis: "y", targets: ["sphere"], keep: "lower", color: "#87d6c4" } } }],
  },
  {
    title: "Unfold the faces of a box",
    objective: "Connect the faces of a solid with the six rectangles in its flat net.",
    body: "A rectangular box has six faces. Opening the hinges changes their orientation while their edge lengths stay the same. Orbit the closed box, then unfold it and use the top view to trace the six rectangles. Which faces stay joined to the bottom?",
    scenes: [{ v: 1, title: "Follow the hinges into a flat net", presentation: spatialView,
      nodes: [{ id: "box", kind: "unfold-box", size: [1.45, .9, 1.14], parameter: "fold",
        faceColors: ["#648ec4", "#acd5c4", "#e4b58b", "#acd5c4", "#e4b58b", "#648ec4"] }],
      parameters: [{ id: "fold", label: "Unfold", min: 0, max: 1, initial: 0, step: .05 }],
      controls: [{ kind: "range", parameter: "fold" }] }],
  },
];
