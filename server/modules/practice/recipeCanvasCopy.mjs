import { canvasTools } from "../../../shared/contracts/canvas.ts";

const persianNames = ["کاربر", "سرور", "پایگاه داده", "ابر", "صف", "قفل", "کد", "شخص", "تصویر", "متن",
  "دکمه", "مستطیل", "دایره", "مثلث", "ستاره", "برق", "نقطه", "رابط برنامه", "حافظهٔ نهان", "مسیریاب", "پایانه", "فضای ذخیره‌سازی"];

export function canvasCopy(lang) {
  const fa = lang === "fa";
  const names = Object.fromEntries(canvasTools.map((shape, i) => [shape, fa ? persianNames[i] : shape === "api" ? "API" : shape[0].toUpperCase() + shape.slice(1)]));
  const labels = fa ? {
    connect: "اتصال", left: "لبهٔ چپ", right: "لبهٔ راست",
    ports: "ابتدا مبدأ و سپس مقصد را انتخاب کن. انتخاب دوبارهٔ یک مسیر، آن را حذف می‌کند.",
    linkPorts: "ابتدا مبدأ و سپس مقصد را انتخاب کن. برای حذف مسیر، آن را از فهرست اتصال‌ها انتخاب کن.",
    chooseLink: "انتخاب اتصال", deleteLink: "حذف اتصال انتخاب‌شده", undoLink: "واگردانی تغییر اتصال", restored: "اتصال قبلی بازیابی شد",
    destination: "لبه یا قطعهٔ مقصد را انتخاب کن", added: "متصل شد", removed: "مسیر حذف شد",
    limit: "برای اتصال تازه، یک مسیر را حذف کن.", pause: "توقف جریان", play: "پخش جریان",
    add: "افزودن", addPiece: "افزودن قطعه", tool: "نوع قطعه", reset: "بازنشانی", area: "مساحت",
    base: "قاعده", height: "ارتفاع", offset: "اختلاف با مرجع", link: "مسیر", links: "مسیر",
    distance: "فاصله", strength: "شدت نسبی", keys: "قطعه را بکش یا با کلیدهای جهت حرکت بده.",
    pan: "برای حرکت روی بوم، فضای خالی را بکش یا از کلیدهای جهت استفاده کن. کلید Home بوم را به مرکز برمی‌گرداند.",
    rename: "ویرایش نام", invalidName: "نام قطعه باید خالی نباشد و تکراری هم نباشد.", name: "نام قطعه", remove: "حذف قطعهٔ انتخاب‌شده", shape: "تغییر شکل",
    check: "بررسی پاسخ", previous: "گام قبل", next: "گام بعد", playSteps: "پخش گام‌ها", pauseSteps: "توقف گام‌ها",
    of: "از", step: "گام", pieces: "قطعه", routeNames: "مسیرهای جهت‌دار", strengthPlot: "شدت میدان", starDistance: "فاصله از ستاره",
    plotDescription: "شدت نسبی میدان برابر معکوس مربع فاصله است. نقطه، خوانش حسگر را نشان می‌دهد.",
  } : {
    connect: "Connect", left: "left edge", right: "right edge",
    ports: "Select a source, then a destination. Select the same pair again to remove a link.",
    linkPorts: "Select a source, then a destination. To remove a route, choose it from the connections list.",
    chooseLink: "Choose a connection", deleteLink: "Remove selected connection", undoLink: "Undo connection edit", restored: "Previous connection restored",
    destination: "Choose a destination edge or block", added: "Connected", removed: "Connection removed",
    limit: "Remove a path to make a new connection.", pause: "Pause flow", play: "Play flow",
    add: "Add", addPiece: "Add piece", tool: "Piece type", reset: "Reset", area: "Area", base: "Base",
    height: "Height", offset: "Offset from reference", link: "link", links: "links", distance: "Distance",
    strength: "Relative strength", keys: "Drag a piece or move it with the arrow keys.", pan: "Drag the background or use the arrow keys to pan. Home centers the canvas.", rename: "Edit label", invalidName: "Choose a non-empty label that no other piece uses.",
    name: "Piece label", remove: "Remove selected piece", shape: "Change shape", check: "Check answer",
    previous: "Previous step", next: "Next step", playSteps: "Play steps", pauseSteps: "Pause steps",
    of: "of", step: "Step", pieces: "pieces", routeNames: "Directed connections", strengthPlot: "Field strength", starDistance: "Distance from the star",
    plotDescription: "Relative field strength, one over distance squared. The dot shows the probe reading.",
  };
  return { names, labels };
}
