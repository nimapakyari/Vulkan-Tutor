import { arrayChapterCopy, arrayLessonCopy } from "./arrayCopy.mjs";

const scenarios = [
  {
    topic: "zero-index",
    guided: {
      input: { values: [4, 8, 1, 6], target: 1 },
      en: ["Find a labeled cell", "Select the cell that holds 1. Which index labels it?"],
      fa: ["پیدا کردن شمارهٔ خانه", "خانهٔ حاوی مقدار ۱ را انتخاب کن. اندیسش چند است؟"],
    },
    transfer: {
      input: { values: [16, 23, 8, 10, 7], target: 10 },
      en: ["Locate a reading", "A register contains the reading 10. Select the cell by its zero-based index."],
      fa: ["جایگاه یک اندازه‌گیری", "اندازه‌گیری ۱۰ در این آرایه ثبت شده است. خانهٔ آن را با اندیسِ شروع‌شونده از صفر انتخاب کن."],
    },
  },
  {
    topic: "read",
    guided: {
      input: { values: [5, 14, 6], index: 1 },
      en: ["Read a cell", "Which value does a[1] return?"],
      fa: ["خواندن یک خانه", "عبارت a[1] چه مقداری برمی‌گرداند؟"],
    },
    transfer: {
      input: { values: [0, 9, 9, 21], index: 3 },
      en: ["Predict a lookup", "A program looks up a[3] in this list of readings. Choose the value it gets."],
      fa: ["پیش‌بینی نتیجهٔ خواندن", "برنامه عبارت a[3] را روی این فهرست اندازه‌گیری‌ها می‌خواند. مقدار نتیجه را انتخاب کن."],
    },
  },
  {
    topic: "overwrite",
    guided: {
      input: { values: [3, 5, 8, 11], index: 2, value: 13 },
      en: ["Change one cell", "Select the cell to update with a[2] = 13."],
      fa: ["تغییر یک خانه", "خانه‌ای را انتخاب کن که دستور a[2] = 13 مقدار آن را عوض می‌کند."],
    },
    transfer: {
      input: { values: [17, 4, 17], index: 0, value: -2 },
      en: ["Correct a reading", "The first reading should be −2. Choose the cell affected by a[0] = −2."],
      fa: ["اصلاح یک اندازه‌گیری", "مقدار اندازه‌گیری اول باید منفی ۲ باشد. خانه‌ای را انتخاب کن که با a[0] = -2 تغییر می‌کند."],
    },
  },
  {
    topic: "last-index",
    guided: {
      input: { values: [8, 10, 6, 12, 4], capacity: 7 },
      en: ["Find the occupied end", "Select the last occupied index from the array length, including only the stored values."],
      fa: ["پیدا کردن آخرین خانهٔ پُر", "آخرین اندیس معتبر را از روی طول آرایه انتخاب کن. فقط مقدارهای ذخیره‌شده را در طول حساب کن."],
    },
    transfer: {
      input: { values: [31, 31] },
      en: ["Find the end despite repeats", "Both entries hold 31. Use the number of entries to select the last valid index."],
      fa: ["آخرین اندیس با مقادیر تکراری", "مقدار هر دو عضو ۳۱ است. از تعداد اعضا استفاده کن و آخرین اندیس معتبر را انتخاب کن."],
    },
  },
  {
    topic: "empty",
    guided: {
      input: { values: [], capacity: 0 },
      en: ["Check before reading", "No values have been loaded. Is there a valid first cell to read?"],
      fa: ["بررسی پیش از خواندن", "هنوز هیچ مقداری بارگذاری نشده است. آیا خانهٔ اولی برای خواندن وجود دارد؟"],
    },
    transfer: {
      input: { values: [], capacity: 4 },
      en: ["Distinguish space from data", "Four slots were reserved but nothing has been stored. Decide whether index 0 can be read."],
      fa: ["فضای رزروشده و عضو موجود", "چهار خانه رزرو شده‌اند و هنوز هیچ مقداری ذخیره نشده است. مشخص کن آیا خواندن اندیس صفر معتبر است."],
    },
  },
  {
    topic: "loop-bound",
    guided: {
      input: { values: [4, 6, 9] },
      en: ["Set the loop boundary", "The loop starts at 0. Choose the bound in i < ? so all three occupied cells are visited."],
      fa: ["تعیین مرز حلقه", "حلقه از اندیس صفر شروع می‌شود. در شرط i < ?، مرز را طوری تعیین کن که هر سه خانهٔ پُر خوانده شوند."],
    },
    transfer: {
      input: { values: [], capacity: 2 },
      en: ["Test the empty case", "The loop starts at 0 on an empty buffer. Choose the bound that prevents every read attempt."],
      fa: ["آزمون ورودی خالی", "حلقه از اندیس صفر روی یک بافر خالی شروع می‌شود. مرزی را انتخاب کن که حلقه هیچ خانه‌ای را نخواند."],
    },
  },
  {
    topic: "traversal",
    guided: {
      input: { values: [6, 14, 5, 12], index: 2 },
      en: ["Track the next index", "Two steps finished. Which index will the traversal visit next?"],
      fa: ["پیدا کردن اندیس بعدی", "دو گام تمام شده است. پیمایش در گام بعد به کدام اندیس می‌رسد؟"],
    },
    transfer: {
      input: { values: [3, 8, 2, 5, 1], index: 4 },
      en: ["Resume a partial scan", "The traversal paused after four reads and increments of i. Select the next cell on resume."],
      fa: ["ادامهٔ یک پیمایش نیمه‌کاره", "پیمایش پس از چهار بار خواندن و افزایش i متوقف شده است. خانهٔ گام بعد را انتخاب کن."],
    },
  },
  {
    topic: "first-match",
    guided: {
      input: { values: [2, 7, 7, 9], target: 7 },
      en: ["Find the earlier match", "Search from index 0. Select the index returned by the first-match search for 7."],
      fa: ["اولین جایگاه مقدار تکراری", "از اندیس صفر شروع کن. اندیسی را انتخاب کن که جست‌وجوی اولین تطابق برای ۷ برمی‌گرداند."],
    },
    transfer: {
      input: { values: [4, 9, 15, 2, 15], target: 15 },
      en: ["Resolve repeated matches", "Two readings have value 15. Choose the result when the search promises the first match."],
      fa: ["انتخاب بین دو تطابق", "دو اندازه‌گیری مقدار ۱۵ دارند. اگر جست‌وجو اولین تطابق را برگرداند، نتیجه کدام اندیس است؟"],
    },
  },
  {
    topic: "comparisons",
    guided: {
      input: { values: [5, 8, 3, 10], target: 3 },
      en: ["Count equality checks", "How many equality checks are made when searching for 3?"],
      fa: ["شمارش بررسی‌های برابری", "جست‌وجوی ۳ چند بار برابری مقدار یک خانه با هدف را بررسی می‌کند؟"],
    },
    transfer: {
      input: { values: [20, 1, 20, 4, 6], target: 20 },
      en: ["Include the successful check", "Predict the number of equality checks before this search for 20 stops."],
      fa: ["شمردن بررسی موفق", "پیش‌بینی کن جست‌وجوی ۲۰ تا لحظهٔ توقف چند بار برابری را بررسی می‌کند."],
    },
  },
  {
    topic: "early-stop",
    guided: {
      input: { values: [5, 2, 12, 3, 9], target: 12 },
      en: ["Find the stopping cell", "Choose the cell where a first-match search for 12 stops."],
      fa: ["پیدا کردن خانهٔ توقف", "خانه‌ای را انتخاب کن که جست‌وجوی اولین تطابق برای ۱۲ در آن متوقف می‌شود."],
    },
    transfer: {
      input: { values: [18, 8, 15, 0], target: 18 },
      en: ["Locate the stop", "Select the stopping cell when the search is asked to find 18."],
      fa: ["محل توقف جست‌وجو", "اگر هدف جست‌وجو ۱۸ باشد، جست‌وجو در کدام خانه متوقف می‌شود؟"],
    },
  },
  {
    topic: "absent-target",
    guided: {
      input: { values: [4, 9, 2], target: 7 },
      en: ["Read a completed search", "Choose the result of a first-match search for 7. The result is an index or −1 for no match."],
      fa: ["خواندن نتیجهٔ کامل جست‌وجو", "نتیجهٔ جست‌وجوی اولین تطابق برای ۷ را انتخاب کن. پاسخ یک اندیس یا منفی ۱ برای «پیدا نشد» است."],
    },
    transfer: {
      input: { values: [0, 8, 3, 0, 11], target: 5 },
      en: ["Report a missing reading", "The search uses −1 for no match. What should a search for the reading 5 return?"],
      fa: ["گزارش یک مقدار غایب", "قرارداد جست‌وجو برای «پیدا نشد» منفی ۱ است. جست‌وجوی مقدار ۵ باید چه نتیجه‌ای بدهد؟"],
    },
  },
  {
    topic: "append",
    guided: {
      input: { values: [12, 6, 4], capacity: 5, value: 19 },
      en: ["Fill the first free slot", "Select the slot that receives 19 when it is appended."],
      fa: ["پُر کردن اولین خانهٔ آزاد", "خانه‌ای را انتخاب کن که با افزودن ۱۹ به انتها، این مقدار را می‌گیرد."],
    },
    transfer: {
      input: { values: [0, 5, 2, 6], capacity: 5, value: 0 },
      en: ["Append a zero reading", "Append the new reading, 0. Select the slot without overwriting an existing reading."],
      fa: ["افزودن یک مقدار صفر", "مقدار جدید، صفر، را به انتها اضافه کن. خانه‌ای را انتخاب کن که مقدار قبلی آن از بین نرود."],
    },
  },
  {
    topic: "insert",
    guided: {
      input: { values: [8, 5, 11, 6], capacity: 6, index: 2, value: 14 },
      en: ["Make the first right shift", "To insert 14 at index 2, select the occupied cell whose value should move first."],
      fa: ["اولین جابه‌جایی به راست", "برای درج ۱۴ در اندیس ۲، خانه‌ای را انتخاب کن که مقدارش باید اول جابه‌جا شود."],
    },
    transfer: {
      input: { values: [5, 2, 4, 7, 19, 9], capacity: 7, index: 1, value: 12 },
      en: ["Open a slot near the start", "An item of value 12 belongs at index 1. Predict how many existing values move during insertion."],
      fa: ["باز کردن یک خانه نزدیک ابتدا", "عضو جدید با مقدار ۱۲ باید در اندیس ۱ قرار بگیرد. پیش‌بینی کن هنگام درج چند عضوِ موجود جابه‌جا می‌شوند."],
    },
  },
  {
    topic: "delete",
    guided: {
      input: { values: [9, 3, 5, 7, 2], index: 2 },
      en: ["Fill the first gap", "After deleting index 2, select the occupied cell whose value should move first."],
      fa: ["پُر کردن اولین جای خالی", "پس از حذف عضوِ اندیس ۲، خانه‌ای را انتخاب کن که مقدارش باید اول جابه‌جا شود."],
    },
    transfer: {
      input: { values: [10, 8, 6, 8, 12, 15], index: 1 },
      en: ["Remove by index", "Remove the item at index 1. Predict the number of moves needed to keep the surviving items in order."],
      fa: ["حذف بر اساس اندیس", "عضوِ اندیس ۱ را حذف کن. پیش‌بینی کن برای حفظ ترتیب اعضای باقی‌مانده چند جابه‌جایی لازم است."],
    },
  },
  {
    topic: "growth",
    guided: {
      input: { values: [3, 7], capacity: 2, value: 21 },
      en: ["Trace a buffer resize", "Append 21 to the full buffer. Predict the new capacity, then follow the copies before the final write."],
      fa: ["ردگیری بزرگ شدن بافر", "مقدار ۲۱ را به بافر پُر اضافه کن. ظرفیت جدید را پیش‌بینی کن و بعد کپی‌ها را تا نوشتن مقدار تازه دنبال کن."],
    },
    transfer: {
      input: { values: [16, 9, 0, 4], capacity: 4, value: 6 },
      en: ["Grow for another reading", "The four-slot buffer is full. Predict its capacity after appending 6 under the doubling rule."],
      fa: ["افزایش ظرفیت برای یک مقدار تازه", "بافر چهارخانه‌ای پُر است. پیش‌بینی کن با افزودن ۶ و قانون دو برابر شدن، ظرفیت چند خانه خواهد بود."],
    },
  },
  {
    topic: "cost",
    guided: {
      input: { values: [5, 12, 9, 8], index: 1, size: 6 },
      en: ["Compare moves on a chart", "For insertion at index 1, how many shifts are needed at the larger input size?"],
      fa: ["مقایسهٔ جابه‌جایی روی نمودار", "برای درج در اندیس ۱، در آرایهٔ بزرگ‌تر چند جابه‌جایی لازم است؟"],
    },
    transfer: {
      input: { values: [9, 3, 7, 0, 11], index: 2, size: 8 },
      en: ["Predict work at another size", "Both arrays have one spare slot. Predict the number of shifts for insertion at index 2 in the larger array."],
      fa: ["پیش‌بینی هزینه در اندازه‌ای تازه", "هر دو آرایه یک خانهٔ آزاد دارند. تعداد جابه‌جایی‌های درج در اندیس ۲ در آرایهٔ بزرگ‌تر را پیش‌بینی کن."],
    },
  },
];

function arrayRecipe(scenario, mode, lang) {
  const { topic, [mode]: round } = scenario;
  const [title, prompt] = round[lang];
  return { v: 1, kind: "array-lab", mode, lang, topic, title, prompt, ...round.input };
}

export function arrayChapterLessons(locale = "en") {
  const lang = /^fa(?:-|$)/i.test(locale) ? "fa" : "en";
  const { title, goal, objective } = arrayChapterCopy[lang];
  const lessons = scenarios.map(scenario => {
    const { skill: skillId, [lang]: copy } = arrayLessonCopy[scenario.topic];
    const recipes = [arrayRecipe(scenario, "guided", lang), arrayRecipe(scenario, "transfer", lang)];
    const [guided, transfer] = recipes;
    return {
      skillId,
      title: copy.title,
      objective: copy.objective,
      body: [copy.model, "<!-- any:practice 1 -->", copy.bridge, "<!-- any:practice 2 -->"].join("\n\n"),
      scenePlan: {
        form: "inspect",
        kind: "array-lab",
        count: recipes.length,
        items: recipes.map(({ title }) => title),
        action: guided.prompt,
        observation: copy.bridge,
      },
      practiceBrief: guided.prompt,
      nextStep: transfer.prompt,
      learning: { skill: skillId, phase: "guided", transfer: transfer.prompt },
      recipes,
    };
  });
  return { title, goal, chapter: { title, objective }, lessons };
}
