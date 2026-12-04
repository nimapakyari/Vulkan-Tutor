import { setTimeout as delay } from "node:timers/promises";

const timeout = 1800;
const numericTolerance = 1e-8;
const normalizeText = (value) => value?.trim().replace(/\s+/g, " ");

export function evaluateNumbers(operation, numbers) {
  if (operation === "sum") return numbers.reduce((sum, item) => sum + item, 0);
  if (operation === "difference") return numbers[0] - numbers[1];
  if (operation === "product") return numbers.reduce((product, item) => product * item, 1);
  if (operation === "ratio") return numbers[0] / numbers[1];
  if (operation === "maximum") return Math.max(...numbers);
  if (operation === "minimum") return Math.min(...numbers);
  throw new Error("Unknown numeric operation.");
}

function asNumber(value) {
  if (!value) return NaN;
  return Number(value.replace("−", "-"));
}

async function read(locator, attribute) {
  if (attribute === "value") return normalizeText(await locator.inputValue({ timeout }));
  if (attribute) return locator.getAttribute(attribute, { timeout });
  return normalizeText(await locator.evaluate((node) => node instanceof HTMLElement ? node.innerText : node.textContent, null, { timeout }));
}

function matches(actual, expected) {
  if (typeof expected === "string") return actual === normalizeText(expected);
  const number = evaluateNumbers(expected.operation, expected.numbers);
  return Math.abs(asNumber(actual) - number) <= (expected.tolerance ?? numericTolerance);
}

export async function verifyLearningScene(page, frame, scene, { keyboard = false, signal, readOnlyCanvas = false } = {}) {
  let checkedCalculation = false;
  const element = (id) => frame.locator("#" + id);
  async function press({ control, key, count = 1 }) {
    // A scene may keep its controls disabled while a local asset loads.
    const target = frame.locator("#" + control + ":not(:disabled):not([aria-disabled=true])");
    await target.waitFor({ state: "visible", timeout });
    for (let index = 0; index < count; index++) await target.press(key, { timeout });
    if (!await frame.locator("body").evaluate((body) => {
      const active = body.ownerDocument.activeElement;
      return active && active !== body && active.getClientRects().length > 0;
    }, null, { timeout })) {
      throw new Error(`Preserve visible keyboard focus after operating #${control}.`);
    }
  }
  async function center(locator) {
    await locator.scrollIntoViewIfNeeded({ timeout });
    const box = await locator.boundingBox({ timeout });
    if (!box?.width || !box.height) throw new Error("The drag control and destination must be visible.");
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  for (const [index, step] of scene.steps.entries()) {
    signal?.throwIfAborted();
    const control = element(step.control);
    const before = index === 0 ? await Promise.all(step.verify.map(async ({ target, attribute }) => {
      const locator = element(target);
      return await locator.count() ? read(locator, attribute) : null;
    })) : [];
    if (step.action === "inspect") {
      if (!readOnlyCanvas || scene.steps.length !== 1 || step.control !== "canvas-board") {
        throw new Error("Observation-only verification is reserved for a static canvas.");
      }
      await control.waitFor({ state: "visible", timeout });
      if (await control.getAttribute("data-readonly") !== "true") throw new Error("Verify the rendered static canvas.");
    } else if (step.action === "drag" && !keyboard) {
      const end = await center(element(step.to));
      const start = await center(control);
      if (Math.hypot(end.x - start.x, end.y - start.y) < 4) throw new Error("The drag must move to a distinct point.");
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      try { await page.mouse.move(end.x, end.y, { steps: 8 }); }
      finally { await page.mouse.up(); }
    } else if (step.action === "drag") await press(step.keyboard);
    else if (step.action === "key") await press(step);
    else if (step.action === "select") await control.selectOption(step.value, { timeout });
    else if (step.action === "input") await control.fill(step.value, { timeout });
    else if (keyboard) await press({ control: step.control, key: "Enter" });
    else await control.click({ timeout });

    const after = await Promise.all(step.verify.map(async ({ target, attribute, expected }) => {
      const locator = element(target);
      await locator.waitFor({ state: "visible", timeout });
      const deadline = Date.now() + 850;
      let actual = await read(locator, attribute);
      while (!matches(actual, expected) && Date.now() < deadline) {
        await delay(40, undefined, { signal });
        actual = await read(locator, attribute);
      }
      if (!matches(actual, expected)) {
        const value = typeof expected === "string" ? expected : evaluateNumbers(expected.operation, expected.numbers);
        throw new Error(`After ${step.action} on #${step.control}, #${target} ${attribute ?? "text"} must be ${JSON.stringify(value)}, got ${JSON.stringify(actual)}.`);
      }
      if (typeof expected !== "string") checkedCalculation = true;
      return actual;
    }));
    if (step.action !== "inspect" && index === 0 && after.every((value, position) => value === before[position])) {
      throw new Error("The first action must cause a visible change in the scene.");
    }
  }
  return checkedCalculation ? "scene-numeric" : "scene";
}
