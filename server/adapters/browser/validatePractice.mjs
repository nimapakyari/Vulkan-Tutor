import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { practiceDocument } from "../../../shared/practice/frame.ts";
import { checkPractice } from "../../../shared/practice/check.ts";
import { isActivityLibrary } from "../../../shared/practice/libraries.ts";
import { getLessonMedia, lessonMediaByteLimit } from "../../../shared/contracts/lessonMedia.ts";
import { hasFigurePanel } from "../../modules/practice/recipe.mjs";
import { evaluateNumbers, verifyLearningScene } from "./verifyLearningScene.mjs";
import { verifySceneArtifact } from "./verifySceneArtifact.mjs";
import { verifyLessonMedia } from "./verifyLessonMedia.mjs";

const chromeOnMac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const chromeOnLinux = "/usr/bin/google-chrome";
const chromeOnWindows = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA]
  .filter(Boolean).map((directory) => join(directory, "Google", "Chrome", "Application", "chrome.exe"));
export const browserPath = () => process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  [chromeOnMac, chromeOnLinux, "/usr/bin/chromium", ...chromeOnWindows].find(existsSync);

export function checkAnswerFixture(check) {
  if (!check) throw new Error("The exercise lacks verification cases.");
  const input = { question: check.question, expected: check.answer, mode: check.mode };
  if (checkPractice({ ...input, answer: check.wrong }, () => {}).correct) {
    throw new Error("The wrong example matches the answer key.");
  }
  if (check.check === "text") return "behavior";
  const { numbers, operation } = check;
  if (!numbers?.length || !operation || (operation === "difference" && numbers.length !== 2)) {
    throw new Error("Provide the numbers and operation behind the test case.");
  }
  const value = evaluateNumbers(operation, numbers);
  if (!Number.isFinite(Number(check.answer)) || Math.abs(Number(check.answer) - value) > 1e-8) {
    throw new Error("The answer key disagrees with the independent numeric check.");
  }
  return "independent";
}

// Inspect the rendered figure; deliberate overlaps between artwork layers are allowed.
function figureLayoutIssue(root, { custom, figurePanel }) {
  for (const svg of root.querySelectorAll("figure svg:not(svg svg)")) {
    const bounds = svg.getBoundingClientRect();
    if (!bounds.width || !bounds.height) continue;
    const boxes = [];
    for (const label of svg.querySelectorAll("text")) {
      if (label.closest("defs, symbol, [aria-hidden=true]") || !label.textContent.trim()) continue;
      const style = getComputedStyle(label);
      const box = label.getBoundingClientRect();
      if (!box.width || !box.height || style.visibility === "hidden" || Number(style.opacity) === 0) continue;
      if (box.left < bounds.left - 3 || box.right > bounds.right + 3 ||
          box.top < bounds.top - 3 || box.bottom > bounds.bottom + 3) return "Keep label inside the figure: " + label.textContent.slice(0,40);
      for (const prior of boxes) {
        const w = Math.max(0, Math.min(box.right, prior.right) - Math.max(box.left, prior.left));
        const h = Math.max(0, Math.min(box.bottom, prior.bottom) - Math.max(box.top, prior.top));
        if (w*h > .45 * Math.min(box.width*box.height, prior.width*prior.height)) return "Separate overlapping labels near: " + label.textContent.slice(0,40);
      }
      boxes.push(box);
    }
  }
  if (figurePanel) {
    const groups = [...root.querySelectorAll("[data-figure-panel] > :is(figure,[data-any-controls],output)")];
    const boxes = groups.map(group => group.getBoundingClientRect()).filter(box => box.width && box.height);
    for (const [index, box] of boxes.entries()) {
      if (boxes.slice(0, index).some(other =>
        Math.min(box.right, other.right) - Math.max(box.left, other.left) > 2 &&
        Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) > 2)) {
        return "Keep the model, controls and readings in separate, non-overlapping areas.";
      }
    }
  }
  if (custom || figurePanel) {
    const controls = root.querySelectorAll("[data-any-scene] > [data-any-controls] :is(button,[role=button],select)");
    for (const control of controls) {
      const { width, height } = control.getBoundingClientRect();
      if (!width || !height || getComputedStyle(control).visibility !== "visible") continue;
      const label = (control.getAttribute("aria-label") || control.textContent.trim()).slice(0, 40);
      if (height < 44 || width < 24) return "Give this toolbar control a 44px touch height and room for its label: " + label;
      if (control.scrollWidth > control.clientWidth + 2 && getComputedStyle(control).overflowX === "hidden") {
        return "Allow the toolbar label to wrap without clipping: " + label;
      }
    }
  }
  return "";
}

export function createPracticeValidator(directory) {
  // Concurrent tabs in one Chromium process can steal keyboard focus in the verifier.
  const workers = Array.from({ length: Math.min(2, availableParallelism()) }, () => ({ busy: false }));
  const shutdown = new AbortController();
  const waiting = new Map();
  const retiring = new Set();
  let closing;

  async function getBrowser(worker) {
    if (worker.browser?.isConnected()) return worker.browser;
    worker.launching = chromium.launch({ executablePath: browserPath(), chromiumSandbox: true, timeout: 12_000 });
    try {
      worker.browser = await worker.launching;
      return worker.browser;
    } finally { worker.launching = undefined; }
  }

  function startWaiting() {
    for (const worker of workers) {
      if (!waiting.size) return;
      if (worker.busy) continue;
      worker.busy = true;
      const [group, queue] = waiting.entries().next().value;
      const start = queue.shift();
      waiting.delete(group);
      // Let other lessons reach a verifier before draining a long batch.
      if (queue.length) waiting.set(group, queue);
      void start(worker).finally(() => { worker.busy = false; startWaiting(); });
    }
  }

  function validate(activity, signal, mode = "practice") {
    const runSignal = AbortSignal.any(signal ? [signal, shutdown.signal] : [shutdown.signal]);
    return new Promise((resolve, reject) => {
      runSignal.throwIfAborted();
      const queue = waiting.get(signal) ?? [];
      function cancel() {
        queue.splice(queue.indexOf(start), 1);
        if (!queue.length) waiting.delete(signal);
        reject(runSignal.reason);
      }
      async function start(worker) {
        runSignal.removeEventListener("abort", cancel);
        try {
          runSignal.throwIfAborted();
          const browser = await getBrowser(worker);
          runSignal.throwIfAborted();
          // Creating a browser page has no Playwright timeout. Retire a stalled
          // process so a single activity cannot block other lessons in the queue.
          const deadline = AbortSignal.any([runSignal, AbortSignal.timeout(25_000)]);
          const interrupted = Promise.withResolvers();
          function stop() {
            worker.browser = undefined;
            const cleanup = browser.close().catch(() => {});
            retiring.add(cleanup);
            void cleanup.then(() => retiring.delete(cleanup));
            interrupted.reject(deadline.reason);
          }
          deadline.addEventListener("abort", stop, { once: true });
          try {
            resolve(await Promise.race([verify(browser, activity, deadline, mode), interrupted.promise]));
          } finally {
            deadline.removeEventListener("abort", stop);
          }
        } catch (error) { reject(runSignal.aborted ? runSignal.reason : error); }
      }
      runSignal.addEventListener("abort", cancel, { once: true });
      queue.push(start);
      waiting.set(signal, queue);
      startWaiting();
    });
  }

  async function verify(instance, activity, signal, mode) {
    signal.throwIfAborted();
    const verification = activity.verification;
    const interaction = mode === "practice" ? activity.interaction : null;
    const scene = interaction?.steps ? interaction : null;
    const customScene = Boolean(scene && !activity.recipe?.kind);
    const figurePanel = Boolean(scene && hasFigurePanel(activity.recipe?.kind));
    const sceneArtifact = mode === "practice" ? activity.scene : null;
    const hasMedia = mode === "practice" && activity.recipe?.kind === "media";
    const media = hasMedia ? getLessonMedia(activity.mediaAsset) : undefined;
    if (hasMedia && !media) throw new Error("Use an approved lesson media asset.");
    const keyCheck = sceneArtifact ? "scene-engine" : media ? "media-playback" : interaction ? "interaction" : checkAnswerFixture(verification);
    const palette = await readFile(join(directory, "src", "theme.css"), "utf8");
    const mediaBytes = media ? await readFile(join(directory, "public", "lesson-media", media.file)) : undefined;
    if (mediaBytes && (!mediaBytes.byteLength || mediaBytes.byteLength > lessonMediaByteLimit)) throw new Error("Invalid lesson media size.");
    const tools = (activity.libraries ?? []).filter(isActivityLibrary);
    const libraries = await Promise.all(tools.map((id) => {
      const file = readFile(join(directory, "public", "activity-libs", id + ".js"), "utf8");
      return tools.includes("composed") && id === "three" ? file.catch(() => "") : file;
    }));
    signal.throwIfAborted();
    const context = await instance.newContext({ viewport: { width: figurePanel ? 900 : sceneArtifact?.reviewLayout ? 752 : 540, height: 800 }, reducedMotion: scene ? "no-preference" : "reduce",
      offline: true, serviceWorkers: "block", acceptDownloads: false });
    try {
      signal.throwIfAborted();
      // The QA frame uses the same opaque-origin, offline runtime as the app.
      // Give srcdoc a stable parent origin without contacting a server.
      const harness = "http://practice-check.test/";
      await context.route("**/*", (route) => {
        const request = route.request();
        if (request.url() === harness && request.isNavigationRequest()) {
          return route.fulfill({ contentType: "text/html", body: '<iframe title="Practice check" sandbox="allow-scripts allow-forms" style="border:0;width:100%;height:740px"></iframe>' });
        }
        return media && /^(?:blob|data):/.test(request.url()) ? route.continue() : route.abort();
      });
      const page = await context.newPage();
      const errors = [];
      await page.goto(harness, { timeout: 3000 });
      await page.evaluate((media) => {
        window.__grades = [];
        addEventListener("message", ({ source, origin, data, ports }) => {
          if (!window.__practicePort && origin === "null" && source === document.querySelector("iframe")?.contentWindow &&
              data?.app === "any-practice" && data.token === "qa" && ports[0]) {
            window.__practicePort = ports[0];
            let mediaRequests = 0;
            ports[0].onmessage = ({ data }) => {
              if (data.kind === "answer") window.__grades.push(data.data);
              if (data.kind === "lesson-media" && media && Number.isInteger(data.data?.id)) {
                const id = data.data.id;
                if (++mediaRequests === 1) {
                  ports[0].postMessage({ id, error: "The clip is temporarily unavailable." });
                  return;
                }
                const bytes = Uint8Array.from(atob(media.base64), char => char.charCodeAt(0)).buffer;
                ports[0].postMessage({ id, result: { bytes, mime: media.mime } }, [bytes]);
              }
            };
          }
        });
      }, media && { base64: mediaBytes.toString("base64"), mime: media.mime });
      page.on("pageerror", (error) => errors.push(error.message));
      const html = practiceDocument(activity.html, "qa", null, libraries, { palette, embedded: customScene || figurePanel });
      const mount = async () => {
        await Promise.all([
          page.waitForEvent("framenavigated", { predicate: (frame) => frame.url() === "about:srcdoc", timeout: 3000 }),
          page.locator("iframe").evaluate((frame, html) => {
            window.__practicePort?.close();
            window.__practicePort = undefined;
            frame.srcdoc = html;
          }, html),
        ]);
      };
      await mount();
      const frame = page.frameLocator("iframe");
      if (media) {
        await verifyLessonMedia(frame, media, activity.recipe.moments, signal);
        await page.setViewportSize({ width: 320, height: 740 });
        await mount();
        await verifyLessonMedia(frame, media, activity.recipe.moments, signal);
        if (errors.length) throw new Error("The media player raised a browser error: " + errors[0]);
        return { state: "verified", keyCheck };
      }
      if (sceneArtifact) {
        const renderer = await verifySceneArtifact(frame, sceneArtifact, signal);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.setViewportSize({ width: 360, height: 740 });
        await mount();
        await verifySceneArtifact(frame, sceneArtifact, signal);
        if (errors.length) throw new Error("The scene raised a browser error: " + errors[0]);
        return { state: "verified", keyCheck, renderer };
      }
      if (scene) {
        const flexible = customScene || figurePanel || activity.recipe?.kind === "illustration";
        async function checkLayout() {
          if (!flexible) return;
          const issue = await frame.locator("body").evaluate(figureLayoutIssue, { custom: customScene, figurePanel });
          if (issue) throw new Error(issue);
        }
        await checkLayout();
        const readOnlyCanvas = activity.recipe?.kind === "canvas";
        const result = await verifyLearningScene(page, frame, scene, { signal, readOnlyCanvas });
        await checkLayout();
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.setViewportSize({ width: 320, height: 740 });
        await mount();
        await checkLayout();
        await verifyLearningScene(page, frame, scene, { keyboard: true, signal, readOnlyCanvas });
        await checkLayout();
        const body = frame.locator("body");
        if (await body.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2)) {
          throw new Error("The scene scrolls sideways on a narrow screen.");
        }
        if (errors.length) throw new Error("The scene raised a browser error: " + errors[0]);
        return { state: "verified", keyCheck: result };
      }
      if (interaction) {
        const control = frame.locator("#" + interaction.control);
        const output = frame.locator("#" + interaction.output);
        const timeout = 2500;
        await control.waitFor({ state: "visible", timeout });
        const before = (await output.innerText({ timeout })).trim();
        if (interaction.action === "click") await control.press("Enter", { timeout });
        else if (interaction.action === "select") await control.selectOption(interaction.value, { timeout });
        else await control.press(interaction.action === "increment" ? "ArrowRight" : "ArrowLeft", { timeout });
        await output.waitFor({ state: "visible", timeout });
        const after = (await output.innerText({ timeout })).trim();
        if (!after || after === before || errors.length) throw new Error("The learning control must visibly update its explanation.");
        await page.setViewportSize({ width: 320, height: 740 });
        if (await control.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2)) {
          throw new Error("The activity scrolls sideways on a narrow screen.");
        }
        return { state: "verified", keyCheck };
      }
      const control = frame.locator("#" + verification.control);
      const input = frame.locator("#" + verification.input);
      const status = frame.locator("#" + verification.feedback);
      const click = () => control.click({ timeout: 2200 });
      const feedback = () => status.innerText({ timeout: 2200 }).then((text) => text.trim());
      await input.waitFor({ state: "visible", timeout: 3500 });
      if (!await input.evaluate((field) => Boolean(field.labels?.length || field.getAttribute("aria-label")?.trim() ||
          field.getAttribute("aria-labelledby")?.trim()))) {
        throw new Error("Give the answer field a visible label or an accessible name.");
      }
      if (!await status.evaluate((node) => Boolean(node.closest('output,[role="status"],[role="alert"],[aria-live]:not([aria-live="off"])')))) {
        throw new Error("Expose answer feedback in a live region.");
      }
      const initial = await feedback();
      await click();
      const empty = await feedback();
      await input.fill(verification.wrong, { timeout: 2200 });
      await click();
      const wrong = await feedback();
      await page.setViewportSize({ width: 320, height: 740 });
      const target = await control.boundingBox();
      if (!target || Math.min(target.height, target.width) < 42) {
        throw new Error("Make the primary answer action at least 44 pixels tall and wide on small screens.");
      }
      await input.fill(verification.answer, { timeout: 2200 });
      if (await input.evaluate((node) => node.tagName === "INPUT")) await input.press("Enter", { timeout: 2200 });
      else { await control.focus(); await control.press("Enter", { timeout: 2200 }); }
      const correct = await feedback();
      const grades = await page.waitForFunction(() => window.__grades.length >= 2, undefined, { timeout: 1500 })
        .then(() => page.evaluate(() => window.__grades));
      if (grades.length !== 2 || grades[0].correct !== false || grades[1].correct !== true ||
          grades[0].answer !== verification.wrong || grades[1].answer !== verification.answer) {
        throw new Error("The shared answer check reported unexpected grades.");
      }
      if (await input.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2)) {
        throw new Error("The practice scrolls sideways on a narrow screen.");
      }
      if (!empty || empty === initial || !wrong || wrong === empty || !correct || correct === wrong || errors.length) {
        throw new Error("Empty, wrong, and correct attempts need distinct visible feedback.");
      }
      return { state: "verified", keyCheck };
    } finally {
      if (instance.isConnected()) await context.close();
    }
  }

  function close() {
    return closing ??= (async () => {
      shutdown.abort();
      await Promise.all(workers.map(async (worker) => {
        await worker.launching?.catch(() => {});
        await worker.browser?.close();
      }));
      await Promise.all(retiring);
    })();
  }

  return { validate, close };
}
