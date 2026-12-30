import { z } from "zod";
import type { InteractionModule } from "../practice/interactionModules.ts";
import type { CourseSubject } from "../contracts/course.ts";
import { detectNamedStudyLanguage, englishStudyLanguage, profileStudyLanguage } from "./studyLanguage.ts";
import { programmingProfileSchema, programmingRequest } from "./programming.ts";

export const englishTracks = ["general", "ielts-academic"] as const;
export const englishSkills = ["reading", "writing", "speaking", "listening"] as const;
const level = z.string().trim().min(1).max(40);

export const englishProfileSchema = z.strictObject({
  id: z.literal("english"),
  version: z.literal(1),
  targetLanguage: z.string().regex(/^[a-z]{2,3}$/u).optional(),
  track: z.enum(englishTracks),
  examVariant: z.literal("general-training").optional(),
  focus: z.literal("single-tense").optional(),
  currentLevel: level.optional(),
  targetLevel: level.optional(),
  skills: z.array(z.enum(englishSkills)).min(1).max(englishSkills.length)
    .refine(items => new Set(items).size === items.length).optional(),
  useCases: z.string().trim().min(1).max(500).optional(),
}).refine(value => profileStudyLanguage(value) === englishStudyLanguage ||
  (value.track === "general" && !value.examVariant), "IELTS is an English exam.");

export const subjectModuleSchema = z.discriminatedUnion("id", [englishProfileSchema, programmingProfileSchema]);
export type SubjectModuleProfile = z.infer<typeof subjectModuleSchema>;

export type SubjectModule = {
  id: SubjectModuleProfile["id"];
  version: SubjectModuleProfile["version"];
  interactionModule: InteractionModule;
  subject: CourseSubject;
  defaultLength: { min: number; max: number } | null;
  lessonMinutes: number;
  resolve(request: string): SubjectModuleProfile | undefined;
};

function latinDigits(value: string) {
  return value.normalize("NFKC").replace(/[۰-۹٠-٩]/gu, digit => String(digit.charCodeAt(0) & 15))
    .replace(/٫/gu, ".");
}

const studyEnglish = /\b(?:english\b.{0,30}\b(?:language|grammar|courses?|classes|vocab(?:ulary)?|fluenc[ey]|speaking|pronunciation|learn|writing|reading|collocations?|tenses?|communication|for work|for (?:(?:technical|coding|programming|software engineering) )?interviews?)|(?:english|language) proficiency|(?:learn|learning|studying|study|improve|practice|practise|speak|speaking|write|writing|conversational|spoken|business|academic|general)\s+(?:my\s+|your\s+)?english|grammar|collocations?)\b|(?:زبان|یادگیری|گرامر|مکالم[هة]|مهارت|آموزش|واژگان|انگلیسی نوشتن|اسپیکینگ|ریدینگ|رایتینگ).{0,26}انگلیسی|انگلیسی.{0,16}(?:روزمره|عمومی|حرف بزن|برای|بلد|گرامر|یاد\s*بگیر|تمرین|مکالم[هة]|تقویت|صحبت|بنویس|نوشتن)/iu;
const ielts = /\bielts\b|آیلتس|ایلتس/iu;
const generalEnglish = /\bgeneral english\b|(?:english|انگلیسی)\s*(?:روزمره|عمومی)|زبان عمومی|(?:mainly|primarily)\s+(?:for\s+)?(?:work|everyday)/iu;
const examTransfer = /\b(?:also|secondary|useful)\b.{0,30}\bielts\b|(?:آیلتس|ایلتس)\s+هم\s+(?:به\s+درد|کاربرد)|(?:به\s+درد|مفید).{0,14}(?:آیلتس|ایلتس)\s+هم/iu;
const generalTraining = /\bgeneral training\b|جنرال ترینینگ|آیلتس جنرال|ایلتس جنرال/iu;
const nonEnglish = /\b(?:french|spanish|japanese|german|arabic|persian|italian|turkish|korean|portuguese|chinese|russian|farsi)\b|فرانسوی|آلمانی|اسپانیایی|عربی|ترکی|ژاپنی|کره‌ای|چینی|ایتالیایی|فارسی/iu;
const useAsMedium = /\b(?:in|using|written in|explain in|translated into)\s+english\b|به\s+زبان\s+انگلیسی/iu;
const computingGrammar = /\b(?:context[- ]free|formal|parser|regular|computer|compiler|programming language)\b.{0,22}\bgrammar\b|\bgrammar\s+(?:for|of)\s+(?:a\s+)?(?:programming language|compiler|parser)\b/iu;
const tenseName = /\b(?:present|past|future)\s+(?:simple|continuous|perfect)(?:\s+continuous)?\b|\b(?:simple|continuous|perfect)\s+(?:present|past|future)\b/giu;
const englishStructures = /\benglish\b.{0,24}\b(?:sentence|verb|word)\s+(?:patterns?|forms?|order|structures?)\b/iu;
const examSkill = {
  reading: /\breading\b|ریدینگ|درک مطلب/iu,
  writing: /\bwriting\b|\btask\s*[12]\b|رایتینگ|نوشتاری|تسک\s*[12]/iu,
  speaking: /\bspeaking\b|اسپیکینگ|گفتاری/iu,
  listening: /\blistening\b|لیسنینگ|شنیداری/iu,
};

export function englishRequest(request: string, forceEnglish = false): z.infer<typeof englishProfileSchema> | undefined {
  const plain = latinDigits(request);
  const selectedLanguage = detectNamedStudyLanguage(plain);
  if (!forceEnglish && selectedLanguage && selectedLanguage !== englishStudyLanguage) {
    const levels = [...plain.matchAll(/\b([ABC][12])\b/giu)].map(match => match[1].toUpperCase());
    const skills = englishSkills.filter(skill => examSkill[skill].test(plain));
    const [first, second] = levels;
    const currentLevel = second || /\b(?:from|currently)\b|از\s+سطح/iu.test(plain) ? first : undefined;
    const targetLevel = second ?? (!currentLevel ? first : undefined);
    return {
      id: "english", version: 1, track: "general", targetLanguage: selectedLanguage,
      ...(currentLevel && { currentLevel }), ...(targetLevel && { targetLevel }),
      ...(skills.length && { skills }),
    };
  }
  const isExam = ielts.test(plain);
  const isGeneralTraining = isExam && generalTraining.test(plain);
  const namedTenses = [...plain.matchAll(tenseName)];
  const teachesStructure = namedTenses.length > 0 || englishStructures.test(plain);
  const singleTense = !isExam && namedTenses.length === 1 &&
    !/\b(?:all|complete|comprehensive|entire)\s+(?:english\s+)?(?:grammar|tenses)\b|گرامر\s+کامل|همهٔ?\s+زمان‌ها/iu.test(plain);
  const explicitlyEnglish = /\benglish\b|انگلیسی/iu.test(plain);
  // "English learner" on its own can describe the audience of a math or coding course.
  const learnerWriting = /\benglish (?:language )?(?:learners?|students?)\b/iu.test(plain) &&
    /\b(?:sentences?|rewrite|paragraphs?|concessions?|phrases?|spelling|pronunciation|tenses?|conversation|vocabulary)\b/iu.test(plain);
  const conversationalGoal = learnerWriting || /\b(?:hold|start|have)\s+(?:a\s+)?conversation\s+in\s+english\b|\b(?:express myself|speak more naturally)\s+in\s+english\b/iu.test(plain);
  const onlyMedium = useAsMedium.test(plain) && !studyEnglish.test(plain.replace(useAsMedium, "")) && !teachesStructure &&
    !conversationalGoal && !/(?:حرف|صحبت|مکالمه)\s*(?:بزن|کردن|کن)|(?:نوشتن|یاد\s*گرفتن)\s+به\s+زبان\s+انگلیسی/iu.test(plain);
  if (!forceEnglish && !isExam && ((!studyEnglish.test(plain) && selectedLanguage !== englishStudyLanguage && !teachesStructure && !conversationalGoal && !/^\s*(?:english|انگلیسی)\s*$/iu.test(plain)) ||
    onlyMedium || (nonEnglish.test(plain) && !explicitlyEnglish) || computingGrammar.test(plain))) return;
  const track = isExam && !isGeneralTraining && !generalEnglish.test(plain) && !examTransfer.test(plain) ? "ielts-academic" : "general";
  const skillSelection = englishSkills.filter(skill => examSkill[skill].test(plain));
  const levels = isExam || /\bband\b|سطح/iu.test(plain) ? "(?:[1-8](?:\\.[05])?|9(?:\\.0)?|[ABC][12])" : "[ABC][12]";
  const range = new RegExp(`(?:\\bfrom\\s+|از\\s*)(?:\\b(?:level|band)\\s+|سطح\\s*)?(${levels})\\s*(?:to\\s+|تا\\s*|به\\s*|[→–-]\\s*)(?:\\b(?:level|band)\\s+|سطح\\s*)?(${levels})(?![.\\d])`, "iu").exec(plain);
  const currentLevel = range?.[1] ?? new RegExp(`(?:\\b(?:starting at|currently at|current level(?: is)?|current band(?: is)?)\\s+|سطح(?:\\s*فعلی(?:م)?|م)\\s*)(${levels})(?![.\\d])`, "iu").exec(plain)?.[1];
  const targetLevel = range?.[2] ?? new RegExp(`(?:\\b(?:aim for|target|reach)\\s+(?:(?:level|band)\\s+)?|(?:هدفم|رسیدن\\s*به|برسم\\s*به)\\s*(?:(?:سطح|باند)\\s*)?)(${levels})(?![.\\d])`, "iu").exec(plain)?.[1];
  return {
    id: "english", version: 1, track,
    ...(isGeneralTraining ? { examVariant: "general-training" } as const : {}),
    ...(singleTense ? { focus: "single-tense" } as const : {}),
    ...(currentLevel && { currentLevel: currentLevel.toUpperCase() }),
    ...(targetLevel && { targetLevel: targetLevel.toUpperCase() }),
    ...(skillSelection.length ? { skills: skillSelection } : {}),
  };
}

export const subjectModules = [
  { id: "english", version: 1, interactionModule: "language", subject: "language", resolve: englishRequest,
    defaultLength: null, lessonMinutes: 5 },
  { id: "programming", version: 1, interactionModule: "computing", subject: "computing", resolve: programmingRequest,
    defaultLength: null, lessonMinutes: 5 },
] as const satisfies readonly SubjectModule[];

export const subjectDefinition = (id?: string) => subjectModules.find(module => module.id === id);

export function detectSubjectModule(request: string) {
  for (const module of subjectModules) {
    const profile = module.resolve(request);
    if (profile) return profile;
  }
  return undefined;
}
