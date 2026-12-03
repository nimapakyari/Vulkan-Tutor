import { demoArtScene } from "../server/adapters/ai/demoArtScene.mjs";
import { readPractice } from "../server/modules/practice/artifact.mjs";
import { compileSceneRecipe } from "../server/modules/practice/recipe.mjs";

const scene = (slug, kind, title, fields, shot = {}) => ({ slug, recipe: { v: 1, lang: "en", kind, title, ...fields }, shot });

const color = scene("color-audit", "palette-audit", "Check both color pairs", {
  sample: { heading: "Join a night tour", detail: "Last entry is at 9:30 pm.", action: "Book a place" },
  palettes: [
    { name: "Mist", text: "#697c88", surface: "#eef5f7", accent: "#809cb7", onAccent: "#ffffff" },
    { name: "Deep tide", text: "#334e62", surface: "#eaf6f7", accent: "#254969", onAccent: "#ffffff" },
  ],
}, { click: "Deep tide" });
export const sorting = scene("insertion-sort", "algorithm-sort", "Watch the sorted prefix grow", {
  algorithm: "insertion", values: [7, 2, 8, -1, 5, 2, 4],
}, { step: 13 });
export const orbit = scene("orbital-period", "orbit", "How long is a year here?", {
  radius: "Orbital radius", period: "Orbital period", years: "years", play: "Play orbit", pause: "Pause orbit", step: "Quarter orbit",
}, { key: "End" });
const refract = scene("refraction", "refraction", "Turn a ray inside glass", {
  angle: "Angle of incidence", transmitted: "Angle in air", reflected: "Total internal reflection",
  from: { name: "Glass", index: 1.5 }, to: { name: "Air", index: 1 },
}, { step: 40 });
export const gravity = scene("gravity-field", "canvas", "Measure how gravity falls off", {
  mode: "field", task: "Move the probe from four units to two. Predict the new field strength.",
  nodes: [["Source", "circle", 28, 50, "iris"], ["Probe", "point", 68, 50, "mint"]],
});
export const music = scene("guitar-score", "guitar-score", "Play the rising phrase", {
  prompt: "Tap or play the notes. Keep the two eighth notes inside one beat.", tempo: 72, beats: 4, measures: [
    [{ string: 4, fret: 0, duration: "quarter" }, { string: 4, fret: 2, duration: "eighth" },
      { string: 4, fret: 4, duration: "eighth" }, { string: 3, fret: 0, duration: "half" }],
    [{ string: 2, fret: 0, duration: "quarter" }, { string: 3, fret: 2, duration: "quarter" },
      { string: 3, fret: 0, duration: "quarter" }, { string: 4, fret: 4, duration: "quarter" }],
  ],
});
export const writing = scene("ielts-chart", "writing", "Tell the story of the two lines", {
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

export const flow = scene("request-flow", "canvas", "Route a booking request", {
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
export const painting = { slug: "painting-palette", artifact: readPractice(demoArtScene).activities[0],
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
