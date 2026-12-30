import { expect, test } from "vitest";
import { scenePlanSchema, sceneKindSchema } from "../shared/contracts/course.ts";
import { cascadeRows } from "../shared/contracts/cascadeLab.ts";
import { sceneRecipeSchema } from "../shared/contracts/scene.ts";
import { buildCourseSectionPrompt, readCourseLessonBlocks, readCourseOutline } from "../server/modules/generation/prompts.mjs";
import { buildSceneBatchRepair, openingRecipeKinds, sceneRecipeDirections } from "../server/modules/practice/recipePrompt.mjs";
import { contrastRatio, distributionStats, sortFrames } from "../server/modules/practice/recipeLab.mjs";
import { compileSceneRecipe } from "../server/modules/practice/recipe.mjs";
import { checkTeachingScene } from "../server/modules/practice/artifact.mjs";
import { courseRoutes } from "../server/modules/courses/routes.mjs";
import { firstPageTools } from "../server/modules/generation/writerTools.mjs";
import { network } from "../server/modules/practice/boards/network.mjs";
import { rules } from "../server/modules/practice/boards/rules.mjs";
import { boardSolutionIssue } from "../server/modules/practice/boards/transfer.mjs";
import { boardExamples } from "../previews/storybook/stories/boardExamples.mjs";

test("direct manipulation can be requested outside programming and across a broad syllabus", () => {
  expect(firstPageTools("engineering", "Lift a hinged cover and inspect the parts")).toContain("composed-scene");
  const choices = openingRecipeKinds("computing", "data structures and algorithms", { id:"programming", track:"general" });
  expect(choices).toEqual(expect.arrayContaining(["network-lab", "move-lab"]));
});

test("grades the result on a network or two inputs, including equivalent solutions", () => {
  const recipe = boardExamples.find(x => x.goal?.type === "path");
  const path = network(recipe, false);
  expect(path.evaluate(path.model, [1, 2]).good).toBe(true);
  expect(path.evaluate(path.model, [3, 2]).good).toBe(true);
  expect(path.evaluate(path.model, [3, 2]).explanation).toContain("3 + 1 = 4");
  expect(path.evaluate(path.model, [2]).good).toBe(false);
  const contrast = { ...recipe, goal:{ ...recipe.goal, contrast:true } };
  expect(() => compileSceneRecipe(contrast)).not.toThrow();
  for (const direct of [3, 4]) {
    const edges = recipe.edges.map(([a,b,w])=>[a,b,a === 0 && b === 2 ? direct : w]);
    expect(() => compileSceneRecipe({ ...contrast, edges })).toThrow(/fewest-hop/);
  }
  expect(() => network({ ...recipe, edges: recipe.edges.slice(0, -1) }, false)).toThrow(/Connect the entire network/);
  const translation = rules(boardExamples.find(x => x.actions?.some(a => a.replace)), false);
  expect(translation.evaluate(translation.model, [0, 1]).good).toBe(true);
  expect(translation.evaluate(translation.model, [1, 0]).good).toBe(true);
  expect(translation.evaluate(translation.model, [1]).good).toBe(false);
});

test("flags a solved route or transformation in prose but permits a partial demonstration", () => {
  const path = boardExamples.find(x => x.goal?.type === "path");
  expect(boardSolutionIssue(path, "A → B costs 1. Compare with A → C.")).toBeUndefined();
  expect(boardSolutionIssue(path, "Here A -> B -> C costs four.")).toContain("complete answer");
  expect(boardSolutionIssue(path, "The total is $1 + 3 = 4$.")).toContain("complete answer");
  const rule = boardExamples.find(x => x.actions?.some(a => a.replace));
  expect(boardSolutionIssue(rule, "Translate colours → Trade places")).toContain("complete answer");
  expect(boardSolutionIssue({ ...rule, solution:[1, 5] }, "Try a new rule.")).toBeUndefined();
});

test("keeps composition controls and checks available while omitting unrelated advanced schemas", () => {
  const ordinary = sceneRecipeDirections(["composed-scene"], { focus: "Compare how volume changes with a container and temperature." });
  const timed = sceneRecipeDirections(["composed-scene"], { focus: "Show swing timing with playback and pitch." });
  const full = sceneRecipeDirections(["composed-scene"]);
  expect(ordinary).toContain("controls (1–5");
  expect(ordinary).toContain("tests:[{control");
  expect(ordinary).not.toContain('rig?:{preset:"human"');
  expect(timed).toContain("cues?:[{at,midi}]");
  expect(full).toContain('scale:{kind:"linear"|"radial"');
  expect(ordinary.length).toBeLessThan(full.length * .7);
});

test("documents shared diagram arrays even when the author only sees one recipe", () => {
  for (const kind of ["decision-lab", "inspect-lab", "diagram", "writing"]) {
    expect(sceneRecipeDirections([kind])).toContain("Box uses at:[x,y],size:[w,h]");
  }
  const prompt = sceneRecipeDirections(["decision-lab", "diagram"]);
  expect(prompt.match(/Diagram arrays hold/g)).toHaveLength(1);
  expect(sceneRecipeDirections(["plot-lab"])).not.toContain("Diagram arrays hold");
});

test("compiles bounded canvas data with no external library and rejects broken associations", () => {
  const recipe = { v: 1, kind: "canvas", mode: "flow", lang: "en", title: "Service flow", task: "Move the queue",
    nodes: [["API", "server", 20, 30], ["Queue", "queue", 70, 70]], links: [[0, 1]] };
  const activity = compileSceneRecipe(recipe);
  expect(activity.libraries).toBeUndefined();
  expect(() => checkTeachingScene(activity)).not.toThrow();
  for (const links of [[[1, 1]], [[0, 2]], [[0, 1], [0, 1]]]) {
    expect(sceneRecipeSchema.safeParse({ ...recipe, links }).success).toBe(false);
  }
  expect(sceneRecipeSchema.safeParse({ ...recipe, mode: "triangle" }).success).toBe(false);
  expect(sceneRecipeDirections(["canvas"])).not.toContain("register-shift");
});

test("checks static canvases without adding an edit control", () => {
  const author = { v: 1, lang: "en", kind: "canvas", title: "Read a request route", mode: "flow",
    task: "Observe the directed route.", nodes: [["App", "client", 24, 50], ["API", "server", 76, 50]],
    links: [[0, 1, "line"]], tools: ["queue"] };
  const display = compileSceneRecipe(author);
  expect(display.interaction.steps[0].action).toBe("inspect");
  expect(display.html).toContain('data-readonly="true"');
  expect(display.html).not.toContain('id="canvas-add"');
  expect(display.html).not.toContain('id="canvas-tool"');
  expect(() => checkTeachingScene(display)).not.toThrow();
  const modernDisplay = compileSceneRecipe({ ...author, tools: undefined, intent: "demonstrate", links: [[0, 1, "flow"]] });
  expect(modernDisplay.html).not.toContain('id="canvas-packets"');
  expect(compileSceneRecipe({ ...author, task: "Put a queue before the API." }).html).toContain('id="canvas-add"');
});

test("construction frames name visible nodes and links without editing the graph", () => {
  const source = { v: 1, lang: "fa", kind: "canvas", title: "مسیر درخواست", mode: "flow", intent: "demonstrate",
    task: "ساخت مسیر را دنبال کن.", nodes: [["برنامه", "client", 24, 50], ["پردازشگر", "server", 76, 50]], links: [[0, 1]],
    steps: [{ label: "برنامهٔ کاربر", nodes: [0] }, { label: "اتصال به پردازشگر", nodes: [0, 1], links: [0] }] };
  const scene = compileSceneRecipe(source);
  expect(scene.html).toContain('lang="fa" dir="rtl"');
  expect(scene.interaction.steps.map(step => step.control)).toEqual(["canvas-step-next", "canvas-step-previous"]);
  expect(sceneRecipeSchema.safeParse({ ...source, edit: { add: ["queue"] } }).success).toBe(false);
  expect(sceneRecipeSchema.safeParse({ ...source, steps: [{ ...source.steps[0], links: [0] }, source.steps[1]] }).success).toBe(false);
});

test("opens an existing canvas with new edge handles and the same activity identity", async () => {
  const recipe = { v: 1, kind: "canvas", mode: "flow", lang: "en", title: "Service flow", task: "Move the queue",
    nodes: [["API", "server", 20, 30], ["Queue", "queue", 70, 70]], edit: { connect: true } };
  const previous = { id: "saved-canvas", html: '<button id="canvas-connect">Connect</button>', recipe: { kind: "canvas", version: 1 } };
  const view = { lesson: { scenePlan: { kind: "canvas", recipe }, activities: [previous] } };
  let delivered;
  await courseRoutes({ request: { method: "GET" }, url: new URL("http://localhost/api/course/example"), store: { courseView: () => view },
    response: { writeHead() {}, end(body) { delivered = JSON.parse(body); } } });
  expect(delivered.lesson.activities[0].id).toBe(previous.id);
  expect(delivered.lesson.activities[0].html).toContain('id="canvas-preview"');
  expect(view.lesson.activities[0]).toBe(previous);
  expect(delivered.lesson.scenePlan).toEqual({ count: 1 });
});

test("preserves data and counts real comparisons and swaps", () => {
  const input = [3, 1, 1, -2];
  const selection = sortFrames("selection", input);
  const insertion = sortFrames("insertion", input);
  expect(input).toEqual([3, 1, 1, -2]);
  expect(selection.at(-1)).toMatchObject({ values: [-2, 1, 1, 3], comparisons: 6, moves: 1, fixed: 4 });
  expect(insertion.at(-1)).toMatchObject({ values: [-2, 1, 1, 3], comparisons: 6, moves: 5, fixed: 4 });
  expect(contrastRatio("#000000", "#ffffff")).toBe(21);
  expect(contrastRatio("#777777", "#ffffff")).toBeLessThan(4.5);
  const group = [6, 8, 9, 11, 13];
  expect(distributionStats(group, 12)).toEqual({ mean: 59 / 6, median: 10 });
  expect(distributionStats(group, 60)).toEqual({ mean: 107 / 6, median: 10 });
});

test("validates a long sort trace with a compact native step picker", () => {
  const activity = compileSceneRecipe({ v: 1, lang: "en", kind: "algorithm-sort", title: "Trace insertion",
    algorithm: "insertion", values: [9, 8, 7, 6, 5, 4] });
  expect(() => checkTeachingScene(activity)).not.toThrow();
});

test("writes and repairs mixed lessons with only the relevant schemas", () => {
  const kinds = ["ux-scale", "focus-order", "palette-audit", "step-motion"];
  const scenePlan = { kinds, count: kinds.length, form: "compare", action: "Compare three layouts", observation: "Record the effect on the workflow" };
  expect(scenePlanSchema.safeParse(scenePlan).success).toBe(true);
  expect(scenePlanSchema.safeParse({ ...scenePlan, items: ["Space", "Tab", "Colors", "Movement"] }).success).toBe(true);
  expect(scenePlanSchema.safeParse({ ...scenePlan, kinds: ["studio", ...kinds.slice(1)], presets: ["visual-hierarchy", null, null, null] }).success).toBe(true);
  expect(scenePlanSchema.safeParse({ ...scenePlan, count: 3 }).success).toBe(false);
  expect(scenePlanSchema.safeParse({ ...scenePlan, kind: "ux-scale" }).success).toBe(false);
  expect(scenePlanSchema.safeParse({ ...scenePlan, kinds: ["custom", ...kinds.slice(1)] }).success).toBe(false);
  const lesson = { title: "A usable form", objective: "Check order and labels", scenePlan, body: "Compare labels." };
  const prompt = buildCourseSectionPrompt({ question: "UX", options: {} },
    { title: "UX", goal: "Audit a form", subject: "arts", lessons: [lesson] }, 1, 1, null);
  expect(prompt).toContain("ux-scale —");
  expect(prompt).toContain("palette-audit —");
  expect(prompt).not.toContain("language-lab —");
  const repair = buildSceneBatchRepair(lesson, [{ number: 2, reason: "Incorrect sequence" }]);
  expect(repair).toContain("focus-order —");
  expect(repair).not.toContain("palette-audit —");
});

test("the recipe directions describe every built-in kind and narrow specialist openings", () => {
  for (const kind of sceneKindSchema.options) expect(sceneRecipeDirections([kind])).toContain(kind + " —");
  expect(openingRecipeKinds("computing")).toContain("buffer-trace");
  expect(openingRecipeKinds("computing")).not.toContain("guitar-score");
  for (const subject of ["computing", "humanities", "arts", "music", "language", "physics"]) {
    expect(openingRecipeKinds(subject)).toEqual(expect.arrayContaining(["plot-lab", "sequence-lab", "decision-lab", "illustration"]));
  }
  expect(openingRecipeKinds(undefined, "Sew a pocket")).toContain("parameter-lab");
  expect(openingRecipeKinds(undefined, "Practise basketball footwork")).toContain("motion-lab");
  expect(openingRecipeKinds(undefined, "The history of the Wright brothers")).toContain("timeline-lab");
  expect(openingRecipeKinds(undefined)).toContain("illustration");
  expect(openingRecipeKinds(undefined)).not.toContain("guitar-score");
  const frames = [
    { label: "Ready", note: "Start with a signal", positions: [{ at: [0, 50] }] },
    { label: "Done", note: "The signal arrives", positions: [{ at: [100, 50] }] },
  ];
  const scene = { v: 1, kind: "step-motion", lang: "en", title: "Signal flow", caption: "Signal along a link",
    objects: [{ label: "A", tone: "active" }], frames };
  expect(sceneRecipeSchema.safeParse(scene).success).toBe(true);
  expect(sceneRecipeSchema.safeParse({ ...scene, frames: [frames[0], frames[0]] }).success).toBe(false);
});

test("accepts fenced or formatted provider output while retaining schema and duplicate checks", () => {
  const plan = { title: "Arrays", goal: 'Read values even with a brace "}" inside a label.',
    lessons: [{ title: "Index a value", objective: "Retrieve the first item", topics: ["Array indices"], minutes: 8 }] };
  const fence = String.fromCharCode(96).repeat(3);
  const wrapped = ":::plan\n" + fence + "json\n" + JSON.stringify(plan, null, 2) + "\n" + fence;
  expect(readCourseOutline(wrapped)?.goal).toBe(plan.goal);
  expect(readCourseOutline(JSON.stringify(plan))?.lessons).toHaveLength(1);
  expect(readCourseOutline(wrapped.replace('"minutes": 8', '"minutes": "bad"'))).toBeNull();

  const recipe = { v: 1, kind: "algorithm-sort", lang: "en", title: "Trace selection", algorithm: "selection", values: [8, 1, 4] };
  const numbered = ":::scene 1\n" + JSON.stringify(recipe, null, 2) + "\n";
  const lessonBody = ":::lesson 1\nCompare array changes.\n\n";
  const valid = readCourseLessonBlocks(lessonBody + numbered + ":::end").get(1);
  expect(valid.scenes.get(1)).toEqual(recipe);
  expect(valid.body).not.toContain("algorithm-sort");
  expect(readCourseLessonBlocks(lessonBody + numbered + numbered + ":::end").get(1).scenes).toBeUndefined();
  expect(readCourseLessonBlocks(lessonBody + numbered.replace(":::scene 1", ":::scene") + ":::end").get(1).recipe).toEqual(recipe);
});

test("keeps evidence in a numbered decision and accepts integer dates in a mixed lesson", () => {
  const common = { v: 1, lang: "en", prompt: "Compare the records and choose what to try next." };
  const timeline = { ...common, kind: "timeline-lab", title: "Track the field tests",
    events: [1900, "Late 1901", 1902].map((when, index) => ({ when, label: "Trial " + (index + 1),
      evidence: "Read the corresponding record.", consequence: "Use it to decide the next step." })) };
  const evidence = "Both models use the same material and are tested under the same conditions. The first is familiar and quick to build, but leaves little room for changes. The second needs one extra component and takes longer to build, yet it can be adjusted without replacing a part. The team wants to test two settings in the same afternoon.";
  const decision = { ...common, kind: "decision-lab", title: "Choose an adjustable model",
    nodes: [{ title: "Compare the options", evidence, outcomes: [{ label: "Choose the fixed model", next: 1, why: "It builds quickly." },
      { label: "Choose the adjustable model", next: 2, why: "Both settings can be tested." }] },
    { title: "Fixed model", evidence: "Try a second build." }, { title: "Adjustable model", evidence: "Try the second setting." }] };
  const markup = ":::" + "lesson 1\nExamine the trial records.\n:::scene 1 " + JSON.stringify(timeline) + "\n:::scene 2 " +
    JSON.stringify(decision) + "\n:::end";
  const { scenes } = readCourseLessonBlocks(markup).get(1);
  expect(scenes.get(1).events.map(event => event.when)).toEqual(["1900", "Late 1901", "1902"]);
  expect(scenes.get(2).nodes[0].evidence).toBe(evidence);
  for (const recipe of scenes.values()) expect(() => checkTeachingScene(compileSceneRecipe(recipe))).not.toThrow();
});

test("rejects a fixed landmark that also moves or a handle that points outside the curve", () => {
  const base = {v:1,lang:"en",kind:"illustration",title:"Map",task:"Move one landmark.",
    layers:[{shape:"panel",box:[10,10,140,80],color:"#39838c"}]};
  const edit = {layer:0,segments:[{op:"M",points:[[5,78]]},{op:"Q",points:[[48,24],[95,75]]}],
    handles:[{segment:1,point:0,label:"Bend"}]};
  expect(sceneRecipeSchema.safeParse({...base,pathEdit:edit}).success).toBe(true);
  for (const point of [0,2]) {
    expect(sceneRecipeSchema.safeParse({...base,pathEdit:{...edit,landmarks:[{segment:1,point,label:"Fixed"}]}}).success).toBe(false);
  }
});

test("a two-mark graph checks the last mark and still starts its browser test with a change", () => {
  const activity = compileSceneRecipe({ v: 1, lang: "en", kind: "plot-lab", title: "Compare two trails", view: "scatter",
    prompt: "Choose the trail that reaches the higher point without increasing distance.",
    axes: ["Distance (km)", "Height (m)"],
    marks: [{ label: "Lower trail", x: 2, y: 8, detail: "The path reaches 8 meters." },
      { label: "Higher trail", x: 2, y: 15, detail: "The path reaches 15 meters." }],
    checkpoint: { index: 1, reason: "Both routes have the same distance. The second gains 7 meters.", retry: "Compare heights at the same distance." },
  });
  expect(activity.interaction.steps.map(({ control }) => control)).toEqual([
    "workshop-pick-1", "workshop-checkpoint", "workshop-pick-0", "workshop-checkpoint",
  ]);
  expect(() => checkTeachingScene(activity)).not.toThrow();
});

test("rejects canvas exercises whose goal cannot be reached with their allowed actions", () => {
  const scene = { v: 1, lang: "en", kind: "canvas", title: "Work with two nodes", mode: "arrange", task: "Meet the board goal.",
    nodes: [["Entry", "client", 24, 25], ["Store", "database", 76, 62]], edit: { label: true } };
  const check = (rules, edit = scene.edit) => compileSceneRecipe({
    ...scene, edit, goal: { rules, success: "The result meets the request.", hint: "Review the board constraint." },
  });
  expect(() => check([{ op: "link", from: 0, to: 1 }])).toThrow(/tools needed/);
  expect(() => check([{ op: "place", piece: 1, at: [50, 50] }], { move: false, label: true, remove: true })).toThrow(/Enable movement/);
  expect(() => check([{ op: "count", shape: "triangle", count: 10 }], { add: ["triangle"] })).toThrow(/piece count/);
  expect(() => check([{ op: "link", from: 0, to: 1 }], { move: false, connect: true })).not.toThrow();
});

test("links a single intervention to every subsequent reading and requires a new transfer outcome", () => {
  const chain = {
    v:1, lang:"en", kind:"cascade-lab", title:"Estimate time per job", input:"Images", values:[8, 9, 17, 24],
    prompt:"Predict the run time.", why:"A partial batch takes the same time as a full one.",
    steps:[{ label:"Batches", op:"ceilDiv", by:8 }, { label:"Seconds", op:"multiply", by:3 }],
  };
  const valid = sceneRecipeSchema.parse(chain);
  expect(cascadeRows(valid)).toEqual([[8,9,17,24], [1,2,3,3], [3,6,9,9]]);
  expect(openingRecipeKinds("physics")).toContain("cascade-lab");
  expect(sceneRecipeDirections(["cascade-lab"])).toContain("ceilDiv");
  const invalid = [
    { values:[8, 9, 16] }, { values:[8,9,9] }, { values:["8",9,17] }, { source:"console.log(1)" },
    ...[{ op:"ceilDiv", by:0 }, { op:"multiply", by:900000 }, { op:"custom", by:3 },
      { op:"map", pairs:[[8,1],[9,2],[17,3]] }, { op:"map", pairs:[[8,1],[9,2],[17,3],[9,4]] },
    ].map(op => ({ steps:[{ label:"Batches", ...op }, chain.steps[1]] })),
  ];
  for (const changes of invalid) {
    expect(sceneRecipeSchema.safeParse({ ...chain, ...changes }).success).toBe(false);
  }
});
