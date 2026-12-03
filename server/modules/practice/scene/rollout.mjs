import { isScenePlot, sceneDragParameter } from "../../../../shared/contracts/sceneSpec.ts";
import { availableInteractionKinds, isInteractionAvailable, isScenePlanAvailable } from "../interactionAvailability.mjs";

export function sceneEngineEnabled() {
  return process.env.ANY_SCENE_ENGINE !== "0";
}
export function selectedSceneIntent(plan) {
  return sceneEngineEnabled() ? plan?.scene : undefined;
}

export function missingAffordances(spec, requires) {
  if (!requires) return [];
  const inputs = new Set([
    ...spec.controls.flatMap(control => "parameter" in control ? [control.parameter] : []),
    ...spec.nodes.map(sceneDragParameter).filter(Boolean),
  ]);
  const missing = (requires.inputs ?? []).filter(input => !inputs.has(input)).map(input => `adjustable parameter ${input}`);
  if (requires.inspect && !spec.nodes.some(node => node.selectable || node.parts?.length || (node.kind === "data-chart" && node.inspection))) {
    missing.push("selectable parts or chart readings to inspect");
  }
  if (requires.drag && !spec.nodes.some(sceneDragParameter)) missing.push("an object the learner can drag");
  if (requires.connect && (spec.interactions?.connect === false || spec.nodes.flatMap(node => node.anchors ?? []).length < 2)) {
    missing.push("manual connection between endpoints");
  }
  if (requires.formula && !spec.controls.some(control => control.kind === "formula")) missing.push("an editable formula");
  if (requires.companionPlot && (spec.presentation.mode !== "3d" || !spec.nodes.some(isScenePlot))) missing.push("a plot linked to the 3D view");
  if (requires.measurements && !spec.measurements?.length) missing.push("numeric measurements with labels and units where applicable");
  if (requires.ruler && !spec.interactions?.ruler) missing.push("a ruler for measuring between two learner-selected points");
  if (requires.calibration && spec.interactions?.ruler?.calibration === undefined) missing.push("a known distance for the learner to calibrate the ruler");
  if (requires.prediction && !spec.interactions?.prediction) missing.push("a sketch area that reveals a result after the learner draws");
  if (requires.compare && !spec.interactions?.compare) missing.push("a draggable boundary between the two aligned views");
  if (requires.layers && !spec.interactions?.layers?.length) missing.push("independent visibility controls for the layers");
  if (requires.magnifier && !spec.interactions?.magnifier) missing.push("a movable detail lens");
  if (requires.crossSection && !spec.interactions?.crossSection) missing.push("a movable cutting plane in the native 3D view");
  if (requires.unfold && !spec.nodes.some(node => node.kind === "unfold-box")) missing.push("a 3D solid that unfolds along its hinges");
  if (requires.trials && !spec.interactions?.trials) missing.push("repeatable trials with numeric records");
  if (requires.moments && !spec.interactions?.moments) missing.push("time-stamped marks on the timeline");
  if (requires.allocation && !spec.interactions?.allocation) missing.push("a control that redistributes a fixed total");
  if (requires.branches && !spec.interactions?.branches) missing.push("parallel model readings that isolate the effect of one decision");
  if (requires.chartRange && !spec.nodes.some(node => node.kind === "data-chart" && node.brush)) {
    missing.push("a chart interval the learner can adjust to inspect summary values");
  }
  return missing;
}

const visualRecipes = new Map([
  ["diagram", "explore"], ["illustration", "explore"], ["inspect-lab", "explore"], ["composed-scene", "explore"],
  ["step-motion", "demonstrate"], ["motion-lab", "demonstrate"], ["canvas", "manipulate"], ["custom", "manipulate"],
]);
const spatialRequest = /\b(?:bread[ -]?board|three[ -]dimensional|3d)\b|سه[‌ -]?بعدی|برد[‌ -]?برد/iu;
const flatRequest = /\b(?:two[ -]dimensional|2d)\b|دو[‌ -]?بعدی/iu;

export const openingSceneRecipes = (kinds) => availableInteractionKinds(
  sceneEngineEnabled() ? kinds.filter(kind => !visualRecipes.has(kind)) : kinds,
);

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
For hands-on work with physical equipment, plan the actual equipment, its recognizable parts and one meaningful operation the learner performs on it. Use a 3D model or simulation when orientation, placement, volume or physical relationships help teach the operation. For a meaningful direct move include drag, for joining include connect, and for measured adjustments name the inputs. If the learner is meant to set up or correct a situation, let them change its state and see whether the setup is now correct. Use an inspection-only scene when the lesson's goal is observation or identification. Use a chart when the work is interpreting measured evidence.
Choose per lesson, at the requested learner level and that lesson's learning.depth and learning.phase. For foundation, isolate the important relationship and make the result easy to see. For guided work, make a meaningful decision available. For transfer or specialist depth, expose the condition, boundary or trade-off the learner should reason about. Add complexity when it teaches the objective. Record the essential controls in scenePlan.scene.affordances when the learner needs them: {inputs:[stable parameter IDs using letters, numbers or underscores], inspect:true, drag:true, connect:true, formula:true}. Include the minimum fields that describe what the learner must be able to do. Name each quantity the learner needs to change. Reuse an identical ID for the same quantity across lessons.
If the lesson teaches how a 3D change relates to a trend, set affordances.companionPlot:true to display the 3D model beside a plot that shares its state. Set affordances.measurements:true for a live numerical readout, affordances.ruler:true when learners choose two points and measure their distance, and affordances.chartRange:true when they must select a data interval and inspect its statistics. Keep one view when it teaches the relationship by itself.
Choose a general bar data-chart for a histogram with bin boundaries and counts. Use plot-lab for scatter, rank, endpoint range, or slope comparisons, and distribution when the model explicitly compares a distribution or summary measure. In a 2D plan ask for compare, layers, or magnifier when learners need a draggable before/after boundary, visibility toggles, or local detail. Ask for prediction when they should sketch their own path and then compare it with a revealed result. Calibration is part of the ruler: establish a known reference, measure it, and then measure something else. Ask for crossSection or unfold for the associated native 3D manipulation.
Choose manipulate with affordances.trials to let learners collect repeated observations, allocation to shift a fixed total, or branches to observe two outcomes in parallel while changing one decision and sharing every other input. Choose demonstrate with affordances.moments for a visible event learners can mark and revisit. Use direct input and a truthful condition readout to find a counterexample. To diagnose a fault, start with a visible wrong state and use a reachable, verified goal about the corrected behavior.
Within the same course, reuse is optional. For an existing environment add scenePlan.scene.reuse {lesson:<1-based earlier lesson>, strategy:"same"|"adapt"}. Use "same" only if the exact same subject, medium, view and available actions serve both objectives without changing the controls, explanation, or goal. Repeat the source's exact subject phrase. For any shared manipulation include its required affordances in both lessons. Use "adapt" when the lesson needs a new starting condition, focus, controls or challenge in the same environment. A repeated exact subject may provide an earlier scene as context. Use reuse:false when teaching a separate environment for that same subject.
Use scenePlan.scene for one general scene, and omit kind, kinds, count, groups, and presets. When two different activities each teach a useful part of the objective, use scenePlan.sceneSlots:[{scene,action,observation},{scene,action,observation}] in reading order instead of scenePlan.scene. Each slot has its own medium, mode, experience, direct action and observable result. Use specialist recipes when their actual instrument, simulation, language tool or numbered format serves the objective. For a genuinely text-only skill, choose a verbal exercise. Place one <!-- any:practice --> marker for scenePlan.scene, or <!-- any:practice 1 --> and <!-- any:practice 2 --> for scenePlan.sceneSlots, beside the phenomena they show. The app builds the scenes separately. Describe the starting observation and let each scene demonstrate what actually changes.`;
}
