import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { browserPath } from "../server/adapters/browser/validatePractice.mjs";
import { courseSubjects } from "../shared/contracts/course.ts";

// Each thumbnail illustrates a different idea using geometric primitives.
function render(subject) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 480;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f8f7f3";
  ctx.fillRect(0, 0, 480, 480);
  ctx.translate(240, 240);
  ctx.lineCap = ctx.lineJoin = "round";
  const blue = "#4d83bb", violet = "#857bb7", gold = "#ca9463", green = "#639e93";
  function curve(points, color, width = 2) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.stroke();
  }
  function dot(x, y, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fill();
  }
  const sample = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
  if (subject === "ai" || subject === "mathematics") {
    const mesh = (i, j) => {
      const x = (i - 10) / 4, y = (j - 10) / 4;
      const h = subject === "ai" ? Math.sin(x + y / 2) * Math.cos(y / 2) : Math.cos(Math.hypot(x, y) * 2) / (1 + x*x + y*y);
      return [(x - y) * 38, (x + y) * 16 - h * 62];
    };
    for (let i = 0; i <= 20; i++) {
      curve(sample(21, j => mesh(i, j)), blue + "50", 1.4);
      curve(sample(21, j => mesh(j, i)), violet + "50", 1.4);
      for (let j = 0; j <= 20; j++) dot(...mesh(i, j), 2.2, i < j ? blue : violet);
    }
  } else if (subject === "computing") {
    const layer = (d, i) => [(i + 0.5) * 360 / (2 ** d) - 180, d * 62 - 100];
    for (let d = 0; d < 4; d++) for (let i = 0; i < 2 ** d; i++) {
      const point = layer(d, i);
      if (d > 0) curve([layer(d-1, Math.floor(i/2)),point], blue + "88", 3);
      dot(...point, 13-d, d%2 ? violet : blue);
    }
  } else if (subject === "astronomy") {
    ctx.rotate(-0.3);
    dot(-46, 0, 16, gold);
    for (let i = 1; i <= 5; i++) {
      const point = t => [-45+i*8 + i*36*Math.cos(t), i*20*Math.sin(t)];
      curve(sample(121, n => point(n*Math.PI/60)), blue + "88");
      dot(...point(i*2.15), 5+i, i%2 ? violet : gold);
    }
  } else if (subject === "language") {
    // A speech waveform with a quieter pause between two phrases.
    for (let i = -36; i <= 36; i++) {
      const envelope = Math.exp(-((i+15)**2)/110) + 0.8*Math.exp(-((i-16)**2)/92);
      const h = 2 + envelope*(28+58*Math.abs(Math.sin(i*1.17)));
      curve([[i*5.2,-h],[i*5.2,h]], i < 0 ? blue : green, 3.2);
    }
  } else if (subject === "music") {
    for (let i = 0; i < 5; i++) curve([[-176,-44+i*22],[176,-44+i*22]], blue + "88");
    for (const [x,y] of [[-126,33],[-44,11],[43,-22],[128,0]]) {
      ctx.fillStyle = violet;
      ctx.beginPath(); ctx.ellipse(x,y,14,9,-0.36,0,Math.PI*2); ctx.fill();
      curve([[x+12,y-3],[x+12,y-78]],violet,3);
    }
    curve([[-32,-67],[55,-100]], violet, 7);
  } else if (subject === "engineering") {
    const span = sample(49, i => [-184+i*368/48, 40-110*Math.sin(i*Math.PI/48)]);
    curve(span,green,5);
    curve([[-194,51],[194,51]],blue,6);
    for (let i=0;i<48;i+=4) curve([span[i],[span[i][0],50]],green+"aa");
    for (const x of [-170,170]) curve([[x,52],[x,93]],blue,6);
  } else if (subject === "physics") {
    curve([[-72,91],[4,-88],[96,91],[-72,91]],blue,4);
    curve([[-192,-12],[-28,-12],[54,15]],gold,4);
    [gold,"#d1a063",green,blue,violet].forEach((color,i) => curve([[54,15],[190,18+i*19]],color,3));
  } else if (subject === "arts") {
    for (let i=0;i<7;i++) {
      const angle = i*Math.PI*2/7;
      dot(61*Math.cos(angle),61*Math.sin(angle),55,[gold,"#d58672",violet,blue,"#6ba7ba",green,"#a4ad72"][i]+"a0");
    }
  } else {
    // Rings show the growth of a tree through time.
    for (let i=1;i<=16;i++) curve(sample(161,n => {
      const a=n*Math.PI/80, r=i*(9+1.1*Math.sin(3*a)+0.6*Math.cos(5*a));
      return [r*Math.cos(a)+i*0.9,r*Math.sin(a)*0.82];
    }), i%4 ? gold+"99" : violet, i%4 ? 1.8 : 3);
  }
  return canvas.toDataURL("image/webp", 0.93).split(",")[1];
}

const browser = await chromium.launch({ executablePath: browserPath() });
try {
  const page = await browser.newPage();
  for (const subject of courseSubjects) {
    const data = await page.evaluate(render, subject);
    await writeFile(new URL("../public/course-covers/" + subject + ".webp", import.meta.url), Buffer.from(data, "base64"));
  }
} finally {
  await browser.close();
}
