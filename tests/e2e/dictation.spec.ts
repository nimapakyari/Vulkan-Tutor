import { expect, test, type Page } from "@playwright/test";

async function openPrompt(page: Page) {
  await page.route("**/api/voice/settings", route => route.fulfill({ json: {
    transcription: { provider: "http", format: "multipart", endpoint: "http://127.0.0.1:5002/listen" },
    playback: { provider: "off" },
  } }));
  // Silence from a virtual track only. The recorder double removes timing and
  // codec dependencies, while the actual MediaStreamTrack verifies cleanup.
  await page.addInitScript(() => {
    let context: AudioContext;
    let track: MediaStreamTrack | undefined;
    Object.defineProperty(window, "testMicState", { get: () => track?.readyState ?? "unused" });
    Object.defineProperty(navigator, "mediaDevices", { value: {
      getUserMedia: async () => {
        context ??= new AudioContext();
        const { stream } = context.createMediaStreamDestination();
        track = stream.getAudioTracks()[0];
        return stream;
      },
    } });
    window.MediaRecorder = class {
      state = "inactive";
      mimeType = "audio/wav";
      ondataavailable?: (event: { data: Blob }) => void;
      onstop?: () => void;
      start() { this.state = "recording"; }
      stop() {
        this.state = "inactive";
        queueMicrotask(() => {
          this.ondataavailable?.({ data: new Blob(["synthetic"]) });
          this.onstop?.();
        });
      }
    } as unknown as typeof MediaRecorder;
  });
  await page.goto("/");
  await page.getByRole("button", { name: "New course", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "What would you like to learn?" });
  const field = dialog.getByRole("textbox", { name: "What would you like to learn?" });
  const start = dialog.getByRole("button", { name: "Dictate course prompt" });
  const finish = dialog.getByRole("button", { name: "Finish dictation" });
  const mic = () => page.evaluate(() => Reflect.get(window, "testMicState"));
  await expect(start).toBeVisible();
  expect(await mic()).toBe("unused");
  return { dialog, field, start, finish, mic };
}

test("course dictation replaces selected words, stays in place, and never starts a course", async ({ page }) => {
  const submitted: string[] = [];
  await page.route("**/api/learn", route => { submitted.push(route.request().url()); return route.abort(); });
  const uploads: string[] = [];
  await page.route("**/api/voice/transcribe?*", route => {
    uploads.push(new URL(route.request().url()).searchParams.get("language") ?? "");
    return route.fulfill({ json: { text: "binary search" } });
  });
  const { dialog, field, start, finish, mic } = await openPrompt(page);
  const build = dialog.getByRole("button", { name: "Build course" });
  await field.fill("Explain loops in Python");
  await field.evaluate((node: HTMLTextAreaElement) => node.setSelectionRange(8, 13));
  // Allow the prompt enhancement row to finish opening before measuring.
  await start.click({ trial: true });
  const before = (await start.boundingBox())!;
  await start.click();
  await expect(build).toBeDisabled();
  await expect(finish).toBeVisible();
  expect(await mic()).toBe("live");
  expect(uploads).toEqual([]);
  const after = (await finish.boundingBox())!;
  expect(Math.abs(after.x - before.x)).toBeLessThan(2);
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);
  await finish.click();
  await expect(field).toHaveValue("Explain binary search in Python");
  await expect(build).toBeEnabled();
  expect(await mic()).toBe("ended");
  expect(uploads).toEqual(["en-US"]);
  expect(submitted).toEqual([]);
});

test("canceling a recording or closing course setup discards audio without changing the draft", async ({ page }) => {
  const uploads: string[] = [];
  await page.route("**/api/voice/transcribe?*", route => { uploads.push(route.request().url()); return route.abort(); });
  const { dialog, field, start, finish, mic } = await openPrompt(page);
  await field.fill("My own course");
  await start.click();
  await dialog.getByRole("button", { name: "Cancel dictation" }).click();
  await expect(field).toHaveValue("My own course");
  expect(await mic()).toBe("ended");
  await start.click();
  await expect(finish).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(start).toBeVisible();
  expect(await mic()).toBe("ended");
  await start.click();
  await expect(finish).toBeVisible();
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(mic).toBe("ended");
  expect(uploads).toEqual([]);
});
