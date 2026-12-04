import { z } from "zod";
import { markdownLines } from "./slots.ts";

const text = (limit: number) => z.string().trim().min(1).max(limit);
const patternSchema = z.strictObject({
  pattern: text(120),
  examples: z.array(z.strictObject({ sentence: text(220), why: text(180).optional() })).min(1).max(3),
  note: text(180).optional(),
}).refine(({ examples }) => new Set(examples.map(({ sentence }) => sentence.normalize("NFKC").toLowerCase())).size === examples.length);
const readingSchema = z.strictObject({ focus: text(160).optional(), passages: z.array(text(650)).min(1).max(4) });

export type EnglishLessonBlock = { kind: "pattern" } & z.output<typeof patternSchema> |
  { kind: "reading" } & z.output<typeof readingSchema>;

function readBlock(kind: string, raw: string): EnglishLessonBlock | undefined {
  if (raw.length > 8000) return;
  try {
    const data: unknown = JSON.parse(raw);
    if (kind === "pattern") {
      const parsed = patternSchema.safeParse(data);
      if (parsed.success) return { kind, ...parsed.data };
    } else {
      const parsed = readingSchema.safeParse(data);
      if (parsed.success) return { kind: "reading", ...parsed.data };
    }
  } catch { /* An incomplete block can arrive while a lesson is streaming. */ }
}

export function englishLessonParts(markdown: string): ({ body: string } | EnglishLessonBlock)[] {
  const lines = markdownLines(markdown);
  const parts: ({ body: string } | EnglishLessonBlock)[] = [];
  const slice = (from: number, to?: number) => lines.slice(from, to).map(line => line.text).join("\n");
  let start = 0;
  for (let index = 0; index < lines.length; index++) {
    const match = /^ {0,3}(`{3,}|~{3,})language-(pattern|reading)\s*$/.exec(lines[index].text);
    if (!match || !lines[index].opensFence) continue;
    const before = slice(start, index);
    if (before.trim()) parts.push({ body: before });
    const closing = new RegExp("^ {0,3}" + match[1][0] + "{" + match[1].length + ",}\\s*$");
    let end = index + 1;
    while (end < lines.length && !closing.test(lines[end].text)) end++;
    if (end < lines.length) {
      const block = readBlock(match[2], slice(index + 1, end));
      if (block) parts.push(block);
    }
    index = end;
    start = end + 1;
  }
  if (start < lines.length) parts.push({ body: slice(start) });
  return parts;
}
