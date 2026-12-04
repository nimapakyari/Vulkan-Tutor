import { learningInteractionSchema, practiceVerificationSchema } from "../../../shared/contracts/study.ts";
import { parseFragment } from "parse5";
import { parse } from "acorn";
import { isActivityLibrary } from "../../../shared/practice/libraries.ts";
import { activityDesign } from "../../../shared/practice/activityDesign.ts";
import { getLessonMedia } from "../../../shared/contracts/lessonMedia.ts";

const activityMarker = /^:::activity[ \t]+([^\n]+)\n/gm;

function checkRootSelector(script, expression) {
  if (!expression || typeof expression !== "object") return;
  const call = expression.type === "CallExpression" ? expression.callee : null;
  const source = call?.object;
  const selector = expression.arguments?.[0]?.value;
  if (call?.property?.name === "closest" && source?.object?.name === "document" &&
      source.property?.name === "currentScript" && typeof selector === "string" &&
      /^[.#]?[a-z][a-z0-9-]*$/i.test(selector)) {
    let parent = script;
    while (parent) {
      const attributes = parent.attrs ?? [];
      const matches = selector.startsWith(".")
        ? attributes.find((attribute) => attribute.name === "class")?.value.split(/\s+/).includes(selector.slice(1))
        : selector.startsWith("#")
          ? attributes.some((attribute) => attribute.name === "id" && attribute.value === selector.slice(1))
          : parent.tagName === selector.toLowerCase();
      if (matches) break;
      parent = parent.parentNode;
    }
    if (!parent) throw new Error("The script searches for an ancestor that does not exist: " + selector);
  }
  for (const value of Object.values(expression)) {
    if (Array.isArray(value)) value.forEach((item) => checkRootSelector(script, item));
    else if (value && typeof value === "object" && "type" in value) checkRootSelector(script, value);
  }
}

function checkScripts(node) {
  if (node.tagName === "script") {
    const type = node.attrs?.find((attribute) => attribute.name === "type")?.value ?? "";
    if (node.attrs?.some((attribute) => attribute.name === "src")) throw new Error("Only inline scripts are supported.");
    if (!type || /^(?:module|(?:text|application)\/(?:java|ecma)script)$/i.test(type)) {
      const script = node.childNodes?.map((child) => child.value ?? "").join("") ?? "";
      const syntax = parse(script, { ecmaVersion: "latest", sourceType: type === "module" ? "module" : "script" });
      checkRootSelector(node, syntax);
    }
  }
  for (const child of node.childNodes ?? []) checkScripts(child);
}

function parseActivity(metadata, html) {
  const { title, skill, libraries, verification, interaction } = JSON.parse(metadata);
  const verified = verification === undefined ? null : practiceVerificationSchema.safeParse(verification);
  const interactive = interaction === undefined ? null : learningInteractionSchema.safeParse(interaction);
  if ((verified && !verified.success) || (interactive && !interactive.success)) return null;
  if (libraries !== undefined && (!Array.isArray(libraries) || libraries.length > 4 || !libraries.every(isActivityLibrary))) return null;
  if (typeof title !== "string" || !title.trim() || title.length > 90 ||
      typeof skill !== "string" || !skill.trim() || skill.length > 130 ||
      !html.startsWith("<") || html.length > 180_000) return null;
  checkScripts(parseFragment(html));
  return { title: title.trim(), skill: skill.trim(), html,
    libraries: libraries?.length ? [...new Set(libraries)] : undefined, verification: verified?.data, interaction: interactive?.data };
}

export function checkTeachingScene(activity) {
  const roots = [];
  function collectRoots(node) {
    if (node.attrs?.some(({ name }) => name === "data-any-scene")) roots.push(node);
    for (const child of node.childNodes ?? []) collectRoots(child);
  }
  collectRoots(parseFragment(activity.html));
  if (roots.length !== 1 || roots[0].tagName !== "main") throw new Error("Use one main element marked data-any-scene.");
  const root = roots[0];
  const slots = activityDesign.slots.map(({ marker }) => root.childNodes
    .filter((node) => node.attrs?.some((attribute) => attribute.name === marker)));
  const [figures, controls, results] = slots;
  const ownShell = root.attrs.some(({ name, value }) => name === "data-activity-design" && value === String(activityDesign.version));
  const invalidSlot = ({ tag, region }, index) => {
    const [node] = slots[index];
    return slots[index].length !== 1 || ((ownShell || region !== "actions") && node.tagName !== tag) ||
      (ownShell && !node.attrs?.some(({ name, value }) => name === "data-activity-region" && value === region));
  };
  if (activityDesign.slots.some(invalidSlot)) {
    throw new Error("Use one figure, controls group and output directly inside the teaching scene.");
  }
  const visualNodes = new Set();
  const measuredIds = new Set();
  const normalize = (text) => text.trim().replace(/\s+/g, " ").toLowerCase();
  const sceneTitle = normalize(activity.title ?? "");
  const typedControls = activity.recipe?.kind === "composed-scene";
  const sequenceChoices = activity.recipe?.kind === "sequence-lab";
  const mediaKind = activity.recipe?.kind === "media" ? getLessonMedia(activity.mediaAsset)?.kind : undefined;
  const visibleText = (node) => node.nodeName === "#text" ? node.value :
    (node.childNodes ?? []).map(visibleText).join("");
  function inspect(node, insideFigure = false, insideResult = false, insideControls = false) {
    // The recipe bounds each label and the renderer groups them into responsive controls.
    if (typedControls && node === controls[0]) return "";
    const figure = insideFigure || node === figures[0];
    const result = insideResult || node === results[0];
    const control = insideControls || node === controls[0];
    if (figure && (["svg", "canvas", "img", "video"].includes(node.tagName) || (mediaKind && node.tagName === mediaKind) ||
        node.attrs?.some(({ name }) => name === "data-any-object"))) visualNodes.add(node);
    const id = node.attrs?.find(({ name }) => name === "id")?.value;
    if ((figure || result) && id) measuredIds.add(id);
    if (["style", "script", "code", "pre", "textarea"].includes(node.tagName) ||
        node.attrs?.some(({ name }) => name === "hidden")) return "";
    // Ordering options are bounded by the sequence schema. Count prose in the same container.
    if (sequenceChoices && control && node.tagName === "button" &&
        node.attrs?.some(({ name, value }) => name === "aria-pressed" && ["true", "false"].includes(value))) return "";
    if (!activity.recipe?.kind && sceneTitle && /^h[1-6]$/.test(node.tagName) && normalize(visibleText(node)) === sceneTitle) {
      throw new Error("The lesson already displays the activity title. Keep one short instruction near the action.");
    }
    if (node.tagName === "select" && !node.attrs?.some(({ name }) => name === "multiple" || name === "size")) {
      const options = (node.childNodes ?? []).flatMap(child => child.tagName === "optgroup" ? child.childNodes : [child])
        .filter(child => child.tagName === "option");
      const shown = options.find(option => option.attrs?.some(({ name }) => name === "selected")) ?? options[0];
      return shown ? inspect(shown, figure, result, control) : "";
    }
    if (node.nodeName === "#text") return figure ? "" : node.value;
    return (node.childNodes ?? []).map((child) => inspect(child, figure, result, control)).join(" ");
  }
  const words = inspect(root).match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}\u200c-]*/gu) ?? [];
  if (!visualNodes.size) throw new Error("The figure must teach through a visible object, diagram or image.");
  if (words.length > 36) throw new Error("Keep visible copy outside the figure and code within 36 words.");
  if (activity.recipe?.kind === "media") {
    if (!mediaKind || visualNodes.size !== 1 || [...visualNodes][0].tagName !== mediaKind) {
      throw new Error("Use one player for the approved lesson media asset.");
    }
    return;
  }
  if (!activity.interaction?.steps.length) throw new Error('Include "interaction":{"steps":[...]} on the :::activity line with a reachable action and expected result.');
  if (!activity.interaction.steps.some((step) => step.verify.some(({ target }) => measuredIds.has(target)))) {
    throw new Error("Verify a visual or result inside the scene after the learner acts.");
  }
}

export function readPractice(text) {
  const activities = [];
  let failed = 0;
  for (const match of text.matchAll(activityMarker)) {
    const tail = text.slice(match.index + match[0].length);
    const end = tail.search(/(?:^|\n):::end(?:[ \t]*\n|[ \t]*$)/);
    const html = end < 0 ? "" : tail.slice(0, end).trim();
    try {
      const activity = html && !/\n:::activity\b/.test(html) && parseActivity(match[1], html);
      if (activity) activities.push(activity);
      else failed++;
    } catch {
      failed++;
    }
    if (activities.length === 10) break;
  }
  return { activities, failed };
}
