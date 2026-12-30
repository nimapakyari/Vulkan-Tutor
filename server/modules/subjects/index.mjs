import { detectSubjectModule, englishRequest, subjectDefinition, subjectModules } from "../../../shared/subjectModules/registry.ts";
import { profileStudyLanguage } from "../../../shared/subjectModules/studyLanguage.ts";
import { maxCourseLessons } from "../../../shared/course/length.ts";
import { splitPreferences } from "../../../shared/course/learningPreferences.ts";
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

// A study frequency, a range or an upper bound is not a fixed course length.
// Leave such requests intact for the planner. Intake answers can mention pace.
function requestedLength(request) {
  const topic = splitPreferences(request).topic.normalize("NFKC").replace(/[۰-۹٠-٩]/gu, digit => String(digit.charCodeAt(0) & 15))
    .replace(/\b(?:exactly (?:one|a single)|(?:in|just|only|create|give me|make) (?:one|a single)) (?:short |complete |focused )?lesson\b/giu, "1 lesson")
    .replace(/(?:^|\s)(?:فقط|در) (?:یک|یه) (?:درس|جلسه)(?![\p{L}\p{M}])/gu, " 1 درس");
  const match = topic.match(/(?<![\p{L}\p{N}])(\d{1,3})(?:(?:-|\s+)(?:(?:short|micro)[ -])?lessons?\b|\s*(?:درس(?:ی)?|لسن|جلسه(?:‌ای)?)(?![\p{L}\p{N}]))/iu);
  if (!match) return;
  const lessonCount = Number(match[1]);
  if (lessonCount < 1 || lessonCount > maxCourseLessons) return;
  const before = topic.slice(0, match.index).trimEnd();
  const after = topic.slice(match.index + match[0].length).trimStart();
  // An empty preference prevents a subject default overriding a range.
  if (/(?:\d\s*(?:-|–|—|to|or|تا|یا)|\b(?:up to|at least|at most|more than|fewer than|less than|under|over)|حداکثر|حداقل|(?:^|\s)تا)$/iu.test(before) ||
      /^(?:or (?:less|more|fewer)\b|یا بیشتر|یا کمتر)/iu.test(after)) return {};
  if (/(?:\b(?:chapters? of|every|each|daily|completed|finished|already took)|روزانه|هفته‌ای|هر فصل)$/iu.test(before) ||
      /^(?:per\b|each\b|daily\b|a (?:day|week)\b|\/|در هر|در روز|در هفته)/iu.test(after)) return;
  const approximate = /(?:\b(?:about|around|roughly|approximately|maybe|preferably|optionally)|~|حدود(?:اً?)?|تقریبا[ً]?|مثلا[ً]?)$/iu.test(before) ||
    /^,?\s*(?:if possible|or so|optional|در صورت امکان)/iu.test(after);
  return { lessonCount, lessonCountMode: approximate ? "approximate" : "exact" };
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
  const automatic = !base.lessonCount && (!base.size || base.size === "auto");
  const requested = automatic ? requestedLength(request) : undefined;
  if (!subjectModule) return { ...base, ...requested };
  const countOptions = requested ?? (automatic && focusedEnglishStudy(subjectModule) && subjectModule.focus === "single-tense" &&
    !/\b(?:quick|minutes?|brief|short|single lesson)\b|دقیقه|سریع|کوتاه/iu.test(request) ? { lessonCount: 10, lessonCountMode: "approximate" } : {});
  const scope = automatic && !requested && subjectModule.id === "programming" && subjectModule.track === "general"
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
  return { ...outline, subject, subjectModule, lessons: outline.lessons.map(lesson => lesson.deferred ? lesson : {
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
  // Keep the preferred official links, but never let a static catalogue
  // description replace the retrieved passages from the very same URL.
  const official = required.slice(0, 2).map(ref =>
    incoming.find(item=>item.url===ref.url) ?? previous.find(item=>item.url===ref.url) ?? ref);
  return mergeCourseReferences([...official, ...incoming, ...previous, ...required.slice(2)]);
}

export function subjectVocabulary(profile, store, query) {
  const active = activeSubjectProfile(profile);
  return active ? implementations[active.id].learnerContext(store, query, focusedEnglishStudy(active), active) : [];
}
