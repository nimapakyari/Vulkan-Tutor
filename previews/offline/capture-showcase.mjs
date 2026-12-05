import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { once } from "node:events";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { browserPath, createPracticeValidator } from "../../server/adapters/browser/validatePractice.mjs";
import { checkTeachingScene } from "../../server/modules/practice/artifact.mjs";
import { practiceDocument } from "../../shared/practice/frame.ts";
import { showcaseActivity, showcaseScenes } from "./showcase.mjs";

const directory = fileURLToPath(new URL("../../", import.meta.url));
const docsAssets = process.argv.includes("--docs-assets");
const output = docsAssets ? join(directory, "docs", "showcase") : join(directory, ".demo-state", "showcase");
const isolated = join(output, "isolated");
const previews = join(output, "previews");
const readmeScenes = new Set(["orbital-period", "request-flow", "guitar-score"]);
const readmeOnly = process.argv.includes("--readme");
const appOnly = process.argv.includes("--app");
await mkdir(isolated, { recursive: true });
await mkdir(previews, { recursive: true });
const validator = createPracticeValidator(directory);
let server;
let browser;

function serverURL(child) {
  return new Promise((resolve, reject) => {
    const lines = createInterface({ input: child.stdout });
    const timer = setTimeout(() => fail(new Error("The preview server did not start. Run npm run build:preview first.")), 6000);
    function clean() { clearTimeout(timer); lines.close(); child.off("error", fail); child.off("exit", exit); }
    function fail(error) { clean(); reject(error); }
    function exit() { fail(new Error("The preview server exited.")); }
    child.on("error", fail);
    child.on("exit", exit);
    lines.on("line", (line) => {
      const url = line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (url) { clean(); resolve(url); }
    });
  });
}

async function captureApp(base) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1180 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  try {
    const page = await context.newPage();
    const shot = (name) => page.screenshot({ path: join(output, name + ".png"), animations: "disabled" });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(base);
    await page.locator('[data-course-id="demo-programming"] .library-course').waitFor();
    await page.locator('[data-course-id="demo-english"] .library-course').waitFor();
    await page.locator('[data-course-id="demo-general"] .library-course').waitFor();
    await page.locator(".dashboard-field canvas").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await shot("dashboard");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1220, height: 1080 });
    await page.goto(base + "/?course=demo-programming");
    const canvas = page.frameLocator('iframe[title="Build the receipt pipeline"]');
    await canvas.getByRole("button", { name: "Service", exact: true }).click();
    await canvas.getByRole("button", { name: "Change shape" }).click();
    await canvas.getByRole("button", { name: "Queue", exact: true }).click();
    await canvas.locator("#canvas-node-2 bdi").dblclick();
    const name = canvas.getByRole("textbox", { name: "Piece label" });
    await name.fill("Receipt queue");
    await name.press("Enter");
    for (const [piece, edge] of [["Booking API", "right"], ["Receipt queue", "left"], ["Receipt queue", "right"], ["Worker", "left"]]) {
      await canvas.getByRole("button", { name: "Connect " + piece + " · " + edge + " edge", exact: true }).press("Enter");
    }
    await canvas.getByRole("button", { name: "Check answer", exact: true }).click();
    await canvas.getByText("The API can hand the receipt off to the worker.").waitFor();
    await page.evaluate(() => document.activeElement?.blur());
    await shot("lesson");

    await page.setViewportSize({ width: 1220, height: 760 });
    await page.goto(base + "/?course=demo-general");
    await page.getByRole("heading", { name: "Compare planetary years" }).waitFor();
    await page.getByRole("button", { name: "Complete and continue", exact: true }).press("Enter");
    await page.getByRole("heading", { name: "Follow a ray through glass" }).waitFor();
    await page.getByRole("button", { name: "Complete and continue", exact: true }).press("Enter");
    await page.getByRole("heading", { name: "Compare observation times" }).waitFor();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.getByRole("button", { name: "Complete course", exact: true }).press("Enter");
    await page.locator(".study-ending .dashboard-field canvas").waitFor();
    await page.evaluate(() => document.activeElement?.blur());
    await shot("completion");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto(base + "/?course=demo-english");
    await page.getByRole("tab", { name: "Ask at the ticket window" }).click();
    const exercise = page.frameLocator('iframe[title="Ask at the ticket window"]');
    await exercise.getByRole("button", { name: "Could I have", exact: true }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    const screen = await page.screenshot({ animations: "disabled" });
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 540, height: 1000 });
    await phone.setContent(`
      <style>
        *{box-sizing:border-box}body{margin:0;display:grid;place-items:center;height:100vh;background:radial-gradient(ellipse at 27% 25%,#fffaf1,#dfe8f7 83%)}
        .phone{padding:9px;border:2px solid #566177;border-radius:49px;background:#1b2230;box-shadow:0 24px 58px #22324f3f,inset 0 0 0 2px #9ca8b8;position:relative}
        .screen{border-radius:38px;overflow:hidden;background:#f8f7f3}
        img{width:393px;height:852px;display:block}
        .cap,.chin{height:23px;display:grid;place-items:center}
        .cap::before{content:"";width:75px;height:12px;background:#101825;border-radius:12px}
        .chin::after{content:"";width:102px;height:4px;background:#252f41;border-radius:4px}
      </style>
      <div class="phone"><div class="screen"><div class="cap"></div><img alt="Vulkan English lesson on a phone" src="data:image/png;base64,${screen.toString("base64")}"><div class="chin"></div></div></div>
    `);
    await phone.locator("img").evaluate((image) => image.decode());
    await phone.screenshot({ path: join(output, "mobile.png"), animations: "disabled" });
  } finally { await context.close(); }
}

async function captureScenes() {
  const palette = await readFile(join(directory, "src", "theme.css"), "utf8");
  const packagePath = (name, file) => join(directory, "node_modules", "@fontsource-variable", name, "files", file);
  const latin = await readFile(packagePath("manrope", "manrope-latin-wght-normal.woff2"));
  const font = (buffer) => "data:font/woff2;base64," + buffer.toString("base64");
  const context = await browser.newContext({ viewport: { width: 1056, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  // The scene stage is isolated in the same sandbox used by the application.
  const harness = "http://showcase.test/";
  const markup = '<style>html,body{margin:0;background:transparent} iframe{display:block;border:0;margin:16px;width:1024px;height:850px}</style><iframe title="Scene" sandbox="allow-scripts allow-forms"></iframe>';
  await context.route("**/*", (route) => route.request().url() === harness && route.request().isNavigationRequest()
    ? route.fulfill({ contentType: "text/html", body: markup }) : route.abort());
  try {
    const page = await context.newPage();
    for (const example of showcaseScenes) {
      const { slug, recipe, shot } = example;
      if (readmeOnly && !readmeScenes.has(slug)) continue;
      const activity = showcaseActivity(example);
      if (recipe) checkTeachingScene(activity);
      await validator.validate(activity, AbortSignal.timeout(35_000));
      const libraries = await Promise.all((activity.libraries ?? []).map((id) =>
        readFile(join(directory, "public", "activity-libs", id + ".js"), "utf8")));
      const document = practiceDocument(activity.html, "showcase", null, libraries,
        { palette, latinFont: font(latin), embedded: true, writingFeedback: true });
      await page.goto(harness);
      await page.emulateMedia({ reducedMotion: shot.activeMotion ? "no-preference" : "reduce" });
      await page.locator("iframe").evaluate((frame, { value, width }) => {
        if (width) frame.style.width = width + "px";
        frame.srcdoc = value;
      }, { value: document, width: shot.width });
      const frame = page.frameLocator("iframe");
      const root = frame.locator("main");
      await root.waitFor();
      await root.evaluate((element) => element.ownerDocument.fonts.ready.then(() => {}));
      if (shot.click) await frame.getByRole("button", { name: shot.click, exact: true }).click();
      if (shot.key) await frame.getByRole("slider").first().press(shot.key);
      if (shot.step) {
        const slider = frame.getByRole("slider").first();
        const offset = shot.step - Number(await slider.inputValue());
        for (let index = 0; index < Math.abs(offset); index++) await slider.press(offset > 0 ? "ArrowRight" : "ArrowLeft");
      }
      if (shot.draft) await frame.locator("textarea").last().fill(shot.draft);
      if (shot.afterClick) await frame.getByRole("button", { name: shot.afterClick, exact: true }).click();
      await root.evaluate((element) => element.ownerDocument.activeElement?.blur());
      const bounds = await root.boundingBox();
      if (!bounds || bounds.height > 820) throw new Error("Showcase scene does not fit: " + slug);
      if (!readmeOnly) await page.screenshot({ path: join(isolated, slug + ".png"), omitBackground: true, animations: "disabled",
        clip: { x: Math.max(0, bounds.x - 12), y: Math.max(0, bounds.y - 12), width: bounds.width + 24, height: bounds.height + 24 } });
      if (readmeScenes.has(slug)) {
        const wide = slug === "guitar-score";
        await page.locator("iframe").evaluate((iframe, width) => { iframe.style.width = width + "px"; }, wide ? 1024 : 640);
        await root.evaluate((main, { title, wide }) => {
          const doc = main.ownerDocument;
          const sheet = doc.createElement("section");
          sheet.className = "readme-preview";
          sheet.style.cssText = `box-sizing:border-box; display:grid; grid-template-rows:auto 1fr; gap:16px;
            min-height:${wide ? 0 : 600}px; padding:24px; color:#202a3b; border:1px solid #d6dbe4;
            background:linear-gradient(145deg,#f3f5fa,#faf9f5 64%);`;
          const heading = doc.createElement("h2");
          heading.textContent = title;
          heading.style.cssText = "margin:0; font:inherit; font-size:26px; font-weight:750; line-height:1.2; letter-spacing:-.03em";
          main.before(sheet);
          sheet.append(heading, main);
          main.style.placeSelf = "center";
          main.style.width = "100%";
        }, { title: recipe.title, wide });
        await frame.locator(".readme-preview").screenshot({ path: join(previews, slug + ".png"), animations: "disabled" });
      }
      console.log("Captured " + slug);
    }
  } finally { await context.close(); }
}

try {
  browser = await chromium.launch({ executablePath: browserPath(), chromiumSandbox: true });
  if (!readmeOnly) {
    server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--mode", "offline", "--host", "127.0.0.1", "--port", "0", "--bypass-lock"],
      { cwd: directory, stdio: ["ignore", "pipe", "inherit"] });
    await captureApp(await serverURL(server));
  }
  if (!appOnly) await captureScenes();
} finally {
  await browser?.close();
  await validator.close();
  if (server?.pid && server.exitCode === null && server.signalCode === null) {
    const finished = once(server, "exit");
    server.kill();
    await finished;
  }
}
