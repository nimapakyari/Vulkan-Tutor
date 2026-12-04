import { html } from "../../recipeVisuals.mjs";

const en = {
  actions: {
    array: "Array cells", previous: "Previous step", next: "Next step", reset: "Reset", check: "Check prediction",
    hint: "Hint", play: "Play trace", pause: "Pause trace", choices: "Prediction choices", trace: "Trace controls",
    length: "Length", capacity: "Capacity", correct: "Correct", incorrect: "Try another prediction.",
    step: "Step", outOf: "of",
    noIndex: "No valid index", absent: "−1 · No match", slot: "Index", unused: "empty slot", earlier: "Previous buffer",
    shifts: "Shifts", earlierShifts: "Shorter array", laterShifts: "Larger array", cost: "Compare shifts", comparisons: "Comparisons", empty: "No allocated cells",
  },
  prompts: {
    "zero-index": "Select the index that contains %target%.",
    read: "What value will reading index %index% return?",
    overwrite: "Select the index to overwrite with %value%. The index to change is %index%.",
    "last-index": "Which index is the last one you can read?",
    empty: "Which index can you read from this empty array?",
    "loop-bound": "Starting at index 0, what number belongs in i < ? to visit every element exactly once?",
    traversal: "A left-to-right loop has visited %index% elements. Which cell comes next?",
    "first-match": "Which index does a left-to-right search return for %target%?",
    comparisons: "How many comparisons will the search make for %target% before stopping?",
    "early-stop": "The search stops at its first match for %target%. Select that cell.",
    "absent-target": "What does this search return for %target%?",
    append: "The array has spare capacity. Select the cell where appending %value% will write.",
    insert: "How many existing elements shift right to make space at index %index% for %value%?",
    delete: "After deleting index %index%, how many existing elements shift left?",
    growth: "The buffer is full. If it doubles to make space for %value%, what will its new capacity be?",
    cost: "To make space at index %index%, compare shifting in arrays of length %length% and %size%. How many elements shift in the larger array?",
  },
  guides: { insert: "Which element moves first to make space at index %index%?",
    delete: "After deleting index %index%, which element moves left first?" },
  hints: {
    "zero-index": "Read the number below the matching cell. Index labels start at 0.",
    read: "Find the index label, then read the value inside the cell.",
    overwrite: "Changing a value keeps its index and the array length.",
    "last-index": "Start counting from zero. The length itself is outside the valid indices.",
    empty: "A cell must contain an element to have a readable index.",
    "loop-bound": "The loop should stop when i reaches the first index past the end.",
    traversal: "The number already visited gives the next zero-based index.",
    "first-match": "Scan left to right and stop at the first matching value.",
    comparisons: "Count each inspected cell, including the matching one when it exists.",
    "early-stop": "Check cells left to right and stop as soon as the value matches.",
    "absent-target": "Check every value once and ask whether any equals the target.",
    append: "Look immediately after the final occupied cell.",
    insert: "Begin at the rightmost occupied cell and count back through the insertion index.",
    delete: "Count the occupied cells to the right of the removed cell.",
    growth: "Double the allocated capacity and keep the original elements.",
    cost: "Include the element currently at the insertion index and all elements to its right.",
  },
  events: {
    start: "", visit: "Visit index %active%.", read: "Index %active% holds %at%.",
    write: "Write %at% at index %active%.", limit: "The loop stops when i reaches the length.",
    empty: "There are no logical elements to read.", compare: "%at% at index %active% differs from %target%.",
    match: "%at% matches at index %active%. The search stops here.",
    miss: "The search checked all elements. There was no match.",
    append: "Append %at% at index %active%. The length increases by one.",
    shift: "Move %at% from index %from% to index %active%.",
    remove: "Remove the element at index %active%.",
    allocate: "Allocate a new buffer with %capacity% slots. The previous buffer still holds the elements.",
    copy: "Copy %at% from the previous buffer into index %active%.",
    larger: "Switch to the larger array and keep the insertion index at %index%.",
  },
};

const fa = {
  actions: {
    array: "خانه‌های آرایه", previous: "گام قبل", next: "گام بعد", reset: "بازنشانی", check: "بررسی پیش‌بینی",
    hint: "راهنما", play: "پخش مراحل", pause: "توقف پخش", choices: "گزینه‌های پیش‌بینی", trace: "کنترل‌های پیمایش",
    length: "طول", capacity: "ظرفیت", correct: "درست است", incorrect: "یک پیش‌بینی دیگر را امتحان کن.",
    step: "گام", outOf: "از",
    noIndex: "هیچ اندیس معتبری", absent: "\u2066−1\u2069 · پیدا نشد", slot: "اندیس", unused: "خانهٔ خالی", earlier: "بافر قبلی",
    shifts: "جابه‌جایی", earlierShifts: "آرایهٔ کوتاه‌تر", laterShifts: "آرایهٔ بلندتر", cost: "مقایسهٔ جابه‌جایی‌ها", comparisons: "مقایسه", empty: "هیچ خانه‌ای تخصیص نیافته است",
  },
  prompts: {
    "zero-index": "اندیس خانه‌ای را انتخاب کن که مقدار %target% را دارد.",
    read: "خواندن اندیس %index% چه مقداری برمی‌گرداند؟",
    overwrite: "خانهٔ اندیس %index% را برای جایگزینی مقدار با %value% انتخاب کن.",
    "last-index": "آخرین اندیس قابل خواندن کدام است؟",
    empty: "کدام اندیس را می‌توان از این آرایهٔ خالی خواند؟",
    "loop-bound": "با شروع از اندیس 0، چه عددی در شرط i < ? بگذاریم تا هر عنصر دقیقاً یک‌بار بازدید شود؟",
    traversal: "حلقه از چپ به راست %index% عنصر را پیموده است. خانهٔ بعدی کدام است؟",
    "first-match": "جست‌وجو از چپ به راست برای %target% کدام اندیس را برمی‌گرداند؟",
    comparisons: "جست‌وجوی %target% پیش از توقف چند مقایسه انجام می‌دهد؟",
    "early-stop": "جست‌وجو در اولین تطابق با %target% می‌ایستد. آن خانه را انتخاب کن.",
    "absent-target": "جست‌وجوی %target% چه نتیجه‌ای می‌دهد؟",
    append: "آرایه جای خالی دارد. خانه‌ای را انتخاب کن که %value% در آن اضافه می‌شود.",
    insert: "برای درج %value% در اندیس %index% چند عنصر باید به راست جابه‌جا شوند؟",
    delete: "با حذف عنصر اندیس %index% چند عنصر باید به چپ جابه‌جا شوند؟",
    growth: "بافر پر است. اگر برای افزودن %value% ظرفیت دو برابر شود، ظرفیت جدید چقدر است؟",
    cost: "برای خالی کردن اندیس %index%، آرایه‌های با طول %length% و %size% را مقایسه کن. در آرایهٔ بزرگ‌تر چند عنصر جابه‌جا می‌شوند؟",
  },
  guides: { insert: "برای باز کردن فضا در اندیس %index%، کدام عنصر اول جابه‌جا می‌شود؟",
    delete: "پس از حذف اندیس %index%، کدام عنصر اول به چپ می‌رود؟" },
  hints: {
    "zero-index": "عدد زیر خانهٔ هدف را بخوان. شماره‌گذاری از صفر شروع می‌شود.",
    read: "برچسب اندیس را پیدا کن و مقدار داخل خانه را بخوان.",
    overwrite: "با عوض شدن مقدار، اندیس و طول آرایه حفظ می‌شوند.",
    "last-index": "از صفر شروع کن. مقدار طول، خارج از اندیس‌های معتبر است.",
    empty: "برای خواندن یک اندیس باید در آن خانه عنصری وجود داشته باشد.",
    "loop-bound": "حلقه باید وقتی به اولین اندیس خارج از آرایه رسید متوقف شود.",
    traversal: "تعداد عنصرهای پیموده‌شده همان اندیس بعدی در شماره‌گذاری از صفر است.",
    "first-match": "از چپ به راست نگاه کن و با اولین تطابق توقف کن.",
    comparisons: "همهٔ خانه‌های بررسی‌شده، از جمله خانهٔ مطابق را اگر وجود دارد، بشمار.",
    "early-stop": "خانه‌ها را از چپ به راست بررسی کن و به محض تطابق توقف کن.",
    "absent-target": "هر مقدار را یک‌بار بررسی کن و ببین مقداری برابر هدف هست یا نه.",
    append: "به اولین جای خالی بعد از آخرین خانهٔ پر نگاه کن.",
    insert: "از راست‌ترین خانهٔ پر تا خود اندیس درج را بشمار.",
    delete: "خانه‌های پر سمت راست محل حذف را بشمار.",
    growth: "ظرفیت تخصیص‌یافته را دو برابر کن و مقدارهای قبلی را حفظ کن.",
    cost: "عنصر حاضر در اندیس درج و همهٔ عنصرهای سمت راست آن را بشمار.",
  },
  events: {
    start: "", visit: "اندیس %active% را بازدید کن.", read: "مقدار اندیس %active% برابر %at% است.",
    write: "مقدار %at% را در اندیس %active% بنویس.", limit: "حلقه وقتی اندیس به طول برسد متوقف می‌شود.",
    empty: "هیچ عنصر منطقی برای خواندن نیست.", compare: "مقدار %at% در اندیس %active% با %target% متفاوت است.",
    match: "مقدار %at% در اندیس %active% مطابق است. جست‌وجو همین‌جا می‌ایستد.",
    miss: "همهٔ عناصر بررسی شدند و تطابقی پیدا نشد.",
    append: "مقدار %at% در اندیس %active% اضافه شد. طول یک واحد بیشتر می‌شود.",
    shift: "مقدار %at% از اندیس %from% به اندیس %active% می‌رود.",
    remove: "عنصر اندیس %active% حذف شد.",
    allocate: "بافر جدید با %capacity% خانه تخصیص یافت. مقدارها هنوز در بافر قبلی‌اند.",
    copy: "مقدار %at% از بافر قبلی در اندیس %active% کپی شد.",
    larger: "آرایهٔ بزرگ‌تر را وارد کن و اندیس درج %index% را ثابت نگه دار.",
  },
};

const directionMark = (lang, amount) => lang === "fa" ? "\u2066" + amount + "\u2069" : String(amount);
const fill = (text, values, lang) => text.replace(/%([a-z]+)%/g, (_, key) => directionMark(lang, values[key]));

export function arrayLabCopy(recipe, frames) {
  const { lang, topic, values } = recipe;
  const { actions: labels, prompts, guides, hints, events } = lang === "fa" ? fa : en;
  const tokens = { ...recipe, length: values.length };
  const question = recipe.prompt ?? fill((recipe.mode === "guided" && guides[topic]) || prompts[topic], tokens, lang);
  const notes = frames.map(({ event, active, from, cells }) => fill(events[event], {
    ...tokens, active, from, at: cells[active], capacity: cells.length,
  }, lang));
  return { labels, question, hint: hints[topic], notes };
}

// Preserve the direction of code embedded in a localized plain-text task.
const arrayCode = /(\b[a-zA-Z_$][\w$]*\[\s*[-−]?\d+\s*\](?:\s*=\s*[-−]?\d+)?|\bi\s*<\s*\?)/gu;

export function arrayQuestionMarkup(question) {
  return question.split(arrayCode).map((part, index) =>
    index % 2 ? '<code dir="ltr">' + html(part) + '</code>' : html(part)).join("");
}
