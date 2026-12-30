import { parseFragment } from "parse5";

// Older installations persisted the compiled writing card without its source
// recipe. Read the visible prompt, chart data and criteria from that same card.
export function writingEvidence(activity) {
  if (activity.recipe.review || activity.recipe.task1) return activity.recipe.review ?? activity.recipe.task1;
  const evidence = [];
  function visit(node, include = false) {
    if (["script", "style"].includes(node.tagName)) return;
    const attr = (name) => node.attrs?.find((a) => a.name === name)?.value;
    const collect =
      include ||
      attr("for") === "scene-draft" ||
      attr("id") === "writing-tip" ||
      attr("id") === "writing-checklist" ||
      node.tagName === "table" ||
      ["writing-reference", "writing-evidence"].includes(attr("class"));
    if (collect && node.nodeName === "#text" && node.value.trim()) evidence.push(node.value.trim());
    for (const child of node.childNodes ?? []) visit(child, collect);
  }
  visit(parseFragment(activity.html));
  return evidence.join(" ").slice(0, 3500);
}
