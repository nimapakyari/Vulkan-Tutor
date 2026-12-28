import { studyLanguageName } from "../../../shared/subjectModules/studyLanguage";
import type { SpokenText } from "./narrationText";

type Span = { start: number; end: number };
const word = /[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu;
const words = (text: string): string[] => text.normalize("NFC").toLowerCase().match(word) ?? [];

// Keep the evidence local to this lesson. In particular, "die" in a German
// example should never affect the narration of an unrelated English course.
export function lessonSpeechLanguages(body: string, target?: string, medium = "en") {
  const language = target?.split("-")[0] ?? "";
  if (!language || language === medium) return;
  const phrases = new Map<string, string[][]>();
  const vocabulary = new Set<string>();
  function remember(text: string) {
    const tokens = words(text);
    if (!tokens.length || tokens.length > 64) return;
    const entries = phrases.get(tokens[0]) ?? [];
    entries.push(tokens);
    phrases.set(tokens[0], entries);
    for (const token of tokens) vocabulary.add(token);
  }
  // Existing lesson authors use strong emphasis for inline examples and
  // a named target-language column for dialogues and vocabulary.
  const lesson = body.replace(/<!--[\s\S]*?-->/g, "").replace(/^```[\s\S]*?^```/gm, "");
  const annotated = new Map<string, Span[]>();
  const name = studyLanguageName(language).toLowerCase();
  const prefix = "in " + name + ", ";
  let column = -1;
  for (const row of lesson.normalize("NFC").split("\n")) {
    const spans: Span[] = [];
    let removed = 0;
    const visible = row.replace(/(?<!\*)(\*{1,2})([^*\n]+)\1(?!\*)/gu, (match, marks, value, offset) => {
      const start = offset - removed;
      spans.push({ start, end: start + value.length });
      removed += match.length - value.length;
      remember(value);
      return value;
    });
    if (spans.length) annotated.set(visible, spans);
    const index = visible.toLowerCase().indexOf(prefix);
    if (index >= 0) {
      const phrase = visible.slice(index + prefix.length).match(/^([^.!?\n]{1,90}?)\s+(?:means|translates to)\b/iu);
      if (phrase) remember(phrase[1]);
    }
    if (!row.includes("|")) { column = -1; continue; }
    const cells = visible.split("|").map(cell => cell.trim());
    if (column < 0) column = cells.findIndex(cell => cell.toLowerCase() === name);
    else if (cells[column]) remember(cells[column]);
  }

  return function split(part: SpokenText): SpokenText[] {
    if (part.resolved || part.language.split("-")[0] !== medium) return [part];
    const text = part.text.normalize("NFC");
    const exact = annotated.get(text);
    if (exact) return splitAtExamples(text, part.language, language, exact);
    const tokens = [...text.matchAll(word)];
    const lower = tokens.map(token => token[0].toLowerCase());
    const spans: Span[] = [];
    // A selected subset of an example can be shorter than its source phrase.
    if (lower.length && lower.every(token => vocabulary.has(token))) return [{ text, language }];
    for (let i = 0; i < tokens.length; i++) {
      let count = 0;
      for (const candidate of phrases.get(lower[i]) ?? []) {
        if (candidate.length > count && candidate.every((token, offset) => lower[i + offset] === token)) count = candidate.length;
      }
      if (!count) continue;
      const last = tokens[i + count - 1];
      spans.push({ start: tokens[i].index, end: last.index + last[0].length });
      i += count - 1;
    }
    // Older unannotated examples and tutor replies can lack emphasis.
    if (language === "de") {
      const greetings = /(?<!\p{L})(?:guten\s+(?:morgen|tag|abend)|gute\s+nacht|auf\s+wiedersehen|wie\s+hei(?:ß|ss)t\s+(?:du|ihr)|wie\s+geht['’]?s(?:\s+dir)?|ich\s+hei(?:ß|ss)e|hallo|tschüss|danke(?:\s+schön)?)(?!\p{L})/giu;
      for (const match of text.matchAll(greetings)) {
        const end = match.index + match[0].length;
        const name = /^ich\s/iu.test(match[0]) ? text.slice(end).match(/^\s+\p{Lu}\p{L}*/u)?.[0] : "";
        spans.push({ start: match.index, end: end + (name?.length ?? 0) });
      }
    }
    if (medium === "fa" && !["ar", "ur", "he"].includes(language)) {
      for (const match of text.matchAll(/\p{Script=Latin}+(?:[ '’-]+\p{Script=Latin}+)*/gu)) {
        spans.push({ start: match.index, end: match.index + match[0].length });
      }
    }
    if (!spans.length) return [part];
    return splitAtExamples(text, part.language, language, spans);
  };
}

function splitAtExamples(text: string, medium: string, language: string, spans: Span[]) {
  const result: SpokenText[] = [];
  function append(value: string, locale: string) {
    const previous = result.at(-1);
    if (previous && (previous.language === locale || !/[\p{L}\p{N}]/u.test(value))) previous.text += value;
    else if (value) result.push({ text: value, language: locale });
  }
  function gap(value: string) {
    const stop = value.match(/^[.,!?;:؟،。]+/u)?.[0] ?? "";
    append(stop, language);
    append(value.slice(stop.length), medium);
  }
  let offset = 0;
  for (const { start, end } of [...spans].sort((a, b) => a.start - b.start)) {
    if (end <= offset) continue;
    if (start > offset) gap(text.slice(offset, start));
    append(text.slice(Math.max(start, offset), end), language);
    offset = end;
  }
  gap(text.slice(offset));
  return result.filter(chunk => /[\p{L}\p{N}]/u.test(chunk.text));
}

// Resolve an occurrence before discarding the selection's context. A bare
// string cannot distinguish German “Gift” from “gift” in its English gloss.
export function languageForSelection(range: Range, target?: string) {
  if (!target) return;
  const node = range.commonAncestorContainer;
  const origin = node instanceof Element ? node : node.parentElement;
  const block = origin?.closest("p, li, td, th, h2, h3");
  if (!block || !origin) return;
  const medium = block.closest("[lang]")?.getAttribute("lang");
  if (medium?.split("-")[0] === target) return medium;
  const explicit = origin.closest("[lang]");
  if (explicit && explicit !== block && block.contains(explicit)) return explicit.getAttribute("lang");
  const cell = origin.closest("td");
  const header = cell?.closest("table")?.tHead?.rows[0]?.cells[cell.cellIndex];
  if (header?.textContent?.trim().toLowerCase() === studyLanguageName(target).toLowerCase()) return target;
  if (origin.closest("strong,em")) return target;
  if (!medium || !block.querySelector("strong,em")) return;
  // A mixed selection is handled by the normal sentence splitter.
  for (const example of block.querySelectorAll("strong,em")) {
    if (range.intersectsNode(example)) return;
  }
  return medium;
}
