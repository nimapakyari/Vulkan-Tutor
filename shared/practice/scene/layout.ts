import type { SceneSpec } from "../../contracts/sceneSpec.ts";

export function sceneAspect({ mode, viewBox }: SceneSpec["presentation"]) {
  if (mode === "3d") return 16 / 9;
  return viewBox ? viewBox[2] / viewBox[3] : 3 / 2;
}

export function sceneCanOrbit({ presentation, description }: Pick<SceneSpec, "presentation" | "description">) {
  if (presentation.mode !== "3d") return false;
  if (presentation.cameraInteraction) return presentation.cameraInteraction === "orbit";
  return presentation.cameraControls === "buttons" || /^\s*orbit\b/i.test(description ?? "");
}

/** A 3D view can reserve one in-scene readout. Part names belong to inspection. */
export function sceneOverlayLabel(spec: SceneSpec) {
  return spec.nodes.find(node => node.showLabel === true && (node.kind === "text" || node.label))?.id;
}

const seriesColors = ["#2675a5", "#168171", "#a35731", "#7454a2", "#ad426a", "#617189"];

export function chartSeriesColor(color: string | undefined, index: number) {
  return color ?? seriesColors[index % seriesColors.length];
}
