import { markdownLines } from "./slots.ts";
import { lessonSections } from "./lessonSections.ts";

export type TaskKind = "write" | "read" | "solve" | "speak" | "python" | "javascript" | "code";
export type LessonCodeCase = { name: string; check: string; expected: string };
export type LessonTask = { kind: TaskKind; prompt: string; starter: string; language?: string; cases?: LessonCodeCase[] };

function readCases(raw: string | undefined): LessonCodeCase[] | undefined {
  if (!raw || raw.length > 4000) return;
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data) || data.length < 2 || data.length > 4) return;
    const fields = (value: unknown, max: number) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
    if (!data.every((item) => item && fields(item.name, 48) && fields(item.check, 240) && fields(item.expected, 160) &&
      !/[\r\n]/.test(item.expected))) return;
    if (new Set(data.map(({ name }) => name.trim())).size !== data.length) return;
    return data.map(({ name, check, expected }) => ({ name: name.trim(), check: check.trim(), expected: expected.trim() }));
  } catch { return; }
}

export function olderLessonTask(markdown: string, title: string): LessonTask | undefined {
  if (lessonTaskParts(markdown).some((piece) => "kind" in piece) ||
      !/(?:^|\n)\s*(?:#{1,4}\s+|\*\*|\d+[.)]\s+|[-*]\s+)*(?:write|rewrite|draft|solve|implement|try it|your turn|exercise|practice)/imu.test(markdown)) return;
  const sample = /^```(python|py|javascript|js)\s*\n([\s\S]*?)^```\s*$/m.exec(markdown);
  const kind = sample ? (/^py/.test(sample[1]) ? "python" : "javascript") : "write";
  return { kind, prompt: title, starter: sample?.[2].trimEnd() ?? "" };
}

export function findLessonTask(body: string, title: string, prompt: string) {
  for (const section of lessonSections(body)) {
    const task = lessonTaskParts(section.body).find((piece) => "kind" in piece && piece.prompt === prompt) ??
      olderLessonTask(section.body, section.title || title);
    if (task && "kind" in task && task.prompt === prompt) return { task, context: section.body.slice(0, 3600) };
  }
}
export function lessonTaskParts(body: string): ({ body: string } | LessonTask)[] {
  const lines = markdownLines(body);
  const parts: ({ body: string } | LessonTask)[] = [];
  let start = 0;
  for (let i = 0; i < lines.length; i++) {
    const match = /^ {0,3}(`{3,}|~{3,})task-(write|read|solve|speak|python|javascript|code)\s*$/.exec(lines[i].text);
    if (!match || !lines[i].opensFence) continue;
    const endPattern = new RegExp("^ {0,3}" + match[1][0] + "{" + match[1].length + ",}\\s*$");
    let end = i + 1;
    while (end < lines.length && !endPattern.test(lines[end].text)) end++;
    if (end === lines.length) continue;
    const content = lines.slice(i+1, end).map(line => line.text).join("\n");
    const [instructions, ...starter] = content.split(/^--- starter ---\s*$/m);
    const languageLine = match[2] === "code" ? /^language:\s*([\w#+.-]{1,24})[^\S\n]*\n/i.exec(instructions) : null;
    const prompt = languageLine ? instructions.slice(languageLine[0].length) : instructions;
    if (!prompt.trim()) continue;
    if (i > start) parts.push({ body: lines.slice(start, i).map(line => line.text).join("\n") });
    const kind = match[2] as TaskKind;
    const code = starter.join("--- starter ---");
    const [source, rawCases] = kind === "python" || kind === "javascript" ? code.split(/^--- cases ---[^\S\r\n]*$/m, 2) : [code];
    const cases = readCases(rawCases);
    parts.push({ kind, prompt: prompt.trim(), starter: source.trim(), ...(cases ? { cases } : {}),
      ...(languageLine ? { language: languageLine[1] } : {}) });
    i = end;
    start = end + 1;
  }
  if (start < lines.length) parts.push({ body: lines.slice(start).map(line => line.text).join("\n") });
  return parts;
}
