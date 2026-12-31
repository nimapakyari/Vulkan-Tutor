import { expect, test } from "@playwright/test";

test("opens a chapter-built course in guided teaching and enters its separate practice", async ({ page }) => {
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

  await expect(page.locator(".guided-lesson h1")).toBeVisible();
  await expect(page.getByRole("button", {name:"Lesson material"})).toHaveCount(0);
  const mapButton = page.getByRole("button",{name:"Course map",exact:true});
  await mapButton.click();
  const map = page.locator(".lv-roadmap");
  await map.getByRole("button",{name:/^Edit · /}).first().click();
  const edit = page.getByRole("dialog",{name:"Edit lesson"});
  await expect(edit.locator(".revision-lesson-picker ol input:checked")).toHaveCount(1);
  await edit.getByRole("button",{name:"Cancel"}).click();
  await mapButton.click();
  await map.getByRole("button",{name:"Add chapter"}).click();
  const add = page.getByRole("dialog",{name:"Add chapter"});
  await expect(add.getByRole("spinbutton")).toHaveValue("3");
  await add.getByRole("button",{name:"Close dialog"}).click();
  await mapButton.click();
  await map.getByRole("button",{name:/^Practice · /}).first().click();
  await expect(page.locator(".guided-practice .guided-board")).toBeVisible();
  await page.getByRole("button",{name:"Lesson",exact:true}).click();
  const pass = page.getByRole("button",{name:"Pass",exact:true});
  await expect(page.locator(".guided-step")).toBeVisible();
  if (await pass.isVisible()) await pass.click();
  await page.getByRole("button",{name:"Practice",exact:true}).click();
  await expect(page.locator(".guided-practice .guided-board")).toBeVisible();
  await expect(page.locator(".lesson-copy")).toHaveCount(0);
  await page.getByRole("button",{name:"Lesson",exact:true}).click();
  await expect(page.locator(".guided-step")).toBeVisible();
  await page.getByRole("button",{name:"Return to practice"}).click();
  await expect(page.locator(".guided-practice .guided-board")).toBeVisible();
});
