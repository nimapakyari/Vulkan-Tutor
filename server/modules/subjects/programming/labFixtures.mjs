const examples = [
  {
    model: { type: "linear-fit", intercept: 1, slopes: [1, 2, 3], points: [[-2, -3], [-1, -1], [0, 2], [1, 3], [2, 5]] },
    mode: "guided",
    en: ["Fit a line to observations", "Use the sample data and keep the intercept at 1. Which available slope minimizes mean squared error?"],
    fa: ["برازش خط به داده‌ها", "با داده‌های نمونه و عرض از مبدأ ۱، شیبی را پیدا کن که میانگین مربع خطا را کمینه می‌کند."],
  },
  {
    model: { type: "service-queue", arrivals: [5, 3, 1, 0, 1], capacities: [1, 2, 3, 4] },
    mode: "guided",
    en: ["Drain a request queue", "New requests join before service each tick. Pick the smallest capacity that empties the queue by the end."],
    fa: ["خالی کردن صف درخواست‌ها", "در هر گام درخواست‌ها پیش از پردازش وارد صف می‌شوند. کمترین ظرفیتی را پیدا کن که در پایان صف را خالی می‌کند."],
  },
  {
    model: { type: "responsive-grid", breakpoint: 640, widths: [390, 639, 640, 760],
      cards: ["Overview", "Usage", "Settings"] },
    mode: "transfer",
    en: ["Predict a responsive grid", "Read the media query. Choose the smallest available width that displays two columns."],
    fa: ["پیش‌بینی چیدمان واکنش‌گرا", "شرط media را بخوان. کوچک‌ترین عرضِ موجود را که چیدمان را دو ستونه می‌کند انتخاب کن."],
  },
  {
    model: { type: "bit-mask", register: 0xB4, bit: 2, operation: "clear", masks: [2, 4, 12, 16] },
    mode: "guided",
    en: ["Clear a register flag", "Choose a mask that clears bit 2 and preserves the values of all other bits."],
    fa: ["صفر کردن یک پرچم رجیستر", "ماسکی را انتخاب کن که بیت ۲ را صفر کند و مقدار بقیهٔ بیت‌ها را حفظ کند."],
  },
];

export function programmingLabFixtures(language = "en") {
  const lang = language === "fa" ? "fa" : "en";
  return examples.map(({ [lang]: [title, prompt], model, mode }) => ({
    v: 1, kind: "programming-lab", lang, title, prompt, model: lang === "fa" && model.type === "responsive-grid"
      ? { ...model, cards: ["نمای کلی", "مصرف", "تنظیمات"] } : model,
    mode,
  }));
}
