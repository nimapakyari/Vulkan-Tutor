import type { SceneNode, ScenePlot } from "./sceneSpec.ts";

// Small shared predicates for course planning, independent of the expression compiler.
export const maxHistogramBins = 32;

export function isScenePlot(node: SceneNode): node is ScenePlot {
  return node.kind === "graph" || node.kind === "data-chart";
}

export function sceneDragParameter(node: SceneNode) {
  return node.kind === "graph" && node.cursor?.draggable ? node.cursor.parameter : node.drag?.parameter;
}
