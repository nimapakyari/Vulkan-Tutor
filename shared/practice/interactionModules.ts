export const interactionModules = ["language", "music", "computing"] as const;

export type InteractionModule = typeof interactionModules[number];

export function activeInteractionModules(value: string | undefined) {
  const requested = new Set(value?.split(",").map(module => module.trim().toLowerCase()));
  return new Set(value === undefined || requested.has("all") ? interactionModules : interactionModules.filter(module => requested.has(module)));
}
