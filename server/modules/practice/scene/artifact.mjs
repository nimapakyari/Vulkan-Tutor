import { getSceneAsset } from "../../../../shared/contracts/sceneAssets.ts";
import { breadboardConductors, breadboardSocket } from "../../../../shared/contracts/breadboard.ts";
import { isScenePlot, sceneDragParameter, sceneSpecSchema } from "../../../../shared/contracts/sceneSpec.ts";
import { createSceneState } from "../../../../shared/practice/scene/state.ts";

const scriptData = value => JSON.stringify(value).replaceAll("<", "\\u003c").replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");

function beginAtFirstChange(spec) {
  const state = createSceneState(spec);
  const visibleState = () => {
    const { step, ...snapshot } = state.getState();
    return JSON.stringify(snapshot);
  };
  const initial = visibleState();
  let first = 0;
  while (first < spec.timeline.length) {
    state.dispatch({ type: "next" });
    if (visibleState() !== initial) break;
    first++;
  }
  if (first === spec.timeline.length) throw new Error("Make the first timeline step visibly change the starting scene.");
  if (first) spec.timeline = spec.timeline.slice(first);
}

export function compileSceneArtifact(input, intent, { reference, language = "en" } = {}) {
  const spec = sceneSpecSchema.parse(input);
  if (spec.presentation.mode === "3d" && intent?.affordances?.companionPlot) {
    const plots = spec.nodes.filter(isScenePlot);
    const ids = new Set(plots.map(node => node.id));
    if (plots.length > 3) throw new Error("Use up to three companion plots beside a 3D view.");
    if (plots.some(node => node.parent || node.drag || node.anchors?.length || node.selectable) || spec.nodes.some(node => ids.has(node.parent))) {
      throw new Error("A companion plot shares scene state without spatial parenting, anchors or selection. Use a graph cursor for direct plot adjustment.");
    }
  }
  const globes = spec.nodes.filter(node => node.kind === "globe");
  if (globes.length > 1) throw new Error("Use at most one textured globe in a scene.");
  if (globes.length || spec.interactions?.crossSection || spec.nodes.some(node => ["revolve", "tube", "unfold-box"].includes(node.kind))) {
    spec.presentation.fallback = "none";
  }
  if (spec.presentation.mode === "3d" && !spec.presentation.cameraInteraction) {
    spec.presentation.cameraInteraction = spec.presentation.cameraControls === "buttons" ? "orbit" : "fixed";
  }
  if (!spec.nodes.some(node => !["group", "light", "text"].includes(node.kind) && node.visible !== 0 && node.opacity !== 0 &&
    (spec.presentation.mode !== "3d" || !isScenePlot(node)))) {
    throw new Error("The scene needs a visible drawing, plot, part or image.");
  }
  if (intent?.mode && intent.mode !== spec.presentation.mode) {
    throw new Error("The scene must provide the requested " + intent.mode + " view.");
  }
  const referenceImageUsed = reference?.bytes && !getSceneAsset(reference.id) && spec.nodes.some(node => node.kind === "image" && node.asset === reference.id);
  for (const asset of spec.assets) {
    const catalog = getSceneAsset(asset.id) ?? (referenceImageUsed && asset.id === reference.id ? { ...reference, kind: "image" } : undefined);
    if (!catalog || catalog.kind !== asset.kind) throw new Error("Unknown scene asset: " + asset.id);
    asset.alt = catalog.alt;
    asset.credit = catalog.credit;
  }
  if (intent?.medium === "photo" && !spec.nodes.some(node => node.kind === "image" && node.asset === reference?.id && node.visible !== 0 && node.opacity !== 0)) {
    throw new Error("A photo exhibit must show the sourced image. Place selectable markers on the pictured features and explain them in the inspector.");
  }
  if (intent?.medium === "photo" && !spec.nodes.some(node => node.kind !== "image" && node.selectable && node.description)) {
    throw new Error("Mark something visible on the photo that the viewer can select to learn about it.");
  }
  if (intent?.medium === "chart" && !spec.nodes.some(node => (node.kind === "graph" || node.kind === "data-chart") && node.visible !== 0)) {
    throw new Error("Use graph for a function or data-chart for data. Put explanations beside the chart.");
  }
  const boards = [];
  for (const node of spec.nodes) {
    if (node.kind !== "model") continue;
    const model = getSceneAsset(node.asset);
    if (!model || model.kind !== "model" || (node.parts ?? []).some(part => !model.parts.includes(part.name))) {
      throw new Error("Use named parts from the scene asset catalog for " + node.id + ".");
    }
    if (node.asset === "breadboard-18") {
      boards.push(node);
      node.size = [1, 1, 1];
      for (const anchor of node.anchors ?? []) {
        const socket = breadboardSocket(anchor.id);
        if (!socket) throw new Error("Use a printed breadboard socket ID for " + anchor.id + ".");
        anchor.position = socket.position;
      }
    }
  }
  if (boards.length) {
    spec.conductorGroups = boards.flatMap(board => breadboardConductors(board.id, board.anchors?.map(anchor => anchor.id) ?? []));
    sceneSpecSchema.parse(spec);
  }
  const controls = spec.controls.length || Boolean(spec.interactions?.ruler || spec.interactions?.prediction || spec.interactions?.compare ||
    spec.interactions?.layers || spec.interactions?.magnifier || spec.interactions?.trials) ||
    spec.nodes.some(node => sceneDragParameter(node) || (node.kind === "data-chart" && node.brush) ||
      (spec.interactions?.connect !== false && node.anchors?.length));
  const experience = intent?.experience ?? (spec.goal ? "exercise" : spec.timeline?.length ? "demonstrate" : controls ? "manipulate" : "explore");
  if (intent?.affordances?.inputs?.length && !intent.affordances.inspect) {
    const actions = [...(spec.goal?.solution ?? []), ...spec.timeline.flatMap(step => step.actions)];
    const usedSelections = new Set([spec.goal?.selected, ...actions.flatMap(action => action.type === "select" ? [action.node] : [])]);
    for (const node of spec.nodes) {
      if (node.selectable && !node.description && !node.anchors?.length && !usedSelections.has(node.id)) delete node.selectable;
    }
  }
  if (intent?.medium === "simulation" && experience === "explore") {
    throw new Error("A simulation needs playback or controls that change the visual state.");
  }
  if (experience === "demonstrate") beginAtFirstChange(spec);
  if (experience === "manipulate" && !controls) throw new Error("Give the learner a control or tool that changes the scene.");
  if (experience === "exercise" && (!spec.goal || (!controls && !spec.goal.selected))) {
    throw new Error("An exercise needs a goal and a control the learner can use to reach it.");
  }
  if (spec.goal && experience !== "exercise") throw new Error("Show a check only for an exercise.");
  if (experience === "exercise" && (intent?.medium || spec.goal.solution)) {
    const { solution } = spec.goal;
    if (!solution) throw new Error("Provide the actions a learner can take to meet the goal in goal.solution.");
    const state = createSceneState(spec);
    if (state.goalMet()) throw new Error("Start the exercise before the goal is met.");
    for (const action of solution) {
      const reachable = action.type === "set" ? (spec.controls.some(control => "parameter" in control && control.parameter === action.parameter) ||
        spec.nodes.some(node => sceneDragParameter(node) === action.parameter)) :
        action.type === "set-formula" ? spec.controls.some(control => control.kind === "formula" && control.graph === action.graph) :
        action.type === "connect" || action.type === "disconnect" ? spec.interactions?.connect !== false : true;
      if (!reachable || !state.dispatch(action)) throw new Error("Every solution action must use an available interaction and change its state.");
    }
    if (!state.goalMet()) throw new Error("The supplied actions did not achieve the exercise goal.");
    delete spec.goal.solution;
  }
  const localeAttributes = language === "fa" ? ' lang="fa" dir="rtl"' : "";
  const html = `<main data-vulkan-scene id="vulkan-scene-root"${localeAttributes}></main>
<script>(() => {
  const container = document.getElementById("vulkan-scene-root");
  const options = { savedState: window.any?.initialState, onState: state => window.any?.saveState(state) };
  ${referenceImageUsed ? `options.resolveAsset = id => id === ${scriptData(reference.id)}
    ? Uint8Array.from(atob(${scriptData(reference.bytes)}), value => value.charCodeAt(0)) : null;` : ""}
  const failed = error => {
    container.dataset.sceneError = String(error?.message ?? error).slice(0, 280);
    container.textContent = "This scene could not load.";
  };
  try {
    const scene = globalThis.VulkanScene.mountScene(container, ${scriptData(spec)}, options);
    container.getSceneState = scene.getState;
    addEventListener("pagehide", () => scene.dispose(), {once:true});
    scene.ready.catch(failed);
  } catch (error) { failed(error); }
})();</script>`;
  return { title: spec.title, skill: spec.title, html, libraries: ["scene-engine"], scene: { spec, experience,
    ...(intent?.medium && { medium: intent.medium }), ...(intent?.affordances && { affordances: intent.affordances }) } };
}
