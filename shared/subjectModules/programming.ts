import { z } from "zod";

export const programmingProfileSchema = z.strictObject({
  id: z.literal("programming"),
  version: z.literal(1),
  track: z.enum(["arrays", "general"]),
});

export type ProgrammingProfile = z.infer<typeof programmingProfileSchema>;

const arrays = /\b(?:array|arrays|arraylists?)\b|(?:^|[^\p{L}\p{M}])آرایه(?:[ -]?ها(?:ی)?|[ -]?ای)?(?=$|[^\p{L}\p{M}])/iu;
const arrayContext = /\b(?:json|numpy|tensors?|matrices|matrix|multidimensional|typed arrays?|php|awk|bash|vba|excel|spreadsheet|antenna|solar|disk|radar|microphone|sort(?:ing)?|binary search|linked lists?|hash tables?|heaps?|trees?|graphs?|queues?|stacks?|object[- ]oriented|associative arrays?)\b|نامپای|ماتریس|چند[ -]?بعدی|اکسل|آنتن|خورشیدی|رادار|مرتب[ -]?سازی|جست[ -]?وجوی دودویی|لیست پیوندی|جدول هش|(?:^|[^\p{L}\p{M}])(?:درخت|گراف|پشته|صف)(?:[ -]?ها(?:ی)?)?(?=$|[^\p{L}\p{M}])/iu;
const technical = /\b(?:programming|cod(?:e|ing)|debug(?:ger|ging)?|algorithms?|data structures?|computer science|compilers?|parsers?|(?:context[- ]free|formal) grammar|backend|back[- ]end|frontend development|apis?|database(?:s)?|sql(?:ite)?|distributed systems?|system design|software (?:design|architecture|engineering)|operating systems?|web development|cybersecurity|application security|web security|network security|secure (?:coding|backend|software)|computer architecture|embedded systems?|microcontrollers?|arduino|firmware|cpu|machine learning|deep learning|neural networks?|data engineering|python|javascript|typescript|rust|golang|java|kotlin|swift|ruby|html|css)\b|(?:^|[^\p{L}\p{N}])(?:c\+\+|c#)(?=$|[^\p{L}\p{N}])|برنامه[ -]?نویسی|کد[ -]?نویسی|ساختار[ -]?(?:های[ -]?)?داده|الگوریتم|بک[ -]?اند|فرانت[ -]?اند|پایگاه[ -]?داده|دیتابیس|امنیت[ -]?(?:سایبری|نرم[ -]?افزار|وب|شبکه)|سکیوریتی|سیستم[ -]?دیزاین|طراحی[ -]?سیستم|معماری[ -]?(?:نرم[ -]?افزار|کامپیوتر)|علوم[ -]?کامپیوتر|کامپایلر|آردوینو|میکروکنترلر|فریمور|یادگیری[ -]?(?:ماشین|عمیق)|هوش[ -]?مصنوعی|شبکه[ -]?(?:های[ -]?)?عصبی|پایتون|جاوا(?:[ -]?اسکریپت)?|تایپ[ -]?اسکریپت/iu;
const nonTechnical = /\b(?:monty python|python snake|swift bird|taylor swift|(?:antenna|solar|disk|radar|microphone) arrays?)\b|آرایه[ -]?(?:های[ -]?)?ادبی|آرایه[ -]?(?:های[ -]?)?خورشیدی|آرایه[ -]?(?:های[ -]?)?آنتن/iu;
const problemSolving = /\b(?:leet[ -]?code|competitive programming|dynamic programming|big[ -]?o notation|coding interview|technical interview for (?:software|developer)|two pointers|sliding window algorithm|backtracking|disjoint sets?|topological sort)\b|لیت[ ]?کد|مصاحبه[ ی]*(?:فنی نرم افزار|کدنویسی)|برنامه نویسی پویا/iu;
const focusedTopics = /\b(?:binary search|merge sort|quicksort|insertion sort|dijkstra(?:'s)? algorithm|memoization|sliding window algorithm|two pointers|useState|useEffect|useMemo|useCallback|useRef|RAII|move semantics|smart pointers?|lambda expressions?)\b|جست(?: و )?جوی? دودویی|مرتب سازی ادغامی|پنجره لغزان/iu;
const computingSpecialties = [
  /\b(?:swiftui|uikit|xcode|swiftdata|jetpack compose|android studio|flutter|core data framework|appkit|combine framework)\b|\b(?:ios|android|macos|watchos|visionos|mobile) (?:apps?|programming|dev(?:elopment)?|interviews?|concurrency|architecture|engineer(?:ing)?|widgets?|from scratch)\b|^(?:learn |teach me )?ios[.!?]?$|(?:اپلیکیشن|اپ|توسعه) (?:برای )?(?:ios|اندروید|آی ?او ?اس)|سویفت ?یو ?آی|سوئیفت ?یو ?آی/iu,
  /\b(?:assembly programming|x86[- ]64|arm64|risc-v|fpga|verilog|vhdl|logic gates?|rtos|digital circuits?|cuda kernels?|gpu programming|parallel computing|computer networks?|network programming|operating system kernels?|graphics programming|game development|shader programming|webassembly|design patterns?|unit testing|query optimization|postgresql|mongodb|redis|kafka|graphql|websockets?|fastapi|django|node\.js|vue\.js|next\.js)\b|اسمبلی|مدار منطقی|مدارهای منطقی|شبکه های کامپیوتری|برنامه نویسی موازی|پردازش موازی|سیستم عامل|ساخت بازی/iu,
  /\b(?:data analysis|data analytics|data wrangling|data pipelines?|grouped aggregation|dataframes?|pandas)\b|تحلیل داده/iu,
  /\b(?:linux|unix|git|docker|kubernetes|devops|shell scripting|command line|bash (?:scripts?|scripting|pipelines?|commands?|shell|basics)|react (?:search|rendering|effects?|reducers?))\b|\b(?:learn|teach me|study) bash\b|لینوکس|داکر|کوبِ?رنتیز|گیت و گیت هاب|بش اسکریپت/iu,
  /\b(?:big[- ]o|time complexity|binary (?:search )?trees?|linked lists?|hash maps?|breadth.first search|depth.first search|graph traversal|prefix sums?|sorting algorithms?)\b|پیچیدگی زمانی|درخت دودویی|لیست پیوندی/iu,
  /\b(?:tiny gpt|gpt (?:model|from scratch)|train (?:a |my )?(?:tiny )?gpt)\b/iu,
  focusedTopics,
  /\b(?:master|complete|comprehensive|senior|advanced|beginner) react\b|\breact (?:course|zero to|از صفر|from (?:zero|beginner)|framework|masterclass|for (?:developers|interviews)|to (?:advanced|senior))\b|ریکت|سی پلاس پلاس/iu,
  problemSolving,
  /\b(?:data science|pandas dataframe|numpy|pytorch|large language models?|self[- ]attention|transformer architecture|react(?:\.js|js| native| hooks?| components?| apps?| applications?| state| router| development)|useState|useEffect|jsx)\b|(?:^|\b(?:learn|study|teach me|course (?:on|in)) )react(?:$|[.!?]| from scratch| for beginners| mastery| by building| and | with )|ری[ ‌]?اکت|علم داده|علوم داده|مدل[ ‌]?های زبانی بزرگ/iu,
  /\b(?:frontend|front[- ]end (?:architecture|design|development|engineering|layout|testing)|responsive (?:design|layout|web))\b/iu,
  /\b(?:artificial intelligence|generative ai|ai (?:engineering|models?|programming)|model fitting|course on ai)\b|\b(?:learn|study|teach)(?: me)? ai\b/iu,
  /\bRAG\b/u,
  /\b(?:mcp|llms?|model context protocol|retrieval[- ]augmented generation|embeddings?|vector search|model (?:training|evaluation)|rag (?:systems?|architecture|from scratch|for (?:complete )?beginners))\b|پروتکل بافت مدل|پروتکل زمینه مدل|تولید افزوده با بازیابی|جستجوی برداری|ارزیابی مدل[ -]?های زبانی/iu,
  /\b(?:computer hardware|digital logic|assembly language|machine code|processor registers?|register bits?|bit[- ]?masks?|bitwise operations?)\b|سخت[ -]?افزار|منطق دیجیتال|ماسک بیتی/iu,
  /\bgo (?:language|programming|compiler|syntax|generics|goroutines?)\b|\b(?:learn|study|teach me) go(?=$|[.!?]| (?:from scratch|for (?:complete )?beginners)\b)|(?:زبان|گرامر) گو(?![\p{L}\p{M}])/iu,
];

const normalize = (request: string) => request.normalize("NFKC").replace(/[\u200c\u200d]/gu, " ").replace(/\s+/gu, " ").trim();

export function programmingRequest(request: string): ProgrammingProfile | undefined {
  const topic = normalize(request);
  if (nonTechnical.test(topic)) return;
  const hasArray = arrays.test(topic);
  if (!hasArray && !technical.test(topic) && !computingSpecialties.some(pattern => pattern.test(topic))) return;
  return { id: "programming", version: 1, track: hasArray && !arrayContext.test(topic) && !problemSolving.test(topic) ? "arrays" : "general" };
}

// Infer a study scope only from the requested outcome. A named language may
// simply be the tool for one exercise, e.g. "binary search in C++".
export function programmingScope(request: string) {
  const text = normalize(request);
  if (/\b(?:brief overview|one short explanation|quick (?:course|lesson|overview|intro)|short course|single concept|one concept)\b|مرور سریع|دوره کوتاه/iu.test(text)) return "focused";
  const progression = /\b(?:zero|beginner|scratch|basics?|foundations?|fundamentals?)\b.{0,48}\b(?:to|through) (?:an? )?(?:early |upper )?(?:intermediate|advanced|expert|professional|senior|job[- ]ready)|از (?:صفر|مبتدی|پایه).{0,24}تا (?:سطح )?(?:متوسط|پیشرفته|حرفه ای|سنیور)/iu;
  const professional = /\b(?:senior|expert|advanced|professional|mastery|job[- ]ready)\b|سنیور|حرفه ای|پیشرفته/iu;
  const curriculum = /\b(?:comprehensive|complete(?! (?:beginner|novice|the|a)\b)|master|curriculum|bootcamp|roadmap|full course|zero to hero)\b|صفر تا صد|دوره کامل|جامع/iu;
  const sequence = progression.test(text);
  if (focusedTopics.test(text) && !sequence && !/\b(?:including|covering|curriculum|roadmap)\b|از جمله/iu.test(text)) return "focused";
  if (sequence || curriculum.test(text) || /\b(?:to senior|mastery|job[- ]ready)\b|تا سنیور/iu.test(text)) {
    return professional.test(text) ? "mastery" : "path";
  }
  if (/\b(?:sql(?:ite)?|algorithms?|data structures?|system design|leetcode|software engineering)\b|الگوریتم|ساختمان داده/iu.test(text) &&
      /\b(?:interviews?|job prep|production)\b|مصاحبه/iu.test(text)) return "path";
  // Building and evaluating a model entails several distinct skills even for a small model.
  if (/\b(?:gpt|llm|language model|transformer)\b|مدل زبانی/iu.test(text) &&
      /\b(?:build|implement|train)\b|بساز|ترین کنم/iu.test(text) &&
      /\b(?:from scratch|evaluate|from zero)\b|از صفر|ارزیابی/iu.test(text)) return "path";
}
