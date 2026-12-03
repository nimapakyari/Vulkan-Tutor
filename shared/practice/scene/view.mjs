export const colors = {
  blue: "#8ab7fa", teal: "#73dec8", amber: "#ffc780", violet: "#bca6f1",
  rose: "#ffa3ad", slate: "#aec7cc", mint: "#75e3ba", coral: "#fda38c",
};

export function sceneColor(value, fallback = colors.teal) {
  if (value == null) return fallback;
  if (Object.hasOwn(colors, value)) return colors[value];
  return /^#[a-f\d]{6}$/i.test(value) ? value : fallback;
}

export function positionOf(node, engine) {
  return vectorOf(node.position, engine);
}

export function sizeOf(node, engine) {
  return (node.size ?? [1, 1, 1]).map(value => {
    const result = Math.abs(engine.evaluate(value));
    return Number.isFinite(result) ? Math.min(1e4, Math.max(.001, result)) : 1;
  });
}

export function vectorOf(vector, engine) {
  return (vector ?? [0, 0, 0]).map(value => numberOf(value, engine, 0));
}

export function numberOf(value, engine, fallback) {
  if (value === undefined) return fallback;
  const result = engine.evaluate(value);
  return Number.isFinite(result) ? result : fallback;
}

export function opacityOf(node, engine) {
  return Math.max(0, Math.min(1, numberOf(node.opacity, engine, 1)));
}

export function visibleNode(node, engine) {
  return node.visible == null || Boolean(engine.evaluate(node.visible));
}

export function viewBounds(spec) {
  return spec.presentation.viewBox ?? [-6, -4, 12, 8];
}
