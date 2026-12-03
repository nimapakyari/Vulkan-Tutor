import { sceneKindSchema } from "../contracts/course.ts";
import { flashcardLimits } from "../contracts/scene.ts";

export function normalizePlannedInteraction(plan, index) {
  if (!plan || typeof plan !== "object" || Array.isArray(plan)) return;
  if (!plan.kinds && (plan.count ?? 1) === 1) {
    if (typeof plan.kind === "string" && plan.kind !== "custom" && !sceneKindSchema.safeParse(plan.kind).success) delete plan.kind;
    if (typeof plan.scene?.subject === "string") plan.scene.subject = plan.scene.subject.trim().slice(0, 240);
    if (plan.scene?.reuse && (!Number.isInteger(plan.scene.reuse.lesson) || plan.scene.reuse.lesson > index)) delete plan.scene.reuse;
    if (plan.kind === "illustration" && !["adjust", "compare", "inspect", "assemble", "run"].includes(plan.form)) {
      plan.form = plan.behavior === "spots" || plan.behavior === "frames" ? "inspect" : "adjust";
    }
  }
  if (plan.kind === "language-lab" && (plan.count === undefined || plan.count === 1)) delete plan.groups;
  if (plan.kind === "flashcards") {
    if (Array.isArray(plan.items) && !plan.deckTerms) plan.deckTerms = plan.items;
    if (plan.deckTerms) plan.deckSize ??= plan.deckTerms.length;
    else if (Number.isInteger(plan.count) && plan.count >= flashcardLimits.min && plan.count <= flashcardLimits.max) plan.deckSize ??= plan.count;
    delete plan.items;
    delete plan.count;
  }
  if (Array.isArray(plan.kinds) && plan.kinds.length > 1 && new Set(plan.kinds).size > 1) {
    if (!plan.kind || plan.kind === "mixed" || plan.kind === plan.kinds[0]) delete plan.kind;
    plan.count ??= plan.kinds.length;
  }
}

export function hasAuthoredScene(plan) {
  return Boolean(plan?.scene || plan?.sceneSlots?.length);
}

export function planSceneReuse(scene, index, environments) {
  if (scene?.reuse && scene.reuse.lesson > index) delete scene.reuse;
  if (scene?.subject && scene.medium) {
    const key = JSON.stringify([scene.mode, scene.medium, scene.subject.toLowerCase()]);
    const source = environments.get(key);
    if (scene.reuse === undefined && source && source <= index) scene.reuse = { lesson: source, strategy: "adapt" };
    environments.set(key, index + 1);
  }
}
