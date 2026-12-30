import { mockLiveLesson } from "./liveLessonFixture";
import { expect, test } from "@playwright/test";

function audioResponse() {
  const samples = 2400;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples * 2, 40);
  return { body: wav, contentType: "audio/wav" };
}

test("reads existing and authored lesson blocks, sections, and tutor answers through the configured service", async ({ page, browserName }) => {
  await mockLiveLesson(page);
  const id = "narration-course";
  const course = { id, title: "Learn programming", lessonCount: 1, buildState: "complete", completedLessonCount: 0, teachingLanguage: "en" };
  const lesson = { id, courseId: id, title: "Measurements", question: "Compare measurements", objective: "Read a measurement aloud",
    activities: [], questions: [{ id: "narration-turn", question: "Which term should I use?", answer: "The API accepts C++.", created: 1 }],
    body: ["## Latency", "", "At p95, expect 2.5 ms.", "", "<!-- any:tts en-GB | The hexadecimal value is two F. -->", "",
      "Display `0x2F`.", "", "## Course material", "", "Review HTTP/2."].join("\n") };
  const view = { course, build: null, lesson, lessons: [lesson], memory: { notes: [], evidence: [], stages: [] } };
  await page.route("**/api/bootstrap?*", route => route.fulfill({ json: { courses: [course], view, voice: false } }));
  await page.route("**/api/course/narration-course*", route => route.fulfill({ json: view }));
  await page.route("**/api/voice/settings", route => route.fulfill({ json: {
    playbackSpeed: 1.08, playbackTone: "soft", transcription: { provider: "off" },
    playback: { provider: "http", format: "json", endpoint: "http://127.0.0.1:8000/speech" },
  } }));
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.src.startsWith("blob:")) document.documentElement.dataset.lastPlaybackSpeed = String(this.playbackRate);
      return play.call(this);
    };
    const connect = AudioContext.prototype.createMediaElementSource;
    AudioContext.prototype.createMediaElementSource = function (element) {
      document.documentElement.dataset.lastPlaybackTone = "soft";
      return connect.call(this, element);
    };
    window.speechSynthesis.speak = utterance => {
      document.documentElement.dataset.browserDelivery = `${utterance.rate.toFixed(2)},${utterance.pitch.toFixed(2)}`;
      setTimeout(() => utterance.onend?.(new SpeechSynthesisEvent("end", { utterance })), 0);
    };
  });
  const played: { text: string; language: string }[] = [];
  let serviceAvailable = true;
  await page.route("**/api/speak", route => {
    played.push(route.request().postDataJSON());
    return route.fulfill(serviceAvailable ? audioResponse() : { status: 502 });
  });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/?course=" + id);
  const section = page.locator('[data-lesson-section="part-latency"]');
  await expect(section.getByRole("heading", { name: "Latency", exact: true })).toBeVisible();
  expect(await section.innerText()).not.toContain("The hexadecimal value");
  const paragraphs = section.getByRole("button", { name: "Read this paragraph" });
  await expect(paragraphs.first()).toHaveCSS("opacity", "0");
  await paragraphs.first().press("Enter");
  await expect.poll(() => played[0]).toEqual({ text: "At ninety-fifth percentile, expect 2.5 milliseconds.", language: "en-US" });
  await expect(page.locator("html")).toHaveAttribute("data-last-playback-speed", "1");
  if (browserName === "chromium") await expect(page.locator("html")).toHaveAttribute("data-last-playback-tone", "soft");
  await expect(section.getByRole("button", { name: "Stop reading" })).toHaveCount(0);
  await expect(paragraphs.last()).toHaveCSS("opacity", "0");
  await section.getByText("Display", { exact: false }).click();
  await expect(paragraphs.first()).toHaveCSS("opacity", "0");
  await expect(paragraphs.last()).not.toHaveCSS("opacity", "0");
  await paragraphs.last().click();
  await expect.poll(() => played[1]).toEqual({ text: "The hexadecimal value is two F.", language: "en-GB" });
  await expect(section.getByRole("button", { name: "Stop reading" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Read entire lesson" })).toHaveCount(0);
  await section.getByRole("button", { name: "Read this section" }).press("Enter");
  await expect.poll(() => played.length).toBe(4);
  await expect(page.getByRole("button", { name: "Stop reading" })).toHaveCount(0);
  await page.getByRole("button", { name: "Read this section" }).last().press("Enter");
  await expect.poll(() => played.slice(2).map(chunk => chunk.language)).toEqual(["en-US", "en-GB", "en-US"]);
  expect(played[4].text).toContain("H T T P version 2");
  await expect(page.getByRole("button", { name: "Stop reading" })).toHaveCount(0);
  await page.getByRole("banner").getByRole("button",{name:"Saved",exact:true}).click();
  await page.getByRole("button",{name:"This lesson",exact:true}).click();
  const tutor = page.locator(".live-notebook");
  await tutor.getByText("Earlier questions").click();
  await tutor.getByRole("button", { name: "Read reply aloud" }).click();
  await expect.poll(() => played[5]).toEqual({ text: "The A P I accepts C plus plus.", language: "en-US" });
  await expect(tutor.getByRole("button", { name: "Read reply aloud" })).toBeVisible();
  serviceAvailable = false;
  await tutor.getByRole("button", { name: "Read reply aloud" }).click();
  const failedPlayback = tutor.getByRole("button", { name: "Retry reading" });
  await expect(failedPlayback).toHaveAccessibleDescription("The selected voice could not play.");
  await expect(page.locator("html")).not.toHaveAttribute("data-browser-delivery", /.+/);
});

test("reads a Persian paragraph with an accessible control in a narrow RTL lesson", async ({ page }) => {
  const id = "narration-persian";
  const course = { id, title: "ساختار داده", lessonCount: 1, buildState: "complete", completedLessonCount: 0, teachingLanguage: "fa" };
  const paragraph = "برای دسترسی به هر خانه، اندیس آن را مشخص کنید.";
  const lesson = { id, courseId: id, title: "آرایه", activities: [], body: `## خانه‌ها\n\n${paragraph}` };
  const view = { course, build: null, lesson, lessons: [lesson], memory: { notes: [], evidence: [], stages: [] } };
  await page.route("**/api/bootstrap?*", route => route.fulfill({ json: { courses: [course], view, voice: true } }));
  await page.route(`**/api/course/${id}*`, route => route.fulfill({ json: view }));
  await page.route("**/api/voice/settings", route => route.fulfill({ json: {
    transcription: { provider: "off" }, playback: { provider: "http", format: "json", endpoint: "http://127.0.0.1:8000/speech" },
  } }));
  await page.route("**/api/speak", route => route.fulfill(audioResponse()));
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(`/?course=${id}`);
  const text = page.locator("p.narrated-block").filter({ hasText: paragraph });
  await expect(text).toHaveCSS("direction", "rtl");
  const request = page.waitForRequest("**/api/speak");
  await text.getByRole("button", { name: "خواندن این بند" }).press("Enter");
  expect((await request).postDataJSON()).toEqual({ text: paragraph, language: "fa-IR" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
