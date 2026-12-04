import { compileSceneRecipe } from "../../../server/modules/practice/recipe.mjs";

export function workbenchGallery(lang) {
  const t = (en, fa) => lang === "fa" ? fa : en;
  const example = (title, prompt, model, options = {}) =>
    compileSceneRecipe({ v: 1, kind: "computing-workbench", lang, title, prompt, model, ...options });

  return [
    example(t("Find the least-cost route", "مسیر کم‌هزینه را پیدا کن"),
      t("Start at A and reach D. Minimize total weight.", "از A به D برس و مجموع وزن مسیر را کمینه کن."),
      { type: "shortest-path", nodes: [["A", 16, 50], ["B", 50, 22], ["C", 50, 78], ["D", 83, 50]],
        edges: [[0, 3, 9], [0, 1, 2], [1, 3, 3], [0, 2, 1], [2, 3, 4]],
        start: 0, end: 3, metric: "weight" }),
    example(t("Follow a decision tree", "مسیر یک درخت تصمیم را دنبال کن"),
      t("Use the input values to follow the applicable branches until you reach a leaf.", "با مقدارهای ورودی شاخه‌ها را دنبال کن تا به برگ برسی."),
      { type: "decision-path",
        nodes: [[t("Cost", "هزینه"), 50, 18], [t("Accept", "پذیرش"), 24, 50], [t("Priority", "اولویت"), 75, 50],
          [t("Wait", "انتظار"), 55, 81], [t("Review", "بررسی"), 84, 81]],
        features: [[t("Cost", "هزینه"), 8], [t("Priority", "اولویت"), 4]], splits: [[0, 0, 5, 1, 2], [2, 1, 2, 3, 4]], start: 0 }),
    example(t("Predict a queue backlog", "ماندهٔ صف را پیش‌بینی کن"),
      t("Review the first two ticks, then predict the backlog after the third.", "دو گام جلو برو و ماندهٔ صف پس از گام سوم را پیش‌بینی کن."),
      { type: "queue-trace", arrivals: [5, 1, 4, 0, 1], capacity: 2 },
      { prediction: { frame: 2, field: 2, options: ["2", "3", "4", "5"] } }),
    example(t("Replay a deployment state machine", "ماشین حالت انتشار را بازپخش کن"),
      t("A health check arrives after a failed deployment. Predict whether it can make the deployment live.", "بعد از انتشار ناموفق، نتیجهٔ سلامت می‌رسد. پیش‌بینی کن آیا انتشار فعال می‌شود."),
      { type: "transition-trace", states: [t("Idle", "آماده"), t("Warming up", "در حال راه‌اندازی"), t("Live", "فعال"), t("Rolled back", "بازگردانی‌شده")],
        events: [t("Deploy", "انتشار"), t("Health check", "بررسی سلامت"), t("Failure", "خطا")], initial: 0, inputs: [0, 2, 1],
        rules: [{ from: 0, event: 0, to: 1, note: t("The new instance starts up.", "نمونهٔ جدید راه می‌افتد.") },
          { from: 1, event: 2, to: 3, note: t("The controller rolls back to the previous version.", "کنترل‌گر به نسخهٔ قبلی برمی‌گردد.") },
          { from: 3, event: 1, to: 3, note: t("A late health check cannot promote a rolled-back version.", "نتیجهٔ دیررس نمی‌تواند نسخهٔ بازگردانی‌شده را فعال کند.") }] },
      { prediction: { frame: 3, field: 1, options: [t("Warming up", "در حال راه‌اندازی"), t("Live", "فعال"), t("Rolled back", "بازگردانی‌شده")] } }),
    example(t("Trace a quoted comma", "ویرگول داخل نقل‌قول را دنبال کن"),
      t("Follow the parser and predict its state when it sees a comma inside quotes.", "مراحل تجزیه را دنبال کن و وضعیت را هنگام دیدن ویرگول داخل نقل‌قول پیش‌بینی کن."),
      { type: "transition-trace", states: [t("Outside quotes", "بیرون نقل‌قول"), t("Inside quotes", "داخل نقل‌قول")],
        events: [t("Quote", "علامت نقل‌قول"), t("Comma", "ویرگول")], initial: 0, inputs: [0, 1, 0],
        rules: [{ from: 0, event: 0, to: 1, note: t("An opening quote starts a quoted field.", "علامت آغاز، فیلد نقل‌قول‌شده را باز می‌کند.") },
          { from: 1, event: 1, to: 1, note: t("The comma is part of the quoted field.", "ویرگول بخشی از متن داخل فیلد است.") },
          { from: 1, event: 0, to: 0, note: t("The closing quote ends the field's quoted portion.", "علامت پایانی بخش نقل‌قول‌شدهٔ فیلد را می‌بندد.") }] },
      { prediction: { frame: 2, field: 1, options: [t("Outside quotes", "بیرون نقل‌قول"), t("Inside quotes", "داخل نقل‌قول")] } }),
    example(t("Trace a gradient step", "یک گام گرادیان را ردگیری کن"),
      t("Predict the loss after one update of x.", "زیان پس از یک بار به‌روزرسانی x را پیش‌بینی کن."),
      { type: "descent-trace", start: 2, rate: 0.25, steps: 4 },
      { prediction: { frame: 1, field: 2, options: ["0", "1", "2", "4"] } }),
    example(t("Fill a four-bit result", "نتیجهٔ چهار بیتی را بساز"),
      t("Add the two rows and fill the four lowest result bits.", "دو سطر را جمع کن و چهار بیت پایین نتیجه را بساز."),
      { type: "binary-grid", width: 4, left: 7, right: 1, operation: "add" }),
    example(t("Calculate one matrix cell", "مقدار یک خانهٔ ماتریس را حساب کن"),
      t("Find the value in the first row and second column of the product.", "مقدار سطر اول و ستون دوم حاصل ضرب را پیدا کن."),
      { type: "matrix-grid", left: [[1, 2], [3, 4]], right: [[2, 3], [4, 5]], row: 0, column: 1 }),
    example(t("Change a neuron's bias", "بایاس یک نورون را تغییر بده"),
      t("Choose the bias that puts the ReLU output between 0.5 and 0.8.", "بایاسی را انتخاب کن که خروجی ReLU را بین ۰٫۵ و ۰٫۸ قرار دهد."),
      { type: "neuron-parameter", inputs: [1, 2], weights: [0.5, -1], biases: [0, 1.5, 2, 2.5], activation: "relu", target: [0.5, 0.8] }),
    example(t("Follow inputs through two layers", "مسیر ورودی را از دو لایه دنبال کن"),
      t("Change the bias of h1 and predict which setting puts y1 between 2.4 and 2.6.", "بایاس h1 را تغییر بده و پیش‌بینی کن کدام مقدار y1 را بین ۲٫۴ و ۲٫۶ قرار می‌دهد."),
      { type: "network-parameter", inputs: [2, 1], change: [0, 0], output: 0, biases: [-1, 0, 1, 2], target: [2.4, 2.6],
        layers: [{ activation: "relu", neurons: [{ weights: [1, -1], bias: 0 }, { weights: [0, 1], bias: 0 }] },
          { activation: "relu", neurons: [{ weights: [0.5, 1.5], bias: 0 }] }] }),
    example(t("Compare training and held-out loss", "زیان آموزش و آزمون را مقایسه کن"),
      t("Step through actual weight updates. Compare loss on the training examples and on other inputs.", "به‌روزرسانی واقعی وزن‌ها را دنبال کن. زیان نمونه‌های آموزش را با ورودی‌های جداگانه مقایسه کن."),
      { type: "training-trace", train: [[0, 0, 0], [1, 0, 1], [0, 1, 1], [1, 1, 0]], test: [[0.1, 0.1, 0], [0.9, 0.1, 1]],
        hidden: 3, rate: 0.5, epochs: 7, seed: 11 }, { mode: "demonstrate" }),
    example(t("Compare token probabilities", "احتمال توکن‌ها را مقایسه کن"),
      t("Choose a temperature that places the probability of ‘code’ between 0.6 and 0.8.", "دمایی را انتخاب کن که احتمال «کد» بین ۰٫۶ و ۰٫۸ باشد."),
      { type: "temperature-parameter", tokens: [[t("code", "کد"), 2], [t("text", "متن"), 0], [t("image", "تصویر"), -1]],
        temperatures: [0.5, 1, 2], token: 0, target: [0.6, 0.8] }),
    example(t("Follow bytes into tokens", "مسیر بایت تا توکن را دنبال کن"),
      t("Track the token count as the listed byte-pair rules merge groups.", "با هر ادغام، تعداد توکن‌ها را دنبال کن."),
      { type: "token-trace", source: t("code", "a‌"), merges: lang === "fa" ? [["E2", "80"], ["E280", "8C"]] : [["63", "6F"], ["636F", "64"]] },
      { prediction: { frame: 2, field: 2, options: ["1", "2", "3", "4"] } }),
    example(t("Read one causal attention row", "یک سطر توجه علّی را بخوان"),
      t("Follow the mask and predict the result at the first token.", "ماسک را دنبال کن و خروجی توکن اول را پیش‌بینی کن."),
      { type: "attention-trace", query: 0, tokens: [{ label: "we", q: [1, 0], k: [1, 0], v: [1, 2] },
        { label: "read", q: [0, 1], k: [0, 1], v: [3, 4] }, { label: "code", q: [1, 1], k: [1, 1], v: [5, 6] }] },
      { prediction: { frame: 3, field: 1, options: ["[0, 0]", "[1, 2]", "[3, 4]", "[5, 6]"] } }),
    example(t("Step through a tiny decoder", "یک رمزگشای کوچک را گام‌به‌گام ببین"),
      t("Follow a single block with fixed example weights from the token IDs to the sampled token.", "یک بلوک با وزن‌های نمونهٔ ثابت را از شناسهٔ ورودی تا توکن نمونه‌گیری‌شده دنبال کن."),
      { type: "decoder-trace", prefix: [0, 1, 2], topK: 3, temperature: 0.8, seed: 11 }, { mode: "demonstrate" }),
  ];
}

export function spatialComputingGallery(lang) {
  const t = (en, fa) => lang === "fa" ? fa : en;
  const example = recipe => compileSceneRecipe({ v: 1, lang, kind: "composed-scene", view: "3d", extent: 5, grid: false, ...recipe });
  const planes = [0, 1, 2];
  return [
    example({
      title: t("Slice a row-major tensor", "برش یک تنسور سطرمحور"),
      prompt: t("Orbit the 3 × 2 × 3 tensor. Select a depth slice and compare its starting offset.",
        "دور تنسور ۳ × ۲ × ۳ بچرخ. یک برش عمقی انتخاب کن و اندیس آغازش را مقایسه کن."),
      controls: [{ type: "choice", id: "slice", label: t("Depth slice", "برش عمقی"), options: planes.map(value => ({
        label: t("Slice " + value, "برش " + value), value,
      })) }],
      marks: planes.flatMap(layer => Array.from({ length: 6 }, (_, index) => ({
        id: "cell" + layer + "-" + index, shape: "box",
        at: [index % 3 - 1, (layer - 1) * 1.1, Math.floor(index / 3) - .5],
        size: [.86, .32, .86], color: index === 0 ? "amber" : "teal",
        opacity: "0.24 + 0.76 * (slice == " + layer + ")",
      }))),
      readings: [
        { label: t("Starting offset", "اندیس آغاز"), value: "slice * 6", precision: 0 },
        { label: t("Elements per slice", "تعداد عنصر هر برش"), value: 6, precision: 0 },
      ],
      tests: [{ control: "slice", action: "option", option: 2, reading: 0, expect: 12 }],
    }),
    example({
      title: t("Compare local and cross-zone routes", "مقایسهٔ مسیر محلی و بین‌ناحیه‌ای"),
      prompt: t("Orbit the two service zones. Compare a local route with the modeled failover path.",
        "دور دو ناحیهٔ سرویس بچرخ. مسیر محلی را با مسیر جایگزین هنگام خرابی مقایسه کن."),
      controls: [{ type: "choice", id: "route", label: t("Route", "مسیر"), options: [
        { label: t("Local", "محلی"), value: 0 }, { label: t("Failover", "مسیر جایگزین"), value: 1 },
      ] }],
      marks: [
        { id: "zoneA", shape: "box", at: [0, -.62, 1], size: [3.8, .12, 1.55], color: "teal", opacity: .28 },
        { id: "zoneB", shape: "box", at: [0, .6, -1], size: [3.8, .12, 1.55], color: "violet", opacity: .3 },
        { id: "entry", shape: "box", at: [-1.25, -.36, 1], size: [.55, .4, .55], color: "blue" },
        { id: "local", shape: "box", at: [1.25, -.36, 1], size: [.55, .4, .55], color: "teal" },
        { id: "failover", shape: "box", at: [1.25, .86, -1], size: [.55, .4, .55], color: "violet" },
        { id: "direct", shape: "tube", points: [[-1.25, -.36, 1], [1.25, -.36, 1]], radius: .055, color: "teal", show: "route == 0" },
        { id: "remote", shape: "tube", points: [[-1.25, -.36, 1], [0, .18, 0], [1.25, .86, -1]], radius: .06, color: "amber", show: "route == 1" },
        { id: "zoneLabelA", shape: "label", at: [0, -.8, 1], label: t("Zone A", "ناحیهٔ A"), textScale: 1.1 },
        { id: "zoneLabelB", shape: "label", at: [0, .45, -1], label: t("Zone B", "ناحیهٔ B"), textScale: 1.1 },
      ],
      readings: [{ label: t("Zone boundaries crossed", "تعداد مرزهای عبورشده"), value: "route", precision: 0 }],
      tests: [{ control: "route", action: "option", option: 1, reading: 0, expect: 1 }],
    }),
  ];
}
