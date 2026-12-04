import { compileSceneRecipe } from "../../../server/modules/practice/recipe.mjs";
import { arrayChapterLessons } from "../../../server/modules/subjects/programming/arrayChapter.mjs";
import { programmingLabFixtures } from "../../../server/modules/subjects/programming/labFixtures.mjs";

const operations = [{ op: "add", value: "A" }, { op: "add", value: "B" }, { op: "take" }, { op: "add", value: "C" }, { op: "take" }];
const code = "const requests = 4;\nconsole.log(requests * 3);";

export function computingGallery(language) {
  const t = (english, persian) => language === "fa" ? persian : english;
  return [
    { kind: "algorithm-sort", title: t("Step through insertion sort", "ردگیری مرتب‌سازی درجی"), algorithm: "insertion", values: [7, 2, 8, -1, 5, 2] },
    { kind: "binary-search", title: t("Trace a binary search", "ردگیری جست‌وجوی دودویی"), prompt: t("Find 23, then search for the missing value 20.", "۲۳ را پیدا کن و سپس ۲۰ را که در آرایه نیست جست‌وجو کن."),
      values: [2, 5, 9, 14, 18, 23, 31, 42], targets: [23, 20] },
    { kind: "buffer-trace", title: t("Step through a queue", "ردگیری صف"), mode: "queue", operations },
    { kind: "buffer-trace", title: t("Step through a stack", "ردگیری پشته"), mode: "stack", operations },
    { kind: "classifier", title: t("Tune a classifier threshold", "تنظیم آستانهٔ طبقه‌بندی"), prompt: t("Move the threshold and compare precision and recall.", "آستانه را حرکت بده و دقت و فراخوانی را مقایسه کن."),
      positiveLabel: t("Urgent", "فوری"), samples: [{ label: t("Daily report", "گزارش روزانه"), score: 10, actual: false },
        { label: t("Late delivery", "تحویل با تأخیر"), score: 44, actual: true }, { label: t("Budget update", "به‌روزرسانی بودجه"), score: 58, actual: false },
        { label: t("Service outage", "قطعی سرویس"), score: 79, actual: true }, { label: t("Customer outage", "قطعی برای مشتری"), score: 98, actual: true }] },
    { kind: "event-lab", title: t("Replay an event safely", "پردازش دوبارهٔ یک رویداد"), prompt: t("Send an event twice, then compare what changes with the duplicate guard.", "یک رویداد را دوبار بفرست و اثر کنترل تکرار را مقایسه کن."),
      register: t("Processed bookings", "رزروهای پردازش‌شده"), events: [{ key: "seat-a", label: t("Book seat A", "رزرو صندلی اول") }, { key: "seat-b", label: t("Book seat B", "رزرو صندلی دوم") }] },
    { kind: "code-trace", title: t("Find the branch a program takes", "تشخیص شاخهٔ اجرای برنامه"), codeLanguage: "JavaScript",
      source: 'const command = input.trim();\nif (command === "q") {\n  console.log("quit");\n} else {\n  console.log("help");\n}',
      prompt: t("Predict the branch after trimming whitespace.", "شاخهٔ اجرا پس از حذف فاصله‌ها را پیش‌بینی کن."), watch: ["command"], cases: [
        { name: t("Quit command", "فرمان خروج"), input: 'input = " q "', steps: [
          { line: 1, values: ['"q"'], result: t("No output yet", "هنوز خروجی ندارد"), why: t("Trimming removes the surrounding whitespace.", "فاصله‌های ابتدا و انتهای رشته حذف می‌شوند.") },
          { line: 3, values: ['"q"'], result: "quit", why: t("The trimmed command matches the if condition.", "فرمان پس از حذف فاصله‌ها شرط را برقرار می‌کند.") },
        ] },
        { name: t("Empty input", "ورودی خالی"), input: 'input = " "', steps: [
          { line: 1, values: ['""'], result: t("No output yet", "هنوز خروجی ندارد"), why: t("Trimming an all-space string produces an empty string.", "حذف فاصله‌ها از یک رشتهٔ تماماً فاصله، رشتهٔ خالی می‌سازد.") },
          { line: 5, values: ['""'], result: "help", why: t("The empty command takes the else branch.", "فرمان خالی وارد شاخهٔ else می‌شود.") },
        ] },
      ] },
    { kind: "code", title: t("Edit and run JavaScript", "ویرایش و اجرای جاوااسکریپت"), prompt: t("Change the number of requests and run the calculation.", "تعداد درخواست‌ها را تغییر بده و محاسبه را اجرا کن."),
      run: t("Run code", "اجرای کد"), output: t("Output", "خروجی"), error: t("The code could not run.", "کد اجرا نشد."), source: code, sample: code.replace("= 4", "= 6") },
    { kind: "chart", title: t("Compare growth in work", "مقایسهٔ رشد هزینه"), control: t("Choose an input size", "اندازهٔ ورودی را انتخاب کن"), graph: {
      type: "line", labels: ["4", "8", "16", "32"], unit: t("operations", "عملیات"),
      series: [{ name: t("Linear", "خطی"), values: [4, 8, 16, 32] }, { name: t("Quadratic", "درجه‌دو"), values: [16, 64, 256, 1024] }],
    } },
  ].map(recipe => compileSceneRecipe({ v: 1, lang: language, ...recipe }));
}

export function canvasGallery(language) {
  const t = (english, persian) => language === "fa" ? persian : english;
  const worker = t("Worker", "پردازشگر");
  const common = { v: 1, lang: language, kind: "canvas", mode: "flow" };
  return [
    { ...common, title: t("Walk through a booking", "ردگیری یک رزرو"), intent: "demonstrate",
      task: t("Step through the path from the browser to the receipt.", "مسیر درخواست از مرورگر تا رسید را گام‌به‌گام دنبال کن."),
      nodes: [[t("Browser", "مرورگر"), "client", 18, 30, "sky"], [t("Booking API", "سرویس رزرو"), "server", 49, 30, "iris"],
        [t("Seats", "صندلی‌ها"), "database", 81, 30, "mint"], [t("Receipt queue", "صف رسید"), "queue", 49, 75, "stone"],
        [worker, "code", 81, 75, "peach"]],
      links: [[0, 1], [1, 2], [1, 3], [3, 4]],
      steps: [
        { label: t("The browser submits a booking.", "مرورگر درخواست رزرو را می‌فرستد."), nodes: [0], links: [] },
        { label: t("The API accepts the request.", "سرویس رزرو درخواست را می‌پذیرد."), nodes: [0, 1], links: [0] },
        { label: t("Save the reservation before returning.", "رزرو پیش از ارسال پاسخ ذخیره می‌شود."), nodes: [0, 1, 2], links: [0, 1] },
        { label: t("Queue the receipt outside the response path.", "درخواست ارسال رسید وارد صف می‌شود."), nodes: [0, 1, 2, 3], links: [0, 1, 2] },
        { label: t("The worker sends the receipt.", "پردازشگر رسید را می‌فرستد."), nodes: [0, 1, 2, 3, 4], links: [0, 1, 2, 3] },
      ] },
    { ...common, title: t("Build the receipt handoff", "ساخت مسیر ارسال رسید"), intent: "exercise", background: "blueprint",
      task: t("Add a Code piece named Worker. Connect Queue → Worker → Mail.",
        "یک قطعهٔ کد به نام پردازشگر بساز. صف را به پردازشگر و پردازشگر را به ایمیل وصل کن."),
      nodes: [[t("Queue", "صف"), "queue", 20, 42, "stone"], [t("Mail", "ایمیل"), "cloud", 80, 62, "sky"]],
      edit: { add: ["box", "code"], label: true, shape: ["box", "code"], connect: true, remove: true },
      goal: { rules: [{ op: "count", shape: "code", count: 1 }, { op: "name", piece: "code", name: worker },
        { op: "link", from: 0, to: "code" }, { op: "link", from: "code", to: 1 }],
        solution: [{ op: "add", shape: "code" }, { op: "name", node: 2, name: worker },
          { op: "link", from: 0, to: 2 }, { op: "link", from: 2, to: 1 }],
        success: t("Queue hands the receipt to Worker, which sends it to Mail.", "صف کار را به پردازشگر می‌دهد و پردازشگر ایمیل را می‌فرستد."),
        hint: t("Check the Worker name and follow each arrow from its source to its destination.", "نام پردازشگر را بررسی کن و جهت هر پیکان را از مبدأ تا مقصد دنبال کن.") } },
    { ...common, title: t("Connect a component's existing state", "وصل‌کردن وضعیت یک مؤلفه"), intent: "exercise", background: "grid",
      task: t("Wire the Filter input to State, then send State to List.", "ورودی فیلتر را به وضعیت و وضعیت را به فهرست وصل کن."),
      nodes: [[t("Filter input", "ورودی فیلتر"), "text", 20, 50, "iris"],
        [t("State", "وضعیت"), "box", 50, 50, "sky"], [t("List", "فهرست"), "code", 80, 50, "mint"]],
      edit: { connect: true },
      goal: { rules: [{ op: "link", from: 0, to: 1 }, { op: "link", from: 1, to: 2 }],
        solution: [{ op: "link", from: 0, to: 1 }, { op: "link", from: 1, to: 2 }],
        success: t("Input updates state, then state drives the list.", "ورودی وضعیت را عوض می‌کند و فهرست از وضعیت می‌خواند."),
        hint: t("Start at Filter input and follow the direction of each update.", "از ورودی فیلتر شروع کن و جهت هر به‌روزرسانی را دنبال کن.") } },
    { ...common, title: t("Read a linked list", "خواندن یک فهرست پیوندی"), intent: "demonstrate",
      task: t("Follow each next pointer from Head to the end of the list.", "هر اشاره‌گر را از ابتدای فهرست تا انتهای آن دنبال کن."),
      nodes: [[t("Head", "ابتدا"), "point", 16, 50, "iris"], ["29", "box", 39, 50, "sky"], ["11", "box", 62, 50, "mint"],
        [t("End", "انتها"), "point", 84, 50, "stone"]],
      links: [[0, 1], [1, 2], [2, 3]] },
  ].map(recipe => compileSceneRecipe(recipe));
}

export function arrayGallery(language) {
  return arrayChapterLessons(language).lessons.map(({ title, recipes }) => ({
    title,
    activities: recipes.map(recipe => compileSceneRecipe(recipe)),
  }));
}

export function labGallery(language) {
  return programmingLabFixtures(language).map(recipe => compileSceneRecipe(recipe));
}
