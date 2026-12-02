import { markdownLines } from "./slots.ts";

const openColumns = "<!-- any:columns -->";
const splitColumn = "<!-- any:column -->";
const closeColumns = "<!-- /any:columns -->";
const layoutMarkers = new Set([openColumns, splitColumn, closeColumns]);

function columnBlocks(lines: ReturnType<typeof markdownLines>) {
  const blocks = new Map<number, { divider: number; end: number }>();
  let start = -1;
  let divider = -1;
  for (let index = 0; index < lines.length; index++) {
    const { text, inCode } = lines[index];
    if (inCode) continue;
    const marker = text.trim();
    if (marker === openColumns) {
      start = index;
      divider = -1;
    } else if (marker === splitColumn && start >= 0) {
      if (divider >= 0) start = -1;
      else divider = index;
    } else if (marker === closeColumns) {
      if (start >= 0 && divider > start + 1 && index > divider + 1) blocks.set(start, { divider, end: index });
      start = -1;
    }
  }
  return blocks;
}

export function lessonLayout(markdown: string) {
  const lines = markdownLines(markdown);
  const blocks = columnBlocks(lines);
  const parts: ({ body: string } | { columns: [string, string] })[] = [];
  const join = (start: number, end: number) => lines.slice(start, end)
    .filter(({ text, inCode }) => inCode || !layoutMarkers.has(text.trim())).map(({ text }) => text).join("\n");
  let start = 0;
  for (const [opening, { divider, end }] of blocks) {
    const body = join(start, opening);
    if (body.trim()) parts.push({ body });
    parts.push({ columns: [join(opening + 1, divider), join(divider + 1, end)] });
    start = end + 1;
  }
  const body = join(start, lines.length);
  if (body.trim()) parts.push({ body });
  return parts;
}

export function lessonSections(markdown: string) {
  const sections: { id: string; title: string; body: string }[] = [];
  const occurrences = new Map<string, number>();
  let section = { id: "introduction", title: "", body: "" };
  const lines = markdownLines(markdown);
  const blocks = columnBlocks(lines);
  let columnEnd = -1;
  for (let index = 0; index < lines.length; index++) {
    const { text, inCode } = lines[index];
    columnEnd = blocks.get(index)?.end ?? columnEnd;
    const heading = !inCode && index > columnEnd ? text.match(/^ {0,3}#{2,3} +(.+?)\s*#*$/)?.[1] : undefined;
    if (heading) {
      if (section.body.trim()) sections.push(section);
      const base = heading.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 75) || "section";
      const count = (occurrences.get(base) ?? 0) + 1;
      occurrences.set(base, count);
      section = { id: count === 1 ? "part-" + base : `part-${base}-${count}`, title: heading, body: "" };
    }
    section.body += (section.body ? "\n" : "") + text;
  }
  if (section.body.trim()) sections.push(section);
  return sections;
}
