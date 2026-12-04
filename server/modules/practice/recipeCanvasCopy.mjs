import { canvasTools } from "../../../shared/contracts/canvas.ts";

const persianNames = ["کاربر", "سرور", "پایگاه داده", "ابر", "صف", "قفل", "کد", "شخص", "تصویر", "متن",
  "دکمه", "مستطیل", "دایره", "مثلث", "ستاره", "برق", "نقطه"];

export function canvasCopy(lang) {
  const fa = lang === "fa";
  const names = Object.fromEntries(canvasTools.map((shape, i) => [shape, fa ? persianNames[i] : shape[0].toUpperCase() + shape.slice(1)]));
  const labels = fa ? {
    connect: "اتصال", left: "لبهٔ چپ", right: "لبهٔ راست",
    ports: "ابتدا مبدأ و سپس مقصد را انتخاب کن. انتخاب دوبارهٔ یک مسیر، آن را حذف می‌کند.",
    destination: "لبه یا قطعهٔ مقصد را انتخاب کن", added: "متصل شد", removed: "مسیر حذف شد",
    limit: "برای اتصال تازه، یک مسیر را حذف کن.", pause: "توقف جریان", play: "پخش جریان",
    add: "افزودن", addPiece: "افزودن قطعه", tool: "نوع قطعه", reset: "بازنشانی", area: "مساحت",
    base: "قاعده", height: "ارتفاع", offset: "اختلاف با مرجع", link: "مسیر", links: "مسیر",
    distance: "فاصله", strength: "شدت نسبی", keys: "قطعه را بکش یا با کلیدهای جهت حرکت بده.",
    rename: "ویرایش نام", name: "نام قطعه", remove: "حذف قطعهٔ انتخاب‌شده", shape: "تغییر شکل",
    check: "بررسی", previous: "گام قبل", next: "گام بعد", playSteps: "پخش گام‌ها", pauseSteps: "توقف گام‌ها",
    of: "از", step: "گام", pieces: "قطعه", routeNames: "مسیرهای جهت‌دار", strengthPlot: "شدت میدان", starDistance: "فاصله از ستاره",
    plotDescription: "شدت نسبی میدان برابر معکوس مربع فاصله است. نقطه، خوانش حسگر را نشان می‌دهد.",
  } : {
    connect: "Connect", left: "left edge", right: "right edge",
    ports: "Select a source, then a destination. Select the same pair again to remove a link.",
    destination: "Choose a destination edge or block", added: "Connected", removed: "Connection removed",
    limit: "Remove a path to make a new connection.", pause: "Pause flow", play: "Play flow",
    add: "Add", addPiece: "Add piece", tool: "Piece type", reset: "Reset", area: "Area", base: "Base",
    height: "Height", offset: "Offset from reference", link: "link", links: "links", distance: "Distance",
    strength: "Relative strength", keys: "Drag a piece or move it with the arrow keys.", rename: "Edit label",
    name: "Piece label", remove: "Remove selected piece", shape: "Change shape", check: "Check",
    previous: "Previous step", next: "Next step", playSteps: "Play steps", pauseSteps: "Pause steps",
    of: "of", step: "Step", pieces: "pieces", routeNames: "Directed connections", strengthPlot: "Field strength", starDistance: "Distance from the star",
    plotDescription: "Relative field strength, one over distance squared. The dot shows the probe reading.",
  };
  return { names, labels };
}
