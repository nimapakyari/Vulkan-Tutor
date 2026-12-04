import { z } from "zod";

export const programmingProfileSchema = z.strictObject({
  id: z.literal("programming"),
  version: z.literal(1),
  track: z.enum(["arrays", "general"]),
});

export type ProgrammingProfile = z.infer<typeof programmingProfileSchema>;

const arrays = /\b(?:array|arrays|arraylists?)\b|(?:^|[^\p{L}\p{M}])آرایه(?:[ -]?ها(?:ی)?|[ -]?ای)?(?=$|[^\p{L}\p{M}])/iu;
const arrayContext = /\b(?:json|numpy|tensors?|matrices|matrix|multidimensional|typed arrays?|php|awk|bash|vba|excel|spreadsheet|antenna|solar|disk|radar|microphone|sort(?:ing)?|binary search|linked lists?|hash tables?|heaps?|trees?|graphs?|queues?|stacks?|object[- ]oriented|associative arrays?)\b|نامپای|ماتریس|چند[ -]?بعدی|اکسل|آنتن|خورشیدی|رادار|مرتب[ -]?سازی|جست[ -]?وجوی دودویی|لیست پیوندی|جدول هش|(?:^|[^\p{L}\p{M}])(?:درخت|گراف|پشته|صف)(?:[ -]?ها(?:ی)?)?(?=$|[^\p{L}\p{M}])/iu;
const technical = /\b(?:programming|cod(?:e|ing)|debug(?:ger|ging)?|algorithms?|data structures?|computer science|compilers?|parsers?|(?:context[- ]free|formal) grammar|backend|back[- ]end|frontend development|apis?|database(?:s)?|sql|distributed systems?|system design|software (?:design|architecture|engineering)|operating systems?|web development|cybersecurity|application security|web security|network security|secure (?:coding|backend|software)|computer architecture|embedded systems?|microcontrollers?|arduino|firmware|cpu|machine learning|deep learning|neural networks?|data engineering|python|javascript|typescript|rust|golang|java|kotlin|swift|ruby|html|css)\b|(?:^|[^\p{L}\p{N}])(?:c\+\+|c#)(?=$|[^\p{L}\p{N}])|برنامه[ -]?نویسی|کد[ -]?نویسی|ساختار[ -]?(?:های[ -]?)?داده|الگوریتم|بک[ -]?اند|فرانت[ -]?اند|پایگاه[ -]?داده|دیتابیس|امنیت[ -]?(?:سایبری|نرم[ -]?افزار|وب|شبکه)|سکیوریتی|سیستم[ -]?دیزاین|طراحی[ -]?سیستم|معماری[ -]?(?:نرم[ -]?افزار|کامپیوتر)|علوم[ -]?کامپیوتر|کامپایلر|آردوینو|میکروکنترلر|فریمور|یادگیری[ -]?(?:ماشین|عمیق)|هوش[ -]?مصنوعی|شبکه[ -]?(?:های[ -]?)?عصبی|پایتون|جاوا(?:[ -]?اسکریپت)?|تایپ[ -]?اسکریپت/iu;
const nonTechnical = /\b(?:monty python|python snake|swift bird|taylor swift|(?:antenna|solar|disk|radar|microphone) arrays?)\b|آرایه[ -]?(?:های[ -]?)?ادبی|آرایه[ -]?(?:های[ -]?)?خورشیدی|آرایه[ -]?(?:های[ -]?)?آنتن/iu;
const computingSpecialties = [
  /\b(?:frontend|front[- ]end (?:architecture|design|development|engineering|layout|testing)|responsive (?:design|layout|web))\b/iu,
  /\b(?:artificial intelligence|generative ai|ai (?:engineering|models?|programming)|model fitting|course on ai)\b|\b(?:learn|study|teach)(?: me)? ai\b/iu,
  /\bRAG\b/u,
  /\b(?:mcp|llms?|model context protocol|retrieval[- ]augmented generation|embeddings?|vector search|model (?:training|evaluation)|rag (?:systems?|architecture|from scratch|for (?:complete )?beginners))\b|پروتکل بافت مدل|پروتکل زمینه مدل|تولید افزوده با بازیابی|جستجوی برداری|ارزیابی مدل[ -]?های زبانی/iu,
  /\b(?:computer hardware|digital logic|assembly language|machine code|processor registers?|register bits?|bit[- ]?masks?|bitwise operations?)\b|سخت[ -]?افزار|منطق دیجیتال|ماسک بیتی/iu,
  /\bgo (?:language|programming|compiler|syntax|generics|goroutines?)\b|\b(?:learn|study|teach me) go(?=$|[.!?]| (?:from scratch|for (?:complete )?beginners)\b)|(?:زبان|گرامر) گو(?![\p{L}\p{M}])/iu,
];

export function programmingRequest(request: string): ProgrammingProfile | undefined {
  const topic = request.normalize("NFKC").replace(/[\u200c\u200d]/gu, " ").replace(/\s+/gu, " ");
  if (nonTechnical.test(topic)) return;
  const hasArray = arrays.test(topic);
  if (!hasArray && !technical.test(topic) && !computingSpecialties.some(pattern => pattern.test(topic))) return;
  return { id: "programming", version: 1, track: hasArray && !arrayContext.test(topic) ? "arrays" : "general" };
}
