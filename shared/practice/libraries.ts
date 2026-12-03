export const activityLibraries = {
  d3: { module: "d3", global: "d3", namespace: true, use: "SVG interaction, data visualization, graph layouts and dragging" },
  motion: { module: "motion", global: "Motion", namespace: true, use: "animate(), spring(), timelines and interruptible motion for HTML or SVG" },
  matter: { module: "matter-js", global: "Matter", namespace: false, use: "2D physics, collisions, bodies, constraints, and interactive simulations" },
  notation: { module: "vexflow/bravura", global: "VexFlow", namespace: true, use: "Engrave standard staff notation with Renderer, Stave, StaveNote and Formatter. Wait for document.fonts.ready." },
  three: { module: "three", global: "THREE", namespace: true, use: "3D scenes, geometry, materials, raycasting and WebGL2 rendering" },
  composed: { module: "./shared/practice/composedRuntime.mjs", global: "AnyComposition", namespace: true, use: "Local renderer for the composed-scene recipe" },
  "scene-engine": { module: "./shared/practice/scene/entry.ts", global: "VulkanScene", namespace: true, use: "Renderer for validated Vulkan scene specifications" },
  code: { module: "./shared/practice/code.ts", global: "AnyCode", namespace: true, use: "Run a beginner JavaScript subset with AnyCode.run(source), returning {output: string[], error: string | null}. Supports const, let, simple expressions and console.log. Use a labeled textarea and show results as text." },
  art: { module: "./shared/practice/art.ts", global: "AnyArt", namespace: true, use: "For a color lesson using Van Gogh’s The Bedroom (1889), set img.src to AnyArt.bedroom.src, use its alt and show its credit. Await AnyArt.colorSampler(img) for a sample(x,y) function accepting fractions 0–1 and returning a hex color. Name the sampled region and color in text; also support keyboard sampling." },
} as const;

export type ActivityLibrary = keyof typeof activityLibraries;

export function isActivityLibrary(value: unknown): value is ActivityLibrary {
  return typeof value === "string" && Object.hasOwn(activityLibraries, value);
}
