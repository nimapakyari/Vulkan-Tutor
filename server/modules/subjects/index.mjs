import { detectSubjectModule, subjectDefinition, subjectModules } from "../../../shared/subjectModules/registry.ts";
import { profileStudyLanguage } from "../../../shared/subjectModules/studyLanguage.ts";
import { maxChapterLessons, maxCourseLessons } from "../../../shared/course/length.ts";
import { interactionModuleEnabled } from "../practice/interactionAvailability.mjs";
import { mergeCourseReferences } from "../sources/research.mjs";
import { englishSubject } from "./english.mjs";

const implementations = { english: englishSubject };

export const availableSubjectModules = () => subjectModules.filter(({ interactionModule }) => interactionModuleEnabled(interactionModule));

export function activeSubjectProfile(profile) {
  return availableSubjectModules().some(module => module.id === profile?.id && module.version === profile?.version) ? profile : undefined;
}

export function focusedEnglishStudy(profile) {
  return process.env.ANY_ENGLISH_FOCUSED_STUDY !== "0" && activeSubjectProfile(profile)?.id === "english";
}

export function courseSubjectOptions(request, options, existingProfile) {
  const { subjectModule: explicit, ...base } = options ?? {};
  const detected = detectSubjectModule(request);
  const selected = explicit && detected && detected.track === explicit.track &&
    profileStudyLanguage(detected) === profileStudyLanguage(explicit) ? { ...detected, ...explicit } : detected ?? explicit;
  const subjectModule = activeSubjectProfile(existingProfile ?? selected);
  if (!subjectModule) return base;
  const count = request.normalize("NFKC").replace(/[۰-۹٠-٩]/gu, digit => String(digit.charCodeAt(0) & 15))
    .match(/\b(?:exactly|in|to)\s+(\d{1,3})\s+lessons?\b|\b(\d{1,3})[- ]lesson\b|(?:^|\s)(\d{1,3})\s*(?:درس(?:ی)?|لسن|جلسه(?:‌ای)?)(?![\p{L}\p{N}])/iu);
  const requested = Number(count?.[1] ?? count?.[2] ?? count?.[3]);
  const finiteCount = requested >= 1 && requested <= maxCourseLessons;
  const automatic = !base.lessonCount && (!base.size || base.size === "auto");
  const countOptions = !automatic ? {} : finiteCount ? { lessonCount: requested, lessonCountMode: "exact" } :
    focusedEnglishStudy(subjectModule) && subjectModule.focus === "single-tense" ? { lessonCount: 7, lessonCountMode: "approximate" } : {};
  return { ...base, subjectModule, ...countOptions };
}

export function applySubjectProfile(outline, profile) {
  const subjectModule = activeSubjectProfile(profile);
  if (!subjectModule) {
    const { subjectModule: _ignored, ...plan } = outline;
    return plan;
  }
  const { subject, lessonMinutes } = subjectDefinition(subjectModule.id);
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

export function subjectReferences(profile) {
  const active = activeSubjectProfile(profile);
  return active ? implementations[active.id].references(active) : [];
}

export function subjectAuthoring(stage, profile) {
  const active = activeSubjectProfile(profile);
  return active && implementations[active.id].authoring(stage, active);
}

export function subjectToolKinds(profile) {
  const active = activeSubjectProfile(profile);
  return active && implementations[active.id].toolKinds(active);
}

export function mergeSubjectReferences(profile, incoming = [], previous = []) {
  const required = subjectReferences(profile);
  if (!required.length) return mergeCourseReferences(incoming, previous);
  return mergeCourseReferences([...required.slice(0, 2), ...incoming, ...previous, ...required.slice(2)]);
}

export function subjectVocabulary(profile, store, query) {
  const active = activeSubjectProfile(profile);
  return active ? implementations[active.id].learnerContext(store, query, focusedEnglishStudy(active), active) : [];
}
