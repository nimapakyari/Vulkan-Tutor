import { sceneAffordancePlanningDirections } from "../../../../shared/contracts/sceneAffordances.ts";
import { availableInteractionKinds, isInteractionAvailable, isScenePlanAvailable } from "../interactionAvailability.mjs";

export { missingSceneAffordances as missingAffordances } from "../../../../shared/contracts/sceneAffordances.ts";

export function sceneEngineEnabled() {
  return process.env.ANY_SCENE_ENGINE !== "0";
}
export function selectedSceneIntent(plan) {
  return sceneEngineEnabled() ? plan?.scene : undefined;
}

const visualRecipes = new Map([
  ["diagram", "explore"], ["illustration", "explore"], ["inspect-lab", "explore"], ["composed-scene", "explore"],
  ["step-motion", "demonstrate"], ["motion-lab", "demonstrate"], ["canvas", "manipulate"], ["custom", "manipulate"],
]);
const spatialRequest = /\b(?:bread[ -]?board|three[ -]dimensional|3d)\b|سه[‌ -]?بعدی|برد[‌ -]?برد/iu;
const flatRequest = /\b(?:two[ -]dimensional|2d)\b|دو[‌ -]?بعدی/iu;

// A named part with a handle and measured travel needs the composed renderer.
// General spatial questions still get the open-ended scene engine.
const partsRequest = /\b(?:pull apart|disassembl\w*|exploded view|hinge\w*|linkages?|movable parts?|drag (?:the |a )?(?:part|arm|lid)|lift (?:the |a )?(?:lid|cover)|cutaway|lever)\b|نمای انفجاری|بازوی متحرک|اهرم|لولا/iu;
export const preserveAuthoredTool = (kind, profile, focus = "", recipe) =>
  profile?.id === "programming" && ["canvas", "composed-scene"].includes(kind) ||
  kind === "composed-scene" && (partsRequest.test(focus) ||
    Boolean(recipe?.controls?.some(c=>c.handle || c.options?.some(o=>o.note))));
export const openingSceneRecipes = (kinds, profile, focus) => availableInteractionKinds(
  sceneEngineEnabled() ? kinds.filter(kind => !visualRecipes.has(kind) || preserveAuthoredTool(kind, profile, focus)) : kinds,
);

export function lessonChartIntent({ scenePlan, title, objective }) {
  const { kind, recipe, action = "", observation = "", form } = scenePlan ?? {};
  const lesson = [title, objective, action, observation].filter(Boolean).join(" ");
  const histogram = /\bhistograms?\b/i.test(lesson);
  const summary = /\b(?:interquartile range|IQR)\b/i.test(lesson) && /\b(?:median|quartiles?)\b/i.test(lesson);
  const varying = form === "adjust" || /\b(?:adjust|change|exclude|move|raise|rebin|refit|remove|vary)\b/i.test(action);
  const fitted = /\b(?:fitted|regression|residuals?|least squares)\b/i.test(lesson);
  if (kind === "plot-lab" && (histogram || (summary && varying) || (!recipe && (varying || fitted)))) {
    const histogramWidth = histogram && /\b(?:rebin\w*|bin\s+(?:width|size)s?)\b/i.test(action) && varying;
    return { mode: "2d", experience: varying ? "manipulate" : "explore", medium: "chart",
      affordances: { inspect: true, ...(histogram || summary ? { histogram: true } : {}),
        ...(histogramWidth && { histogramWidth: true }), ...(summary && { histogramSummary: true }) } };
  }
  if (kind === "parameter-lab" && !recipe && (fitted || /\bmean (?:prediction|baseline)\b/i.test(lesson))) {
    const adjustCoefficients = /\b(?:slope and intercept|intercept and slope)\b/i.test(action);
    return { mode: "2d", experience: "manipulate", medium: "chart",
      affordances: { measurements: true, ...(adjustCoefficients && { inputs: ["slope", "intercept"] }) } };
  }
}

export function preferredSceneIntent(lesson) {
  const plan = lesson.scenePlan;
  if (!sceneEngineEnabled() || !plan || (plan.count ?? 1) !== 1) return;
  if (plan.scene) return plan.scene;
  if (!isScenePlanAvailable(plan)) return;
  if (plan.kind === "illustration" && plan.behavior) return;
  const local = [lesson.title, lesson.objective, plan.action, plan.observation].filter(Boolean).join(" ");
  const experience = visualRecipes.get(plan.kind);
  const mode = spatialRequest.test(local) || (experience && spatialRequest.test(lesson.question ?? "")) ? "3d" : "2d";
  if (experience) return { mode, experience };
  if (mode === "3d" && (!plan.kind || ["decision-lab", "worked", "quiz"].includes(plan.kind))) {
    return { mode, experience: plan.form === "assemble" || plan.form === "adjust" ? "manipulate" : "explore" };
  }
}

export function defaultSceneIntent(lesson) {
  const { scenePlan, title, objective, practiceBrief, question } = lesson;
  const action = (scenePlan?.action || practiceBrief || objective || title || "").trim();
  const context = [action, title, objective, practiceBrief].filter(Boolean).join(" ");
  const view = context + " " + (question ?? "");
  const mode = !flatRequest.test(view) && spatialRequest.test(view) ? "3d" : "2d";
  const createsChange = /^(?:adjust|assemble|change|connect|drag|move|set|vary|wire)\b/iu.test(action) ||
    /جابجا|وصل|تنظیم|سیم[‌ -]?کشی/u.test(action) && /کن(?:ید)?[.!؟]?$/u.test(action);
  const sequence = /^(?:animate|demonstrate|play|step through|trace|watch)\b|مرحله[‌ -]?به[‌ -]?مرحله/iu;
  const experience = ["adjust", "assemble"].includes(scenePlan?.form) ? "manipulate" :
    scenePlan?.form === "run" || sequence.test(action) ? "demonstrate" : createsChange ? "manipulate" : "explore";
  const chart = /\b(?:axis|axes|chart|histogram|line graph|plot|scatterplot)\b|نمودار/iu;
  return { mode, experience, ...(mode === "2d" && chart.test(context) ? { medium: "chart" } : {}) };
}

export function scenePlanningDirections() {
  if (!sceneEngineEnabled()) return "";
  const writingEnabled = isInteractionAvailable("writing");
  const writingExample = writingEnabled ? ' A writing task that uses a chart as its evidence uses kind:"writing" with its chart in the recipe.' : "";
  return `First choose the learner's main action and any evidence or instrument that action depends on. If a documented recipe supports the complete activity, choose scenePlan.kind and keep its evidence, action, and feedback together in the recipe.${writingExample} A timeline may keep source images alongside event inspection. A deck keeps recall and review together. For reading or hearing a short single-voice score, use the core notation recipe. For these recipes omit scenePlan.scene. Choose a general scene if the primary activity is inspecting, playing or manipulating a visual whose behavior is not covered by a documented recipe.
For kind ${writingEnabled ? "writing or chart" : "chart"}, if the learner supplied a compatible dataset, record it exactly in scenePlan.chart {type:"line"|"bar",labels:[strings],unit:string,series:[{name:string,values:[numbers]}]}. Preserve the labels, raw values, series and units the learner supplied. The lesson and the recipe's graph must use that evidence. Use the same values and units in any checks and explanations of the chart.
For a general scene set scenePlan.scene to {"mode":"2d"|"3d","experience":"explore"|"demonstrate"|"manipulate"|"exercise","medium":"photo"|"diagram"|"model"|"chart"|"simulation","subject":"the exact thing depicted"}. Keep subject a short searchable noun phrase. Specify the scenario and effects in scenePlan.action and scenePlan.observation. Decide what the viewer needs to understand before choosing a medium. If learning the structure of a whole system, give the learner a navigable overview showing its actual parts and their relationships. Name that overview in action and place it before close-ups. If comparing a visible feature of a real place, artifact, or specimen, prefer a sourced photo with labeled, selectable regions. Use a diagram for a meaningful structure or sequence, a chart for quantities and relationships, and a model when the object's shape matters. Use a simulation for a process whose visible state changes with time or user input. Choose 3d when requested or when depth, occlusion, or a changing viewpoint shows something important.
Choose the experience separately. Use explore to see or inspect the subject. A static view is valid. Use demonstrate to show successive visual states with playback or stepping. Use manipulate when the learner changes a quantity, part, or condition and sees the result on the actual visual. Use exercise only for a purposeful challenge with a testable result from moving, connecting, choosing, arranging or changing something in the scene. Write action as the operation the learner performs or watches, and observation as the visible result of that operation. Keep explanations in the lesson or the details for an inspected part. A text poster, form submission, or generic quiz cannot stand in for the visual.
For hands-on work with physical equipment, plan the actual equipment, its recognizable parts and one meaningful operation the learner performs on it. Use a 3D model or simulation when orientation, placement, volume or physical relationships help teach the operation. If the learner is meant to set up or correct a situation, let them change its state and see whether the setup is now correct. Use an inspection-only scene when the lesson's goal is observation or identification. Use a chart when interpreting measured evidence.
Choose per lesson, at the requested learner level and that lesson's learning.depth and learning.phase. For foundation, isolate the important relationship and make the result easy to see. For guided work, make a meaningful decision available. For transfer or specialist depth, expose the condition, boundary or trade-off the learner should reason about. Add complexity when it teaches the objective. Set only the fields of scenePlan.scene.affordances essential to that lesson:
${sceneAffordancePlanningDirections()}
For a fitted line with changing predictions, residuals or loss, use a general chart with the actual changing inputs and measurements. Choose plot-lab for fixed scatter coordinates, rank, endpoint range, or fixed paired slope comparisons. Choose parameter-lab for two or three inputs combined by a supported basic arithmetic operation.
Within the same course, reuse is optional. For an existing environment add scenePlan.scene.reuse {lesson:<1-based earlier lesson>, strategy:"same"|"adapt"}. Use "same" only if the exact same subject, medium, view and available actions serve both objectives without changing the controls, explanation, or goal. Repeat the source's exact subject phrase. For any shared manipulation include its required affordances in both lessons. Use "adapt" when the lesson needs a new starting condition, focus, controls or challenge in the same environment. A repeated exact subject may provide an earlier scene as context. Use reuse:false when teaching a separate environment for that same subject.
Use scenePlan.scene for one general scene, and omit kind, kinds, count, groups, and presets. When two different activities each teach a useful part of the objective, use scenePlan.sceneSlots:[{scene,action,observation},{scene,action,observation}] in reading order instead of scenePlan.scene. Each slot has its own medium, mode, experience, direct action and observable result. Use specialist recipes when their actual instrument, simulation, language tool or numbered format serves the objective. For a genuinely text-only skill, choose a verbal exercise. Place one <!-- any:practice --> marker for scenePlan.scene, or <!-- any:practice 1 --> and <!-- any:practice 2 --> for scenePlan.sceneSlots, beside the phenomena they show. The app builds the scenes separately. Describe the starting observation and let each scene demonstrate what actually changes.`;
}
