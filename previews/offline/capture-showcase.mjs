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
const standalonePreview = "guitar-score";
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
    const englishContent = ".english-focus-intro, .english-focus-work";
    const lessonContent = ".lesson-layout > .lesson-reading, .lesson-practice-stack [data-primary-visual]";
    const capture = async (name, content) => {
      if (content) await page.locator(".activity-loading:visible, .activity-mount[aria-busy=true]:visible").first().waitFor({ state: "hidden" });
      await page.evaluate(async () => {
        await document.fonts.ready;
        document.querySelector(".lesson-pane")?.scrollTo({ top: 0, behavior: "instant" });
      });
      await page.mouse.move(0, 0);
      const clip = content ? await page.locator(content).evaluateAll((elements) => {
        const boxes = elements.map(element => element.getBoundingClientRect()).filter(box => box.width && box.height);
        if (!boxes.length) throw new Error("No lesson content to capture");
        const inset = 16;
        const left = Math.max(0, Math.floor(Math.min(...boxes.map(box => box.left))) - inset);
        const top = Math.max(0, Math.floor(Math.min(...boxes.map(box => box.top))) - inset);
        const right = Math.min(innerWidth, Math.ceil(Math.max(...boxes.map(box => box.right))) + inset);
        const bottom = Math.ceil(Math.max(...boxes.map(box => box.bottom)));
        if (bottom > innerHeight) throw new Error("Lesson content does not fit the capture viewport");
        return { x: left, y: top, width: right - left, height: Math.min(innerHeight, bottom + inset) - top };
      }) : undefined;
      const path = name ? join(output, name + ".png") : undefined;
      const style = content ? ".tutor-launch, [data-lesson-completion], .english-focus .lesson-completion { visibility: hidden !important; }" : undefined;
      const screenshot = await page.screenshot({ path, clip, style, animations: "disabled" });
      if (name) console.log("Captured " + name);
      return screenshot;
    };
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(base);
    await page.locator('[data-course-id="demo-guitar"] .library-course').waitFor();
    await page.locator(".dashboard-field canvas").waitFor();
    await capture("dashboard");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1320, height: 920 });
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
    await capture("lesson", lessonContent);

    await page.setViewportSize({ width: 1320, height: 1480 });
    await page.goto(base + "/?course=demo-programming&lesson=demo-programming-2");
    const editor = page.locator('[data-task-kind="javascript"]');
    await editor.locator(".cm-content").fill("function readAt(values, index) {\n  return values[index];\n}");
    await editor.getByRole("button", { name: "Run test cases" }).click();
    await editor.getByText("3 of 3 cases passed").waitFor();
    await capture("code-tests", lessonContent);

    await page.setViewportSize({ width: 1320, height: 1100 });
    await page.goto(base + "/?course=demo-physics-3d&lesson=demo-physics-3d-2");
    const spatial = page.frameLocator('iframe[title="Follow the hinges into a flat net"]');
    await spatial.locator('[data-renderer="webgl"]').waitFor();
    const unfold = spatial.getByRole("slider", { name: "Unfold" });
    await unfold.press("End");
    for (let step = 0; step < 9; step++) await unfold.press("ArrowLeft");
    await unfold.blur();
    await capture("physics-3d", lessonContent);

    await page.setViewportSize({ width: 1320, height: 1280 });
    await page.goto(base + "/?course=demo-guitar");
    const guitar = page.frameLocator("iframe.activity-frame");
    const note = guitar.locator("#guitar-score-note-2");
    await note.click();
    await guitar.locator('#guitar-score-note-2[aria-pressed="true"]').waitFor();
    await note.blur();
    await capture("guitar", lessonContent);

    await page.setViewportSize({ width: 1320, height: 1080 });
    await page.goto(base + "/?course=demo-english-conversation");
    const conversationFrame = 'iframe[title="Ask about another way to York"]';
    const conversation = page.frameLocator(conversationFrame);
    for (const phrase of ["What’s the quickest way", "to get", "to York tonight"]) {
      await conversation.getByRole("button", { name: phrase, exact: true }).click();
    }
    await conversation.getByRole("button", { name: "Send reply", exact: true }).click();
    await conversation.getByText(/There’s a replacement bus at 10:20/).waitFor();
    const conversationHeight = await conversation.locator("body").evaluate(async (body) => {
      await Promise.allSettled(body.getAnimations({ subtree: true })
        .filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime))
        .map(animation => animation.finished));
      return Math.ceil(Math.max(body.getBoundingClientRect().height, body.scrollHeight));
    });
    await page.waitForFunction(({ selector, height }) =>
      document.querySelector(selector)?.getBoundingClientRect().height >= height,
    { selector: conversationFrame, height: conversationHeight }, { timeout: 5000 });
    await capture("english-conversation", englishContent);

    await page.setViewportSize({ width: 393, height: 1020 });
    await page.goto(base + "/?course=demo-english");
    await page.getByRole("tab", { name: "Ask at the ticket window" }).click();
    const exercise = page.frameLocator('iframe[title="Ask at the ticket window"]');
    await exercise.getByRole("button", { name: "Could I have", exact: true }).waitFor();
    const screen = await capture(undefined, englishContent);
    // Use the PNG's IHDR height and width to avoid resizing during capture.
    const height = Math.ceil(393 * screen.readUInt32BE(20) / screen.readUInt32BE(16));
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 460, height: height + 112 });
    await phone.setContent(`
      <style>
        *{box-sizing:border-box}body{margin:0;display:grid;place-items:center;height:100vh;background:radial-gradient(ellipse at 27% 25%,#473c49,#19181b 83%)}
        .phone{padding:9px;border:2px solid #746976;border-radius:49px;background:#111013;box-shadow:0 24px 58px #0006,inset 0 0 0 2px #b8abb3;position:relative}
        .screen{border-radius:38px;overflow:hidden;background:#1c1b1e}
        img{width:393px;height:auto;display:block}
        .cap,.chin{height:23px;display:grid;place-items:center}
        .cap::before{content:"";width:75px;height:12px;background:#09090a;border-radius:12px}
        .chin::after{content:"";width:102px;height:4px;background:#d8d2da;border-radius:4px}
      </style>
      <div class="phone"><div class="screen"><div class="cap"></div><img alt="Vulkan English lesson on a phone" src="data:image/png;base64,${screen.toString("base64")}"><div class="chin"></div></div></div>
    `);
    await phone.locator("img").evaluate(element => element.decode());
    await phone.screenshot({ path: join(output, "mobile.png"), animations: "disabled" });
    console.log("Captured mobile");
  } finally { await context.close(); }
}

async function captureScenes() {
  const palette = await readFile(join(directory, "src", "theme.css"), "utf8");
  const packagePath = (name, file) => join(directory, "node_modules", "@fontsource-variable", name, "files", file);
  const latin = await readFile(packagePath("manrope", "manrope-latin-wght-normal.woff2"));
  const font = (buffer) => "data:font/woff2;base64," + buffer.toString("base64");
  // Keep CSS and screen pixels aligned across the sandbox boundary.
  const context = await browser.newContext({ viewport: { width: 1056, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  // The scene stage is isolated in the same sandbox used by the application.
  const harness = "http://showcase.test/";
  const markup = '<style>html,body{margin:0;background:transparent} iframe{display:block;border:0;margin:16px;width:1024px;height:850px}</style><iframe title="Scene" sandbox="allow-scripts allow-forms"></iframe>';
  await context.route("**/*", (route) => route.request().url() === harness && route.request().isNavigationRequest()
    ? route.fulfill({ contentType: "text/html", body: markup }) : route.abort());
  try {
    const page = await context.newPage();
    for (const example of showcaseScenes) {
      const { slug, recipe, shot } = example;
      if (readmeOnly && slug !== standalonePreview) continue;
      const activity = showcaseActivity(example);
      if (recipe) checkTeachingScene(activity);
      await validator.validate(activity, AbortSignal.timeout(35_000));
      const libraries = await Promise.all((activity.libraries ?? []).map((id) =>
        readFile(join(directory, "public", "activity-libs", id + ".js"), "utf8")));
      const document = practiceDocument(activity.html, "showcase", null, libraries,
        { palette, latinFont: font(latin), embedded: true, writingFeedback: true, dark: true });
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
      if (slug === standalonePreview) {
        await page.locator("iframe").evaluate((iframe) => { iframe.style.width = "1024px"; });
        await root.evaluate((main, title) => {
          const doc = main.ownerDocument;
          const sheet = doc.createElement("section");
          sheet.className = "readme-preview";
          sheet.style.cssText = `box-sizing:border-box; display:grid; grid-template-rows:auto 1fr; gap:16px;
            padding:24px; color:var(--ink); border:1px solid var(--soft-line);
            background:var(--lesson-surface);`;
          const heading = doc.createElement("h2");
          heading.textContent = title;
          heading.style.cssText = "margin:0; font:inherit; font-size:26px; font-weight:750; line-height:1.2; letter-spacing:-.03em";
          main.before(sheet);
          sheet.append(heading, main);
          main.style.placeSelf = "center";
          main.style.width = "100%";
        }, recipe.title);
        await frame.locator(".readme-preview").screenshot({ path: join(previews, slug + ".png"), animations: "disabled" });
      }
      console.log("Captured " + slug);
    }
  } finally { await context.close(); }
}

try {
  browser = await chromium.launch({ executablePath: browserPath(), chromiumSandbox: true, args: ["--enable-unsafe-swiftshader"] });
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
