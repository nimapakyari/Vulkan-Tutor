import { z } from "zod";
import { detectSubjectModule } from "../subjectModules/registry.ts";
import { profileStudyLanguage } from "../subjectModules/studyLanguage.ts";
export { studyLanguageName } from "../subjectModules/studyLanguage.ts";

export const englishNotebookKinds = ["word", "phrase", "sentence", "pattern"] as const;
export type EnglishNotebookKind = typeof englishNotebookKinds[number];

const notebookText = z.string().trim().min(1).max(280).refine(text => /\p{L}/u.test(text));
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

export function normalizeEnglishNotebookText(text: string, language = "en") {
  return text.normalize("NFKC").replace(/[‘’]/g, "'").replace(/[‐‑]/g, "-").replace(/\s+/gu, " ").trim().toLocaleLowerCase(language);
}

export function inferEnglishNotebookKind(text: string): EnglishNotebookKind {
  const clean = normalizeEnglishNotebookText(text);
  if (word.test(clean)) return "word";
  return /[.?!]["')\]]*$/u.test(clean) ? "sentence" : "phrase";
}

const segmentationLanguages = new Set(["ja", "zh", "yue", "th", "lo", "km", "my"]);

export function englishNotebookTextPresent(source: string, text: string, language = "en") {
  const normalized = normalizeEnglishNotebookText(source, language).replace(/[*_`~]/g, "");
  const target = normalizeEnglishNotebookText(text, language).replace(/[*_`~]/g, "");
  if (!target) return false;
  if (segmentationLanguages.has(language)) return normalized.includes(target);
  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const letter = "[\\p{L}\\p{M}\\p{N}]";
  return new RegExp(`(?<!${letter})(?<!${letter}['-])${escaped}(?!['-]?${letter})`, "u").test(normalized);
}

type StudyCourse = {
  subject?: string | null;
  subjectModule?: { id: string; targetLanguage?: string } | null;
  title?: string;
  goal?: string;
};

export function studyLanguageForCourse(course: StudyCourse | null | undefined) {
  if (course?.subjectModule) return course.subjectModule.id === "english" ? profileStudyLanguage(course.subjectModule) : null;
  const topic = `${course?.title ?? ""} ${course?.goal ?? ""}`;
  if (course?.subject !== "language") return null;
  const detected = detectSubjectModule(topic);
  return detected?.id === "english" ? profileStudyLanguage(detected) : /\b(?:toefl|esl|efl)\b/iu.test(topic) ? "en" : null;
}

export function isEnglishNotebookCourse(course: StudyCourse | null | undefined) {
  return studyLanguageForCourse(course) !== null;
}
