import type { SceneRecipe } from "../contracts/scene.ts";

export const maxLessonScenes = 20;

export function alignWordScenes(items: readonly string[], recipes: readonly (SceneRecipe | null)[]) {
  const normalize = (term: string) => term.normalize("NFKC").toLowerCase();
  const terms = items.map(normalize);
  if (new Set(terms).size !== terms.length) return recipes;
  const byTerm = new Map<string, SceneRecipe | null>();
  for (const recipe of recipes) {
    if (recipe?.kind !== "word") continue;
    const term = normalize(recipe.term);
    byTerm.set(term, byTerm.has(term) ? null : recipe);
  }
  return terms.map((term, index) => {
    const current = recipes[index];
    if (current?.kind === "word" && normalize(current.term) === term) return current;
    return byTerm.get(term) ?? null;
  });
}

export function markdownLines(markdown: string) {
  let fence = "";
  return markdown.split("\n").map((text) => {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(text);
    const opensFence = Boolean(marker && !fence);
    const inCode = Boolean(fence || marker);
    if (marker && !fence) fence = marker[1];
    else if (marker && fence[0] === marker[1][0] && marker[1].length >= fence.length && !marker[2].trim()) fence = "";
    return { text, inCode, opensFence };
  });
}

const anchor = /^ {0,3}<!--\s*any:practice(?:\s+([1-9]\d*))?(?:\s+(compact))?\s*-->\s*$/;
export type LessonPracticePart = { body: string } | { practiceIndex: number | null; compact?: true };

export function lessonPracticeParts(markdown: string) {
  const parts: LessonPracticePart[] = [];
  let lines: string[] = [];
  for (const { text, inCode } of markdownLines(markdown)) {
    const practice = !inCode && text.match(anchor);
    if (!practice) {
      lines.push(text);
      continue;
    }
    if (lines.some((part) => part.trim())) parts.push({ body: lines.join("\n") });
    parts.push({ practiceIndex: practice[1] ? Number(practice[1]) - 1 : null, ...(practice[2] ? { compact: true } : {}) });
    lines = [];
  }
  if (lines.some((part) => part.trim())) parts.push({ body: lines.join("\n") });
  return parts;
}

export function singleSceneAnchor(markdown: string) {
  const marker = "<!-- any:practice -->";
  const parts = lessonPracticeParts(markdown);
  const slots = parts.filter((part) => "practiceIndex" in part);
  if (slots.length === 1 && slots[0].practiceIndex === null) return markdown;
  if (slots.length === 1 && slots[0].practiceIndex === 0) return markdownLines(markdown).map(({ text, inCode }) =>
    !inCode && anchor.test(text) ? slots[0].compact ? "<!-- any:practice compact -->" : marker : text).join("\n");
  const body = parts.flatMap((part) => "body" in part ? [part.body.trim()] : []).join("\n\n");
  const start = /^(?:#{1,6} [^\n]*\r?\n\s*)*/.exec(body)?.[0].length ?? 0;
  const prose = body.slice(start);
  const gap = /^[^#`~]/.test(prose) ? /\r?\n[ \t]*\r?\n/.exec(prose) : null;
  if (!gap) return body + "\n\n" + marker;
  const end = start + gap.index;
  return body.slice(0, end) + "\n\n" + marker + "\n\n" + body.slice(end + gap[0].length);
}

export function numberedSceneAnchors(markdown: string, count: number) {
  const parts = lessonPracticeParts(markdown);
  const slots = parts.flatMap((part) => "practiceIndex" in part ? [part.practiceIndex] : []);
  if (slots.length === count && slots.every((position, index) => position === index)) return markdown;
  const used = new Set<number>();
  const marker = (index: number, compact = false) => `<!-- any:practice ${index + 1}${compact ? " compact" : ""} -->`;
  const body = parts.flatMap((part) => {
    if ("body" in part) return [part.body.trim()];
    const index = part.practiceIndex;
    if (index === null || index >= count || used.has(index)) return [];
    used.add(index);
    return [marker(index, part.compact)];
  });
  for (let index = 0; index < count; index++) if (!used.has(index)) body.push(marker(index));
  return body.join("\n\n");
}
