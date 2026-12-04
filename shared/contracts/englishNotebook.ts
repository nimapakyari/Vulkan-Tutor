import { z } from "zod";
import { detectSubjectModule } from "../subjectModules/registry.ts";

export const englishNotebookKinds = ["word", "phrase", "sentence", "pattern"] as const;
export type EnglishNotebookKind = typeof englishNotebookKinds[number];

const notebookText = z.string().trim().min(1).max(280).refine(text => /[a-z]/i.test(text));
const entry = z.object({ text: notebookText, kind: z.enum(englishNotebookKinds).optional(),
  blockId: z.string().max(100).optional() });
const lessonId = z.string().min(1).max(200);
export const englishNotebookSaveSchema = entry.extend({ lessonId, note: z.string().trim().max(800).optional() });
export const englishNotebookEncounterSchema = z.object({ lessonId, entries: z.array(entry).min(1).max(20) });
export type EnglishNotebookSave = z.input<typeof englishNotebookSaveSchema>;
export type EnglishNotebookEncounter = z.input<typeof englishNotebookEncounterSchema>;
export type EnglishNotebookEvidence = "encountered" | "saved" | "independent-writing";
export type EnglishNotebookSource = {
  courseId: string | null; lessonId: string | null; courseTitle: string; lessonTitle: string;
  blockId: string | null; note: string | null; evidence: EnglishNotebookEvidence; observedAt: number;
};
export type EnglishNotebookEntry = {
  id: string; text: string; kind: EnglishNotebookKind; savedAt: number;
  evidence: EnglishNotebookEvidence[]; sources: EnglishNotebookSource[];
};

const word = /^[\p{L}\p{M}]+(?:['\p{Pd}][\p{L}\p{M}]+)*$/u;

export function normalizeEnglishNotebookText(text: string) {
  return text.normalize("NFKC").replace(/[‘’]/g, "'").replace(/[‐‑]/g, "-").replace(/\s+/gu, " ").trim().toLowerCase();
}

export function inferEnglishNotebookKind(text: string): EnglishNotebookKind {
  const clean = normalizeEnglishNotebookText(text);
  if (word.test(clean)) return "word";
  return /[.?!]["')\]]*$/u.test(clean) ? "sentence" : "phrase";
}

export function englishNotebookTextPresent(source: string, text: string) {
  const normalized = normalizeEnglishNotebookText(source).replace(/[*_`~]/g, "");
  const target = normalizeEnglishNotebookText(text).replace(/[*_`~]/g, "");
  if (!target) return false;
  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const letter = "[\\p{L}\\p{M}\\p{N}]";
  return new RegExp(`(?<!${letter})(?<!${letter}['-])${escaped}(?!['-]?${letter})`, "u").test(normalized);
}

export function isEnglishNotebookCourse(course: { subject?: string | null; subjectModule?: { id: string } | null; title?: string; goal?: string } | null | undefined) {
  if (course?.subjectModule) return course.subjectModule.id === "english";
  const topic = `${course?.title ?? ""} ${course?.goal ?? ""}`;
  return course?.subject === "language" && /\b(?:english|ielts|toefl|esl|efl)\b|انگلیسی|آیلتس|ایلتس/iu.test(topic) &&
    (detectSubjectModule(topic)?.id === "english" || /\b(?:toefl|esl|efl)\b/i.test(topic));
}
