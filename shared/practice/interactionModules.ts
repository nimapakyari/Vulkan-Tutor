export const interactionModules = {
  language: [
    "clause-scope", "compose", "dialogue", "focus", "gap-lab", "language-lab", "listening-set", "match-lab",
    "reading-evidence", "reading-headings", "register-shift", "tense-timeline", "voice-shift", "word", "writing",
  ],
  music: ["fretboard", "guitar-score"],
  computing: ["algorithm-sort", "binary-search", "buffer-trace", "classifier", "code-trace", "event-lab"],
} as const;

export type InteractionModule = keyof typeof interactionModules;

const modules = Object.keys(interactionModules) as InteractionModule[];
const moduleByKind = new Map<string, InteractionModule>(modules.flatMap(module =>
  interactionModules[module].map(kind => [kind, module])));

export function interactionModuleFor(kind: string) {
  return moduleByKind.get(kind);
}

export function activeInteractionModules(value: string | undefined) {
  const requested = new Set(value?.split(",").map(module => module.trim().toLowerCase()));
  return new Set(value === undefined || requested.has("all") ? modules : modules.filter(module => requested.has(module)));
}
