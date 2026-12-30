import { afterAll, describe, expect, it } from "vitest";
import { learningSceneSchema } from "../shared/contracts/study.ts";
import { sceneRecipeSchema, studioPresets } from "../shared/contracts/scene.ts";
import { createPracticeValidator } from "../server/adapters/browser/validatePractice.mjs";
import { demoRecipe } from "../server/adapters/ai/demoRecipes.mjs";
import { createStore } from "../server/adapters/sqlite/store.mjs";
import { buildCourseSectionPrompt, readCourseLessonBlocks, readCourseOutline, previewCourseSection } from "../server/modules/generation/prompts.mjs";
import { checkTeachingScene } from "../server/modules/practice/artifact.mjs";
import { createPracticeBuilder } from "../server/modules/practice/builder.mjs";
import { inspectSceneRecipeLine } from "../server/modules/practice/recipeInput.mjs";
import { compileSceneRecipe } from "../server/modules/practice/recipe.mjs";
import { rcState, rcVoltage } from "../server/modules/practice/recipeRc.mjs";
import { chartVisual, circularOrbitRadius, traceLight } from "../server/modules/practice/recipeVisuals.mjs";
import { midiPitch, guitarPositions } from "../shared/practice/fretboard.ts";
import { demoGroupedLanguage } from "../server/adapters/ai/demoLanguage.mjs";
import { demoWordLesson } from "../server/adapters/ai/demoWords.mjs";
import { blendSurround, contextPalettes } from "../server/modules/practice/recipeColorContext.mjs";
import { studioModel } from "../server/modules/practice/recipeStudio.mjs";
import { boardExamples } from "../previews/storybook/stories/boardExamples.mjs";

const chart = {
  labels: ["2022", "2023", "2024"], unit: "Change in visitors",
  series: [{ name: "Rail", values: [-9, 18, 32] }, { name: "Bus", values: [14, 17, 21] }],
};
const make = (kind, fields) => ({ v: 1, lang: "en", kind, title: "Explore " + kind, ...fields });
const dialogue = demoRecipe("dialogue", "Polite Requests");
const fixtures = [
  ...boardExamples,
  make("illustration", { task: "Blend a sample and read each share.", layers: [
    { shape: "bottle", box: [70, 8, 60, 99], color: "#bba675", finish: "glass" },
  ], mix: { layer: 0, unit: "g", parts: [{ name: "Oil", color: "#cc9765", max: 20, start: 5 },
    { name: "Carrier", color: "#cdb396", max: 30, start: 10 }] } }),
  make("illustration", { task: "Alter just the opening.", layers: [
    { shape: "profile", profile: [[0, 0], [20, 100], [100, 50]], box: [58, 8, 84, 100], color: "#769c93", finish: "fabric" },
  ], shapeEdit: { layer: 0, station: 2, fullWidth: 42, unit: "cm", label: "Opening width" } }),
  make("illustration", { task: "Edit the landing and replay the action.", layers: [
    { shape: "figure", box: [72, 22, 52, 83], color: "#ad775c" },
  ], frames: [{ name: "Push off", note: "The body compresses.", poses: [[0, 0, 3, 0, 1.15, .82]] },
    { name: "Jump", note: "The body extends upward.", poses: [[0, 3, -9, -4]] }],
    adjust: { layer: 0, label: "Stretch", property: "height", range: [-24, 24] } }),
  make("illustration", { task: "Inspect both instruments.", layers: [
    { shape: "icon:Thermometer", box: [44, 15, 34, 88], color: "#877080" },
    { shape: "icon:Gauge", box: [106, 20, 66, 70], color: "#417b72" },
  ], spots: [{ layer: 0, label: "Temperature", finding: "Temperature is stable." },
    { layer: 1, label: "Pressure", finding: "Pressure has fallen since the last reading." }] }),

  ...studioPresets.map((preset) => make("studio", { preset, title: "Studio: " + preset, prompt: "Change one setting and compare the result." })),
  make("studio", { preset: "target-acquisition", target: { distance: 192, width: 24 }, prompt: "Compare clickable widths at 192 pixels." }),
  make("studio", { preset: "feedback-flow", prompt: "Compare how both interfaces handle a booking.", flow: {
    action: "Pay", context: "Pay and print the ticket.", pending: "Processing payment.", success: "Payment accepted. Take your ticket.", done: "Paid",
  } }),
  make("studio", { preset: "feedback-flow", title: "Request feedback", lang: "en", prompt: "Compare immediate feedback with a silent action." }),
  make("binary-search", { prompt: "Predict the next midpoint.", values: [4, 8, 12, 16, 23, 27, 31, 40], targets: [23, 21] }),
  make("classifier", { prompt: "Change the threshold and compare precision and recall.", positiveLabel: "Urgent", samples: [
    { label: "Daily report", score: 10, actual: false }, { label: "Late delivery", score: 44, actual: true },
    { label: "Budget update", score: 58, actual: false }, { label: "Service outage", score: 79, actual: true },
    { label: "Customer outage", score: 98, actual: true },
  ] }),
  make("guitar-score", { prompt: "Follow the notation and listen to each note.", tempo: 80, beats: 4, measures: [[
    { string: 6, fret: 0, duration: "quarter" }, { string: 6, fret: 2, duration: "eighth" },
    { string: 6, fret: 3, duration: "eighth" }, { string: 5, fret: 0, duration: "half" },
  ]] }),
  make("cascade-lab", {
    prompt:"How many frames are in the full loop?", input:"Seconds", values:[2, 3, 4, 5],
    steps:[{ label:"Frames", op:"multiply", by:12 }, { label:"With hold", op:"add", by:6 }],
    why:"The animation runs at twelve frames per second, then holds for six extra frames.",
  }),
  make("cascade-lab", {
    prompt:"Choose the form of be.", input:"Name", values:["Ana","Ana and Raj","I","Raj"],
    steps:[{ label:"Pronoun", op:"map", pairs:[["Ana","she"],["Ana and Raj","they"],["I","I"],["Raj","he"]] },
      { label:"Verb", op:"map", pairs:[["she","is"],["they","are"],["I","am"],["he","is"]] }],
    why:"Replace a name with the matching pronoun, then choose the verb.",
  }),
  make("transition-lab", {
    fields:[{ name:"Working copy", values:["v1","v2","v3"] }, { name:"Index", values:["v1","v2","v3"] }],
    start:["v2", "v1"], events:[
      { action:"Stage the working copy.", after:["v2","v2"], why:"Staging copies the current version into the index." },
      { action:"Edit the file again.", after:["v3","v2"], why:"The edit changes the working copy, leaving the snapshot intact." },
    ],
  }),
  make("table-lab", {
    columns:["Team","Shift","Tickets"], rows:[["A","AM",3],["A","AM",6],["B","AM",7],["B","PM",4]],
    operation:"sum", group:0, filter:"AM", why:"Only morning tickets count toward each team's total.",
  }),
  make("code-trace", {
    lang: "en", title: "A padded command or an unknown command", codeLanguage: "Rust",
    source: 'let command = input.trim();\nmatch command {\n    "q" => println!("quit"),\n    _ => println!("help"),\n}',
    prompt: "Predict the branch after trimming whitespace.",
    watch: ["command"],
    cases: [
      { name: "Quit command", input: 'input = " q \\n"', steps: [
        { line: 1, values: ['"q"'], result: "No output yet", why: "Trimming removes the surrounding whitespace." },
        { line: 3, values: ['"q"'], result: "quit", why: "The trimmed command matches this branch." },
      ] },
      { name: "Empty input", input: 'input = " \\n"', steps: [
        { line: 1, values: ['""'], result: "No output yet", why: "The input contains only whitespace." },
        { line: 4, values: ['""'], result: "help", why: "An empty command uses the default branch." },
      ] },
    ],
  }),
  demoRecipe("refraction", "Light at the Boundary"),
  dialogue,
  demoRecipe("focus", "Move only before people and objects", "en"),
  demoRecipe("tense-timeline", "", "en"),
  demoRecipe("voice-shift", "", "en"),
  demoRecipe("clause-scope", "", "en"),
  demoRecipe("compose", "", "en"),
  make("orbit", {
    radius: "Orbital radius", period: "Time per orbit", years: "yr", play: "Play orbit", pause: "Pause", step: "Advance a quarter",
  }),
  demoRecipe("rc", "", "en"),
  demoRecipe("worked", ""),
  make("diagram", {
    description: "A ball and gravity before and after a bounce.",
    states: [
      { name: "Falling", note: "The ball moves down.", objects: [
        { shape: "circle", tone: "active", at: [45, 24], radius: 5, label: "Ball" },
        { shape: "arrow", tone: "active", from: [45, 32], to: [45, 70], label: "Motion" },
        { shape: "arrow", tone: "compare", from: [67, 35], to: [67, 64], label: "Gravity" },
      ] },
      { name: "Rising", note: "The ball moves up, but gravity still points down.", objects: [
        { shape: "circle", tone: "active", at: [60, 62], radius: 5 },
        { shape: "arrow", tone: "active", from: [60, 53], to: [60, 15], label: "Motion" },
        { shape: "arrow", tone: "compare", from: [67, 35], to: [67, 64], label: "Gravity" },
      ] },
    ],
  }),
  make("chart", { control: "Browse year", graph: chart }),
  demoRecipe("chart", "", "en"),
  demoRecipe("color-context", "same gray", "en"),
  demoRecipe("color-context", "warm and cool", "en"),
  demoGroupedLanguage(0, "en"),
  demoGroupedLanguage(1, "en"),
  demoRecipe("reading-evidence", "", "en"),
  demoRecipe("reading-headings", "", "en"),
  demoRecipe("ielts-task2", "", "en"),
  demoRecipe("ielts-speaking", "", "en"),
  demoRecipe("fretboard", "", "en"),
  { ...demoRecipe("fretboard", "", "en"), firstFret: 8, reference: undefined },
  demoRecipe("writing", "", "en"),
  demoRecipe("ielts-task1", "", "en"),
  make("writing", {
    prompt: "How did rail compare with bus in 2024?", reveal: "Compare with an example",
    tip: "Compare a shared year.", example: "Rail gained 11 more visitors than bus in 2024.", graph: chart,
  }),
  make("writing", {
    prompt: "Describe where the ball is.", reveal: "See one way to say it",
    tip: "Use a preposition of place.", example: "The ball is under the table.",
    illustration: { description: "A ball is below the tabletop.", objects: [
      { shape: "box", tone: "quiet", at: [50, 38], size: [42, 8] },
      { shape: "box", tone: "quiet", at: [33, 56], size: [4, 35] },
      { shape: "box", tone: "quiet", at: [67, 56], size: [4, 35] },
      { shape: "circle", tone: "active", at: [52, 64], radius: 7 },
    ] },
  }),
  make("code", {
    prompt: "Double the count.", run: "Run", output: "Console", error: "Check the code",
    source: "const count = 6;\nconsole.log(count * 2);", sample: "console.log(8 * 2);",
  }),
  make("quiz", {
    question: "Which ratio doubles a quantity?", correct: 1,
    choices: [{ label: "1 : 2", feedback: "This halves the quantity." }, { label: "2 : 1", feedback: "This doubles it." }],
  }),
];

describe("the lesson recipe path", () => {
  const validator = createPracticeValidator(process.cwd());
  afterAll(() => validator.close());

  it.each(fixtures.map((recipe) => [recipe.preset ?? recipe.kind, recipe]))("verifies %s at desktop and mobile widths offline", async (_kind, recipe) => {
    const activity = compileSceneRecipe(recipe);
    expect(() => checkTeachingScene(activity)).not.toThrow();
    expect(learningSceneSchema.safeParse(activity.interaction).success).toBe(true);
    expect(await validator.validate(activity)).toMatchObject({ state: "verified" });
  }, 15_000);

  it("keeps the studio models consistent with their equations and decision thresholds", () => {
    expect(studioModel("target-acquisition", [120, 40]).readings).toEqual(["2.00 bits"]);
    expect(studioModel("contrast", [20, 255]).readings[1]).toBe("Pass");
    expect(studioModel("contrast", [125, 247]).readings).toEqual(["3.84:1", "Below 4.5:1"]);
    expect(studioModel("trajectory", [30, 25]).readings[0]).toBe(studioModel("trajectory", [60, 25]).readings[0]);
    expect(studioModel("ellipse", [50, 0]).readings).toEqual(["0.50 AU", "1.50 AU", "0.50 AU"]);
    expect(studioModel("ellipse", [50, 180]).readings.at(-1)).toBe("1.50 AU");
    const equalHeight = [studioModel("triangle", [4, 0]), studioModel("triangle", [4, 10])];
    expect(equalHeight.map(({ readings }) => readings[0])).toEqual(["16 u²", "16 u²"]);
    expect(equalHeight[0].attrs["studio-triangle"].d).not.toBe(equalHeight[1].attrs["studio-triangle"].d);
    expect(studioModel("curve", [2, .25]).readings).toEqual(["4.25", "4.00"]);
  });

  it("cancels a queued browser check while other scenes continue", async () => {
    const activity = compileSceneRecipe(dialogue);
    let completed = 0;
    const inflight = Array.from({ length: 2 }, () => validator.validate(activity).then((result) => {
      completed++;
      return result;
    }));
    const abort = new AbortController();
    const queued = validator.validate(activity, abort.signal);
    abort.abort(new Error("Stop this scene"));
    try {
      await expect(queued).rejects.toThrow("Stop this scene");
      expect(completed).toBe(0);
    } finally {
      await Promise.all(inflight);
    }
  });

  it("rejects reused headings, missing distractors and clues outside their paragraph", () => {
    const recipe = demoRecipe("reading-headings", "", "en");
    const [first, second] = recipe.paragraphs;
    expect(sceneRecipeSchema.safeParse({ ...recipe, headings: recipe.headings.slice(0, 2) }).success).toBe(false);
    expect(sceneRecipeSchema.safeParse({ ...recipe, paragraphs: [first, { ...second, heading: first.heading }] }).success).toBe(false);
    expect(sceneRecipeSchema.safeParse({ ...recipe, paragraphs: [{ ...first, clue: first.sentences.length }, second] }).success).toBe(false);
    expect(sceneRecipeSchema.safeParse({ ...recipe, paragraphs: [{ ...first, distractor: second.heading }, second] }).success).toBe(false);
  });

  it("treats an empty optional hint as absent while requiring an actual rewrite cue", () => {
    const recipe = demoGroupedLanguage(1, "en");
    recipe.turns[0].hint = " ";
    recipe.turns[0].reply = null;
    const parsed = sceneRecipeSchema.parse(recipe);
    expect(parsed.turns[0].hint).toBeUndefined();
    expect(parsed.turns[0].reply).toBeUndefined();
    recipe.turns[0].cue = " ";
    expect(sceneRecipeSchema.safeParse(recipe).success).toBe(false);
  });

  it("derives the refraction result and handles its physical boundary", () => {
    expect(traceLight(0, 1, 1.33).result).toBe(0);
    expect(traceLight(30, 1, 1.33).result).toBeCloseTo(22.1, 1);
    expect(traceLight(30, 1.5, 1).result).toBeCloseTo(48.6, 1);
    expect(traceLight(45, 1.5, 1).result).toBeNull();
    expect(traceLight(Math.asin(1 / 1.5) * 180 / Math.PI, 1.5, 1).result).toBe(90);
  });

  it("draws signed columns about a common zero and omits trend interpolations", () => {
    const { graphic, ys } = chartVisual({ type: "bar", labels: ["Before", "After"], unit: "trips", series: [{ name: "Change", values: [-4, 6] }, { name: "Forecast", values: [2, 8] }] });
    const zero = Number(graphic.match(/id="chart-zero" d="M62 ([\d.]+)H432"/)[1]);
    expect(ys[0][0]).toBeGreaterThan(zero);
    expect(ys[1][0]).toBeLessThan(zero);
    expect(graphic).not.toContain("<polyline");
    const allZero = chartVisual({ type: "bar", labels: ["A", "B"], unit: "points",
      series: [{ name: "Sample", values: [0, 0] }] });
    expect(allZero.ys[0]).toEqual([192, 192]);
    expect(chartVisual(chart).graphic).toContain("<polyline");
  });

  it("derives the circular orbit period from the radius on both sides of one AU", () => {
    expect(circularOrbitRadius(0)).toMatchObject({ radius: 0.5, pixels: 24 });
    expect(circularOrbitRadius(2)).toMatchObject({ radius: 1, period: 1 });
    expect(circularOrbitRadius(6).period ** 2).toBeCloseTo(8, 10);
  });
  it("matches the neutral surrounds and preserves similar luminance in the hue palette", () => {
    const { neutral, surrounds } = contextPalettes.hue;
    expect(surrounds.map((surround) => blendSurround(neutral, surround, 0))).toEqual(["rgb(104, 104, 104)", "rgb(104, 104, 104)"]);
    const luminance = (rgb) => rgb.reduce((total, channel, index) =>
      total + [0.2126, 0.7152, 0.0722][index] * ((channel / 255 + 0.055) / 1.055) ** 2.4, 0);
    expect(Math.abs(luminance(surrounds[0]) - luminance(surrounds[1]))).toBeLessThan(.005);
  });

  it("maps the two guitar unisons and keeps octave matches distinct", () => {
    const positions = guitarPositions(1);
    const at = (string, fret) => positions.find((position) => position.string === string && position.fret === fret);
    expect(at(6, 5)).toMatchObject({ note: "A2", hz: 110 });
    expect(at(5, 0)).toMatchObject({ note: "A2", hz: 110 });
    expect(at(3, 2)).toMatchObject({ note: "A3", hz: 220 });
    expect(at(3, 4)).toMatchObject({ note: "B3", hz: at(2, 0).hz });
    expect(at(3, 5).note).toBe("C4");
    expect(midiPitch(69).hz).toBe(440);
    expect(sceneRecipeSchema.safeParse({ ...demoRecipe("fretboard", "", "en"), reference: { string: 6, fret: 0 } }).success).toBe(false);
    expect(sceneRecipeSchema.safeParse({ ...demoRecipe("fretboard", "", "en"), firstFret: 6, reference: { string: 6, fret: 5 } }).success).toBe(false);
  });

  it("uses the loaded Thévenin resistance and preserves signs and initial voltage", () => {
    const spec = { supplyV: 10, initialV: -1, sourceKOhm: 5, capacitanceMicroF: 8 };
    const rising = rcState(spec, 15);
    expect(rising).toMatchObject({ steady: 7.5, tau: 30 });
    expect(rcVoltage(rising, 0)).toBe(-1);
    expect(rcVoltage(rising, 30)).toBeCloseTo(4.37302475, 7);
    expect(rcVoltage(rising, 300)).toBeCloseTo(7.49961410, 7);
    const falling = rcState({ ...spec, supplyV: -8, initialV: 4 }, 5);
    expect(falling).toMatchObject({ steady: -4, tau: 20 });
    expect(rcVoltage(falling, 20)).toBeCloseTo(-1.05696447, 7);
    expect(rcVoltage(falling, 100)).toBeLessThan(-3.94);
  });

  it("rejects a repeated target, out-of-range position or unchanged contrast in a word scene", () => {
    const recipe = demoRecipe("focus", "Move only in the English sentence", "en");
    const [first, second] = recipe.placements;
    for (const altered of [{ ...second, at: 0 }, { ...second, at: 5 }, { ...second, excluded: second.included },
      { ...second, meaning: first.meaning }]) {
      expect(sceneRecipeSchema.safeParse({ ...recipe, placements: [first, altered] }).success).toBe(false);
    }
    expect(sceneRecipeSchema.safeParse({ ...recipe, parts: ["Only Mina", ...recipe.parts.slice(1)] }).success).toBe(false);
    expect(sceneRecipeSchema.safeParse(recipe).success).toBe(true);
  });

  it("turns natural response chunks into a shuffled, reproducible bank without punctuation-only buttons", () => {
    const { tiles, answers: [answer], repair, ...base } = demoRecipe("compose", "", "en");
    const { order, ...response } = answer;
    const build = fields => inspectSceneRecipeLine(":::scene " + JSON.stringify({ ...base, end: ".", ...fields })).recipe;
    const chunks = ["Although it takes longer", ",", "we should", "keep it."];
    const recipe = build({ answers: [{ ...response, chunks }] });
    expect(recipe).toEqual(build({ answers: [{ ...response, chunks }] }));
    expect(recipe.answers[0].order.map(i => recipe.tiles[i]).join(" ")).toBe("Although it takes longer, we should keep it");
    expect(recipe.tiles).not.toContain(",");
    expect(sceneRecipeSchema.safeParse(recipe).success).toBe(true);
    const legacy = build({ tiles: ["I suggest keeping it", "although it takes an extra minute", ",", "Although it takes an extra minute"],
      answers: [{ ...response, order: [3, 2, 0] }], repair: { ...response, order: [1, 0] } });
    expect(legacy.answers[0].order.map(i => legacy.tiles[i]).join(" ")).toBe("Although it takes an extra minute, I suggest keeping it");
    expect(legacy.repair).toBeUndefined();
    expect(build({ tiles, answers: [{ ...response, order: [0, 9, 1] }] })).toBeUndefined();
  });

  it("rejects out-of-range or repeated phrase pieces, an ordered answer bank, and a duplicated branch", () => {
    const recipe = demoRecipe("compose", "", "en");
    const [answer] = recipe.answers;
    for (const order of [[0, 2, 3], [3, 9, 2], [3, 0, 0]]) {
      expect(sceneRecipeSchema.safeParse({ ...recipe, answers: [{ ...answer, order }] }).success).toBe(false);
    }
    expect(sceneRecipeSchema.safeParse({ ...recipe, repair: answer }).success).toBe(false);
    expect(sceneRecipeSchema.safeParse({ ...recipe, answers: [
      { ...answer, reply: answer.order.map((index) => recipe.tiles[index]).join(" ") + recipe.end },
    ] }).success).toBe(false);
    expect(sceneRecipeSchema.safeParse(recipe).success).toBe(true);
  });

  it("uses the chosen teaching language and only retrieves a genuinely earlier planned skill", () => {
    const base = { title: "Example", objective: "Practice an example" };
    const outline = { title: "Equations", goal: "Solve linear equations", lessons: [
      { ...base, learning: { skill: "Keep equality on both sides", phase: "model", transfer: "Use a new balance." } },
      { ...base, learning: { skill: "Isolate a variable", phase: "guided", transfer: "Find the unknown in a ticket price.", recallFrom: 1 } },
      { ...base, learning: { skill: "Check the result", phase: "transfer", transfer: "Confirm the modeled price is possible.", recallFrom: 3 } },
    ] };
    const prompt = buildCourseSectionPrompt({ question: "Teach equations", options: { language: "en" } }, outline, 2, 3, null);
    expect(prompt).toContain("natural English (en)");
    expect(prompt).toContain('Earlier skills to retrieve: [{"lesson":2,"number":1,"title":"Example","skill":"Keep equality on both sides"}]');
  });

  it("gives the writer built-in options for a single approved activity without a chosen kind", () => {
    const lesson = { title: "A request", objective: "Build a spoken reply", scenePlan: {
      form: "assemble", action: "Build a reply from phrases.", observation: "Hear how the other speaker interpreted it.",
    } };
    const job = { question: "Teach a polite request", options: { language: "en" } };
    const outline = { title: "Polite requests", goal: "Ask for something", lessons: [lesson] };
    expect(buildCourseSectionPrompt(job, outline, 1, 1, null)).toContain("- compose —");
    lesson.scenePlan.kind = "custom";
    expect(buildCourseSectionPrompt(job, outline, 1, 1, null)).not.toContain("- compose —");
  });

  it("restores the next step and recalls the full objective without copying it into the plan", () => {
    const objective = "Predict how changing the load shifts the final voltage and the time constant, then verify both estimates against measured values in a circuit.";
    const plan = readCourseOutline(":::plan " + JSON.stringify({ title: "Loaded circuits", goal: "Predict a voltage transient", lessons: [
      { title: "Work out the circuit", objective, learning: { phase: "guided", transfer: "Try a circuit with a different load." } },
      { title: "Check the result", objective: "Use a fresh circuit", nextStep: "Compare both rates.",
        learning: { phase: "transfer", transfer: "Design a switch-on delay.", recallFrom: 1 } },
    ] }));
    expect(plan.lessons[0]).toMatchObject({
      nextStep: "Try a circuit with a different load.",
      learning: { phase: "guided", transfer: "Try a circuit with a different load." },
    });
    expect(plan.lessons[0].learning.skill).toBeUndefined();
    expect(plan.lessons[1].nextStep).toBe("Compare both rates.");
    expect(buildCourseSectionPrompt({ question: "Teach loaded circuits", options: {} }, plan, 2, 2, null)).toContain(objective);
  });

  it("keeps valid lesson text and the authored anchor even if scene data is malformed", () => {
    const body = "Start with a useful example.\n\n<!-- any:practice -->\n\nNow try another sentence.";
    const raw = ":::lesson 1\n" + body;
    const directive = "\n:::scene " + JSON.stringify(dialogue);
    expect(previewCourseSection(raw + directive, 1)).toBe(body);
    expect(readCourseLessonBlocks(raw + directive + "\n:::end").get(1)).toEqual({ body, recipe: dialogue });
    expect(readCourseLessonBlocks(raw + "\n:::scene {broken}\n:::end").get(1)).toEqual({ body, recipe: undefined, recipeIssue: "Return valid JSON for the scene." });
    expect(readCourseLessonBlocks(raw + directive + directive + "\n:::end").get(1)?.recipe).toBeUndefined();
  });

  it("uses no model call for valid data and makes one bounded repair for incomplete data", async () => {
    const store = createStore(":memory:");
    const plan = { kind: "dialogue", form: "compare", action: "Change the request.", observation: "Watch the conversation change." };
    const lesson = {
      id: "one", courseId: "course", question: "Learn polite requests", title: "Requests",
      body: "Change the request.\n\n<!-- any:practice -->", scenePlan: { ...plan, recipe: dialogue }, activities: [],
    };
    store.saveLesson(lesson);
    const incomplete = { ...lesson, id: "two", scenePlan: plan };
    store.saveLesson(incomplete);
    const calls = [];
    const prepare = createPracticeBuilder({
      store, practices: new Map(),
      registry: { selectionFor: () => ({}), generate: async (_model, task, prompt, _updates, options) => {
        calls.push({ task, prompt, maxOutputTokens: options.maxOutputTokens });
        return ":::scene " + JSON.stringify(dialogue);
      } },
      validator: { validate: async () => ({ state: "verified", keyCheck: "scene" }) },
    });
    try {
      const [activity] = await prepare(store.read(lesson.id));
      expect(activity.recipe).toEqual({ kind: "dialogue", version: 1 });
      expect(calls).toHaveLength(0);
      expect(await prepare(store.read(lesson.id))).toEqual(store.read(lesson.id).activities);
      await prepare(store.read(incomplete.id));
      await prepare(store.read(incomplete.id));
      expect(calls).toHaveLength(1);
      expect(calls[0]).toMatchObject({ task: "repair", maxOutputTokens: 2400 });
      expect(calls[0].prompt).toContain("Return only one :::scene");
    } finally { store.close(); }
  });

  it("checks independent slots concurrently and keeps repairs in authored order", async () => {
    const store = createStore(":memory:");
    const items = ["First", "Second", "Third", "Fourth"];
    const recipes = items.map((title) => ({ ...dialogue, title }));
    const gates = new Map([["First", Promise.withResolvers()], ["Third", Promise.withResolvers()]]);
    const started = [];
    const requests = [];
    const lesson = {
      id: "batch", courseId: "course", question: "Practise requests in four situations", title: "Requests", activities: [],
      body: items.map((title, index) => title + "\n\n<!-- any:practice " + (index + 1) + " -->").join("\n\n"),
      scenePlan: { kind: "dialogue", form: "compare", count: 4, items, recipes: [recipes[0], null, recipes[2], null],
        action: "Change the request.", observation: "Watch the conversation change." },
    };
    store.saveLesson(lesson);
    const result = { state: "verified", keyCheck: "scene" };
    const prepare = createPracticeBuilder({
      store, practices: new Map(),
      registry: { selectionFor: () => ({}), generate: async (_model, task, prompt) => {
        const slots = JSON.parse(prompt.match(/^Requested slots: (.*)$/m)[1]);
        requests.push([task, slots.map(({ number }) => number)]);
        return [1, 3].map((index) => ":::scene " + (index + 1) + " " + JSON.stringify(recipes[index])).join("\n");
      } },
      validator: { validate: async ({ title }) => {
        started.push(title);
        return gates.get(title)?.promise ?? result;
      } },
    });
    try {
      const prepared = prepare(store.read(lesson.id));
      const firstChecks = started.slice();
      gates.get("Third").resolve(result);
      gates.get("First").resolve(result);
      const activities = await prepared;
      expect(firstChecks).toEqual(["First", "Third"]);
      expect(requests).toEqual([["repair", [2, 4]]]);
      expect(activities.map(({ title, validation }) => [title, validation.state])).toEqual(items.map((title) => [title, "verified"]));
      expect(store.read(lesson.id).activities).toEqual(activities);
    } finally { store.close(); }
  });

  it("puts completed word scenes in their approved slots and repairs only missing words", async () => {
    const store = createStore(":memory:");
    const { body, scenes } = readCourseLessonBlocks(demoWordLesson(1, "en", { count: 3 })).get(1);
    const first = scenes.get(1);
    const second = scenes.get(2);
    const third = scenes.get(3);
    const items = [first.term, second.term, third.term];
    const lesson = {
      id: "words", courseId: "course", question: "Learn travel words", title: "Travel words", body, activities: [],
      scenePlan: { kind: "word", form: "compare", language: "en", count: 3, items, recipes: [second, first, null],
        action: "Compare two uses for each word.", observation: "The situations give each word context." },
    };
    store.saveLesson(lesson);
    const requests = [];
    const prepare = createPracticeBuilder({
      store, practices: new Map(),
      registry: { selectionFor: () => ({}), generate: async (_model, task, prompt) => {
        requests.push([task, JSON.parse(prompt.match(/^Requested slots: (.*)$/m)[1]).map(({ item }) => item)]);
        return ":::scene 3 " + JSON.stringify(third);
      } },
      validator: { validate: async () => ({ state: "verified", keyCheck: "scene" }) },
    });
    try {
      const activities = await prepare(store.read(lesson.id));
      expect(requests).toEqual([["repair", [third.term]]]);
      expect(activities.map(({ recipe }) => recipe.term)).toEqual(items);
      expect(store.read(lesson.id).scenePlan.recipes).toEqual([first, second, third]);
    } finally { store.close(); }
  });
});
