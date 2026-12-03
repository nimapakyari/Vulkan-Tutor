const protectedFields = new Set(["v", "kind", "lang"]);
const reservedKeys = new Set(["__proto__", "prototype", "constructor"]);
const property = /^[a-zA-Z][\w-]{0,80}$/;

function address(container, key, adding = false) {
  if (!container || typeof container !== "object") return false;
  if (Array.isArray(container)) {
    return Number.isInteger(key) && key >= 0 && (adding ? key <= container.length : key < container.length);
  }
  return typeof key === "string" && property.test(key) && !reservedKeys.has(key) &&
    (adding || Object.hasOwn(container, key));
}

export function applyScenePatch(draft, changes) {
  if (!draft || Array.isArray(draft) || !Array.isArray(changes) || !changes.length || changes.length > 12) return;
  const scene = structuredClone(draft);
  for (const change of changes) {
    if (!change || (change.op !== "set" && change.op !== "remove") || !Array.isArray(change.path) ||
        change.path.length < 1 || change.path.length > 9 || protectedFields.has(change.path[0])) return;
    let parent = scene;
    for (const key of change.path.slice(0, -1)) {
      if (!address(parent, key)) return;
      parent = parent[key];
    }
    const key = change.path.at(-1);
    if (!address(parent, key, change.op === "set")) return;
    if (change.op === "set") {
      if (!Object.hasOwn(change, "value")) return;
      parent[key] = structuredClone(change.value);
    } else if (Array.isArray(parent)) parent.splice(key, 1);
    else delete parent[key];
  }
  return scene;
}
