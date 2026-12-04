import { isDeepStrictEqual } from "node:util";
import { outlineSchema } from "../../../../shared/contracts/course.ts";
import { courseLengthIssue } from "../../../../shared/course/length.ts";
import { resolveTeachingLanguage } from "../../../../shared/course/teachingLanguage.ts";
import { isInteractionAvailable } from "../../practice/interactionAvailability.mjs";
import { arrayChapterLessons } from "./arrayChapter.mjs";
import { arrayChapterCopy } from "./arrayCopy.mjs";

export const arrayChapterVersion = "arrays-v1";

const specificRuntime = /\b(?:python|javascript|typescript|rust|golang|java|kotlin|swift|ruby|lua|zig|matlab|julia|dart|fortran|haskell|ocaml|elixir|scala|perl|racket|es6)\b|\b(?:arrays? (?:in|with|using) (?:go|c|r)|(?:go|c|r) arrays?)\b|\bc(?:\+\+|#)(?!\w)|پایتون|جاوا(?:[ -‌]?اسکریپت)?|تایپ[ -‌]?اسکریپت|(?:زبان|با)\s+راست|سی[ -‌]?پلاس[ -‌]?پلاس|سی[ -‌]?شارپ/iu;

export function referenceArrayChapter(question, options, approved) {
  const profile = options.subjectModule;
  if (profile?.id !== "programming" || profile.track !== "arrays" || !isInteractionAvailable("array-lab")) return;
  if (specificRuntime.test(question) || /https?:\/\//iu.test(question) || (options.depth && !["auto", "foundation"].includes(options.depth)) ||
      (options.difficulty && !["auto", "standard"].includes(options.difficulty))) return;
  const savedLanguage = approved?.language ?? (approved?.title === arrayChapterCopy.fa.title ? "fa" : undefined);
  const locale = resolveTeachingLanguage(question, options.language ?? savedLanguage);
  const reference = arrayChapterLessons(locale);
  if (courseLengthIssue(reference.lessons.length, options)) return;
  const plan = outlineSchema.parse({ title: reference.title, goal: reference.goal, language: locale, subject: "computing", subjectModule: profile,
    chapters: [{ ...reference.chapter, lessonCount: reference.lessons.length }],
    lessons: reference.lessons.map(lesson => ({ ...lesson, minutes: lesson.minutes ?? 5 })) });
  if (approved && !isDeepStrictEqual({ ...approved, language: approved.language ?? locale }, plan)) return;
  return { plan, lessons: reference.lessons };
}
