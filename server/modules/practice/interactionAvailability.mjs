import { activeInteractionModules } from "../../../shared/practice/interactionModules.ts";
import { recipeRegistry } from "./recipeRegistry.mjs";

export function interactionModuleEnabled(module) {
  return activeInteractionModules(process.env.ANY_INTERACTION_MODULES).has(module);
}

export function isInteractionAvailable(kind) {
  const tool = recipeRegistry.get(kind);
  return Boolean(tool && (!tool.module || interactionModuleEnabled(tool.module)));
}

export function availableInteractionKinds(kinds) {
  return kinds.filter(isInteractionAvailable);
}

export function isScenePlanAvailable(plan) {
  return (!plan?.kind || plan.kind === "custom" || isInteractionAvailable(plan.kind)) &&
    (plan?.kinds ?? []).every(isInteractionAvailable);
}
