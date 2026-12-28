const definitions = [
  ["en", "English", "انگلیسی"], ["fr", "French", "français", "فرانسوی", "فرانسه"],
  ["de", "German", "Deutsch", "آلمانی"], ["es", "Spanish", "español", "اسپانیایی"],
  ["it", "Italian", "italiano", "ایتالیایی"], ["pt", "Portuguese", "português", "پرتغالی"],
  ["ar", "Arabic", "العربية", "عربی"], ["fa", "Persian", "Farsi", "فارسی"],
  ["tr", "Turkish", "Türkçe", "ترکی"], ["ru", "Russian", "русский", "روسی"],
  ["ja", "Japanese", "日本語", "ژاپنی"], ["ko", "Korean", "한국어", "کره‌ای", "کره ای"],
  ["zh", "Chinese", "Mandarin", "中文", "普通话", "汉语", "漢語", "چینی", "ماندارین"],
  ["yue", "Cantonese", "廣東話", "粤语", "کانتونی"], ["nl", "Dutch", "Nederlands", "هلندی"],
  ["sv", "Swedish", "svenska", "سوئدی"], ["da", "Danish", "dansk", "دانمارکی"],
  ["no", "Norwegian", "norsk", "نروژی"], ["fi", "Finnish", "suomi", "فنلاندی"],
  ["el", "Greek", "ελληνικά", "یونانی"], ["he", "Hebrew", "עברית", "عبری"],
  ["hi", "Hindi", "हिन्दी", "हिंदी", "هندی"], ["ur", "Urdu", "اردو"],
  ["bn", "Bengali", "Bangla", "বাংলা", "بنگالی"], ["pa", "Punjabi", "ਪੰਜਾਬੀ", "پنجابی"],
  ["ta", "Tamil", "தமிழ்", "تامیلی"], ["vi", "Vietnamese", "tiếng Việt", "ویتنامی"],
  ["th", "Thai", "ภาษาไทย", "تایلندی"], ["id", "Indonesian", "Bahasa Indonesia", "اندونزیایی"],
  ["ms", "Malay", "Bahasa Melayu", "مالایی"], ["fil", "Filipino", "Tagalog", "تاگالوگ"],
  ["pl", "Polish", "polski", "لهستانی"], ["uk", "Ukrainian", "українська", "اوکراینی"],
  ["cs", "Czech", "čeština", "چکی"], ["sk", "Slovak", "slovenčina"],
  ["ro", "Romanian", "română", "رومانیایی"], ["hu", "Hungarian", "magyar", "مجاری"],
  ["hr", "Croatian", "hrvatski"], ["sr", "Serbian", "srpski", "српски"],
  ["bg", "Bulgarian", "български", "بلغاری"], ["hy", "Armenian", "հայերեն", "ارمنی"],
  ["ka", "Georgian", "ქართული", "گرجی"], ["az", "Azerbaijani", "azərbaycanca", "آذری"],
  ["ku", "Kurdish", "Kurdî", "کردی"], ["ps", "Pashto", "پښتو", "پشتو"],
  ["sw", "Swahili", "Kiswahili", "سواحیلی"], ["af", "Afrikaans"], ["am", "Amharic", "አማርኛ"],
  ["ca", "Catalan", "català"], ["eu", "Basque", "euskara"], ["ga", "Irish", "Gaeilge"],
  ["cy", "Welsh", "Cymraeg"], ["is", "Icelandic", "íslenska"],
  ["la", "Latin", "lingua latina", "لاتین"], ["eo", "Esperanto", "اسپرانتو"],
] as const;

const languageNames = new Intl.DisplayNames(["en"], { type: "language", fallback: "none" });
const displayNames = new Map<string, string>(definitions.map(([code, name]) => [code, name]));
const alphabet = [..."abcdefghijklmnopqrstuvwxyz"];
const additionalNames = alphabet.flatMap(first => alphabet.flatMap(second => {
  const code = first + second;
  const name = displayNames.has(code) ? undefined : languageNames.of(code);
  return name && Intl.getCanonicalLocales(code)[0] === code ? [{ code, name }] : [];
}));
const aliases = [...additionalNames, ...definitions.flatMap(([code, ...names]) => names.map(name => ({ code, name })))];
const nameMap = new Map(aliases.map(({ code, name }) => [name.toLowerCase(), code]));
const languageWord = "[\\p{Script=Latin}\\p{Script=Cyrillic}\\p{Script=Greek}\\p{Script=Arabic}\\p{M}]";
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const namedLanguage = new RegExp(
  `(?<!${languageWord})(?:${aliases.map(({ name }) => name).sort((a, b) => b.length - a.length)
    .map(escapeRegex).join("|")})(?!${languageWord})`, "giu",
);

export const englishStudyLanguage = "en";

export function studyLanguageName(code: string) {
  return displayNames.get(code) ?? (/^[a-z]{2,3}$/u.test(code) ? languageNames.of(code) : undefined) ?? code;
}

export function profileStudyLanguage(profile?: { targetLanguage?: string } | null) {
  return profile?.targetLanguage ?? englishStudyLanguage;
}

const instructionMedium = /\b(?:in|using|written in|explain in|translated into)\s+(?:the\s+)?$|(?<![\p{L}\p{M}])به[ \u200c]+(?:زبان[ \u200c]+)?$/iu;
const learningVerb = /\b(?:learn(?:ing)?|study(?:ing)?|teach(?:ing)?|practi[cs](?:e|ing)|improv(?:e|ing)|speak(?:ing)?|writ(?:e|ing)|read(?:ing)?|understand|start|beginner|conversational|spoken|business)\s+(?:(?:me|my|some|basic|in|the|to|speak|write|read|business|everyday|conversational|practical)\s+){0,4}$|(?:آموزش|یادگیری|مکالم[هة]|تمرین|تقویت|گرامر|واژگان|کورس|دوره|زبان)(?:\s+زبان)?\s*$/iu;
const languageTopic = /^\s*(?:language|classes?|courses?|lessons?|basics|grammar|vocab(?:ulary)?|pronunciation|tenses?|writing|speaking|reading|verbs?|sentences?|conversation|fluency|collocations?|script|alphabet|numbers?|spelling|honorifics?|for\s+(?:travel|work|beginners|conversation|[\p{L}\p{M}-]+\s+speakers?)|(?:A[12]|B[12]|C[12])\b|(?:روزمره|عمومی|گرامر|مکالم[هة]|حرف زدن|تمرین|واژه|یاد\s*بگیر|صحبت|نوشتن|تلفظ))/iu;
const otherSubject = /^\s+(?:history|literature|cuisine|cooking|politics|geography|art|music|culture|revolution|empire|economics|bread|food|cinema|colonialism|architecture|press|philosophy|laws?|war|football|government|cars?|painting|poetry)\b/iu;
const goalAfter = /^\s*(?:نمی[‌ ]?(?:دونم|دانم|فهمم)|بلد\s+نیستم|یاد\s*بگیر|رو\s+یاد|(?:را|رو)\s+تمرین|یادم\s+بده|(?:رو|را)\s+آموزش)/u;
const requestTail = /^\s*(?:[.!?,؟،:]|$|(?:at|from|for|in|to|with|and|through|by|as)\b|(?:در|برای|از|با|تا|و|به)\s)/iu;
const languageTopicBefore = /\b(?:grammar|vocab(?:ulary)?|pronunciation|tenses?|writing|speaking|verbs?|sentences?|conversation|fluency|language)\s+(?:(?:of|in|for)\s+)?$/iu;
const proficiencyBefore = /\b(?:from\s+)?[ABC][12](?:\s+(?:to|–|-)\s*[ABC][12])?\s*$/iu;
const nativeStudyBefore = /\b(?:apprends?(?:-moi)?|apprendre|étudier|pratiquer|aprender|estudiar|practicar|aprend[ea]r?|estudar|imparare|studiare|lernen|üben)\s+(?:(?:le|la|el|o|il|un peu de|algo de|a falar|a hablar)\s+)?$|(?:изучаю|изучать|научи меня|хочу выучить|تعلم|أتعلّم|أتعلم|أريد تعلم)\s*$/iu;
const nativeStudyAfter = /^\s*(?:lernen\b|üben\b|sprechen\b|gramática\b|Grammatik\b|会話|文法|を(?:学|勉強|練習)|(?:를|을)\s*(?:배우|공부|연습)|(?:课|課|口语|口語|语法|語法))/iu;
const nonLatinStudyPrefix = /(?:学|學|学习|學習|练习|練習)\s*$/u;

export function detectNamedStudyLanguage(request: string) {
  const plain = request.normalize("NFKC");
  for (const match of plain.matchAll(namedLanguage)) {
    const before = plain.slice(0, match.index);
    const after = plain.slice(match.index + match[0].length);
    const studiesLanguageTopic = languageTopicBefore.test(before);
    if (otherSubject.test(after) || (instructionMedium.test(before) && !studiesLanguageTopic)) continue;
    if (languageTopic.test(after) || studiesLanguageTopic || proficiencyBefore.test(before) ||
      goalAfter.test(after) || nativeStudyAfter.test(after) || nativeStudyBefore.test(before) ||
      nonLatinStudyPrefix.test(before) || (learningVerb.test(before) && requestTail.test(after)) ||
      (!before.trim() && /^[\s.!?؟]*$/u.test(after))) {
      return nameMap.get(match[0].toLowerCase());
    }
  }
  return undefined;
}
