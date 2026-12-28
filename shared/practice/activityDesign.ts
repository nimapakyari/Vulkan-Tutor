import { isActivityLibrary } from "./libraries.ts";

export const activityDesign = {
  version: 5,
  slots: [
    { field: "figure", region: "content", tag: "figure", marker: "data-any-figure" },
    { field: "controls", region: "actions", tag: "footer", marker: "data-any-controls" },
    { field: "result", region: "feedback", tag: "output", marker: "data-any-result" },
  ],
} as const;

export const activityDesignGuidance = [
  "Vulkan owns the activity header, spacing, type, fields, buttons, and feedback regions. Use the activity title once. Keep it to a short name. Let the object show the facts and use one direct instruction for the decision, without restating the title, lesson or answer. Give one example when a new skill needs modeling, then change the facts for independent practice. Keep hints to one useful cue and feedback to the reason or the next edit. Keep heading text, labels and instructions short and specific, and put the explanation in the lesson.",
  "Provide one main learner action with a visible result when the objective benefits from interaction. Keep only the controls needed to observe, practice or check that action. When an activity edits a visual object, keep the target visible and use the native recipe’s controls next to that object. Use native recipe options for fields, feedback and keyboard behavior. Omit optional actions that add no value.",
  "Keep answer choices, inputs and direct manipulation in the activity content. Use the shared footer for checking, playback, retry and scene reset when those actions are available. An observation can have just the controls needed to explore it. Give one primary action a clear verb and place reset consistently at the end of the action row.",
  "Use the diagram or scene palette to encode meaningful differences and preserve source colors. Supply no custom interface colors, card layout, markup, styles, or package names. Use only the capabilities listed for the chosen renderer.",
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
