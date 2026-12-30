import { isActivityLibrary } from "./libraries.ts";

export const activityDesign = {
  version: 6,
  slots: [
    { field: "figure", region: "content", tag: "figure", marker: "data-any-figure" },
    { field: "controls", region: "actions", tag: "footer", marker: "data-any-controls" },
    { field: "result", region: "feedback", tag: "output", marker: "data-any-result" },
  ],
} as const;

export const activityDesignGuidance = [
  "Vulkan owns layout, headers, controls, actions and feedback. Use the activity title once. Give one concise instruction. Show the relevant data on the object. Keep explanations in the lesson.",
  "Offer one meaningful action with a visible consequence. Model a different case first if needed. Let the learner change the object directly. Keep only essential controls. Give one cue, then explain the result or next edit.",
  "Use native controls and the diagram palette for meaningful differences. Preserve source colors. Supply no custom interface styling, markup or packages.",
].join(" ");

type ActivityStage = Record<typeof activityDesign.slots[number]["field"], unknown> & { libraries?: unknown };

// Renderer fragments supply content. The compiler supplies the one shared shell.
const shellMarkup = /<\/?(?:html|head|body|main|style|script)\b|<[a-z][^<>]*\s(?:data-any-(?:scene|figure|controls|result)|data-activity-(?:design|region))(?=[\s=>/])/i;

export function assertActivityDesignSlots(stage: ActivityStage, kind: string) {
  for (const { field, region } of activityDesign.slots) {
    const markup = stage[field];
    if (typeof markup !== "string" || (field === "figure" && !markup.trim())) {
      throw new Error(`The ${kind} renderer must supply a ${region} slot as markup.`);
    }
    if (shellMarkup.test(markup)) {
      throw new Error(`The ${kind} renderer must keep the ${region} markup inside Vulkan's activity shell.`);
    }
  }
  if (stage.libraries !== undefined &&
      (!Array.isArray(stage.libraries) || !stage.libraries.every(isActivityLibrary))) {
    throw new Error(`The ${kind} renderer must use registered activity libraries.`);
  }
}
