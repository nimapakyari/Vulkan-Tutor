import { detectSubjectModule, englishRequest, subjectDefinition, subjectModules } from "../../../shared/subjectModules/registry.ts";
import { profileStudyLanguage } from "../../../shared/subjectModules/studyLanguage.ts";
import { maxChapterLessons, maxCourseLessons } from "../../../shared/course/length.ts";
import { programmingRequest, programmingScope } from "../../../shared/subjectModules/programming.ts";
import { resolveTeachingLanguage } from "../../../shared/course/teachingLanguage.ts";
import { interactionModuleEnabled } from "../practice/interactionAvailability.mjs";
import { mergeCourseReferences } from "../sources/research.mjs";
import { englishSubject } from "./english.mjs";
import { programmingSubject } from "./programming/index.mjs";

const implementations = { english: englishSubject, programming: programmingSubject };

export const availableSubjectModules = () => subjectModules.filter(({ interactionModule }) => interactionModuleEnabled(interactionModule));

export function activeSubjectProfile(profile) {
  return availableSubjectModules().some(module => module.id === profile?.id && module.version === profile?.version) ? profile : undefined;
}

export function focusedEnglishStudy(profile) {
  return process.env.ANY_ENGLISH_FOCUSED_STUDY !== "0" && activeSubjectProfile(profile)?.id === "english";
}

export function courseSubjectOptions(request, options, existingProfile, existingLanguage) {
  const { subjectModule: explicit, ...incoming } = options ?? {};
  const base = { ...incoming, language: resolveTeachingLanguage(request, existingLanguage ?? incoming.language) };
  const subjectMode = base.subjectMode ?? "auto";
  const detected = subjectMode === "programming" ? programmingRequest(request) ?? { id: "programming", version: 1, track: "general" } :
    subjectMode === "english" ? englishRequest(request, true) : subjectMode === "auto" ? detectSubjectModule(request) : undefined;
  const matchingProfile = explicit && detected?.id === explicit.id && detected.track === explicit.track &&
    (explicit.id !== "english" || profileStudyLanguage(detected) === profileStudyLanguage(explicit));
  const selected = subjectMode !== "auto" ? detected : matchingProfile ? { ...detected, ...explicit } : detected ?? explicit;
  const subjectModule = activeSubjectProfile(existingProfile === undefined ? selected : existingProfile);
  if (!subjectModule) return base;
  const count = request.normalize("NFKC").replace(/[۰-۹٠-٩]/gu, digit => String(digit.charCodeAt(0) & 15))
    .match(/\b(?:exactly|in|to)\s+(\d{1,3})\s+(?:(?:short|micro)[ -])?lessons?\b|\b(\d{1,3})[- ](?:(?:short|micro)[ -])?lessons?\b|(?:^|\s)(\d{1,3})\s*(?:درس(?:ی)?|لسن|جلسه(?:‌ای)?)(?![\p{L}\p{N}])/iu);
  const requested = Number(count?.[1] ?? count?.[2] ?? count?.[3]);
  const finiteCount = requested >= 1 && requested <= maxCourseLessons;
  const automatic = !base.lessonCount && (!base.size || base.size === "auto");
  const countOptions = !automatic ? {} : finiteCount ? { lessonCount: requested, lessonCountMode: "exact" } :
    focusedEnglishStudy(subjectModule) && subjectModule.focus === "single-tense" ? { lessonCount: 7, lessonCountMode: "approximate" } : {};
  const scope = automatic && !finiteCount && subjectModule.id === "programming" && subjectModule.track === "general"
    ? programmingScope(request) : undefined;
  return { ...base, subjectModule, ...countOptions, ...(scope && { programmingScope: scope }) };
}

export function applySubjectProfile(outline, profile, language = outline.language) {
  if (language) outline = { ...outline, language };
  const subjectModule = activeSubjectProfile(profile);
  if (!subjectModule) {
    const { subjectModule: _ignored, ...plan } = outline;
    return plan;
  }
  const { subject: defaultSubject, lessonMinutes } = subjectDefinition(subjectModule.id);
  const subject = subjectModule.id === "programming" && ["ai", "engineering"].includes(outline.subject) ? outline.subject : defaultSubject;
  const chapters = focusedEnglishStudy(subjectModule) && subjectModule.focus === "single-tense" && outline.lessons.length <= maxChapterLessons ?
    [{ title: outline.title, objective: outline.goal.slice(0, 320), lessonCount: outline.lessons.length }] : outline.chapters;
  return { ...outline, chapters, subject, subjectModule, lessons: outline.lessons.map(lesson => lesson.deferred ? lesson : {
    ...lesson, minutes: Math.min(lesson.minutes ?? lessonMinutes, lessonMinutes),
  }) };
}

export function subjectGuidance(stage, profile, vocabulary) {
  const active = activeSubjectProfile(profile);
  return active ? implementations[active.id].guidance(stage, active, vocabulary) : "";
}

export function subjectReferences(profile, focus) {
  const active = activeSubjectProfile(profile);
  return active ? implementations[active.id].references(active, focus) : [];
}

export function subjectAuthoring(stage, profile, focus) {
  const active = activeSubjectProfile(profile);
  return active && implementations[active.id].authoring(stage, active, focus);
}

export function subjectToolKinds(profile, focus) {
  const active = activeSubjectProfile(profile);
  return active && implementations[active.id].toolKinds(active, focus);
}

export function mergeSubjectReferences(profile, incoming = [], previous = [], focus) {
  const required = subjectReferences(profile, focus);
  if (!required.length) return mergeCourseReferences(incoming, previous);
  if (profile?.id === "programming") return mergeCourseReferences(incoming, [...previous, ...required]);
  return mergeCourseReferences([...required.slice(0, 2), ...incoming, ...previous, ...required.slice(2)]);
}

export function subjectVocabulary(profile, store, query) {
  const active = activeSubjectProfile(profile);
  return active ? implementations[active.id].learnerContext(store, query, focusedEnglishStudy(active), active) : [];
}
