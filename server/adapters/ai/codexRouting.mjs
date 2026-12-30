// Astra is a family of models. "Light" and "high" describe reasoning
// settings, not model IDs or a paid service tier.
const astra = /^gpt-\d+(?:\.\d+)?-astra$/;
const byVersion = new Intl.Collator("en", { numeric: true });

export function preferredCodexModel(models) {
  const versions = models.filter(item => astra.test(item.id)).sort((a, b) => byVersion.compare(b.id, a.id));
  return versions.find(item => item.efforts.includes("low") && item.efforts.includes("high")) ??
    versions[0] ?? models.find(item => item.isDefault) ?? models[0];
}

export function routeCodex(selection, connection, task) {
  const chosen = connection.models.find(item => item.id === selection.model);
  const model = chosen ?? connection.models.find(item => item.id === connection.defaultModel);
  if (!model) throw new Error("Choose an available Codex model in Settings.");
  const automatic = !connection.pinned && connection.defaultModel === model.id || astra.test(model.id);
  const preferred = automatic && task === "live" ? "low" :
    automatic && task === "course-plan" ? "high" : selection.effort;
  const effort = model.efforts.includes(preferred) ? preferred :
    model.efforts.includes("medium") ? "medium" : model.efforts[0];
  const speed = model.speeds.includes(selection.speed) ? selection.speed : model.speeds[0];
  return { ...selection, model: model.id, effort, speed };
}
