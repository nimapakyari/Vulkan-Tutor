import { traceBinarySearch } from "../interactions/computing/algorithms.mjs";

export const searchExhibitIntent = { mode: "2d", experience: "demonstrate" };

function lessonExample(body) {
  const array = /\[(\d{1,4}(?:\s*,\s*\d{1,4}){3,9})\]/g;
  for (const match of body.matchAll(array)) {
    const values = match[1].split(",").map(Number);
    if (!values.every((value, i) => i === 0 || value > values[i - 1])) continue;
    const context = body.slice(Math.max(0, match.index - 110), match.index + match[0].length + 100);
    const target = /\b(?:find|target(?:\s+(?:of|is|value))?|look(?:ing)?\s+for)\s*[:=]?\s*(?:\*{1,2}|`)?(\d{1,4})\b/i.exec(context);
    if (target) return { values, target: Number(target[1]) };
  }
  return { values: [12, 19, 27, 38, 46, 59, 73, 81], target: 81 };
}

export function searchExhibitFor(lesson) {
  if ((lesson.scenePlan?.count ?? 1) !== 1 || lesson.scenePlan?.scene?.experience === "exercise" || lesson.scenePlan?.scene?.mode === "3d") return;
  const topic = [lesson.title, lesson.objective].filter(Boolean).join(" ");
  if (!/\bbinary search\b/i.test(topic) && !(/\bhalv\w*\b/i.test(topic) && /\bsearch\w*\b/i.test(topic))) return;
  const { values, target } = lessonExample(lesson.body ?? "");
  const binary = traceBinarySearch(values, target);
  const hit = values.indexOf(target);
  const linearChecks = hit < 0 ? values.length : hit + 1;
  const left = -5.2;
  const spacing = 10.4 / values.length;
  const centers = values.map((_, i) => left + spacing * (i + .5));
  const text = (id, value, x, y, fontSize, visible) => ({ id, kind: "text", text: String(value), position: [x, y, 0], fontSize, visible });
  const row = (id, label, y, active, found, keep) => [
    text(`${id}-label`, label, 0, y + .83, .47),
    ...values.flatMap((value, i) => {
      const position = [centers[i], y, 0];
      const box = { kind: "box", position, size: [spacing - .11, .83, 1] };
      return [
        { ...box, id: `${id}-cell-${i}`, color: "#7896ba", opacity: `(${keep(i)}) ? .27 : .045` },
        { ...box, id: `${id}-active-${i}`, color: "#579dd6", opacity: .46, visible: `${active}===${i} && !${found}` },
        { ...box, id: `${id}-found-${i}`, color: "#37a892", opacity: .54, visible: `${active}===${i} && ${found}` },
        { ...text(`${id}-value-${i}`, value, centers[i], y, value >= 1000 ? .32 : .41),
          opacity: `(${keep(i)}) || ${active}===${i} ? 1 : .45` },
        { ...text(`${id}-index-${i}`, i, centers[i], y - .68, .28), color: "#6990b0" },
      ];
    }),
  ];
  const compare = ({ value, test, middle }) => test === "missing" ? "The binary search window is empty." : test === "match" ?
    `Binary search finds ${target} at index ${middle}.` : `Binary search checks ${value}. Keep the ${test} half.`;
  const parameters = [
    ["lower", "First candidate", 0, 0, values.length], ["upper", "Last candidate", values.length - 1, -1, values.length - 1],
    ["middle", "Binary search comparison", -1, -1, values.length - 1], ["scan", "Linear search comparison", -1, -1, values.length - 1],
    ["binaryHit", "Binary search found target", 0, 0, 1], ["scanHit", "Linear search found target", 0, 0, 1],
  ].map(([id, label, initial, min, max]) => ({ id, label, initial, min, max, step: 1 }));
  let low = 0;
  let high = values.length - 1;
  const timeline = Array.from({ length: Math.max(binary.length, linearChecks) }, (_, index) => {
    const step = binary[index];
    const scan = Math.min(index, linearChecks - 1);
    const finalBinary = binary[Math.min(index, binary.length - 1)];
    if (step?.test === "right") low = step.middle + 1;
    if (step?.test === "left") high = step.middle - 1;
    const actions = [low, high, finalBinary.middle ?? -1, scan, Number(finalBinary.test === "match"), Number(scan === hit)]
      .map((value, i) => ({ type: "set", parameter: parameters[i].id, value }));
    const binaryChecks = Math.min(index + 1, binary.filter(item => item.test !== "missing").length);
    const description = [step && compare(step), index < linearChecks && (scan === hit ? `Linear search finds ${target} at index ${scan}.` :
      `Linear search checks ${values[scan]}.`), index + 1 >= Math.max(binary.length, linearChecks) &&
      `Comparisons on this list: ${binaryChecks} for binary search, ${linearChecks} for linear search.`].filter(Boolean).join(" ");
    return { title: `Binary ${binaryChecks} · Linear ${scan + 1} comparisons`, description, actions, durationMs: 1550 };
  });
  return {
    v: 1, title: "Binary search and linear search",
    description: "Both methods use the same list. Binary search can discard a half because the values are sorted.",
    presentation: { mode: "2d", theme: "technical", viewBox: [-5.55, -2.95, 11.1, 5.85] },
    nodes: [text("target", `Find ${target}`, 0, 2.45, .53),
      ...row("binary", "Binary search", .8, "middle", "binaryHit", i => `${i}>=lower && ${i}<=upper`),
      ...row("linear", "Linear search", -1.55, "scan", "scanHit", i => `${i}>scan`)],
    parameters, timeline,
  };
}
