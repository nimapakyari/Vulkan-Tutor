import { activeInteractionModules, interactionModuleFor } from "../../../shared/practice/interactionModules.ts";

export function interactionModuleEnabled(module) {
  return activeInteractionModules(process.env.ANY_INTERACTION_MODULES).has(module);
}

export function isInteractionAvailable(kind) {
  const module = interactionModuleFor(kind);
  return !module || interactionModuleEnabled(module);
}

export function availableInteractionKinds(kinds) {
  return kinds.filter(isInteractionAvailable);
}

export function isScenePlanAvailable(plan) {
  return (plan?.kinds ?? (plan?.kind ? [plan.kind] : [])).every(isInteractionAvailable);
}
