import { markdownLines } from "./slots.ts";
import { lessonSections } from "./lessonSections.ts";
import { containerCodeLanguage, type RunnableCodeLanguage } from "../contracts/codeRuntime.ts";

type TaskKind = "write" | "read" | "solve" | "speak" | RunnableCodeLanguage | "code" | "choice" | "rewrite";
export type LessonCodeCase = { name: string; check: string; expected: string };
export type LessonChoice = { options: string[]; answer: number; reason: string };
export type LessonTask = { kind: TaskKind; prompt: string; starter: string; language?: string; cases?: LessonCodeCase[];
  answer?: number; choice?: LessonChoice; rewrite?: { source: string; pattern?: string } };

export function runnableLessonLanguage(task: Pick<LessonTask, "kind" | "language">): RunnableCodeLanguage | undefined {
  if (task.kind === "python" || task.kind === "javascript") return task.kind;
  if (task.kind === "sql" || (task.kind === "code" && /^(?:sql|sqlite)$/i.test(task.language ?? ""))) return "sql";
  return containerCodeLanguage(task.kind === "code" ? task.language : task.kind);
}

export function lessonAnswerNumber(raw: string): number | undefined {
  const value = raw.trim().normalize("NFKC").replace(/−/g, "-")
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, digit => String(digit.charCodeAt(0) & 15)).replace("٫", ".");
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

export const caseLimits = { name: 48, check: 240, expected: 160, total: 4000, min: 2, max: 4 } as const;

function readCases(raw: string | undefined): LessonCodeCase[] | undefined {
  if (!raw || raw.length > caseLimits.total) return;
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data) || data.length < caseLimits.min || data.length > caseLimits.max) return;
    const fields = (value: unknown, max: number) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
    if (!data.every((item) => item && fields(item.name, caseLimits.name) && fields(item.check, caseLimits.check) && fields(item.expected, caseLimits.expected) &&
      !/[\r\n]/.test(item.expected))) return;
    if (new Set(data.map(({ name }) => name.trim())).size !== data.length) return;
    return data.map(({ name, check, expected }) => ({ name: name.trim(), check: check.trim(), expected: expected.trim() }));
  } catch { return; }
}

function readChoice(raw: string | undefined): LessonChoice | undefined {
  if (!raw || raw.length > 8000) return;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object" || !("options" in data) || !("answer" in data) || !("reason" in data)) return;
    const { options, answer, reason } = data;
    if (!Array.isArray(options) || options.length < 2 || options.length > 4 ||
        typeof answer !== "number" || !Number.isInteger(answer) || answer < 0 || answer >= options.length ||
        typeof reason !== "string" || !reason.trim() || reason.trim().length > 320 ||
        !options.every(option => typeof option === "string" && option.trim().length > 0 && option.trim().length <= 160)) return;
    const labels = options.map(option => option.trim());
    const normalized = labels.map(label => label.normalize("NFKC").toLowerCase().replace(/\s+/g, " "));
    if (new Set(normalized).size !== labels.length) return;
    return { options: labels, answer, reason: reason.trim() };
  } catch { return; }
}

export function olderLessonTask(markdown: string, title: string): LessonTask | undefined {
  if (lessonTaskParts(markdown).some((piece) => "kind" in piece) ||
      !/(?:^|\n)\s*(?:#{1,4}\s+|\*\*|\d+[.)]\s+|[-*]\s+)*(?:write|rewrite|draft|solve|implement|try it|your turn|exercise|practice)/imu.test(markdown)) return;
  const sample = /^```(python|py|javascript|js|sql|sqlite|rust|rs|go|golang)\s*\n([\s\S]*?)^```\s*$/m.exec(markdown);
  const kind = sample ? containerCodeLanguage(sample[1]) ?? (/^py/.test(sample[1]) ? "python" : /^sql/.test(sample[1]) ? "sql" : "javascript") : "write";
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
    const match = /^ {0,3}(`{3,}|~{3,})task-(write|read|solve|speak|python|javascript|sql|rust|go|code|choice|rewrite)\s*$/.exec(lines[i].text);
    if (!match || !lines[i].opensFence) continue;
    const endPattern = new RegExp("^ {0,3}" + match[1][0] + "{" + match[1].length + ",}\\s*$");
    let end = i + 1;
    while (end < lines.length && !endPattern.test(lines[end].text)) end++;
    if (end === lines.length) continue;
    const kind = match[2] as TaskKind;
    const content = lines.slice(i+1, end).map(line => line.text).join("\n");
    if (kind === "rewrite") {
      const [instructions, example = ""] = content.split(/^--- source ---[^\S\r\n]*$/m, 2);
      const [original, frame] = example.split(/^--- pattern ---[^\S\r\n]*$/m, 2);
      const prompt = instructions.trim(), source = original.trim(), pattern = frame?.trim();
      if (i > start) parts.push({ body: lines.slice(start, i).map(line => line.text).join("\n") });
      if (prompt && source && source.length <= 600 && (!pattern || pattern.length <= 120)) {
        parts.push({ kind, prompt, starter: "", rewrite: { source, ...(pattern && { pattern }) } });
      } else if (prompt) parts.push({ body: [prompt, source].filter(Boolean).join("\n\n") });
      i = end;
      start = end + 1;
      continue;
    }
    if (kind === "choice") {
      const [question, raw] = content.split(/^--- choices ---[^\S\r\n]*$/m, 2);
      const prompt = question.trim();
      const choice = readChoice(raw);
      if (i > start) parts.push({ body: lines.slice(start, i).map(line => line.text).join("\n") });
      if (prompt && choice) parts.push({ kind, prompt, starter: "", choice });
      else if (prompt) parts.push({ body: prompt });
      i = end;
      start = end + 1;
      continue;
    }
    const [taskBody, rawAnswer] = ["solve", "write", "read", "speak"].includes(kind)
      ? content.split(/^--- answer ---[^\S\r\n]*$/m, 2) : [content];
    const answer = kind === "solve" && rawAnswer !== undefined ? lessonAnswerNumber(rawAnswer) : undefined;
    const [instructions, ...starter] = taskBody.split(/^--- starter ---\s*$/m);
    const languageLine = match[2] === "code" ? /^language:\s*([\w#+.-]{1,24})[^\S\n]*\n/i.exec(instructions) : null;
    const prompt = languageLine ? instructions.slice(languageLine[0].length) : instructions;
    if (!prompt.trim()) continue;
    if (i > start) parts.push({ body: lines.slice(start, i).map(line => line.text).join("\n") });
    const code = starter.join("--- starter ---");
    const [source, rawCases] = runnableLessonLanguage({ kind, language: languageLine?.[1] }) ? code.split(/^--- cases ---[^\S\r\n]*$/m, 2) : [code];
    const cases = readCases(rawCases);
    parts.push({ kind, prompt: prompt.trim(), starter: source.trim(), ...(cases ? { cases } : {}),
      ...(answer !== undefined ? { answer } : {}),
      ...(languageLine ? { language: languageLine[1] } : {}) });
    i = end;
    start = end + 1;
  }
  if (start < lines.length) parts.push({ body: lines.slice(start).map(line => line.text).join("\n") });
  return parts;
}
