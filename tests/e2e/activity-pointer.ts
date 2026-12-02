import { expect, type Locator } from "@playwright/test";

// Scrolling a cross-origin frame updates its compositor surface asynchronously.
// Wait until the browser delivers a real pointer to the control before clicking.
export async function clickActivity(control: Locator) {
  await expect(async () => {
    await control.hover();
    expect(await control.evaluate((element) => element.matches(":hover"))).toBe(true);
  }).toPass({ timeout: 5000, intervals: [50, 100] });
  await control.click();
}
