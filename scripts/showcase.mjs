import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createStore } from "../server/adapters/sqlite/store.mjs";
import { demoArtScene } from "../server/adapters/ai/demoArtScene.mjs";
import { readPractice } from "../server/modules/practice/artifact.mjs";
import { compileSceneRecipe } from "../server/modules/practice/recipe.mjs";

const task = (kind, prompt) => ["", "```task-" + kind, prompt, "```"].join("\n");
const scene = (slug, kind, title, fields, shot = {}) => ({ slug, recipe: { v: 1, lang: "en", kind, title, ...fields }, shot });

const ux = scene("focus-target", "studio", "How hard is that button to hit?", {
  preset: "target-acquisition", prompt: "Increase the distance. Can a wider target offset it?",
  target: { distance: 266, width: 32 },
});
const color = scene("color-audit", "palette-audit", "Check both color pairs", {
  sample: { heading: "Join a night tour", detail: "Last entry is at 9:30 pm.", action: "Book a place" },
  palettes: [
    { name: "Mist", text: "#697c88", surface: "#eef5f7", accent: "#809cb7", onAccent: "#ffffff" },
    { name: "Deep tide", text: "#334e62", surface: "#eaf6f7", accent: "#254969", onAccent: "#ffffff" },
  ],
}, { click: "Deep tide" });
const sorting = scene("insertion-sort", "algorithm-sort", "Watch the sorted prefix grow", {
  algorithm: "insertion", values: [7, 2, 8, -1, 5, 2, 4],
}, { step: 13 });
const classifier = scene("classifier-threshold", "classifier", "Raise the review threshold", {
  prompt: "Compare catching missed faults with sending extra components to review.",
  positiveLabel: "Inspect",
  samples: [
    { label: "Panel 01", score: 18, actual: false }, { label: "Panel 02", score: 34, actual: false },
    { label: "Panel 03", score: 49, actual: true }, { label: "Panel 04", score: 53, actual: false },
    { label: "Panel 05", score: 64, actual: true }, { label: "Panel 06", score: 66, actual: false },
    { label: "Panel 07", score: 74, actual: true }, { label: "Panel 08", score: 83, actual: true },
    { label: "Panel 09", score: 91, actual: true },
  ],
});
const orbit = scene("orbital-period", "orbit", "How long is a year here?", {
  radius: "Orbital radius", period: "Orbital period", years: "years", play: "Play orbit", pause: "Pause orbit", step: "Quarter orbit",
}, { key: "End" });
const refract = scene("refraction", "refraction", "Turn a ray inside glass", {
  angle: "Angle of incidence", transmitted: "Angle in air", reflected: "Total internal reflection",
  from: { name: "Glass", index: 1.5 }, to: { name: "Air", index: 1 },
}, { step: 40 });
const gravity = scene("gravity-field", "canvas", "Measure how gravity falls off", {
  mode: "field", task: "Move the probe from four units to two. Predict the new field strength.",
  nodes: [["Source", "circle", 28, 50, "iris"], ["Probe", "point", 68, 50, "mint"]],
});
const trajectory = scene("projectile-flight", "studio", "Find a longer flight", {
  preset: "trajectory", prompt: "Keep the launch speed fixed and compare two angles.",
  caption: "Ideal flight over level ground with no air resistance.",
});
const circuit = scene("rc-transient", "rc", "Follow a capacitor’s voltage", {
  supplyV: 9, initialV: 0, sourceKOhm: 4, capacitanceMicroF: 18, loadsKOhm: [1, 8, 32],
}, { click: "Go to one time constant" });
const music = scene("guitar-score", "guitar-score", "Play the rising phrase", {
  prompt: "Tap or play the notes. Keep the two eighth notes inside one beat.", tempo: 72, beats: 4, measures: [
    [{ string: 4, fret: 0, duration: "quarter" }, { string: 4, fret: 2, duration: "eighth" },
      { string: 4, fret: 4, duration: "eighth" }, { string: 3, fret: 0, duration: "half" }],
    [{ string: 2, fret: 0, duration: "quarter" }, { string: 3, fret: 2, duration: "quarter" },
      { string: 3, fret: 0, duration: "quarter" }, { string: 4, fret: 4, duration: "quarter" }],
  ],
});
const writing = scene("ielts-chart", "writing", "Tell the story of the two lines", {
  format: "task1", exampleLang: "en", prompt: "Write an overview and a comparison supported by figures.",
  reveal: "Compare with a model", tip: "Spot which site finishes ahead, then find two figures with the same unit.",
  checks: ["Name the reversal.", "Use matching years and units.", "Avoid explaining causes the chart cannot show."],
  graph: { type: "line", labels: ["2021", "2022", "2023", "2024", "2025"], unit: "thousand visits", series: [
    { name: "Harbor gallery", values: [20, 27, 35, 41, 47] },
    { name: "Hilltop museum", values: [38, 35, 34, 33, 34] },
  ] },
  drills: [
    { pattern: "overtook …", task: "Write an overview of the change in rankings.", sample: "Harbor gallery overtook Hilltop museum.", reason: "The overview states the reversal without listing numbers." },
    { pattern: "stood at …, compared with …", task: "Compare both venues in 2025.", sample: "Gallery visits stood at 47,000, compared with 34,000 at the museum.", reason: "The figures describe the same year and unit." },
  ],
  example: "The line chart compares annual attendance at Harbor gallery and Hilltop museum between 2021 and 2025. The figures show the number of visits, measured in thousands.\n\nOverall, the gallery overtook the museum as its attendance grew steadily. The museum recorded a slight decline across the period, with a small increase in the final year. The gap between the two institutions therefore changed direction.\n\nHarbor gallery began with 20,000 visits, compared with 38,000 at the museum. A year later, increases at the gallery and a fall at the museum had cut that difference to 8,000 visits. In 2023, gallery attendance reached 35,000, just ahead of the museum’s 34,000.\n\nThe gap widened over the final two years, with gallery attendance reaching 41,000 in 2024 and 47,000 in 2025. The museum ended the period with 34,000 visits, one thousand more than in the previous year. By the final year, the gallery led by 13,000 visits and had more than doubled its starting figure.",
  reason: "The overview identifies the reversal. Three selective comparisons show its size and timing.",
}, { draft: "Overall, Harbor gallery overtook Hilltop museum as its attendance grew steadily." });

const research = scene("search-strategy", "search-strategy", "Find the operator’s timetable", {
  goal: "Find the actual closing time of a public ferry route.",
  queries: [
    { label: "Broad search", query: "evening ferry times", lesson: "The first hit is a general guide, with no official schedule.",
      results: [{ title: "Five scenic evening ferry routes", snippet: "A trip report introduces routes and viewpoints." }] },
    { label: "Operator filter", query: "harbor route timetable site:example.com", lesson: "A source filter narrows the results to the operator.",
      results: [{ title: "Harbor route weekday timetable", snippet: "The final ferry leaves the east terminal at 21:40 Monday to Friday." }] },
  ],
}, { click: "Operator filter" });
const focus = scene("keyboard-focus", "focus-order", "Try the second keyboard route", {
  elements: ["Date", "Time", "Guests", "Reserve"],
  orders: [{ label: "Date first", sequence: [0, 1, 2, 3] }, { label: "Guests first", sequence: [2, 0, 1, 3] }],
}, { click: "Guests first", afterClick: "Next focus (simulation)" });
const signal = scene("signal-steps", "step-motion", "Watch the message cross the link", {
  caption: "A change travels from a sender to a receiver.",
  objects: [{ label: "Message", tone: "active" }, { label: "Buffer", tone: "compare" }],
  frames: [
    { label: "Pack the message", note: "The sender prepares the data.", positions: [{ at: [15, 62] }, { at: [45, 43] }] },
    { label: "Wait in the buffer", note: "The message waits until the link is free.", positions: [{ at: [45, 62] }, { at: [45, 43] }] },
    { label: "Deliver", note: "The receiver can now read the message.", positions: [{ at: [83, 62] }, { at: [45, 43] }] },
  ],
}, { click: "Next" });
const flow = scene("request-flow", "canvas", "Route a booking request", {
  mode: "flow", task: "Trace a booking from the app to storage. Where would you put a queue?",
  nodes: [["Web app", "client", 19, 41, "sky"], ["Booking API", "server", 48, 41, "iris"],
    ["Reservations", "database", 79, 31, "mint"], ["Receipt worker", "code", 78, 74, "peach"], ["Job queue", "queue", 48, 74, "stone"]],
  links: [[0, 1], [1, 2], [1, 4], [4, 3]], tools: ["queue", "cloud", "database", "lock", "server", "box"],
}, { width: 684, activeMotion: true });
const layout = scene("layout-canvas", "canvas", "Set an alignment for the booking panel", {
  mode: "layout", task: "Align the price and action to the headline, then compare the result.",
  nodes: [["Headline", "text", 26, 24, "iris"], ["Price", "text", 34, 49, "sky"],
    ["Reserve", "button", 39, 73, "mint"], ["Photo", "image", 71, 38, "peach"]],
}, { width: 610 });
const language = scene("language-lab", "language-lab", "Ask for the return trip", {
  exampleLang: "en", situation: "At a ticket counter, you need to travel there and back.",
  turns: [
    { target: "a return ticket", mode: "retrieve", task: "Recall a short English phrase for a ticket both ways.",
      accept: ["a return ticket", "a round-trip ticket"], sample: "I’d like a return ticket, please.",
      note: "Return ticket and round-trip ticket both include the trip back." },
    { target: "Could you tell me whether …", mode: "write", task: "Ask whether the ticket is valid on the later train.",
      patterns: ["Could you tell me whether …", "Is the ticket valid on …?"],
      sample: "Could you tell me whether this ticket is valid on the later train?", note: "Name the later train so the agent knows which service you mean." },
  ],
}, { draft: "A round-trip ticket.", afterClick: "Check phrase" });
const painting = { slug: "painting-palette", artifact: readPractice(demoArtScene).activities[0],
  shot: { click: "Sample the wall", afterClick: "Sample the blanket" } };
const triangle = scene("triangle-geometry", "canvas", "Move the vertex, keep the height", {
  mode: "triangle", task: "Drag C sideways, then up. Which move changes the area?",
  nodes: [["A", "point", 19, 77, "sky"], ["B", "point", 79, 77, "sky"], ["C", "point", 58, 27, "mint"]],
}, { width: 404 });
const register = scene("audience-and-tone", "register-shift", "Ask for more time in two ways", {
  situation: "A shared project", intent: "Ask to send your draft on Monday instead of Friday.", exampleLang: "en",
  contexts: [
    { person: "Teammate", relationship: "A quick chat with a peer", cue: "Hey, are we still on for Friday?",
      sample: "Could I send my draft on Monday instead? I need a little more time for the examples.", why: "The request and reason are clear without slowing down the chat." },
    { person: "Project lead", relationship: "A deadline set by your lead", cue: "Please send the draft by Friday so I can review it.",
      sample: "Would it be possible to send my draft on Monday instead? I can share the outline on Friday for an initial review.",
      why: "It names the change and offers a way to keep the review moving." },
  ],
}, { width: 570, click: "Project lead", draft: "Could I send my draft Monday? I can share an outline on Friday.", afterClick: "See a sample" });
const data = scene("mean-and-median", "distribution", "Move the last journey time", {
  caption: "Dot plot of six journey times with separate markers for the mean and median.",
  control: "Adjust the last journey", unit: "minutes", values: [6, 8, 9, 11, 13], initial: 12,
}, { key: "End" });

export const showcaseScenes = [music, painting, color, flow, data, triangle, orbit, refract, layout, register];
export const showcaseActivity = ({ recipe, artifact }) => artifact ?? compileSceneRecipe(recipe);

export const showcaseCourses = [
  { id: "showcase-systems", title: "System design through a booking app", goal: "Design an API, durable storage and a reliable receipt queue.", lessons: [
    { title: "Follow a booking request", scene: flow,
      body: "When someone reserves a seat, the API must confirm a durable booking before telling them it worked. Sending a receipt can happen later. Putting the receipt behind a **queue** lets the API finish even when the mail service is slow.\n\n**Follow the packet**, then move the queue and connect the worker to the service that should receive its completed job.\n\n<!-- any:practice -->\n\n## Change the design\n\n" +
        task("write", "The receipt worker goes offline for five minutes. What should happen to new bookings and queued receipts? Explain which API response depends on durable storage.") },
  ] },
  { id: "showcase-interface", title: "Design for real hands", goal: "Audit a booking interface for reach and readability.", lessons: [
    { title: "Make the next action easier to hit", scene: ux,
      body: "A guest is booking a night tour on a phone. Their thumb has to cross the screen to hit a narrow button. The distance to the target and its width both change the difficulty.\n\n**Change one measurement first.** Keep the distance fixed and widen the target. Then try moving a narrow target closer.\n\n<!-- any:practice -->\n\n## Transfer the idea\n\n" +
        task("write", "A narrow Save button sits at the far edge of a toolbar. Which one change would you test first, and what would you measure when comparing the two versions?") },
    { title: "Measure color contrast by role", scene: color,
      body: "A palette can make the body text easy to read while the action label is still faint. Audit the text against its own background, then check the label against the button fill.\n\n<!-- any:practice -->\n\n" +
        task("write", "Which color pair changes the most between the two options? Use its ratio to justify which palette you would ship for the sign-up form.") },
    { title: "Follow keyboard focus through a form", scene: focus,
      body: "Keyboard users encounter fields one at a time. Use the order that lets someone complete a thought before moving to the next step.\n\n<!-- any:practice -->\n\n" +
        task("write", "Say which route puts the shared date and time decision together, and where the other route interrupts it.") },
    { title: "Give related elements a shared edge", scene: layout,
      body: "A common edge gives the eye a single path from headline to price to action. Move the price and the action until their horizontal offset from the headline is zero. Compare that arrangement with one where the image belongs on the same edge.\n\n<!-- any:practice -->\n\n" +
        task("write", "Describe the group that becomes easier to scan after alignment. Where would you put a cancellation note and why?") },
  ] },
  { id: "showcase-sorting", title: "Algorithms you can trace", goal: "Explain why insertion sort works and repair a misplaced boundary.", lessons: [
    { title: "Grow a sorted prefix", scene: sorting,
      body: "Imagine sorting a small hand of cards. When the next card enters, place it inside the sorted part of your hand. The same idea works for an array. A key starts at the right edge of a sorted prefix and trades places with larger neighbors.\n\n**Before advancing**, predict where the second `2` will land. Then trace the comparisons and swaps.\n\n<!-- any:practice -->\n\n" +
        task("solve", "Trace a pass on [2, 3, 7, 1]. Write the successive pairs compared, then state the invariant that lets you stop.") },
    { title: "Make the boundary case pass", scene: signal,
      body: "A search can stop as soon as it has returned the first match. When every item has been checked, it needs a clear result for an absent key. Run these cases and use the difference between expected and actual output to repair the loop.\n\n" +
        task("javascript", ["Fix firstMatch so it can return a match at the final index.", "--- starter ---",
          "function firstMatch(values, wanted) {", "  for (let i = 0; i < values.length - 1; i++) {", "    if (values[i] === wanted) return i;", "  }", "  return -1;", "}",
          "--- cases ---", JSON.stringify([
            { name: "First match", check: "console.log(firstMatch([3, 8, 3], 3))", expected: "0" },
            { name: "Final element", check: "console.log(firstMatch([3, 8], 8))", expected: "1" },
            { name: "Empty collection", check: "console.log(firstMatch([], 8))", expected: "-1" },
          ])].join("\n")) + "\n\n## Follow a message\n\nA message also has a defined path and a stopping point. Step through what happens when it has to wait inside a buffer.\n\n<!-- any:practice -->" },
  ] },
  { id: "showcase-ai", title: "Machine learning under pressure", goal: "Decide when a classifier should flag uncertain components.", lessons: [
    { title: "Choose which mistakes you can afford", scene: classifier,
      body: "A manufacturer scores every panel for the chance of a surface fault. A low cutoff catches more potentially faulty panels and asks people to inspect more good ones. A high cutoff reduces inspections and can miss a real fault.\n\n<!-- any:practice -->\n\n" +
        task("write", "Choose a threshold for a launch week when manual inspection is slow but letting a damaged panel through is expensive. Use at least one observed count to support your choice.") },
  ] },
  { id: "showcase-orbits", title: "Orbits and planetary years", goal: "Explain how orbital radius changes the duration of a year.", lessons: [
    { title: "A year depends on the orbit", scene: orbit,
      body: "Two planets circle the same star. The planet farther out travels a longer path, and it moves more slowly. In this model of near-circular orbits around a Sun-mass star, the orbital period in Earth years is the orbital radius in AU raised to the power 1.5.\n\n<!-- any:practice -->\n\n" +
        task("solve", "Estimate the period of a planet at 4 AU. Explain what stays fixed in the comparison.") },
  ] },
  { id: "showcase-physics", title: "The physics you can steer", goal: "Predict a ray or projectile from its boundary conditions.", lessons: [
    { title: "When a ray turns back", scene: refract,
      body: "A light ray reaches the boundary between glass and air. Near the normal it crosses the boundary and bends away from it. As the incidence angle grows, the refracted ray approaches the surface. Past the critical angle, the ray stays inside the glass.\n\n<!-- any:practice -->\n\n" +
        task("solve", "Estimate the critical angle without looking up the exact value. Explain the visible change that marks the boundary.") },
    { title: "Longer air time and longer range", scene: trajectory,
      body: "A higher launch angle gives the projectile more time in the air. It also leaves less of the launch speed pointing horizontally. On level ground in the ideal model, those effects balance at 45°. Try angles on either side.\n\n<!-- any:practice -->\n\n" +
        task("solve", "Compare 30° and 60° at the same speed. Explain why the ideal model gives them the same range.") },
    { title: "Halve the distance", scene: gravity,
      body: "A point mass’s field follows **1/r²**. At one unit its relative strength is 1. Move the probe to see what happens to the distance and strength.\n\n<!-- any:practice -->\n\n" +
        task("solve", "Predict how the strength changes if the distance triples. Then describe the assumption that makes the point-source model useful for a spherical planet.") },
  ] },
  { id: "showcase-circuit", title: "Hands-on electronics", goal: "Read the transient produced by a basic RC circuit.", lessons: [
    { title: "The capacitor takes time to charge", scene: circuit,
      body: "A voltage source charges a capacitor through a resistor. The voltage first rises quickly. It rises more slowly as it approaches its final value. A load can change both the final voltage and how quickly it gets there.\n\n<!-- any:practice -->\n\n" +
        task("solve", "Compare the lightest and heaviest load with the same source. Report how both the end voltage and time constant change.") },
  ] },
  { id: "showcase-guitar", title: "Read and play guitar", goal: "Connect standard notation, TAB and pulse.", lessons: [
    { title: "Read a phrase in four beats", scene: music,
      body: "The notation gives the pitch and duration. TAB locates it on a particular string and fret. In the first measure, count **1, 2-and, 3, 4**. The pair of eighth notes belongs to beat two. The following half note occupies beats three and four.\n\n<!-- any:practice -->\n\n" +
        task("write", "Count the second measure aloud before playing. Which notes start on beats two and four? Read their string and fret from the TAB.") },
  ] },
  { id: "showcase-writing", title: "IELTS Writing from evidence", goal: "Write a precise Academic Task 1 report from a visual source.", lessons: [
    { title: "Write a clear IELTS overview", scene: writing,
      body: "Your overview gives the reader the biggest change before you give them any figures. In this report the leading venue changes. State that reversal first, then choose figures that show where each venue started and ended.\n\n## From trend to evidence\n\n**Overtook** describes a change in ranking. **Stood at** introduces a figure. Use the short exercises to practice both moves, then put them together in one report.\n\n<!-- any:practice -->" },
  ] },
  { id: "showcase-travel", title: "English for real conversations", goal: "Ask clear travel questions and find the information you need.", lessons: [
    { title: "Ask at a ticket counter", scene: language,
      body: "Say what you need before adding the details. In British English, a **return ticket** covers the trip back. In North American English it is often called a **round-trip ticket**. A **single** or **one-way** ticket only takes you there.\n\n<!-- any:practice -->\n\n" +
        task("write", "Ask for a ticket both ways, then ask one clear question about a change on the return journey.") },
    { title: "Find the right public timetable", scene: research,
      body: "When the last departure matters, start with the operator rather than a forum or travel diary. Narrow the query by adding the exact route and a domain filter. A date or day matters when schedules vary.\n\n<!-- any:practice -->\n\n" +
        task("write", "You need the last Sunday ferry. Write the search query you would use and name the detail you would verify in the result.") },
    { title: "Change the wording with the audience", scene: register,
      body: "A request can keep the same practical goal while its **register** changes. A teammate may just need a clear new date. A lead who is scheduling a review may need the new date and a way to start on time. Write a version for each person before opening the examples.\n\n<!-- any:practice -->" },
  ] },
  { id: "showcase-painting", title: "Read color in paintings", goal: "Explain what a warm or cool color does within a composition.", lessons: [
    { title: "Find warmth inside a cool room", scene: painting,
      body: "Van Gogh’s *The Bedroom* puts a warm blanket inside a mostly cool room. Sample the wall and the blanket, then look at the space between those two swatches. Each sample describes one patch of the digital reproduction.\n\n<!-- any:practice -->\n\n" +
        task("write", "Explain which region pulls your eye and how a warmer wall would affect that contrast.") },
  ] },
  { id: "showcase-math", title: "Statistics and geometry you can move", goal: "Explain changing measurements from a dot plot and a geometric model.", lessons: [
    { title: "What does a long journey do to the average?", scene: data,
      body: "A group tracks six local journeys. Five take between six and thirteen minutes. Move the sixth time to see how a delayed trip changes the summary. The **mean** uses each value. The **median** depends on the middle two values after ordering the results.\n\n<!-- any:practice -->\n\n" +
        task("solve", "Move the journey to 60 minutes. Which summary better represents the typical trip in this sample, and why?") },
    { title: "Measure the triangle without tracing its sides", scene: triangle,
      body: "The length used in a triangle’s area is the **perpendicular height**. With the same base, doubling that height doubles the area. Tilting an edge changes its length without necessarily changing the height.\n\n<!-- any:practice -->\n\n" +
        task("solve", "Draw two triangles with a base of 8 and a height of 3. Explain why their areas agree even if their side lengths differ.") },
  ] },
];

export function seedShowcase(stateDir) {
  mkdirSync(stateDir, { recursive: true });
  const store = createStore(join(stateDir, "any.sqlite"));
  try {
    showcaseCourses.toReversed().forEach(({ id, title, goal, lessons }, i) => {
      const fresh = !store.course(id);
      lessons.forEach((lesson, position) => {
        const lessonId = id + "-" + (position + 1);
        const existing = store.read(lessonId);
        const recipe = lesson.scene.recipe;
        const scenePlan = recipe?.kind === "canvas" ? { kind: "canvas", form: "adjust", language: recipe.lang,
          action: recipe.task, observation: lesson.title, recipe } : undefined;
        if (existing) {
          if (scenePlan && !existing.scenePlan && existing.activities[0]?.id === lessonId + "-lab" &&
              existing.activities[0].recipe?.kind === "canvas") {
            const [previous, ...remaining] = existing.activities;
            store.savePractice(existing, [{ ...previous, ...showcaseActivity(lesson.scene) }, ...remaining], scenePlan);
          }
          return;
        }
        const activity = { ...showcaseActivity(lesson.scene), id: lessonId + "-lab" };
        store.saveLesson({ id: lessonId, courseId: id, courseTitle: title, courseGoal: goal, question: goal, title: lesson.title,
          body: lesson.body, objective: goal, scenePlan, activities: [activity] }, { observedAt: 1_780_000_000_000 + i * 60_000 + position });
      });
      if (fresh) store.resume(id, id + "-1");
    });
  } finally { store.close(); }
}
