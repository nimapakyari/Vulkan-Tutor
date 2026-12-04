import { z } from "zod";

export const teachingLanguageSchema = z.enum(["en", "fa"]);
export type TeachingLanguage = z.infer<typeof teachingLanguageSchema>;

const englishMedium = /(?<!\bnot )\b(?:in|using|translated into) (?:the )?english\b|(?<![\p{L}\p{M}])به[ \u200c]+(?:زبان[ \u200c]+)?انگلیسی(?![\p{L}\p{M}])/iu;
const persianMedium = /(?<!\bnot )\b(?:in|using|translated into) (?:the )?(?:persian|farsi)\b(?! +(?:grammar|history|literature|vocabulary|pronunciation)\b)|(?<![\p{L}\p{M}])به[ \u200c]+(?:زبان[ \u200c]+)?فارسی(?![\p{L}\p{M}]| +(?:نباشد|ننویس|نگو)(?![\p{L}\p{M}]))/iu;

export function resolveTeachingLanguage(request = "", explicit?: TeachingLanguage): TeachingLanguage {
  if (explicit) return explicit;
  const text = request.normalize("NFKC").replace(/\s+/gu, " ");
  return persianMedium.test(text) && !englishMedium.test(text) ? "fa" : "en";
}
