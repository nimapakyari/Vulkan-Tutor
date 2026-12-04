import { arrayAssessmentSize, arrayAssessmentUpdate, arrayAssessmentVersion } from "../../../../shared/contracts/programmingAssessment.ts";
import { InputError, readBody, sendJson } from "../../../http/transport.mjs";
import { arrayChapterVersion } from "./referenceChapter.mjs";

const localized = (english, persian, language) => language === "fa" ? persian : english;

export function arrayAssessmentItems(language) {
  const write = (english, persian) => localized(english, persian, language);
  const firstMatch = [8, 3, 7, 3, 6];
  const insert = [11, 24, 35, 44];
  const missing = [2, 5, 9, 1, 6];
  const withSpareCapacity = [15, 20, 25, 30, 40];
  return [
    { question: { id: "first-match", lessonPosition: 8, kind: "cell", values: firstMatch,
      skill: write("First match", "اولین تطابق"),
      prompt: write("Search from left to right. Select the index a search should return for 3.", "از چپ به راست جست‌وجو کن. اندیسی را انتخاب کن که جست‌وجو برای عدد ۳ برمی‌گرداند.") },
    key: firstMatch.indexOf(3),
    explanation: write("The first 3 is at index 1. The search stops there, even though index 3 also holds a 3.", "اولین ۳ در اندیس ۱ است. جست‌وجو همان‌جا متوقف می‌شود، حتی اگر اندیس ۳ هم مقدار ۳ داشته باشد.") },
    { question: { id: "loop-bound", lessonPosition: 6, kind: "choice", skill: write("Loop bounds", "مرز حلقه"),
      prompt: write("A loop starts at i = 0 and adds 1 after every iteration. Which condition visits every valid index, even when the array is empty?", "حلقه از اندیس صفر شروع می‌کند و در هر تکرار یکی جلو می‌رود. کدام شرط فقط و تمام اندیس‌های معتبر را بررسی می‌کند، حتی برای آرایهٔ خالی؟"),
      options: [{ id: "inclusive", label: "i <= values.length" }, { id: "short", label: "i < values.length - 1" },
        { id: "exclusive", label: "i < values.length" }] },
    key: "exclusive",
    explanation: write("The last valid index is length − 1. A strict comparison stops at length and runs zero times for an empty array.", "آخرین اندیس معتبر یکی کمتر از طول است. شرط کوچک‌تر از طول، دقیقاً قبل از اندیس نامعتبر می‌ایستد و برای آرایهٔ خالی هیچ بار اجرا نمی‌شود.") },
    { question: { id: "shift-order", lessonPosition: 13, kind: "order", values: insert, skill: write("Insertion order", "ترتیب جابه‌جایی برای درج"),
      prompt: write("There is room for one more item. To insert at index 1, select the source cells in the order you would shift them one cell to the right.", "برای یک عنصر دیگر جا هست. برای درج در اندیس ۱، خانه‌های مبدأ را به ترتیب جابه‌جایی به راست انتخاب کن.") },
    key: insert.map((_, index) => index).slice(1).reverse(),
    explanation: write("Move index 3 first, then 2, then 1. Starting on the right leaves an empty destination at each step.", "اول اندیس ۳، سپس ۲ و در پایان ۱ جابه‌جا می‌شوند. شروع از سمت راست مقصد هر جابه‌جایی را خالی نگه می‌دارد.") },
    { question: { id: "absent-target", lessonPosition: 11, kind: "number", values: missing, skill: write("Work of a failed search", "هزینهٔ جست‌وجوی ناموفق"),
      prompt: write("A linear search is looking for 12. How many comparisons does it make before reporting that 12 is absent?", "جست‌وجوی خطی دنبال ۱۲ است. پیش از اعلام اینکه ۱۲ وجود ندارد، چند مقایسه انجام می‌شود؟") },
    key: missing.length,
    explanation: write("The search compares 12 with each of the five values before returning an absent result.", "جست‌وجو ۱۲ را با هر پنج مقدار آرایه مقایسه می‌کند و بعد نتیجهٔ «پیدا نشد» را برمی‌گرداند.") },
    { question: { id: "insertion-cost", lessonPosition: 16, kind: "number", values: withSpareCapacity, skill: write("Cost of inserting at the front", "هزینهٔ درج در ابتدای آرایه"),
      prompt: write("This array has space for one more value. How many more existing elements must move when inserting at the front instead of appending?", "آرایه برای یک مقدار دیگر ظرفیت دارد. درج در ابتدا چند عنصر موجود را بیشتر از افزودن به انتها جابه‌جا می‌کند؟") },
    key: withSpareCapacity.length,
    explanation: write("Appending with spare capacity moves zero existing elements. Inserting at the front shifts all five to the right.", "با ظرفیت خالی، افزودن به انتها هیچ عنصر موجودی را جابه‌جا نمی‌کند. درج در ابتدا هر پنج عنصر را به راست منتقل می‌کند.") },
  ];
}

const emptySession = () => ({ revision: 0, position: 0, answers: Array(arrayAssessmentSize).fill(null), result: null });

function accepts(question, answer) {
  if (answer === null) return true;
  switch (question.kind) {
    case "cell": return Number.isInteger(answer) && answer >= 0 && answer < question.values.length;
    case "order": return Array.isArray(answer) && answer.every(index => index < question.values.length);
    case "number": return typeof answer === "number";
    case "choice": return question.options.some(option => option.id === answer);
  }
}

export function gradeArrayAssessment(items, answers) {
  return items.map(({ key, explanation }, index) => ({
    correct: Array.isArray(key) ? Array.isArray(answers[index]) &&
      key.length === answers[index].length && key.every((part, position) => answers[index][position] === part) :
      key === answers[index],
    explanation,
  }));
}

export async function programmingAssessmentRoutes({ request, response, url, store }) {
  const match = /^\/api\/course\/([^/]+)\/programming-assessment\/([^/]+)$/.exec(url.pathname);
  if (!match || (request.method !== "GET" && request.method !== "POST")) return false;
  const courseId = decodeURIComponent(match[1]);
  const chapterId = decodeURIComponent(match[2]);
  const course = store.course(courseId);
  if (course?.subjectModule?.id !== "programming" || course.subjectModule.track !== "arrays" || chapterId !== course.id + ":1") {
    return sendJson(response, 404, { error: "This chapter assessment is unavailable." });
  }
  if (course.referenceChapter !== arrayChapterVersion) {
    return sendJson(response, 404, { error: "This chapter assessment is unavailable." });
  }
  const courseView = store.courseView(course.id);
  const scope = courseView.lessons.filter(lesson => lesson.chapter?.id === chapterId).toReversed();
  if (scope.length < 16) {
    return sendJson(response, 409, { error: "The assessment will be available when the array chapter is ready." });
  }
  const language = course.teachingLanguage;
  const items = arrayAssessmentItems(language);
  const record = store.programmingAssessments;
  const current = record.read(course.id, chapterId, arrayAssessmentVersion) ?? emptySession();
  const reply = (session) => sendJson(response, 200, { version: arrayAssessmentVersion, language,
    questions: items.map(({ question }) => question), session: {
      ...session,
      result: session.result?.map((result, index) => ({ ...result, expected: items[index].key })) ?? null,
    } });
  if (request.method === "GET") return reply(current);

  const update = arrayAssessmentUpdate.parse(await readBody(request));
  if (update.revision !== current.revision || current.result) {
    return sendJson(response, 409, { error: "This assessment changed in another window. Reopen it to get the saved version." });
  }
  if (update.answers.some((answer, index) => !accepts(items[index].question, answer)) ||
      (update.submit && update.answers.some(answer => answer === null || (Array.isArray(answer) && !answer.length)))) {
    throw new InputError("Check your answers and try again.");
  }
  const session = { revision: current.revision + 1, position: update.position, answers: update.answers,
    result: update.submit ? gradeArrayAssessment(items, update.answers) : null };
  return record.save(course.id, chapterId, arrayAssessmentVersion, session) ? reply(session) :
    sendJson(response, 409, { error: "This assessment changed in another window. Reopen it to get the saved version." });
}
