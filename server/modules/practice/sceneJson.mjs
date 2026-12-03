import { parseExpressionAt } from "acorn";

const formulaSlots = /^(?:derived\.\d+\.1|controls\.\d+\.set\.\d+\.1|readings\.\d+\.value|goal\.when|marks\.\d+\.(?:(?:at|size|rotate|curve\.at)\.\d+|points\.\d+\.\d+|scale\.(?:radius|(?:start|end)\.\d+)|show|radius|endRadius|depth|opacity)|rig\.(?:at|joints\.[^.]+|frames\.\d+\.pose\.[^.]+)\.\d+)$/;

export function readSceneJson(source) {
  try { return JSON.parse(source); }
  catch (strictError) {
    if (!/"kind"\s*:\s*"composed-scene"/.test(source)) throw strictError;
    try { return recoverFormulaStrings(source); }
    catch { throw strictError; }
  }
}

function recoverFormulaStrings(source) {
  const tree = parseExpressionAt(source, 0, { ecmaVersion: 2022 });
  if (tree.type !== "ObjectExpression" || tree.end !== source.length) throw new Error("Expected one scene object.");
  const edits = [];
  function collect(node, path, depth) {
    if (!node || depth > 12) return;
    if (node.type === "ObjectExpression") {
      for (const property of node.properties) {
        if (property.type === "Property" && !property.computed && typeof property.key.value === "string") {
          collect(property.value, [...path, property.key.value], depth + 1);
        }
      }
    } else if (node.type === "ArrayExpression") {
      node.elements.forEach((element, index) => collect(element, [...path, index], depth + 1));
    } else if (formulaSlots.test(path.join(".")) && ["BinaryExpression", "LogicalExpression", "UnaryExpression",
      "ConditionalExpression", "CallExpression", "Identifier", "Literal"].includes(node.type)) {
      const raw = source.slice(node.start, node.end);
      if (raw.length > 120 || node.type === "Literal" && typeof node.value !== "number") return;
      try { JSON.parse(raw); }
      catch { edits.push([node.start, node.end, JSON.stringify(Number.isFinite(Number(raw)) ? Number(raw) : raw)]); }
    }
  }
  collect(tree, [], 0);
  let repaired = source;
  for (const [start, end, value] of edits.reverse()) repaired = repaired.slice(0, start) + value + repaired.slice(end);
  // The rest of the payload must still be JSON. The scene compiler checks every formula before rendering.
  const scene = JSON.parse(repaired);
  if (scene.kind !== "composed-scene") throw new Error("Expected a composed scene.");
  return scene;
}
