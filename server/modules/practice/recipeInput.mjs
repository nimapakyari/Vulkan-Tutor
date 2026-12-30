import { readModelJsonObject } from "../../../shared/model/readJsonObject.mjs";
import { maxLessonScenes } from "../../../shared/practice/slots.ts";
import { teachingLanguageSchema } from "../../../shared/course/teachingLanguage.ts";
import { isWritingDiagram } from "../../../shared/contracts/scene.ts";
import { isInteractionAvailable } from "./interactionAvailability.mjs";
import { maxRecipeLength, recipeRegistry } from "./recipeRegistry.mjs";
import { applyScenePatch } from "./sceneRepair.mjs";
import { compileReplyTiles } from "./interactions/language/replyTiles.mjs";
import { readSceneJson } from "./sceneJson.mjs";

// Reuse labelled evidence already shown in the lesson. Never take text from
// the answer key, another task or the following lesson as the report source.
function writingDiagram(body) {
  const blocks = [];
  let rows = [], fence;
  const flush = () => {
    const text = rows.join("\n");
    if (isWritingDiagram(text)) blocks.push(text);
    rows = [];
  };
  for (const line of body.split("\n")) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (marker && marker[1].startsWith(fence.marker) && !marker[2].trim()) {
        flush();
        fence = undefined;
      } else if (fence.plain) rows.push(line);
    } else if (marker) {
      flush();
      fence = { marker: marker[1], plain: /^(?:text|plain|plaintext|ascii)?$/i.test(marker[2].trim()) };
    } else if (/^\s*\|.*\|\s*$/.test(line)) rows.push(line);
    else flush();
  }
  if (!fence) flush();
  const visual = blocks.join("\n\n");
  return isWritingDiagram(visual) ? visual : undefined;
}

function parseRecipe(text, original, lessonBody) {
  const json = readModelJsonObject(text, maxRecipeLength);
  if (!json) return { issue: "Missing or incomplete scene JSON." };
  try {
    const data = readSceneJson(json);
    const value = data && Object.hasOwn(data, "patch") ? applyScenePatch(original, data.patch) : data;
    if (!value) return { issue: "The patch did not address an existing scene." };
    const tool = recipeRegistry.get(value.kind);
    if (!tool || !isInteractionAvailable(value.kind)) return { issue: "Use one of the currently available activity tools." };
    const { maxLength: limit, schema } = tool;
    const length = value === data ? json.length : JSON.stringify(value).length;
    if (length > limit) return { issue: `Keep scene JSON within ${limit} characters.` };
    if (value.kind === "table-lab") {
      const { filter, columns, group } = value;
      if (filter === null) delete value.filter;
      // Accept an explicit equality only when it targets the non-grouping column.
      if (filter && typeof filter === "object" && !Array.isArray(filter)) {
        const index = 1 - group;
        const keys = Object.keys(filter);
        const column = filter.column ?? filter.field;
        const match = filter.value ?? filter.equals;
        if (keys.length === 2 && (column === index || column === columns?.[index]) &&
          column != null && typeof match === "string") value.filter = match;
      }
    }
    if (value?.kind === "illustration") {
      value.task ||= value.title;
      const edit = value.shapeEdit;
      const profile = value.layers?.[edit?.layer]?.profile;
      if (edit && Array.isArray(profile) && Number.isInteger(edit.station) && !profile[edit.station]) {
        const station = profile.findIndex((point) => Array.isArray(point) && point[0] === edit.station);
        if (station >= 0) edit.station = station;
      }
      if (value.shapeEdit && value.adjust?.layer === value.shapeEdit.layer && value.adjust.property === "width") delete value.adjust;
      if (Array.isArray(value.frames)) for (const frame of value.frames) {
        if (!Array.isArray(frame?.poses)) continue;
        for (const pose of frame.poses) {
          if (!Array.isArray(pose)) continue;
          for (const axis of [4, 5]) {
            if (Number.isFinite(pose[axis]) && pose[axis] >= 10 && pose[axis] <= 400) pose[axis] /= 100;
          }
        }
      }
      if (Array.isArray(value.layers)) for (const layer of value.layers) {
        if (layer?.shape === "icon" && typeof layer.icon === "string") layer.shape = "icon:" + layer.icon;
        if (layer?.shape === "path" && typeof layer.d === "string") layer.shape = layer.d;
      }
    }
    if (lessonBody && value.kind === "writing" && value.format === "task1" &&
        !value.graph && !value.illustration && !value.diagramText) {
      const diagram = writingDiagram(lessonBody);
      if (diagram) value.diagramText = diagram;
    }
    let result = schema.safeParse(value);
    if (!result.success && value.kind === "compose") {
      const compiled = compileReplyTiles(value);
      if (compiled) result = schema.safeParse(compiled);
    }
    if (result.success) {
      if (value !== data) {
        const previous = schema.safeParse(original);
        if (previous.success && JSON.stringify(result.data) === JSON.stringify(previous.data)) {
          return { issue: "Change a field supported by this scene." };
        }
      }
      return { recipe: result.data };
    }
    return { issue: result.error.issues.slice(0, 3).map((i) => i.path.join(".") + ": " + i.message).join(". ").slice(0, 300),
      draft: value.v === 1 && teachingLanguageSchema.safeParse(value.lang).success ? value : undefined };
  } catch { return { issue: "Return valid JSON for the scene." }; }
}

export function inspectSceneRecipeLine(line, original, lessonBody) {
  const marker = /^[ \t]*:::scene\b[ \t]*/m.exec(line);
  return marker ? parseRecipe(line.slice(marker.index + marker[0].length), original, lessonBody) : {};
}

export function readSceneRecipeLine(line, original) {
  return (inspectSceneRecipeLine(line, original).recipe ?? parseRecipe(line, original).recipe);
}

export function inspectNumberedSceneRecipes(text, originals, lessonBody) {
  const recipes = new Map(), issues = new Map(), drafts = new Map(), seen = new Set();
  const matches = [...text.matchAll(/^[ \t]*:::scene[ \t]+([1-9]\d*)(?=\s|$)[ \t]*/gm)];
  for (const [index, marker] of matches.entries()) {
    const [prefix, rawNumber] = marker;
    const number = Number(rawNumber);
    if (number > maxLessonScenes) continue;
    if (seen.has(number)) {
      recipes.delete(number);
      drafts.delete(number);
      issues.set(number, "Return one JSON scene for this slot.");
      continue;
    }
    seen.add(number);
    const { recipe, issue, draft } = parseRecipe(text.slice(marker.index + prefix.length, matches[index + 1]?.index), originals?.get(number), lessonBody);
    if (recipe) recipes.set(number, recipe);
    else if (issue) {
      issues.set(number, issue);
      if (draft) drafts.set(number, draft);
    }
  }
  return { recipes, issues, drafts };
}

export function readNumberedSceneRecipes(text, originals) {
  return inspectNumberedSceneRecipes(text, originals).recipes;
}
