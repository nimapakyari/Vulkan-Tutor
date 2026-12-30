import { clickActivity } from "./activity-pointer";
import { test, expect, type Page } from "@playwright/test";

async function planAndOpen(page: Page, question: string, course: RegExp) {
  await page.goto("/");
  await page.getByRole("button", { name: /^(New course|Create your first course)$/ }).click();
  const dialog = page.getByRole("dialog", { name: /^(What would you like to learn\?|Course plan)$/ });
  await dialog.getByRole("textbox", { name: "What would you like to learn?" }).fill(question);
  await dialog.getByLabel("Course length").selectOption("custom");
  await dialog.getByLabel("Lesson count").selectOption("1");
  await dialog.getByLabel("Count preference").selectOption("exact");
  await dialog.locator(".course-advanced-toggle").click();
  await dialog.getByLabel("Lesson delivery").selectOption("chapter");
  await dialog.getByRole("button", { name: "Preview plan" }).click();
  const accepted = page.waitForResponse((response) => response.url().endsWith("/api/learn") && response.status() === 202);
  await dialog.getByRole("button", { name: "Build course" }).click();
  const { course: created } = await (await accepted).json();
  await page.locator(`[data-course-id="${created.id}"]`).getByRole("button", { name: course }).click();
  return page.frameLocator("iframe.activity-frame");
}

test("keeps a reading gist and heading on their own paragraph in the general workspace", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.route("**/api/subject-modules", async (route) => {
    const response = await route.fetch();
    const { modules } = await response.json();
    await route.fulfill({ response, json: { modules: modules.map((module: { id: string }) =>
      module.id === "english" ? { ...module, capabilities: { focusedStudy: false } } : module) } });
  });
  const scene = await planAndOpen(page, "Practise IELTS matching headings", /^IELTS Matching Headings/);
  const first = scene.getByRole("button", { name: "Paragraph A", exact: true });
  const draft = scene.getByRole("textbox", { name: "Main idea in your own words (optional)" });
  const detail = scene.getByRole("button", { name: /Measuring nighttime noise/ });
  const match = scene.getByRole("button", { name: /Why shade makes streets/ });
  const check = scene.getByRole("button", { name: "Check heading" });
  const feedback = scene.locator("#headings-feedback");
  await expect(scene.locator("#headings-paragraph-0")).toHaveAttribute("dir", "ltr");
  await expect(check).toBeDisabled();
  await expect(feedback).toBeHidden();
  await expect(detail).toBeHidden();
  await draft.fill("Shade makes it easier to walk.");
  await clickActivity(scene.getByRole("button", { name: "Show headings" }));
  await clickActivity(detail);
  await clickActivity(check);
  await expect(feedback).toHaveAttribute("data-fit", "no");
  await expect(feedback).toContainText("Nighttime noise is one measurement");
  await expect(scene.locator("#headings-paragraph-0 [data-clue]")).toHaveCount(1);
  await clickActivity(match);
  await expect(feedback).toBeHidden();
  await clickActivity(check);
  await expect(feedback).toHaveAttribute("data-fit", "yes");
  await clickActivity(scene.getByRole("button", { name: "Next paragraph" }));
  await expect(match).toBeDisabled();
  await expect(draft).toHaveValue("");
  await page.reload();
  await expect(match).toBeDisabled();
  await clickActivity(first);
  await expect(draft).toHaveValue("Shade makes it easier to walk.");
  await expect(feedback).toHaveAttribute("data-fit", "yes");
});

test("lets the learner see a clause change scope and answer the new notice independently", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const scene = await planAndOpen(page, "Teach English relative clauses", /^English Relative Clauses/);
  const result = scene.locator("#scope-feedback");
  await expect(result).toHaveAttribute("data-covered", "2");
  await clickActivity(scene.getByRole("button", { name: "With commas", exact: true }));
  await expect(result).toHaveAttribute("data-covered", "3");
  await expect(result).toHaveAttribute("data-outcome", "conflict");
  await expect(scene.locator(".scope-member[data-scope-conflict]")).toContainText("Leo");
  await clickActivity(scene.getByRole("button", { name: "New notice" }));
  await expect(result).toBeHidden();
  const check = scene.getByRole("button", { name: "Check notice" });
  await expect(check).toBeDisabled();
  await clickActivity(scene.getByRole("button", { name: "No commas" }));
  await expect(result).toBeHidden();
  await clickActivity(check);
  await expect(result).toHaveAttribute("data-outcome", "retry");
  await clickActivity(scene.getByRole("button", { name: "With commas", exact: true }));
  await clickActivity(check);
  await expect(result).toHaveAttribute("data-outcome", "fit");
  await page.reload();
  await expect(result).toHaveAttribute("data-outcome", "fit");
});

test("organizes twenty language targets into four labs and keeps a draft when changing turns", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 790 });
  const first = await planAndOpen(page, "Practise 20 English sentence patterns in four situations.", /^Twenty Patterns in Use/);
  const tabs = page.getByRole("tablist", { name: "Lesson activities" }).getByRole("tab");
  await expect(tabs).toHaveCount(4);
  await expect(page.locator("iframe.activity-frame")).toHaveCount(1);
  const secondExample = page.getByRole("status", { name: "Example 2 of 5" });
  await expect(page.getByRole("status", { name: "Example 1 of 5" })).toBeVisible();
  await first.getByRole("textbox").fill("Could you send the file please?");
  await first.getByRole("button", { name: "Send reply" }).press("Enter");
  await expect(first.locator("#lab-follow-up-text")).toHaveText("Sure, I'll forward it now.");
  await first.getByRole("button", { name: "Next turn" }).press("Enter");
  await expect(secondExample).toBeVisible();
  await expect(first.locator("#lab-clock-row")).toBeHidden();
  await expect(first.getByRole("textbox")).toHaveValue("");
  const [savedPhrase] = await Promise.all([
    page.waitForResponse(response => response.url().endsWith("/english-notebook") && response.request().method() === "POST"),
    clickActivity(page.getByRole("button", { name: "Save to notebook" })),
  ]);
  expect((await savedPhrase.json()).entry).toMatchObject({
    text: "Do you mean...?", sources: expect.arrayContaining([expect.objectContaining({ note: "Do you mean noon today or tomorrow?" })]),
  });
  await tabs.nth(0).press("ArrowRight");
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(tabs.nth(1)).toBeFocused();
  await expect(first.locator("#lab-task")).toHaveText("Join the delay and its real cause.");
  await tabs.nth(1).press("ArrowLeft");
  await expect(secondExample).toBeVisible();
  await page.reload();
  await expect(secondExample).toBeVisible();
  await first.getByRole("button", { name: "Previous turn" }).press("Enter");
  await expect(first.getByRole("textbox")).toHaveValue("Could you send the file please?");
  await expect(first.locator("#lab-follow-up-text")).toBeVisible();
});

test("reframes the same grammar events and keeps both drafts separate", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 820 });
  const scene = await planAndOpen(page, "Teach the present perfect using a timeline.", /^Grammar on a Timeline/);
  const rail = scene.locator("#tense-rail");
  const draft = scene.getByRole("textbox");
  const sample = scene.locator("#tense-sample");
  const reveal = scene.getByRole("button", { name: "See a sample" });
  const markers = rail.locator("[data-event]");
  const locations = () => markers.evaluateAll((dots) => dots.map((dot) => dot.getBoundingClientRect().x));
  await expect(markers).toHaveCount(4);
  await expect(rail.locator("[data-in-window]")).toHaveCount(2);
  await expect(markers.nth(0)).not.toHaveAttribute("data-in-window", "");
  await expect(markers.nth(1)).toHaveAttribute("data-in-window", "");
  await expect(markers.nth(2)).toHaveAttribute("data-in-window", "");
  await expect(markers.nth(3)).not.toHaveAttribute("data-in-window", "");
  const initialLocations = await locations();
  await expect(reveal).toBeDisabled();
  await draft.fill("I took two photos yesterday.");
  await scene.getByRole("button", { name: "Since Monday" }).press("Enter");
  await expect(rail.locator("[data-in-window]")).toHaveCount(4);
  expect(await locations()).toEqual(initialLocations);
  await expect(draft).toHaveValue("");
  await draft.fill("I've taken four photos since Monday.");
  await clickActivity(reveal);
  await expect(sample).toHaveText("I’ve taken four photos since Monday.");
  await scene.getByRole("button", { name: "Yesterday" }).press("Enter");
  await expect(draft).toHaveValue("I took two photos yesterday.");
  await expect(sample).toBeHidden();
  await page.reload();
  await expect(draft).toHaveValue("I took two photos yesterday.");
  await clickActivity(scene.getByRole("button", { name: "Since Monday" }));
  await expect(draft).toHaveValue("I've taken four photos since Monday.");
  await expect(sample).toBeVisible();
  expect(await scene.locator("body").evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("moves the affected thing to the front and makes the by-phrase optional", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 790 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const scene = await planAndOpen(page, "Teach the passive voice", /^Active and Passive Voice/);
  await expect(scene.locator("#voice-tokens .voice-phrase").first()).toHaveAttribute("id", "voice-agent");
  await scene.getByRole("button", { name: "Focus on what changed" }).press("Enter");
  await expect(scene.locator("#voice-tokens .voice-phrase").first()).toHaveAttribute("id", "voice-receiver");
  await expect(scene.locator("#voice-sentence")).toHaveText("The lift was repaired by the technician.");
  await scene.getByRole("button", { name: "Name the doer" }).press("Space");
  await expect(scene.locator("#voice-sentence")).toHaveText("The lift was repaired.");
  const draft = scene.getByRole("textbox");
  await draft.fill("The corridor was cleaned.");
  await clickActivity(scene.getByRole("button", { name: "See a sample" }));
  await expect(scene.locator("#voice-sample")).toBeVisible();
  await page.reload();
  await expect(draft).toHaveValue("The corridor was cleaned.");
  await expect(scene.locator("#voice-sentence")).toHaveText("The lift was repaired.");
});

test("distinguishes evidence from a missing fact in IELTS Reading", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 810 });
  const scene = await planAndOpen(page, "Practise true / false / not given in IELTS reading.", /^IELTS Reading with Evidence/);
  const submit = scene.getByRole("button", { name: "Check the evidence" });
  await clickActivity(scene.getByRole("button", { name: "True", exact: true }));
  await expect(submit).toBeDisabled();
  await scene.getByRole("button", { name: /Members may borrow/ }).press("Space");
  await clickActivity(submit);
  await expect(scene.locator("#reading-feedback")).toHaveAttribute("data-reading-state", "supported");
  await expect(scene.locator("#reading-line-1")).toHaveAttribute("data-evidence-key", "");
  await scene.getByRole("button", { name: "Next" }).press("Enter");
  await scene.locator("#reading-line-2").press("Enter");
  await scene.locator("#reading-line-3").press("Enter");
  await clickActivity(scene.getByRole("button", { name: "False", exact: true }));
  await clickActivity(submit);
  await expect(scene.locator("#reading-passage [data-evidence-key]")).toHaveCount(2);
  await scene.getByRole("button", { name: "Next" }).press("Enter");
  await clickActivity(scene.getByRole("button", { name: "Not Given", exact: true }));
  await clickActivity(submit);
  await expect(scene.locator("#reading-reason")).toContainText("tools");
  await expect(scene.locator("#reading-passage [data-evidence-key]")).toHaveCount(0);
  expect(await scene.locator("body").evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("keeps the chart next to a full Task 1 report and preserves the first draft", async ({ page }) => {
  const scene = await planAndOpen(page, "Write a full IELTS Task 1 report from a line chart.", /^IELTS Task 1 Report/);
  const draft = scene.locator("#scene-draft");
  const count = scene.locator("#writing-count");
  const compare = scene.getByRole("button", { name: "Sample", exact: true });
  await expect(scene.locator("html")).toHaveCSS("overflow-y", "hidden");
  await expect(scene.locator(".scene-chart")).toBeVisible();
  await expect(scene.locator("#writing-drill-pattern")).toHaveText("overtook … / remained below …");
  await clickActivity(scene.locator("#writing-drills-toggle"));
  const miniDraft = scene.locator("#writing-drill-draft");
  const compareSentence = scene.getByRole("button", { name: "Compare sentence" });
  await expect(compareSentence).toBeDisabled();
  await miniDraft.fill("Overall, tram trips overtook bus trips.");
  await clickActivity(compareSentence);
  await expect(scene.locator("#writing-drill-sample")).toContainText("tram travel overtook bus travel");
  await clickActivity(scene.getByRole("button", { name: "Next exercise" }));
  await expect(scene.locator("#writing-drill-pattern")).toHaveText("stood at …, compared with …");
  await expect(miniDraft).toBeEmpty();
  await clickActivity(scene.getByRole("button", { name: "Previous", exact: true }));
  await expect(miniDraft).toHaveValue("Overall, tram trips overtook bus trips.");
  await expect(draft).toBeEmpty();
  await expect(compare).toBeHidden();
  const first = "Tram journeys increased. ".repeat(50).trim();
  await draft.fill(first);
  await expect(count).toHaveText("150 / 150 words");
  await expect(count).toHaveAttribute("data-word-goal", "");
  await clickActivity(compare);
  await expect(scene.locator("#writing-sample")).toContainText("tram travel grew steadily");
  await draft.fill("Tram journeys grew throughout the period.");
  await expect(scene.locator("#writing-first")).toHaveText(first);
});

for (const theme of ["light", "dark"]) test("opens a full Task 2 draft after the position and support turns in " + theme + " mode", async ({ page }) => {
  await page.addInitScript(mode => {
    if (window === window.top) localStorage.setItem("vulkan.theme", mode);
  }, theme);
  const scene = await planAndOpen(page, "Train IELTS Task 2 on whether public transport should be free.", /^IELTS Task 2 Argument/);
  const next = scene.getByRole("button", { name: "Next turn" });
  await expect(scene.locator("#lab-target")).toHaveText("Position");
  await expect(scene.locator("#lab-patterns")).toContainText("fare revenue");
  await next.press("Enter");
  await expect(scene.locator("#lab-target")).toHaveText("Support");
  await next.press("Enter");
  await expect(scene.locator("#lab-target")).toHaveText("Concession");
  await expect(scene.locator("#lab-patterns")).toContainText("although");
  await next.press("Enter");
  await expect(scene.locator("#lab-task")).toContainText("250 words");
  await scene.getByRole("textbox").fill("Reliable buses make work more accessible.");
  await expect(scene.locator("#lab-words")).toHaveText("6 / 250 words");
  const sample = scene.getByRole("button", { name: "Sample", exact: true });
  const review = scene.getByRole("button", { name: "Review answer" });
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(scene.getByRole("textbox")).toHaveCSS("color-scheme", theme);
  const fieldColor = await scene.getByRole("textbox").evaluate((field) => {
    const swatch = document.createElement("span");
    swatch.style.color = "var(--interaction-field)";
    document.body.append(swatch);
    const color = getComputedStyle(swatch).color;
    swatch.remove();
    return { color, background: getComputedStyle(field).backgroundColor };
  });
  expect(fieldColor.background).toBe(fieldColor.color);
  const [reviewBox, sampleBox] = await Promise.all([review.boundingBox(), sample.boundingBox()]);
  expect(Math.abs(reviewBox!.y - sampleBox!.y)).toBeLessThan(1);
  expect(sampleBox!.x - reviewBox!.x - reviewBox!.width).toBeGreaterThanOrEqual(7);
  expect(sampleBox!.x + sampleBox!.width).toBeLessThanOrEqual(320);
  await clickActivity(sample);
  await expect(scene.locator("#lab-reason")).toContainText("opening excerpt");
});

test("reviews a long draft and keeps feedback attached to the version submitted", async ({ page }) => {
  let submitted = "";
  await page.route("**/api/coach", async (route) => {
    const request = route.request().postDataJSON();
    submitted = request.answer;
    expect(request.writing).toEqual({ focus: "task2", language: "en", draftLanguage: "en" });
    await route.fulfill({ json: { turn: { id: "review", created: 1, question: submitted, exercise: request.prompt,
      answer: "The position is clear. Develop the example.\n\nfree buses helps → free buses help\nUse a plural verb." }, memory: { notes: [], skills: [], profile: [] }, result: {
      verdict: "unscored", feedback: "The position is clear. Develop the example.", hint: "Describe a worker’s actual journey.",
      edits: [{ original: "free buses helps", revision: "free buses help", reason: "Use a plural verb." }],
    } } });
  });
  const scene = await planAndOpen(page, "Train IELTS Task 2 on whether public transport should be free.", /^IELTS Task 2 Argument/);
  for (let i = 0; i < 3; i++) await scene.getByRole("button", { name: "Next turn" }).press("Enter");
  const draft = scene.getByRole("textbox");
  await expect(draft).toHaveAttribute("data-mode", "essay");
  const revision = scene.getByRole("button", { name: "Review answer" });
  await expect(revision).toBeDisabled();
  const answer = "I think free buses helps. " + "This is supporting evidence. ".repeat(120).trim();
  expect(answer.length).toBeGreaterThan(3200);
  await draft.fill(answer);
  await expect(revision).toBeEnabled();
  await revision.press("Enter");
  const feedback = scene.locator(".draft-review-feedback");
  await expect(feedback).toContainText("free buses helps → free buses help");
  await expect(feedback).toContainText("Use a plural verb.");
  expect(submitted).toBe(answer);
  await expect(draft).toHaveValue(answer);
  await expect(revision).toBeHidden();
  await draft.fill(answer.replace("buses helps", "buses help"));
  await expect(feedback).toBeHidden();
  await expect(revision).toBeEnabled();
});

test("uses a two-minute timer for the IELTS Speaking long turn", async ({ page }) => {
  const scene = await planAndOpen(page, "Practice IELTS Speaking about learning a skill.", /^IELTS Speaking Practice/);
  await expect(scene.locator("#lab-target")).toHaveText("Part 1");
  await scene.getByRole("button", { name: "Next turn" }).press("Enter");
  await expect(scene.locator("#lab-target")).toHaveText("Part 2");
  await expect(scene.locator("#lab-clock")).toHaveText("1:00");
  await page.clock.install();
  await scene.getByRole("button", { name: "Start timer" }).press("Enter");
  await expect(scene.locator("#lab-clock-guide")).toHaveText("Preparation");
  await page.clock.fastForward(61_000);
  await expect(scene.locator("#lab-clock-guide")).toHaveText("Response time");
  await expect(scene.locator("#lab-clock")).toHaveText(/^(2:00|1:59)$/);
  await scene.getByRole("button", { name: "Next turn" }).press("Enter");
  await expect(scene.locator("#lab-target")).toHaveText("Part 3");
  await expect(scene.locator("#lab-clock")).toHaveText("0:45");
});

test("keeps a gray square physically identical while the two color surrounds change", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const scene = await planAndOpen(page, "Compare the same gray against different surrounds.", /^Color in Context/);
  const field = (name: string) => scene.locator("#context-" + name + "-field");
  const surrounds = () => Promise.all(["first", "second"].map((name) =>
    field(name).evaluate((el) => getComputedStyle(el).backgroundColor)));
  const chips = () => scene.locator(".context-swatch").evaluateAll((elements) => elements.map((el) => getComputedStyle(el).backgroundColor));
  const initial = ["rgb(42, 42, 42)", "rgb(224, 224, 224)"];
  await expect.poll(surrounds).toEqual(initial);
  expect(await chips()).toEqual(["rgb(145, 145, 145)", "rgb(145, 145, 145)"]);
  await scene.getByRole("button", { name: "Swap backgrounds" }).press("Enter");
  await expect.poll(surrounds).toEqual(initial.toReversed());
  await scene.getByRole("button", { name: "Match backgrounds" }).press("Enter");
  await expect.poll(async () => new Set(await surrounds()).size).toBe(1);
  expect(await chips()).toEqual(["rgb(145, 145, 145)", "rgb(145, 145, 145)"]);
  await expect(scene.locator("#context-code")).toHaveText("#919191");
});

test("renders the approved optics scene inside the lesson and drags the light source", async ({ page }) => {
  const scene = await planAndOpen(page, "Teach refraction from air to water.", /^Light at the Boundary/);
  const angle = scene.getByRole("slider", { name: "Angle in air" });
  await expect(scene.locator("main[data-any-scene]")).toHaveAttribute("dir", "ltr");
  await expect(scene.locator("#scene-transmitted")).toHaveText("22.1°");
  await expect(page.locator(".lesson-copy")).toContainText("bends toward the normal");
  await expect(page.locator(".lesson-copy")).not.toContainText(":::scene");
  const beam = scene.locator("#scene-visual");
  const grip = scene.locator("#scene-torch");
  await grip.scrollIntoViewIfNeeded();
  const plot = (await beam.boundingBox())!;
  const handle = (await grip.boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(plot.x + plot.width * 0.24, plot.y + plot.height * 0.28, { steps: 6 });
  await page.mouse.up();
  await expect(angle).not.toHaveValue("30");
  await expect(scene.locator("#scene-transmitted")).not.toHaveText("22.1°");
  await angle.press("Home");
  await expect(scene.locator("#scene-transmitted")).toHaveText("0°");
});

for (const forceMedia of [false, true]) {
  test("locates a unison on the fretboard with " + (forceMedia ? "media playback" : "the browser's audio path"), async ({ page, browserName }) => {
    test.skip(forceMedia && browserName !== "chromium", "Use Chromium to exercise the media decoder with Web Audio disabled.");
    await page.setViewportSize({ width: 326, height: 760 });
    await page.addInitScript((forceMedia) => {
      if (window === window.top) return;
      if (forceMedia) Object.defineProperty(window, "AudioContext", { value: undefined });
      const started: { hz?: number; when?: number }[] = [];
      Object.defineProperty(window, "guitarAudio", { value: started });
      if (!window.AudioContext) {
        const media = { played: 0 };
        Object.defineProperty(window, "guitarMedia", { value: media });
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = async function () {
          await play.call(this);
          media.played++;
        };
        const makeUrl = URL.createObjectURL;
        URL.createObjectURL = function (source) {
          if (source instanceof Blob && source.type === "audio/wav") {
            void source.arrayBuffer().then((wave) => {
              const view = new DataView(wave);
              const rate = view.getUint32(24, true);
              const times = (wave.byteLength - 44) / 2 / rate > 0.6 ? [0, 0.61] : [0];
              times.forEach((when) => {
                const offset = Math.round((when + 0.022) * rate);
                function error(period: number) {
                  let sum = 0;
                  for (let index = offset; index < offset + 900; index++) {
                    const current = view.getInt16(44 + index * 2, true);
                    const next = view.getInt16(44 + (index + period) * 2, true);
                    sum += (current - next) ** 2;
                  }
                  return sum;
                }
                // Search around the expected period of the open B string.
                const center = Math.round(rate / 246.94);
                const periods = Array.from({ length: 21 }, (_, index) => center - 10 + index);
                const period = periods.reduce((best, next) => error(next) < error(best) ? next : best);
                started.push({ hz: rate / period, when });
              });
            });
          }
          return makeUrl.call(URL, source);
        };
        return;
      }
      const frequencies = new WeakMap<AudioParam, number>();
      const setValue = AudioParam.prototype.setValueAtTime;
      const start = OscillatorNode.prototype.start;
      AudioParam.prototype.setValueAtTime = function (value, time) {
        frequencies.set(this, value);
        return setValue.call(this, value, time);
      };
      OscillatorNode.prototype.start = function (when) {
        started.push({ hz: frequencies.get(this.frequency), when });
        start.call(this, when);
      };
    }, forceMedia);
    const scene = await planAndOpen(page, "Teach the guitar fretboard.", /^Guitar Fretboard/);
    const listen = scene.getByRole("button", { name: "Hear both" });
    const audio = () => scene.locator("body").evaluate(() => (window as Window & { guitarAudio?: { hz: number; when: number }[] }).guitarAudio);
    const decoded = () => scene.locator("body").evaluate(() => (window as Window & { guitarMedia?: { played: number } }).guitarMedia?.played);
    const muted = () => scene.locator("body").evaluate(() => (window as Window & { any?: { soundMuted(): boolean } }).any?.soundMuted());
    await expect(scene.locator("#guitar-reference-note")).toHaveText("B3");
    await page.getByRole("banner").getByRole("button", { name: "Mute sound", exact: true }).click();
    await expect.poll(muted).toBe(true);
    await expect(listen).toBeDisabled();
    expect(await audio()).toEqual([]);
    await page.getByRole("banner").getByRole("button", { name: "Unmute sound", exact: true }).click();
    await expect.poll(muted).toBe(false);
    await scene.getByRole("button", { name: "String 3 · fret 4", exact: true }).press("Enter");
    await expect(scene.locator("#guitar-relationship")).toHaveText("Same pitch, different position");
    await expect(scene.locator("#guitar-current-hz")).toHaveAttribute("data-hz", String(440 * 2 ** ((59 - 69) / 12)));
    await expect.poll(async () => (await audio())?.length).toBe(1);
    await clickActivity(listen);
    await expect.poll(async () => (await audio())?.slice(-2).map(({ hz }) => Math.round(hz))).toEqual([247, 247]);
    const audioStatus = scene.locator("#guitar-audio-status");
    if (await decoded() !== undefined && browserName === "webkit") {
      await expect.poll(async () => (await decoded())! > 0 || (await audioStatus.textContent())?.includes("unavailable")).toBe(true);
    } else {
      if (forceMedia) await expect.poll(decoded).toBeGreaterThan(0);
      await expect(audioStatus).toBeEmpty();
    }
    const lastPair = (await audio())!.slice(-2);
    expect(lastPair[1].when - lastPair[0].when).toBeCloseTo(0.61, 4);

    const sound = scene.getByRole("button", { name: "Sound", exact: true });
    await sound.click();
    await expect(listen).toBeDisabled();
    const count = (await audio())!.length;
    await clickActivity(scene.getByRole("button", { name: "String 5 · fret 2", exact: true }));
    await expect(scene.locator("#guitar-current-note")).toHaveText("B2");
    await expect(scene.locator("#guitar-relationship")).toHaveAttribute("data-comparison", "octave");
    expect(await audio()).toHaveLength(count);
    await page.reload();
    await expect(scene.locator("#guitar-current-note")).toHaveText("B2");
    await expect(sound).toHaveAttribute("aria-pressed", "false");
    expect(await scene.locator("body").evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(326);
  });
}

test("hears the G-to-B exception at the fourth fret and moves across the board with a keyboard", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const scene = await planAndOpen(page, "Teach me standard guitar tuning with an interactive fretboard.", /^Guitar Fretboard/);
  const reference = scene.locator("#guitar-reference-note");
  const result = scene.locator("#guitar-relationship");
  await expect(reference).toHaveText("B3");
  const fifth = scene.getByRole("button", { name: "String 3 · fret 5", exact: true });
  await fifth.press("Enter");
  await expect(scene.locator("#guitar-current-note")).toHaveText("C4");
  await expect(result).toHaveText("Your note is higher than the reference.");
  await fifth.press("ArrowLeft");
  const fourth = scene.getByRole("button", { name: "String 3 · fret 4", exact: true });
  await expect(fourth).toBeFocused();
  await expect(result).toHaveText("Your note is higher than the reference.");
  await page.keyboard.press("Enter");
  await expect(result).toHaveText("Same pitch, different position");
  await scene.getByRole("button", { name: "Set reference" }).press("Enter");
  await expect(scene.locator("#guitar-position-16")).toHaveAttribute("data-reference", "");
  await expect(scene.locator("#guitar-position-16")).toBeFocused();
  await expect(scene.locator("#guitar-board button[tabindex='0']")).toHaveCount(1);
});

test("shows the orbit at the chosen radius and supports a quarter turn without animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const scene = await planAndOpen(page, "Explain the orbital period of a planet.", /^A Planet’s Year/);
  await expect(scene.locator("main[data-any-scene]")).toHaveAttribute("lang", "en");
  await scene.getByRole("slider", { name: "Orbital radius" }).press("End");
  await expect(scene.locator("#scene-orbit-period")).toHaveText("2.83");
  const planet = scene.locator("#scene-orbit-planet");
  const startingPosition = await planet.getAttribute("transform");
  await clickActivity(scene.getByRole("button", { name: "Advance a quarter" }));
  await expect(planet).not.toHaveAttribute("transform", startingPosition!);
  await expect(scene.locator("#scene-orbit-elapsed")).toHaveText("0.71");
  await expect(scene.getByRole("button", { name: "Advance a quarter" })).toHaveAttribute("aria-pressed", "false");
});

test("selects recorded time points and reads both lines at the same point on a chart", async ({ page }) => {
  const scene = await planAndOpen(page, "Teach me to compare the cooling curves for a plain cup and an insulated cup.", /^Two Cups Cooling/);
  const time = scene.getByRole("button", { name: "15 min", exact: true });
  await expect(scene.locator("#scene-visual polyline")).toHaveCount(2);
  await expect(scene.locator("#scene-gap")).toHaveText("0");
  await time.press("Enter");
  await expect(time).toHaveAttribute("aria-pressed", "true");
  await expect(scene.locator("#scene-value-0")).toHaveText("45");
  await expect(scene.locator("#scene-value-1")).toHaveText("56");
  await expect(scene.locator("#scene-gap")).toHaveText("+11");
  const plot = scene.locator("#scene-visual");
  await plot.scrollIntoViewIfNeeded();
  const bounds = await plot.boundingBox();
  if (!bounds) throw new Error("The chart is missing.");
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(bounds.x + bounds.width * .86, y);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * .14, y, { steps: 10 });
  await expect(scene.locator("#scene-gap")).toHaveText("0");
  await page.mouse.up();
});

test("links a circuit's load, voltage curve and time controls inside the English lesson", async ({ page }) => {
  const scene = await planAndOpen(page, "Teach the RC transient with a selectable parallel load in one lesson.", /^A Capacitor Under Load/);
  const curve = scene.locator("#rc-curve");
  const centerCurve = await curve.getAttribute("d");
  await expect(scene.locator("#rc-final")).toHaveText("4.50");
  await expect(scene.locator("#rc-tau")).toHaveText("30.00");
  await clickActivity(scene.getByRole("button", { name: "18 kΩ" }));
  await expect(curve).not.toHaveAttribute("d", centerCurve!);
  await expect(scene.locator("#rc-reference")).toBeVisible();
  await expect(scene.locator("#rc-load-label")).toHaveText("18 kΩ");
  await expect(scene.locator("#rc-final")).toHaveText("6.75");
  await expect(scene.locator("#rc-tau")).toHaveText("45.00");
  await clickActivity(scene.getByRole("button", { name: "Go to one time constant" }));
  await expect(scene.locator("#rc-time")).toHaveText("45.00");
  await expect(scene.locator("#rc-voltage")).toHaveText("4.63");

  const plot = scene.getByRole("img", { name: /^Capacitor voltage over time/ });
  await expect(async () => {
    const size = (await plot.boundingBox())!;
    await plot.hover({ position: { x: size.width * 0.3, y: size.height / 2 } });
    expect(await plot.evaluate(element => element.matches(":hover"))).toBe(true);
  }).toPass({ timeout: 5000 });
  const box = (await plot.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  expect(Number(await scene.locator("#rc-time").innerText())).toBeGreaterThan(170);
  await scene.getByRole("slider", { name: "Time" }).press("Home");
  await expect(scene.locator("#rc-voltage")).toHaveText("1.00");
  await clickActivity(scene.getByRole("button", { name: "Play", exact: true }));
  await expect(scene.locator("#rc-time")).not.toHaveText("0.00");
  await clickActivity(scene.getByRole("button", { name: "Pause", exact: true }));
  await expect(scene.getByRole("button", { name: "Play", exact: true })).toHaveAttribute("aria-pressed", "false");
});

test("drags an English particle between English phrases", async ({ page }) => {
  const scene = await planAndOpen(page, "Explain the placement of only in a sentence.", /^One Word, Three Readings/);
  await expect(scene.locator("main[data-scene-kind=focus]")).toHaveAttribute("dir", "ltr");
  await expect(scene.locator(".focus-sentence")).toHaveAttribute("lang", "en");
  await expect(scene.locator(".focus-sentence")).toHaveAttribute("dir", "ltr");
  const word = scene.locator("#focus-word");
  const bike = scene.locator("#focus-slot-1");
  await expect(bike).toHaveAccessibleName("the blue bike");
  await expect(word).toHaveText("Only");
  await expect(scene.locator("#focus-alt-0")).toBeVisible();
  await expect(scene.locator("#focus-alt-1")).toBeHidden();

  async function dragTo(target: ReturnType<typeof scene.locator>) {
    await target.scrollIntoViewIfNeeded();
    const from = (await word.boundingBox())!;
    const to = (await target.boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
    await page.mouse.up();
  }
  await dragTo(scene.locator("#focus-part-1"));
  await expect(scene.locator("#focus-subject")).toHaveAttribute("data-position", "0");
  await expect(scene.locator("#focus-ghost")).toBeHidden();
  await dragTo(bike);
  await expect(bike.getByText("only", { exact: true })).toBeVisible();
  await expect(bike).toHaveAccessibleName("only the blue bike");
  await expect(bike).toBeFocused();
  await expect(scene.locator("#focus-alt-1")).toContainText("Red bike");
  await expect(scene.locator("#focus-alt-1")).toBeVisible();
  await expect(scene.locator("#focus-alt-0")).toBeHidden();
  await expect(scene.locator("#focus-meaning")).toContainText("red bike");
  await expect(scene.locator("#focus-spoken")).toHaveText("Mina lent only the blue bike to Reza.");
});

test("lets the learner repair what their English reply means and accepts two natural ways to ask", async ({ page }) => {
  const scene = await planAndOpen(page, "Help me assemble a reply for a travel companion.", /^A Polite Request/);
  const tray = scene.getByRole("group", { name: "Your reply" });
  const bank = scene.getByRole("group", { name: "Phrase pieces" });
  const send = scene.getByRole("button", { name: "Send reply" });
  const example = scene.getByRole("button", { name: "See an example" });
  const response = scene.locator("#compose-reply");
  const feedback = scene.locator("#scene-result");

  await expect(tray).toHaveAttribute("dir", "ltr");
  await expect(example).toBeHidden();
  await clickActivity(send);
  await expect(feedback).toContainText("Pick a piece");
  for (const phrase of ["Could I", "hold my bag", "for a second"]) {
    await clickActivity(bank.getByRole("button", { name: phrase, exact: true }));
  }
  await clickActivity(send);
  await expect(response).toHaveText("Oh, you want to hold it yourself?");
  await expect(feedback).toContainText("Change the subject");
  await expect(tray.getByRole("button", { name: "Could I", exact: true })).toHaveAttribute("data-adjust", "");
  await expect(tray.getByRole("button")).toHaveCount(3);
  await clickActivity(example);
  await expect(scene.locator("#compose-example")).toHaveText("Could you hold my bag for a second?");
  const self = bank.getByRole("button", { name: "Could I", exact: true });
  await tray.getByRole("button", { name: "Could I", exact: true }).press("Enter");
  await expect(self).toBeFocused();
  await expect(tray.getByRole("img", { name: "Next piece goes here" })).toBeVisible();
  await bank.getByRole("button", { name: "Can you", exact: true }).press("Enter");
  await send.press("Enter");
  await expect(feedback).toHaveAttribute("data-compose-state", "sent");
  await expect(response).toContainText("Hand it over");
  await clickActivity(tray.getByRole("button", { name: "Can you", exact: true }));
  await clickActivity(bank.getByRole("button", { name: "Could you", exact: true }));
  await clickActivity(send);
  await expect(feedback).toHaveAttribute("data-compose-state", "sent");
  await expect(response).toContainText("get settled");
  await page.reload();
  await expect(tray.getByRole("button")).toHaveCount(3);
  await expect(tray.getByRole("button", { name: "Could you", exact: true })).toBeVisible();
});

test("prepares the lesson text before enabling hints and keeps the reading position during feedback", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 680 });
  let releaseMarkdown!: () => void;
  const markdownReady = new Promise<void>((resolve) => { releaseMarkdown = resolve; });
  const markdownAsset = /\/assets\/Markdown-[^/]+\.js$/;
  await page.route(markdownAsset, async (route) => {
    await markdownReady;
    await route.continue();
  });
  const requested = page.waitForRequest(markdownAsset);
  try {
    const scene = await planAndOpen(page, "Teach me to assemble a reply to a travel companion.", /^A Polite Request/);
    await requested;
    await expect(page.locator(".lesson-skeleton")).toBeVisible();
    await expect(page.locator(".lesson-copy")).toHaveCount(0);
    await expect(page.locator(".inline-practice")).toHaveCount(0);
    await expect(page.locator("iframe.activity-frame")).toHaveCount(0);
    releaseMarkdown();

    await expect(page.locator(".lesson-copy")).toContainText("asks for permission");
    const cue = page.getByRole("button", { name: "Hint", exact: true });
    const iframe = page.locator("iframe.activity-frame");
    const pane = page.locator(".lesson-pane");
    for (const [control, state] of [[cue, "hint"], [scene.getByRole("button", { name: "See an example" }), "model"]] as const) {
      await control.click({ trial: true });
      const beforeResize = (await iframe.boundingBox())!;
      const beforeScroll = await pane.evaluate((element) => element.scrollTop);
      const beforeControl = (await control.boundingBox())!;
      await clickActivity(control);
      await expect(scene.locator("#scene-result")).toHaveAttribute("data-compose-state", state);
      await expect.poll(async () => (await iframe.boundingBox())!.height).toBeGreaterThan(beforeResize.height);
      expect(await pane.evaluate((element) => element.scrollTop)).toBeCloseTo(beforeScroll, 0);
      expect((await control.boundingBox())!.y).toBeCloseTo(beforeControl.y, 0);
    }
  } finally {
    releaseMarkdown();
  }
});

test("keeps the bottom of a lesson steady when editing closes expanded feedback", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 620 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const scene = await planAndOpen(page, "Help me assemble a reply for a travel companion.", /^A Polite Request/);
  const frame = page.locator("iframe.activity-frame");
  const mount = page.locator(".activity-mount");
  const pane = page.locator(".lesson-pane");
  const cue = page.getByRole("button", { name: "Hint", exact: true });
  const initial = (await frame.boundingBox())!.height;
  await cue.press("Enter");
  await expect.poll(async () => (await frame.boundingBox())!.height).toBeGreaterThan(initial);
  const hinted = (await frame.boundingBox())!.height;
  const example = scene.getByRole("button", { name: "See an example" });
  await example.press("Enter");
  await expect(scene.locator("#compose-example")).toBeVisible();
  await expect.poll(async () => (await frame.boundingBox())!.height).toBeGreaterThan(hinted);
  const bank = scene.locator("#compose-tile-0");
  await bank.evaluate((button) => button.focus({ preventScroll: true }));
  const bottom = await pane.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    return element.scrollTop;
  });
  const expanded = (await frame.boundingBox())!;
  await bank.press("Enter");
  await expect(bank).toBeFocused();
  await expect(scene.locator("#compose-example")).toBeHidden();
  await expect.poll(async () => (await frame.boundingBox())!.height).toBeLessThan(expanded.height);
  expect((await frame.boundingBox())!.y).toBeCloseTo(expanded.y, 0);
  expect(await pane.evaluate((element) => element.scrollTop)).toBeCloseTo(bottom, 0);
  expect(await mount.evaluate((element) => element.style.minBlockSize)).not.toBe("");
  await pane.evaluate((element) => { element.scrollTop -= 200; });
  await expect.poll(() => mount.evaluate((element) => element.style.minBlockSize)).toBe("");
  expect(await pane.evaluate((element) => element.scrollTop)).toBeCloseTo(bottom - 200, 0);
});

test("holds the reading position when visible feedback changes without frame focus", async ({ page }) => {
  await page.setViewportSize({ width: 1259, height: 700 });
  const scene = await planAndOpen(page, "Help me assemble a reply for a travel companion.", /^A Polite Request/);
  const frame = page.locator("iframe.activity-frame:visible");
  const pane = page.locator(".lesson-pane");
  const cue = page.getByRole("button", { name: "Hint", exact: true });
  const example = scene.getByRole("button", { name: "See an example" });
  const result = scene.locator("#scene-result");
  await expect(frame).toBeVisible();
  await expect(frame).toHaveAttribute("style", /height:/);
  const initial = (await frame.boundingBox())!.height;

  // A response can update the exercise while keyboard focus is elsewhere in the lesson.
  await cue.evaluate((button) => (button as HTMLButtonElement).click());
  await expect(result).toHaveAttribute("data-compose-state", "hint");
  await expect(example).toBeVisible();
  await expect.poll(async () => (await frame.boundingBox())!.height).toBeGreaterThan(initial);
  const hintedHeight = (await frame.boundingBox())!.height;
  await example.evaluate((button) => (button as HTMLButtonElement).click());
  await expect(result).toHaveAttribute("data-compose-state", "model");
  await expect.poll(async () => (await frame.boundingBox())!.height).toBeGreaterThan(hintedHeight);

  const footer = pane.locator(".lesson-completion-button");
  await footer.evaluate((button) => (button as HTMLButtonElement).focus({ preventScroll: true }));
  const bottom = await pane.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    return element.scrollTop;
  });
  const expanded = (await frame.boundingBox())!;
  await cue.evaluate((button) => (button as HTMLButtonElement).click());
  await expect(result).toHaveAttribute("data-compose-state", "hint");
  await expect.poll(async () => (await frame.boundingBox())!.height).toBeLessThan(expanded.height);
  await expect(footer).toBeFocused();
  expect(await pane.evaluate((element) => element.scrollTop)).toBeCloseTo(bottom, 0);
  expect((await frame.boundingBox())!.y).toBeCloseTo(expanded.y, 0);

  await example.evaluate((button) => (button as HTMLButtonElement).click());
  await expect(result).toHaveAttribute("data-compose-state", "model");
  await expect.poll(async () => (await frame.boundingBox())!.height).toBeGreaterThan(hintedHeight);
  expect(await pane.evaluate((element) => element.scrollTop)).toBeCloseTo(bottom, 0);
  expect((await frame.boundingBox())!.y).toBeCloseTo(expanded.y, 0);
});

for (const lesson of [
  { lang: "en", target: "en", dir: "ltr", width: 390, course: /^Writing from a Chart/,
    question: "Teach me to draft and rewrite a sentence about library visits.",
    table: "View chart data", tableValue: "32", checks: "Check my sentence", compare: "Compare with a sample", hide: "Hide sample",
    first: "Museum visits rose by 58,000.", revision: "Museum attendance climbed by 18,000 to 58,000.",
    sample: /7,000 to 25,000/ },
] as const) {
  test("compares and preserves a draft in a " + lesson.lang + " writing lesson", async ({ page }) => {
    await page.setViewportSize({ width: lesson.width, height: 780 });
    const scene = await planAndOpen(page, lesson.question, lesson.course);
    const table = scene.getByText(lesson.table, { exact: true });
    const draft = scene.getByRole("textbox");
    const first = scene.locator("#writing-first");
    const sample = scene.locator("#writing-sample");
    await expect(draft).toHaveAttribute("dir", lesson.dir);
    await expect(draft).toHaveAttribute("lang", lesson.target);
    await expect(sample).toBeHidden();
    const evidence = (await scene.locator(".writing-evidence").boundingBox())!;
    const editor = (await scene.locator(".writing-workbench").boundingBox())!;
    if (lesson.width === 390) {
      expect(editor.y).toBeGreaterThanOrEqual(evidence.y + evidence.height);
    } else {
      expect(editor.y).toBeCloseTo(evidence.y, 0);
      expect(editor.x + editor.width).toBeLessThan(evidence.x);
    }

    await clickActivity(table);
    await expect(scene.getByRole("table").getByRole("row")).toHaveCount(3);
    await expect(scene.getByRole("table").getByRole("cell", { name: lesson.tableValue, exact: true })).toBeVisible();
    await clickActivity(table);
    await draft.fill(lesson.first);
    await clickActivity(scene.getByText(lesson.checks, { exact: true }));
    const selfCheck = scene.getByRole("checkbox").first();
    await selfCheck.check();
    await scene.getByRole("button", { name: lesson.compare }).press("Enter");
    await expect(first).toHaveText(lesson.first);
    await expect(sample).toHaveText(lesson.sample);
    await expect(scene.locator("#writing-reason")).toBeVisible();
    const originalColumn = (await first.boundingBox())!;
    const sampleColumn = (await sample.boundingBox())!;
    if (lesson.width === 390) {
      expect(sampleColumn.y).toBeGreaterThanOrEqual(originalColumn.y + originalColumn.height);
    } else {
      expect(Math.abs(sampleColumn.x - originalColumn.x)).toBeGreaterThan(originalColumn.width);
    }

    await draft.fill(lesson.revision);
    await expect(first).toHaveText(lesson.first);
    await page.reload();
    await expect(draft).toHaveValue(lesson.revision);
    await expect(first).toHaveText(lesson.first);
    await expect(selfCheck).toBeChecked();
    await scene.getByRole("button", { name: lesson.hide }).press("Enter");
    await expect(sample).toBeHidden();
    await expect(draft).toHaveValue(lesson.revision);
    expect(await scene.locator("body").evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(lesson.width);
  });
}

test("keeps the English independent problem and its attempt after reload", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 790 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const scene = await planAndOpen(page, "Teach linear equations with an independent ticket problem.", /^Linear Equations/);
  await scene.getByRole("button", { name: "See the worked step" }).press("Enter");
  await scene.getByRole("button", { name: "Next step" }).press("Enter");
  await scene.getByRole("button", { name: "See the worked step" }).press("Enter");
  await scene.getByRole("button", { name: "Try a new problem" }).press("Enter");
  const attempt = "26 − 5 = 21. Then 21 ÷ 3 = 7 dollars per ticket.";
  const draft = scene.getByRole("textbox", { name: "What does one ticket cost? Show how you used the total." });
  const compare = scene.getByRole("button", { name: "Compare with a sample" });
  await expect(compare).toBeDisabled();
  await draft.fill(attempt);
  await scene.getByRole("button", { name: "Go to step 1" }).click();
  await scene.getByRole("button", { name: "Go to step 3" }).click();
  await expect(draft).toHaveValue(attempt);
  await page.waitForFunction((draft) => Object.keys(localStorage).some((key) =>
    key.startsWith("any-activity/") && localStorage.getItem(key)?.includes(draft)), attempt);
  await page.reload();
  await expect(draft).toHaveValue(attempt);
  await expect(scene.locator("#scene-worked-answer")).toBeEmpty();
  await clickActivity(scene.getByRole("button", { name: "Review my answer" }));
  const panel = page.getByRole("dialog", { name: /Ask Vulkan/ });
  await expect(panel.getByLabel("Tutor answer")).toContainText("The reasoning matches the rule");
  await expect(scene.locator("body")).not.toContainText("The reasoning matches the rule");
  await panel.getByRole("button", { name: "Close dialog" }).click();
  await expect(scene.locator("#scene-worked-answer")).toBeEmpty();
  await compare.press("Enter");
  await expect(scene.locator("#scene-worked-attempt")).toHaveText(attempt);
  await expect(scene.locator("#scene-worked-given math")).toHaveCount(0);
  await expect(scene.locator("#scene-worked-answer math")).toHaveCount(3);
  await expect(scene.locator("#scene-worked-answer")).toContainText("One ticket costs $7.");
  await expect(scene.locator("#scene-worked-why")).toContainText("Remove the single fee");
  await expect(page.locator(".lesson-copy")).not.toContainText("One ticket costs $7.");
  const openTutor = page.getByRole("button", { name: "Ask Vulkan" });
  const conversation = page.getByRole("dialog", { name: /Ask Vulkan/ });
  await openTutor.click();
  await expect(conversation.locator(".learner-question")).toHaveText(attempt);
  await expect(conversation.getByLabel("Tutor answer")).toContainText("The reasoning matches the rule");
  await page.reload();
  await openTutor.click();
  await expect(conversation.locator(".learner-question")).toHaveText(attempt);
  await expect(conversation.getByLabel("Tutor answer")).toContainText("Try the same rule on a new example");
});
