import { getSceneAsset } from "../../contracts/sceneAssets.ts";
import type { SceneSpec } from "../../contracts/sceneSpec.ts";
import { bedroom } from "../art.ts";
import hinge from "../assets/hinge-assembly.glb";
import breadboard from "../assets/breadboard-18.glb";
import { mountScene as mount } from "./renderer.ts";

const sources = new Map([["bedroom", bedroom.src], ["hinge-assembly", hinge], ["breadboard-18", breadboard]]);

export function mountScene(container: HTMLElement, spec: SceneSpec, options: Parameters<typeof mount>[2]) {
  return mount(container, spec, {
    ...options,
    resolveAsset: (id, descriptor, signal) => {
      const source = sources.get(id);
      const asset = getSceneAsset(id);
      if (!source || !asset) return options?.resolveAsset?.(id, descriptor, signal) ?? null;
      const data = atob(source.slice(source.indexOf(",") + 1));
      const bytes = Uint8Array.from(data, char => char.charCodeAt(0));
      return asset.kind === "model" ? bytes.buffer : new Blob([bytes], { type: "image/jpeg" });
    },
  });
}
