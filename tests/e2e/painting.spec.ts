import { clickActivity } from "./activity-pointer";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

for (const theme of ["light", "dark"]) test("samples two regions of an offline museum painting inside a lesson in " + theme + " mode", async ({ page, request, baseURL }) => {
  const courseId = randomUUID();
  const response = await request.post("/api/learn", { headers: { origin: baseURL! }, data: {
    requestId: courseId, question: "Teach me color in Van Gogh’s The Bedroom", options: { size: "short" },
  } });
  expect(response.status()).toBe(202);
  await expect.poll(async () => (await (await request.get(`/api/course/${courseId}`)).json()).build?.state).toBe("complete");

  await page.route(/^https?:\/\//, (route) => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
  await page.addInitScript(mode => {
    if (window === window.top) localStorage.setItem("vulkan.theme", mode);
  }, theme);
  await page.goto(`/?course=${courseId}`);
  await page.getByRole("combobox", {name:"Preview interaction"}).selectOption({label:"Sample the painting"});
  const practice = page.frameLocator('iframe[title="Sample the painting"]').first();
  await expect(practice.getByText(/Art Institute of Chicago/)).toBeVisible();
  await expect.poll(() => practice.getByRole("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(330);

  const wall = practice.getByRole("button", { name: "Sample the wall" });
  await expect(wall).toBeEnabled();
  const foreground = theme === "light" ? "rgb(255, 255, 255)" : "rgb(36, 25, 20)";
  await expect(wall).toHaveCSS("color", foreground);
  await wall.hover();
  await expect(wall).toHaveCSS("color", foreground);
  await wall.press("Enter");
  await expect(practice.getByRole("status")).toContainText("Blue wall");
  const firstColor = await practice.locator("#hex").innerText();
  expect(firstColor).toMatch(/^#[0-9a-f]{6}$/);

  await clickActivity(practice.getByRole("button", { name: "Sample the blanket" }));
  await expect(practice.getByRole("status")).toContainText("Red blanket");
  await expect(practice.locator("#hex")).toHaveText(/^#[0-9a-f]{6}$/);
  await expect(practice.locator("#hex")).not.toHaveText(firstColor);
});
