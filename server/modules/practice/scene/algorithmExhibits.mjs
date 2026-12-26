import { searchExhibitFor, searchExhibitIntent } from "./searchExhibit.mjs";

const graphIntent = { mode: "2d", experience: "manipulate" };

function growthExhibit({ nested }) {
  const maximum = nested ? 12 : 16;
  const top = nested ? 150 : 36;
  const first = nested ? "2*x" : "2+2*x";
  const firstLabel = nested ? "Separate passes · 2n" : "Total · 2 + 2n";
  const secondLabel = nested ? "Nested loops · n²" : "Repeated work · 2n";
  const firstColor = "#3875b8";
  const secondColor = "#168171";
  const x = value => `-4.1+8.8*(${value})/${maximum}`;
  const y = value => `-2.05+4.05*(${value})/${top}`;
  const firstAt = nested ? "2*n" : "2+2*n";
  const secondAt = nested ? "n*n" : "2*n";
  const text = (id, value, position, color, visible) => ({ id, kind: "text", text: value, position, color, visible, fontSize: .39 });
  const marker = (id, color, formula) => ({ id, kind: "sphere", position: [x("n"), y(formula), 0], size: [.22, .22, 1], color });
  return {
    v: 1, title: nested ? "Separate passes and nested loops" : "Fixed setup and linear growth",
    description: nested ? "Change the input size. Each pass visits n items. In the nested case, the inner loop also has n items." :
      "Change the input size. This example starts with two setup actions and adds two actions per item.",
    presentation: { mode: "2d", theme: "technical", viewBox: [-5.7, -3.4, 11.05, 7.7] },
    nodes: [
      { id: "primary-curve", kind: "graph", expression: first, xDomain: [0, maximum], yDomain: [0, top], xLabel: "Items (n)", yLabel: "Actions",
        position: [.3, -.025, 0], size: [8.8, 4.05, 1], color: firstColor },
      { id: "other-curve", kind: "path", lineWidth: 2.7, color: secondColor, points: Array.from({ length: 49 }, (_, i) => {
        const n = maximum * i / 48;
        return [x(n), y(nested ? n * n : 2 * n), 0];
      }) },
      { id: "input-guide", kind: "path", points: [[x("n"), -2.05, 0], [x("n"), y(`max(${firstAt},${secondAt})`), 0]], color: "#8797ad", opacity: .58 },
      marker("primary-marker", firstColor, firstAt), marker("other-marker", secondColor, secondAt),
      text("primary-label", firstLabel, [-2.7, 3.64, 0], firstColor), text("other-label", secondLabel, [2.78, 3.64, 0], secondColor),
      ...Array.from({ length: maximum + 1 }, (_, n) => [
        text(`primary-value-${n}`, `${nested ? 2 * n : 2 + 2 * n} actions`, [-2.7, 3.08, 0], firstColor, `n===${n}`),
        text(`other-value-${n}`, `${nested ? n * n : 2 * n} actions`, [2.78, 3.08, 0], secondColor, `n===${n}`),
      ]).flat(),
    ],
    parameters: [{ id: "n", label: "Input size", min: 0, max: maximum, initial: nested ? 3 : 4, step: 1 }],
    controls: [{ kind: "range", parameter: "n" }],
  };
}

export function algorithmExhibitFor(lesson) {
  if (lesson.scenePlan?.kind || lesson.scenePlan?.kinds?.length || lesson.scenePlan?.recipe || lesson.scenePlan?.chart) return;
  const search = searchExhibitFor(lesson);
  if (search) return { spec: search, intent: searchExhibitIntent };
  if ((lesson.scenePlan?.count ?? 1) !== 1 || lesson.scenePlan?.scene?.experience === "exercise" || lesson.scenePlan?.scene?.mode === "3d") return;
  const topic = [lesson.title, lesson.objective].filter(Boolean).join(" ");
  const nested = /\bnested loops?\b/i.test(topic) && /\b(?:separate|consecutive|add|multiply)\b/i.test(topic);
  const fixed = /\b(?:fixed setup|fixed cost)\b/i.test(topic) && /\b(?:input|per item|linear growth)\b/i.test(topic);
  if (nested || fixed) return { spec: growthExhibit({ nested }), intent: graphIntent };
}
