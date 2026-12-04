import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const { version } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));

test.beforeEach(async ({ context, baseURL }) => {
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    return url.origin === baseURL || !/^https?:$/.test(url.protocol) ? route.continue() : route.abort();
  });
});

test("offers both new samples and tracks an English exercise and lesson locally", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  const apiCalls: string[] = [];
  page.on("request", request => { if (new URL(request.url()).pathname.startsWith("/api/")) apiCalls.push(request.url()); });
  await page.goto("/");
  const courses = page.getByRole("region", { name: "Sample courses" });
  await expect(courses.locator("[data-course-id]")).toHaveCount(2);
  await expect(page.getByLabel(`Version ${version}`)).toBeVisible();
  await courses.getByRole("button", { name: /English for a Train Journey/ }).click();
  await expect(page.getByRole("heading", { name: "Ask for a return ticket" })).toBeVisible();
  const next = page.getByRole("button", { name: "Continue", exact: true });
  const tutor = page.getByRole("button", { name: /Ask Vulcan/i });
  await expect(next).toBeVisible();
  await expect(tutor).toBeVisible();
  await expect.poll(async () => {
    const [button, orb] = await Promise.all([next.boundingBox(), tutor.boundingBox()]);
    return Boolean(button && orb && button.x + button.width < orb.x);
  }).toBe(true);
  const gap = page.frameLocator('iframe[title="Choose the ticket"]');
  await gap.getByRole("button", { name: "a return ticket", exact: true }).click();
  await gap.getByRole("button", { name: "Check answer" }).click();
  const compose = page.getByRole("tab", { name: "Ask at the ticket window" });
  await compose.click();
  const dialog = page.frameLocator('iframe[title="Ask at the ticket window"]');
  for (const tile of ["Could I have", "a return ticket", "to York"]) {
    await dialog.getByRole("button", { name: tile, exact: true }).click();
  }
  await dialog.getByRole("button", { name: "Send reply", exact: true }).click();
  await expect(dialog.getByText("Of course. When are you coming back?")).toBeVisible();
  await next.click();
  await expect(page.getByRole("heading", { name: "Read a platform change" })).toBeVisible();
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await expect(courses.locator('[data-course-id="demo-english"]').getByRole("progressbar")).toHaveAttribute("value", "1");
  await page.reload();
  await expect(courses.locator('[data-course-id="demo-english"]').getByRole("progressbar")).toHaveAttribute("value", "0");
  expect(apiCalls).toEqual([]);
});

test("runs JavaScript and fits the animated search panel and long code on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.addInitScript(() => document.addEventListener("animationstart", event => {
    if (event.target instanceof HTMLElement && event.target.classList.contains("cm-search")) {
      document.documentElement.dataset.searchAnimation = event.animationName;
    }
  }));
  await page.goto("/?course=demo-programming&lesson=demo-programming-2");
  const code = page.locator('[data-task-kind="javascript"]');
  const content = code.locator(".cm-content");
  await content.fill("function readAt(values, index) {\n  // " + "single-long-line".repeat(34) + "\n  return values[index];\n}");
  await expect(code.locator(".cm-lineNumbers").getByText("4", { exact: true })).toBeVisible();
  expect((await code.locator(".cm-gutters").boundingBox())!.width).toBeLessThan(32);
  const search = code.getByRole("button", { name: "Find in code" });
  const panel = code.locator(".cm-search");
  await search.click();
  await expect(search).toHaveAttribute("aria-expanded", "true");
  await expect(panel).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-search-animation", /^code-search-/);
  const close = panel.getByRole("button", { name: "close", exact: true });
  const bounds = await close.boundingBox();
  expect(bounds?.width).toBeGreaterThanOrEqual(40);
  expect(bounds?.height).toBeGreaterThanOrEqual(40);
  const fits = await code.locator(".code-workspace").evaluate(workspace => {
    const content = workspace.getBoundingClientRect();
    const finder = workspace.querySelector(".cm-search");
    const scroll = workspace.querySelector(".cm-scroller");
    return { noPageOverflow: document.documentElement.scrollWidth <= 320,
      controlsFit: Array.from(finder!.querySelectorAll("button,input")).every(control => control.getBoundingClientRect().right <= content.right),
      horizontalCodeScroll: scroll!.scrollWidth > scroll!.clientWidth };
  });
  expect(fits).toEqual({ noPageOverflow: true, controlsFit: true, horizontalCodeScroll: true });
  await search.click();
  await expect(panel).toHaveCount(0);
  await expect(search).toHaveAttribute("aria-expanded", "false");
  await search.click();
  await close.click();
  await expect(panel).toHaveCount(0);
  await code.getByRole("button", { name: "Run test cases" }).click();
  await expect(code.getByText("3 of 3 cases passed")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Guided" })).toBeVisible();
  await page.getByRole("tab", { name: "Independent" }).click();
  await expect(page.getByRole("tab", { name: "Independent" })).toHaveAttribute("aria-selected", "true");
  const practice = page.locator("[data-primary-visual]").first();
  await expect(practice).toHaveCSS("position", "static");
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(practice).toHaveCSS("position", "absolute");
  const paragraph = page.locator("[data-lesson-section] p").first();
  const [reading, exercise] = await Promise.all([paragraph.boundingBox(), practice.boundingBox()]);
  expect(reading!.x + reading!.width).toBeLessThan(exercise!.x);
});
