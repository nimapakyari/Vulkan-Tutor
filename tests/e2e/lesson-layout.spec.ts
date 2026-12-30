import { expect, test } from "@playwright/test";

test("renders a two-column lesson, local formulas and compact interactions on the reading surface", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: /^(New course|Create your first course)$/ }).click();
  const dialog = page.getByRole("dialog", { name: /^(What would you like to learn\?|Course plan)$/ });
  await dialog.getByRole("textbox", { name: "What would you like to learn?" })
    .fill("Teach weighted means in one lesson using two columns and a formula.");
  await dialog.locator(".course-advanced-toggle").click();
  await dialog.getByLabel("Lesson delivery").selectOption("chapter");
  await dialog.getByRole("button", { name: "Preview plan" }).click();
  const accepted = page.waitForResponse((response) => response.url().endsWith("/api/learn") && response.status() === 202);
  await dialog.getByRole("button", { name: "Build course" }).click();
  const { course } = await (await accepted).json();
  await page.locator(`[data-course-id="${course.id}"] .library-course`).click();

  await page.getByRole("button",{name:"Lesson material",exact:true}).click();
  const lesson = page.locator(".lesson-copy");
  const columns = lesson.locator(".lesson-columns");
  await expect(columns.locator(".katex-display")).toHaveCount(2);
  await expect(columns.locator('mark[data-tone="blue"]')).toHaveText("equal");
  await expect(columns.locator('mark[data-tone="mint"]')).toHaveText("unequal");
  await expect(lesson.locator("strong").getByText("count each person once.")).toBeVisible();
  const left = columns.locator(".lesson-column").nth(0);
  const right = columns.locator(".lesson-column").nth(1);
  let first = (await left.boundingBox())!;
  let second = (await right.boundingBox())!;
  expect(first.y).toBeCloseTo(second.y, 0);
  expect(first.x).toBeLessThan(second.x);

  const compact = lesson.locator(".lesson-inline-slot[data-compact]").first();
  const figure = compact.locator(".inline-practice");
  await expect(figure).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  const quick = figure.frameLocator("iframe");
  await expect(quick.locator("html")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await quick.getByRole("button", { name: "No, the weights are equal" }).press("Enter");
  await expect(quick.locator("#scene-result")).toContainText("average of the two means");
  // The full chart belongs beside the article. Its two short checks stay in the reading flow.
  await expect(lesson).toHaveAttribute("data-two-column", "true");
  const checks = lesson.locator(".lesson-reading .lesson-exercise .lesson-inline-slot[data-compact]");
  await expect(checks).toHaveCount(2);
  const chart = lesson.locator(".lesson-practice-stack .lesson-inline-slot[data-primary-visual]");
  await expect(chart).toHaveCount(1);
  const plot = chart.frameLocator("iframe");
  await plot.getByRole("group", { name: "Calculation method" }).getByRole("button", { name: "Weighted" }).press("Enter");
  await expect(plot.locator("#scene-value-0")).toHaveText("18");
  const quiz = checks.last().frameLocator("iframe");
  await quiz.getByRole("button", { name: "Closer to 10" }).press("Enter");
  await expect(quiz.locator("#scene-result")).toContainText("larger group");

  await page.setViewportSize({ width: 320, height: 760 });
  first = (await left.boundingBox())!;
  second = (await right.boundingBox())!;
  expect(first.x).toBeCloseTo(second.x, 0);
  expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await expect(columns.locator(".katex-display")).toHaveCount(2);
});
