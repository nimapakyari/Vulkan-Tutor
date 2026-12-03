import type { Point3 } from "./state.ts";

const namespace = "http://www.w3.org/2000/svg";
type Projected = readonly [number, number];

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>) {
  const element = document.createElementNS(namespace, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

export function drawRuler(layer: SVGGElement, points: readonly Readonly<Point3>[] | undefined,
  project: (point: Readonly<Point3>) => Projected | null, radius: number) {
  const marks = points?.map(project) ?? [];
  const [a, b] = marks;
  layer.replaceChildren();
  if (a && b) {
    const [x1, y1] = a, [x2, y2] = b;
    const segment = { x1, y1, x2, y2, "vector-effect": "non-scaling-stroke" };
    layer.append(
      svg("line", { ...segment, stroke: "var(--scene-plot-halo)", "stroke-width": 4 }),
      svg("line", { ...segment, stroke: "var(--scene-plot-selected)", "stroke-width": 2, "data-scene-ruler-line": "" }),
    );
  }
  for (const point of marks) {
    if (!point) continue;
    layer.append(svg("circle", { cx: point[0], cy: point[1], r: radius, fill: "var(--scene-plot-selected)",
      stroke: "var(--scene-plot-halo)", "stroke-width": 2, "vector-effect": "non-scaling-stroke", "data-scene-ruler-point": "" }));
  }
}
