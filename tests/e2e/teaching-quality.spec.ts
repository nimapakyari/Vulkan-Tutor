import { clickActivity } from "./activity-pointer";
import { mockLiveLesson } from "./liveLessonFixture";
import { expect, test, type Page } from "@playwright/test";
import { compileSceneRecipe } from "../../server/modules/practice/recipe.mjs";
import { programmingLabFixtures } from "../../server/modules/subjects/programming/labFixtures.mjs";
import { boardExamples } from "../../previews/storybook/stories/boardExamples.mjs";

async function lesson(page: Page, body: string, activities: ReturnType<typeof compileSceneRecipe>[] = []) {
  await mockLiveLesson(page);
  const id = "teaching-quality-fixture";
  const course = { id, title: "Applied practice", latestLessonId: id, resumeLessonId: id, lessonCount: 1, goal: "", updated: 1 };
  const lesson = { id, courseId: id, title: "A fresh attempt", body, question: "Teach this", objective: "Use the method", activities, questions: [] };
  const view = { course, lesson, lessons: [lesson], build: null, memory: { notes: [], skills: [], profile: [] } };
  await page.route("**/api/bootstrap?*", (route) => route.fulfill({ json: { view, courses: [course], voice: false } }));
  await page.route(/\/api\/course-builds(?:\?.*)?$/, (route) => route.fulfill({ json: { build: null, courses: [course] } }));
  await page.route("**/api/course/" + id + "*", (route) => route.fulfill({ json: view }));
  await page.route("**/api/attempt", (route) => route.fulfill({ json: { memory: view.memory } }));
  await page.goto("/?course=" + id);
}

test("replays a solved traversal from a new origin without replacing the learner's attempt", async ({ page }) => {
  const scene = compileSceneRecipe(boardExamples.find(board => board.goal?.type === "visit"));
  await lesson(page, "<!-- any:practice -->", [{ ...scene, id: "board-replay" }]);
  const frame = page.frameLocator("iframe.activity-frame");
  const board = frame.locator("#board-surface");
  const steps = frame.getByRole("slider", { name: "Review steps" });
  await expect(steps).toBeHidden();
  for (const index of [0,1,2,3,4]) await frame.locator("#move-" + index).press("Enter");
  await frame.locator("#board-check").press("Enter");
  await expect(board).toHaveAttribute("data-solved", "true");
  await expect(steps).toHaveValue("5");
  await frame.getByRole("combobox", { name: "Replay from" }).selectOption({ label: "E" });
  await expect(steps).toHaveValue("1");
  await expect(frame.locator("#board-readout")).toHaveText("E");
  await expect(frame.locator(".net-pending bdi").first()).toHaveText("C");
  await steps.press("ArrowRight");
  await expect(frame.locator("#board-readout")).toHaveText("E · C");
  await expect(board).toHaveAttribute("data-solved", "true");
  await page.reload();
  await expect(steps).toHaveValue("5");
  await expect(frame.locator("#board-readout")).toHaveText("A · B · C · D · E");
});

test("keeps empty check feedback collapsed and animates a real queue update and array hint", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const queue = compileSceneRecipe(programmingLabFixtures("en")[1]);
  const read = compileSceneRecipe({ v: 1, kind: "array-lab", lang: "en", title: "Read a cell", mode: "guided",
    topic: "read", values: [4, 8, 2], index: 1 });
  await lesson(page, "Inspect the queue.\n\n<!-- any:practice 1 -->\n\nTrace an array read.\n\n<!-- any:practice 2 -->", [queue, read]);

  const queueFrame = page.frameLocator('iframe[title="Drain a request queue"]');
  const result = queueFrame.locator("#scene-result");
  const firstBar = queueFrame.locator(".programming-lab-track span").first();
  await expect(firstBar).toBeVisible();
  await expect.poll(() => result.evaluate(output => output.getBoundingClientRect().height)).toBe(0);
  await firstBar.evaluate(mark => {
    mark.setAttribute("data-witness", "same-mark");
    mark.addEventListener("transitionrun", event => {
      if ((event as TransitionEvent).propertyName === "transform") mark.setAttribute("data-animated", "true");
    });
  });
  await queueFrame.getByRole("button", { name: "1", exact: true }).click();
  await expect(firstBar).toHaveAttribute("data-witness", "same-mark");
  await expect(firstBar).toHaveAttribute("data-animated", "true");
  await queueFrame.getByRole("button", { name: "Check choice" }).click();
  await expect(queueFrame.getByText(/Check the last tick/)).toBeVisible();
  await queueFrame.getByRole("button", { name: "2", exact: true }).click();
  await expect(queueFrame.getByText(/Check the last tick/)).toBeHidden();

  await page.getByRole("heading", { name: "Read a cell" }).scrollIntoViewIfNeeded();
  const arrayFrame = page.frameLocator('iframe[title="Read a cell"]');
  const hint = page.getByRole("complementary", { name: "Read a cell" }).getByRole("button", { name: "Hint", exact: true });
  await expect(hint).toHaveAttribute("title", "Hint");
  const disclosure = arrayFrame.locator("#array-hint-text");
  await disclosure.evaluate(panel => panel.addEventListener("transitionrun", event => {
    if (event.target === panel && (event as TransitionEvent).propertyName === "grid-template-rows") {
      panel.setAttribute(panel.hasAttribute("data-open") ? "data-opened-with-motion" : "data-closed-with-motion", "");
    }
  }));
  await hint.click();
  await expect(disclosure).toHaveAttribute("data-opened-with-motion", "");
  await expect(disclosure.getByText(/Find the index label/)).toBeVisible();
  await hint.click();
  await expect(disclosure).toHaveAttribute("data-closed-with-motion", "");
  await expect(disclosure.getByText(/Find the index label/)).toBeHidden();
  await expect.poll(() => disclosure.evaluate(panel => panel.getBoundingClientRect().height)).toBe(0);
});

test("pauses a moving model in place, resumes, and replays twice", async ({ page }) => {
  const activity = compileSceneRecipe({ v: 1, lang: "en", kind: "motion-lab", title: "Follow a joint",
    prompt: "Follow the moving elbow.", tracks: [{ name: "Base", tone: "quiet" }, { name: "Elbow", tone: "active" }],
    links: [[0, 1]], frames: [
      { label: "Start", cue: "The arm is folded.", positions: [[20,40],[25,40]] },
      { label: "Extend", cue: "The elbow moves away from the base.", positions: [[20,40],[80,40]] },
    ] });
  await lesson(page, "<!-- any:practice -->", [activity]);
  const frame = page.frameLocator("iframe.activity-frame");
  const transport = frame.locator("#workshop-motion-play");
  const joint = frame.locator("#workshop-joint-1");
  const angle = async () => Number(await joint.getAttribute("cx"));
  await frame.getByRole("button", { name: "Play sequence" }).click();
  await expect(transport.locator('[data-icon="pause"]')).toBeVisible();
  await expect.poll(angle, { intervals: [25, 30, 40] }).toBeGreaterThan(30);
  await frame.getByRole("button", { name: "Pause sequence" }).click();
  const paused = await angle();
  expect(paused).toBeGreaterThan(25);
  expect(paused).toBeLessThan(80);
  await expect(transport.locator('[data-icon="play"]')).toBeVisible();
  await frame.getByRole("button", { name: "Play sequence" }).click();
  await expect.poll(angle, { intervals: [25, 30, 40] }).toBeGreaterThan(paused);
  await expect(frame.getByRole("button", { name: "Replay sequence" })).toBeVisible();
  for (let replay = 0; replay < 2; replay++) {
    await frame.getByRole("button", { name: "Replay sequence" }).click();
    await expect(frame.getByRole("button", { name: "Pause sequence" })).toBeVisible();
    await expect(frame.getByRole("button", { name: "Replay sequence" })).toBeVisible();
    await expect(joint).toHaveAttribute("cx", "80");
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await frame.getByRole("button", { name: "Next pose" }).click();
  await expect(joint).toHaveAttribute("cx", "25");
});

test("keeps a plotted comparison and its feedback in reach at either width", async ({ page }) => {
  await page.setViewportSize({ width: 1224, height: 900 });
  const activity = compileSceneRecipe({ v: 1, lang: "en", kind: "plot-lab", title: "Compare trail heights",
    prompt: "Choose the trail with the higher point at the same distance.", view: "scatter",
    axes: ["Distance (km)", "Height (m)"],
    marks: [{ label: "Lower trail", x: 2, y: 8, detail: "The path reaches 8 meters." },
      { label: "Higher trail", x: 2, y: 15, detail: "The path reaches 15 meters." }],
    checkpoint: { index: 1, reason: "The second trail gains seven more meters.", retry: "Compare heights at the same distance." },
  });
  await lesson(page, "<!-- any:practice -->", [activity]);
  const frame = page.frameLocator("iframe.activity-frame");
  const check = frame.getByRole("button", { name: "Check selection" });
  await expect(frame.locator("#workshop-reading")).toHaveText("Distance (km) 2 · Height (m) 8");
  await expect(frame.locator("#workshop-reading")).toBeVisible();
  await check.click();
  await expect(frame.locator("#workshop-checkpoint-result")).toHaveText("Compare heights at the same distance.");
  await frame.getByRole("button", { name: "Higher trail" }).click();
  await expect(frame.locator("#workshop-reading")).toHaveText("Distance (km) 2 · Height (m) 15");
  await expect(frame.locator("#workshop-reading")).toBeVisible();
  await check.click();
  await expect(frame.locator("#workshop-checkpoint-result")).toHaveText("The second trail gains seven more meters.");
  const layout = () => frame.locator("main").evaluate(main => {
    const visual = main.querySelector("[data-any-figure]")!.getBoundingClientRect();
    const feedback = main.querySelector("[data-any-result]")!.getBoundingClientRect();
    return { below: feedback.top >= visual.bottom, fits: main.scrollWidth <= main.clientWidth };
  });
  await expect(page.locator(".lesson-inline-slot")).toHaveAttribute("data-primary-visual", "true");
  await expect.poll(layout).toEqual({ below: true, fits: true });
  await page.setViewportSize({ width: 360, height: 800 });
  await expect.poll(layout).toEqual({ below: true, fits: true });
  await expect(frame.locator("#workshop-checkpoint-result")).toBeVisible();
});

test("moves a moon by direct drag, then checks the Earth-side phase", async ({ page }) => {
  const activity = compileSceneRecipe({ v: 1, lang: "en", kind: "phase-lab", title: "Compare lunar views",
    prompt: "Move the Moon to first quarter.", start: 0, target: "first-quarter" });
  await lesson(page, "<!-- any:practice -->", [activity]);
  const iframe = page.locator("iframe.activity-frame");
  const frame = iframe.contentFrame();
  const orbit = frame.locator("#phase-orbit");
  await orbit.scrollIntoViewIfNeeded();
  const bounds = await iframe.boundingBox();
  expect(bounds).not.toBeNull();
  const [start, finish] = await orbit.evaluate((node: SVGSVGElement) =>
    [[58,104],[132,178]].map(([x,y]) => {
      const point = new DOMPoint(x,y).matrixTransform(node.getScreenCTM()!);
      return { x: point.x, y: point.y };
    }));
  await expect(frame.locator("#phase-percent")).toHaveText("0%");
  await page.mouse.move(bounds!.x + start.x, bounds!.y + start.y);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + finish.x, bounds!.y + finish.y, { steps: 10 });
  await page.mouse.up();
  await expect(frame.locator("#phase-percent")).toHaveText(/^(49|50|51)%$/);
  await frame.getByRole("button", { name: "Check phase" }).click();
  await expect(frame.locator("#scene-result")).toHaveAttribute("data-tone", "success");
  await expect(frame.locator("#phase-percent")).toHaveText("50%");
});

test("checks a gap from the keyboard and waits for a separate next action", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const activity = compileSceneRecipe({ v: 1, lang: "en", kind: "gap-lab", title: "Complete the report",
    prompt: "Choose a verb that fits the count.", rounds: [
      { before: "It", after: "twice yesterday.", accept: ["rained"], reason: "Yesterday is a finished time.", hint: "Use the past tense." },
      { before: "So far, it", after: "twice today.", accept: ["has rained"], reason: "The count includes today.", hint: "Use the present perfect." },
    ] });
  await lesson(page, "<!-- any:practice -->", [activity]);
  const frame = page.frameLocator("iframe.activity-frame");
  const field = frame.getByRole("textbox", { name: "Missing words" });
  await field.fill("rained");
  await field.press("Enter");
  const next = frame.getByRole("button", { name: "Next sentence" });
  await expect(next).toBeFocused();
  await expect(frame.locator("#gap-progress")).toHaveText("1 / 2");
  await expect(frame.getByRole("button", { name: "Check answer" })).toHaveCount(0);
  await next.press("Enter");
  await expect(field).toBeFocused();
  await expect(frame.locator("#gap-progress")).toHaveText("2 / 2");
});

test("keeps the master sound switch in sync between the library and lesson frames", async ({ page }) => {
  await page.addInitScript(() => {
    const ActualAudioContext = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    const ambient = { supported: Boolean(ActualAudioContext), contexts: [] as AudioContext[], filters: [] as BiquadFilterNode[], master: null as GainNode | null };
    Object.defineProperty(window, "ambientTest", { value: ambient });
    if (!ActualAudioContext) return;
    class TrackedAudio extends ActualAudioContext {
      constructor() { super(); ambient.contexts.push(this); }
      createGain() {
        const gain = super.createGain();
        ambient.master ??= gain;
        return gain;
      }
      createBiquadFilter() { const filter = super.createBiquadFilter(); ambient.filters.push(filter); return filter; }
    }
    window.AudioContext = TrackedAudio;
  });
  const activity = { title: "Activity sounds", html: `<button type="button" id="sound-play">Play tone</button>
    <script>
      const Context = window.AudioContext || window.webkitAudioContext;
      if (Context) {
        const context = new Context();
        const createGain = context.createGain.bind(context);
        context.createGain = () => (window.testActivityGate = createGain());
        function tone() {
          const sound = context.createOscillator();
          sound.connect(context.destination);
          sound.start();
          sound.stop(context.currentTime + 0.02);
        }
        tone();
        document.querySelector("#sound-play").onclick = () => { void context.resume(); tone(); };
      }
    </script>` };
  await lesson(page, "<!-- any:practice -->", [{ ...activity, id: "sound-test" }]);
  await page.goto("/");
  const ambient = () => page.evaluate(() => {
    const state = (window as unknown as { ambientTest: {
      supported: boolean; contexts: AudioContext[]; filters: BiquadFilterNode[]; master: GainNode | null;
    } }).ambientTest;
    return {
      supported: state.supported,
      state: state.contexts[0]?.state ?? "uncreated",
      cutoffs: state.filters.map((filter) => filter.frequency.value),
      gain: state.master?.gain.value,
    };
  });
  const frame = page.frameLocator("iframe.activity-frame");
  const muted = () => frame.locator("body").evaluate(() => (window as unknown as { any: { soundMuted: () => boolean } }).any.soundMuted());
  const activityGain = () => frame.locator("body").evaluate(() => (window as Window & { testActivityGate?: GainNode }).testActivityGate?.gain.value);
  const enable = () => page.getByRole("button", { name: "Unmute sound", exact: true });
  const mute = () => page.getByRole("button", { name: "Mute sound", exact: true });
  await expect(mute()).toBeVisible();
  const { supported } = await ambient();
  await page.getByRole("heading", { name: "What are you curious about?" }).click();
  if (supported) {
    await expect.poll(ambient).toMatchObject({ state: "running" });
    await expect.poll(async () => (await ambient()).cutoffs).toContain(760);
    await expect.poll(async () => (await ambient()).gain).toBeCloseTo(.16, 2);
  }
  await page.locator(".library-course").filter({ hasText: "Applied practice" }).click();
  const readingSettings = page.getByRole("button", {name:"Audio",exact:true});
  const effects = page.getByRole("switch", {name:"Music & effects"});
  await readingSettings.click();
  await expect(effects).toHaveAttribute("aria-checked","true");
  await page.keyboard.press("Escape");
  await expect.poll(muted).toBe(false);
  if (supported) {
    expect((await ambient()).cutoffs).not.toContain(540);
    await expect.poll(activityGain).toBe(0);
    await frame.getByRole("button", { name: "Play tone" }).press("Enter");
    await expect.poll(activityGain).toBeCloseTo(.32);
  }
  await readingSettings.click();
  await effects.click();
  await page.keyboard.press("Escape");
  await expect.poll(muted).toBe(true);
  if (supported) {
    await expect.poll(activityGain).toBe(0);
    await expect.poll(ambient).toMatchObject({ state: "suspended" });
  }
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await expect(enable()).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const choice = page.getByRole("combobox", { name: "Soundscape", exact: true });
  await choice.selectOption("night");
  await page.reload();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(choice).toHaveValue("night");
  await page.keyboard.press("Escape");
  await enable().click();
  if (supported) await expect.poll(async () => (await ambient()).cutoffs).toContain(420);
});

test("turns saved discrete controls into named choices and keeps quantitative sliders", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await lesson(page, "<!-- any:practice -->", [{
    title: "Weather replay",
    html: `<main data-any-scene lang="en" dir="ltr">
      <div data-any-controls>
        <label for="weather-frames">Forecast frame</label>
        <input id="weather-frames" type="range" min="0" max="2" value="0" aria-valuetext="Clear">
        <label for="distance">Distance</label>
        <input id="distance" type="range" min="0" max="3" step="any" value="2">
        <label for="water-level">Water level</label>
        <input id="water-level" type="range" min="0" max="100" step="1" value="50">
        <label for="survey">Survey date</label>
        <input id="survey" type="range" min="1" max="6" value="1" list="survey-dates">
        <datalist id="survey-dates">
          <option value="1" label="January"><option value="2" label="February"><option value="3" label="March">
          <option value="4" label="April"><option value="5" label="May"><option value="6" label="June">
        </datalist>
      </div>
      <output data-any-result id="forecast">Clear</output>
      <script>
        const names = ["Clear", "Approaching front", "Rain"];
        const frames = document.querySelector("#weather-frames");
        frames.addEventListener("input", () => {
          const forecast = names[frames.value];
          frames.setAttribute("aria-valuetext", forecast);
          document.querySelector("#forecast").textContent = forecast;
        });
      </script>
    </main>`,
  }]);
  const frame = page.frameLocator("iframe.activity-frame");
  const choices = frame.getByRole("group", { name: "Forecast frame" });
  await expect(choices.getByRole("button", { pressed: true })).toHaveText("Clear");
  await choices.getByRole("button", { name: "Approaching front" }).press("Space");
  await expect(choices.getByRole("button", { pressed: true })).toHaveText("Approaching front");
  await expect(frame.locator("#forecast")).toHaveText("Approaching front");
  await frame.getByRole("combobox", { name: "Survey date" }).selectOption({ label: "June" });
  await expect(frame.locator("#survey")).toHaveValue("6");
  await expect(frame.getByRole("slider")).toHaveCount(2);
  await expect(frame.getByRole("slider", { name: "Distance" })).toHaveValue("2");
  expect(await frame.locator("body").evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("checks normal and edge cases against an editable program and clears stale verdicts", async ({ page }) => {
  const fence = String.fromCharCode(96).repeat(3);
  const checks = [
    { name: "Typical input", check: "console.log(total([4, 6]))", expected: "10" },
    { name: "Empty input", check: "console.log(total([]))", expected: "0" },
  ];
  await lesson(page, [fence + "task-javascript", "Fix total so it can add all items.", "--- starter ---",
    "function total(values) { return values[0] + values[1]; }", "--- cases ---", JSON.stringify(checks), fence].join("\n"));
  const recorded: unknown[] = [];
  await page.route("**/api/task-attempt", route => {
    recorded.push(route.request().postDataJSON());
    return route.fulfill({ json: { memory: { notes: [], skills: [], profile: [] } } });
  });
  const editor = page.getByRole("textbox", { name: "Your code" });
  await expect(page.locator(".lesson-code-bar")).toContainText("JavaScript");
  const results = page.locator(".task-case-results");
  await expect(editor).not.toContainText("--- cases ---");
  await page.getByRole("button", { name: "Run test cases" }).click();
  await expect(results).toContainText("1 of 2 cases passed");
  await expect(results).toContainText("NaN");
  await page.getByRole("button", { name: "Use in my test" }).click();
  await expect(page.getByLabel("Print a test result")).toHaveValue(checks[1].check);
  await expect(page.getByLabel("Expected last line")).toHaveValue("0");
  await page.getByRole("button", { name: "Run my test" }).click();
  await expect(page.locator(".code-trial [role=status]")).toContainText("NaN");
  const replacement = "function total(values) { return values.reduce((sum, value) => sum + value, 0); }";
  await editor.press("ControlOrMeta+a");
  await page.keyboard.insertText(replacement);
  await expect(editor).toHaveText(replacement);
  await expect(page.getByText("1 of 2 cases passed")).toHaveCount(0);
  await page.getByRole("button", { name: "Run test cases" }).click();
  await expect(results).toContainText("2 of 2 cases passed");
  const details = results.getByRole("button", { name: "Test details" });
  await expect(details).toHaveAttribute("aria-expanded", "false");
  await details.click();
  await expect(results.getByRole("listitem")).toHaveCount(2);
  await expect.poll(() => recorded.length).toBe(2);
  expect(recorded).toEqual([[true, false], [true, true]].map(passed => ({
    lessonId: "teaching-quality-fixture", taskId: expect.stringMatching(/^task-/), result: { kind: "tests", passed },
  })));
});

test("drags blocks and rewires an animated route, with keyboard movement and local persistence", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 820 });
  const activity = compileSceneRecipe({ v: 1, lang: "en", kind: "canvas", title: "Request route", mode: "flow",
    task: "Put the queue between the API and storage.", nodes: [["Web app", "client", 22, 27], ["Booking API", "server", 76, 28]],
    links: [[0, 1]], tools: ["queue", "database"] });
  await lesson(page, "<!-- any:practice -->", [{ ...activity, id: "canvas-flow" }]);
  const frame = page.frameLocator("iframe.activity-frame");
  const board = frame.locator("#canvas-board");
  const from = frame.getByRole("button", { name: "Web app", exact: true });
  const wire = frame.locator(".canvas-wire").first();
  const packet = frame.locator(".canvas-packet").first();
  await expect(wire).toHaveAttribute("d", /^M/);
  const oldPath = await wire.getAttribute("d");
  const handle = await from.boundingBox();
  if (!handle) throw new Error("The Web app block is missing.");
  const x = handle.x + 4;
  const y = handle.y + handle.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 90, y + 65, { steps: 7 });
  await page.mouse.up();
  await expect(from).not.toHaveAttribute("data-position", "22,27");
  await expect(wire).not.toHaveAttribute("d", oldPath!);
  // Scroll the iframe's toolbar into the reading pane before moving the pointer across frames.
  const pause = frame.getByRole("button", { name: "Pause flow" });
  const control = (await pause.boundingBox())!;
  await page.locator(".lesson-pane").evaluate((pane, y) => {
    const { top, height } = pane.getBoundingClientRect();
    pane.scrollTop += y - (top + height / 2);
  }, control.y);
  await clickActivity(pause);
  await expect(board).toHaveAttribute("data-paused", "");
  await expect(packet).toHaveCSS("animation-play-state", "paused");
  await clickActivity(frame.getByRole("button", { name: "Play flow" }));
  await expect(board).not.toHaveAttribute("data-paused", "");
  const offset = await packet.evaluate((node) => getComputedStyle(node).strokeDashoffset);
  await expect.poll(() => packet.evaluate((node) => getComputedStyle(node).strokeDashoffset)).not.toBe(offset);
  await clickActivity(frame.getByRole("button", { name: "Add piece", exact: true }));
  await clickActivity(frame.getByRole("button", { name: "Queue", exact: true }));
  const queue = frame.getByRole("button", { name: "Queue 1", exact: true });
  const initial = await queue.getAttribute("data-position");
  await queue.press("ArrowDown");
  await expect(queue).not.toHaveAttribute("data-position", initial!);
  const sourcePort = frame.getByRole("button", { name: "Connect Web app · right edge", exact: true });
  const queuePort = frame.getByRole("button", { name: "Connect Queue 1 · left edge", exact: true });
  await sourcePort.scrollIntoViewIfNeeded();
  await queuePort.scrollIntoViewIfNeeded();
  const a = await sourcePort.boundingBox();
  const b = await queuePort.boundingBox();
  if (!a || !b) throw new Error("A connection handle is missing.");
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await expect(frame.locator("#canvas-preview")).toHaveAttribute("d", /^M.+C/);
  await expect(queue.locator("..")).toHaveAttribute("data-destination", "");
  await page.mouse.up();
  await expect(frame.locator("#canvas-preview")).toHaveAttribute("d", "");
  await expect(frame.locator("#canvas-reading")).toHaveAttribute("data-links", "2");
  await page.reload();
  await expect(frame.locator("#canvas-reading")).toHaveAttribute("data-links", "2");
  await expect(queue).toBeVisible();
  await expect(from).not.toHaveAttribute("data-position", "22,27");
  await sourcePort.press("Enter");
  await expect(sourcePort).toHaveAttribute("aria-pressed", "true");
  await queuePort.press("Enter");
  await expect(frame.locator("#canvas-reading")).toHaveAttribute("data-links", "1");
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(queue).toHaveCount(0);
  await expect(from).toHaveAttribute("data-position", "22,27");
  for (const width of [1440, 680, 360]) {
    await page.setViewportSize({ width, height: 850 });
    await expect.poll(() => board.evaluate((element) => {
      const stage = element.getBoundingClientRect();
      const toolbar = element.ownerDocument.querySelector("[data-any-controls]")?.getBoundingClientRect();
      return toolbar ? Math.max(Math.abs(stage.x - toolbar.x), Math.abs(stage.width - toolbar.width)) : Infinity;
    })).toBeLessThanOrEqual(1);
  }
});

test.describe("canvas on a touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 810 }, reducedMotion: "reduce" });

  test("connects two tapped edges and cancels an unfinished connection", async ({ page }) => {
    const activity = compileSceneRecipe({ v: 1, lang: "en", kind: "canvas", mode: "flow", title: "Trace the claim", task: "Connect a claim to its evidence.",
      edit: { move: false, connect: true },
      nodes: [["Claim", "text", 22, 31], ["Evidence", "box", 74, 31]] });
    await lesson(page, "<!-- any:practice -->", [{ ...activity, id: "canvas-touch" }]);
    const frame = page.frameLocator("iframe.activity-frame");
    const claim = frame.getByRole("button", { name: "Connect Claim · right edge" });
    const evidence = frame.getByRole("button", { name: "Connect Evidence · left edge" });
    const block = frame.getByRole("button", { name: "Claim", exact: true });
    await expect(claim).toBeInViewport();
    const blockBounds = await block.boundingBox();
    const portBounds = await claim.boundingBox();
    if (!blockBounds || !portBounds) throw new Error("The block or its handle is missing.");
    expect(blockBounds.x + blockBounds.width - portBounds.x).toBeLessThanOrEqual(2);
    await claim.tap();
    await expect(claim).toHaveAttribute("aria-pressed", "true");
    await evidence.tap();
    await expect(frame.locator("#canvas-reading")).toHaveAttribute("data-links", "1");
    await expect(frame.locator(".canvas-packet")).toBeHidden();
    await claim.tap();
    await claim.press("Escape");
    await expect(claim).toHaveAttribute("aria-pressed", "false");
    await expect(frame.locator("#canvas-reading")).toHaveAttribute("data-links", "1");
    expect(await frame.locator("body").evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
});

test("updates perpendicular height and area after moving the triangle on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 820 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const activity = compileSceneRecipe({ v: 1, lang: "en", kind: "canvas", title: "Compare triangle areas", mode: "triangle",
    task: "Move point C.", nodes: [["A", "point", 20, 70], ["B", "point", 80, 70], ["C", "point", 50, 30]] });
  await lesson(page, "<!-- any:practice -->", [{ ...activity, id: "canvas-triangle" }]);
  const frame = page.frameLocator("iframe.activity-frame");
  const size = frame.locator("#canvas-reading");
  await expect(size).toHaveAttribute("data-area", "12");
  await frame.getByRole("button", { name: "C", exact: true }).press("ArrowRight");
  await expect(size).toHaveAttribute("data-area", "12");
  await frame.getByRole("button", { name: "C", exact: true }).press("Shift+ArrowUp");
  await expect(size).toHaveAttribute("data-area", "15");
  await frame.getByRole("button", { name: "B", exact: true }).press("Shift+ArrowUp");
  await expect(size).toHaveAttribute("data-area", "13.4");
  expect(await frame.locator("#canvas-grid").getAttribute("d")).not.toMatch(/^M52 20V/);
  expect(await frame.locator("body").evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("computes inverse-square strength and handles coincident points", async ({ page }) => {
  const activity = compileSceneRecipe({ v: 1, lang: "en", kind: "canvas", title: "Gravity", mode: "field",
    task: "Move the probe to halve the distance.", nodes: [["Source", "circle", 28, 50], ["Probe", "point", 68, 50]] });
  await lesson(page, "<!-- any:practice -->", [{ ...activity, id: "canvas-field" }]);
  const frame = page.frameLocator("iframe.activity-frame");
  const strength = frame.locator("#canvas-reading");
  const probe = frame.getByRole("button", { name: "Probe" });
  await expect(strength).toHaveAttribute("data-strength", "0.0625");
  const initialMarker = await frame.locator("#gravity-marker").getAttribute("transform");
  await probe.press("Shift+ArrowLeft");
  await probe.press("Shift+ArrowLeft");
  await expect(strength).toHaveAttribute("data-strength", "0.25");
  await expect(frame.locator("#gravity-marker")).not.toHaveAttribute("transform", initialMarker!);
  await probe.press("Shift+ArrowLeft");
  await probe.press("Shift+ArrowLeft");
  await expect(strength).toHaveAttribute("data-strength", "undefined");
  await expect(frame.locator("#gravity-marker")).toBeHidden();
  await expect(frame.locator("#canvas-vector")).toHaveAttribute("d", "");
});

test("keeps distinct drafts and sends the current audience to the tutor", async ({ page }) => {
  const activity = compileSceneRecipe({ v: 1, lang: "en", kind: "register-shift", title: "Ask for more time", exampleLang: "en",
    situation: "A deadline", intent: "Ask to deliver on Monday.", contexts: [
      { person: "Teammate", relationship: "Peer", cue: "Are we still on for Friday?", sample: "Could I send it Monday?", why: "Keep the request direct." },
      { person: "Project lead", relationship: "Decides the schedule", cue: "Send the draft on Friday.",
        sample: "Would Monday work if I share the outline on Friday?", why: "Offer a way to review on time." },
    ] });
  await page.route("**/api/coach", (route) => route.fulfill({ json: {
    turn: { id: "review", created: 1, question: "Could I send the draft on Monday instead?",
      answer: "Name Monday and offer a first pass on Friday.\n\nOffer an outline." },
    result: { verdict: "met", feedback: "Name Monday and offer a first pass on Friday.", hint: "Offer an outline." },
    memory: { notes: [], skills: [], profile: [] },
  } }));
  await lesson(page, "<!-- any:practice -->", [{ ...activity, id: "register-audience" }]);
  const frame = page.frameLocator("iframe.activity-frame");
  const draft = frame.getByRole("textbox", { name: "Your response" });
  await expect(frame.getByRole("button", { name: "See a sample" })).toBeDisabled();
  await draft.fill("Can I send it Monday?");
  await clickActivity(frame.getByRole("button", { name: "Project lead" }));
  await expect(draft).toHaveValue("");
  await draft.fill("Could I send the draft on Monday instead?");
  const request = page.waitForRequest((event) => event.url().endsWith("/api/coach"));
  await clickActivity(frame.getByRole("button", { name: "Review my answer" }));
  expect((await request).postDataJSON()).toMatchObject({ prompt: expect.stringContaining("Project lead"),
    answer: "Could I send the draft on Monday instead?", writing: { focus: "short", language: "en", draftLanguage: "en" } });
  await expect(frame.locator("#register-feedback")).toContainText("offer a first pass");
  await expect(frame.locator("#register-feedback")).toBeVisible();
  const teacher = page.getByRole("region", { name: "Live teacher" });
  await expect(teacher).toHaveAttribute("data-view", "dock");
  await expect(teacher.getByRole("textbox", { name: "Ask Vulkan" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await clickActivity(frame.getByRole("button", { name: "See a sample" }));
  await expect(frame.locator("#register-sample")).toContainText("share the outline");
  await page.reload();
  await expect(draft).toHaveValue("Could I send the draft on Monday instead?");
  await clickActivity(frame.getByRole("button", { name: "Teammate" }));
  await expect(draft).toHaveValue("Can I send it Monday?");
  await expect(frame.locator("#register-sample")).toBeHidden();
});

test("operates eight lesson components with mixed placement, narrow layout and reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 810 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const base = { v: 1, lang: "en" };
  const sample = { heading: "Reserve a seat", detail: "Pick a seat near the front.", action: "Reserve" };
  const recipes = [
    { kind: "algorithm-sort", title: "Trace insertion", algorithm: "insertion", values: [7, 1, -3, 4] },
    { kind: "buffer-trace", title: "Follow the queue", mode: "queue", operations: [
      { op: "add", value: "A" }, { op: "add", value: "B" }, { op: "take" }, { op: "take" }, { op: "take" },
    ] },
    { kind: "ux-scale", title: "Compare the spacing", mode: "spacing", sample },
    { kind: "palette-audit", title: "Audit the palette", sample, palettes: [
      { name: "Soft", text: "#777777", surface: "#ffffff", accent: "#163b5c", onAccent: "#ffffff" },
      { name: "Clear", text: "#000000", surface: "#ffffff", accent: "#000000", onAccent: "#ffffff" },
    ] },
    { kind: "focus-order", title: "Walk the form", elements: ["Email", "Apply", "Cancel"], orders: [
      { label: "Reading order", sequence: [0, 1, 2] }, { label: "Grouped actions", sequence: [1, 2, 0] },
    ] },
    { kind: "source-compare", title: "Evaluate the result", claim: "Buses arrive every 15 minutes.",
      sources: [
        { label: "Operator", publisher: "Hypothetical timetable", year: "2026", excerpt: "There is a departure every 15 minutes.", verdict: "direct", evidence: "The operator states the interval." },
        { label: "Forum", publisher: "Hypothetical forum", year: "2025", excerpt: "The bus came early on my trip.", verdict: "none", evidence: "One experience gives no interval." },
      ] },
    { kind: "step-motion", title: "Watch a signal move", caption: "The signal crosses a link.",
      objects: [{ label: "Signal", tone: "active" }], frames: [
        { label: "Input", note: "Signal leaves the sender.", positions: [{ at: [15, 40] }] },
        { label: "Output", note: "Signal reaches the receiver.", positions: [{ at: [80, 40] }] },
      ] },
    { kind: "search-strategy", title: "Narrow the query", goal: "Find an official bus timetable.",
      queries: [
        { label: "Broad query", query: "bus arrivals", lesson: "Some hits are general advice.",
          results: [{ title: "Travel forum", snippet: "Best buses in town." }] },
        { label: "Operator filter", query: "Route 12 site:example.com", lesson: "The filter reduces irrelevant results.",
          results: [{ title: "Route 12 timetable", snippet: "Weekdays 07:00 to 22:00." }] },
      ] },
  ];
  await lesson(page, recipes.map((_, index) => "Inspect this example.\n\n<!-- any:practice " + (index + 1) + " -->").join("\n\n"),
    recipes.map((recipe) => compileSceneRecipe({ ...base, ...recipe })));
  const frame = (title: string) => page.frameLocator('iframe[title="' + title + '"]');
  const reveal = async (title: string) => {
    const heading = page.getByRole("heading", { name: title, exact: true });
    await expect(async () => {
      await heading.scrollIntoViewIfNeeded();
      await expect(heading).toBeInViewport({ timeout: 500 });
    }).toPass({ timeout: 5000 });
  };
  await reveal("Trace insertion");
  const sortSteps = frame("Trace insertion").getByRole("combobox", { name: "Step" });
  await expect(sortSteps).toBeVisible();
  await sortSteps.selectOption({ index: await sortSteps.locator("option").count() - 1 });
  await expect(frame("Trace insertion").locator("[data-cell]")).toHaveText(["-3", "1", "4", "7"]);
  await reveal("Follow the queue");
  const queueSteps = frame("Follow the queue").getByRole("combobox", { name: "Step" });
  await expect(queueSteps).toBeVisible();
  await queueSteps.selectOption({ index: await queueSteps.locator("option").count() - 1 });
  await expect(frame("Follow the queue").locator("#lab-meter")).toHaveText("Nothing to remove");
  await reveal("Compare the spacing");
  await clickActivity(frame("Compare the spacing").getByRole("button", { name: "Open", exact: true }));
  await expect(frame("Compare the spacing").locator("#lab-meter")).toContainText("48 px between groups");
  await reveal("Audit the palette");
  await expect(frame("Audit the palette").locator("#lab-meter")).toContainText("4.48:1 below AA");
  await clickActivity(frame("Audit the palette").getByRole("button", { name: "Clear" }));
  await expect(frame("Audit the palette").locator("#lab-meter")).toContainText("21.00:1 pass");
  await reveal("Walk the form");
  await clickActivity(frame("Walk the form").getByRole("button", { name: "Grouped actions" }));
  await clickActivity(frame("Walk the form").getByRole("button", { name: "Next focus (simulation)" }));
  await expect(frame("Walk the form").locator("#lab-focus-1")).toHaveAttribute("data-current", "true");
  await reveal("Evaluate the result");
  await clickActivity(frame("Evaluate the result").getByRole("button", { name: "Forum" }));
  await expect(frame("Evaluate the result").locator("#lab-meter")).toContainText("No evidence");
  await reveal("Watch a signal move");
  const motion = frame("Watch a signal move");
  await clickActivity(motion.getByRole("button", { name: "Output", exact: true }));
  await expect(motion.getByRole("slider")).toHaveCount(0);
  await expect(motion.locator("#lab-meter")).toContainText("reaches the receiver");
  await expect(motion.locator("#lab-marker g")).toHaveAttribute("style", /translate\(363\.6px/);
  expect(await motion.locator("#lab-marker g").evaluate((element) => element.getAnimations().length)).toBe(0);
  await reveal("Narrow the query");
  const search = frame("Narrow the query");
  await clickActivity(search.getByRole("button", { name: "Operator filter" }));
  await expect(search.getByText("Route 12 timetable")).toBeVisible();
  await expect(search.getByText("Simulated results")).toBeVisible();
});

test("places a wide chart beside the reading and keeps the table responsive", async ({ page }) => {
  const scene = compileSceneRecipe({ v: 1, kind: "chart", lang: "en", title: "Travel figures", control: "Choose a year",
    graph: { labels: ["2020", "2022", "2024"], unit: "thousand trips", series: [{ name: "Rail", values: [20, 30, 42] }] } });
  await page.setViewportSize({ width: 1440, height: 900 });
  const figures = [
    "Compare trips at each point.",
    "| Year | Rail | Bus | Ferry | Metro | Walking | Cycling |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    "| 2024 | 42 | 32 | 13 | 20 | 14 | 9 |",
  ];
  await lesson(page, figures[0] + "\n\n" + figures.slice(1).join("\n") + "\n\n<!-- any:practice -->", [scene]);
  const frame = page.frameLocator('iframe[title="Travel figures"]');
  const chart = frame.locator("svg.scene-chart");
  await expect(chart).toBeVisible();
  const table = page.locator(".lesson-table");
  await expect(table).toBeVisible();
  const stage = (await chart.boundingBox())!;
  const reading = (await page.getByText(figures[0], { exact: true }).boundingBox())!;
  const tableBox = (await table.boundingBox())!;
  expect(stage.width).toBeGreaterThan(420);
  expect(stage.x).toBeGreaterThanOrEqual(tableBox.x + tableBox.width);
  expect(Math.abs(reading.x - tableBox.x)).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 350, height: 740 });
  await expect.poll(async () => (await chart.boundingBox())!.width).toBeLessThan(350);
  const tableOverflow = await table.evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(tableOverflow).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(350);
  const years = frame.getByRole("group", { name: "Choose a year" });
  await years.getByRole("button", { name: "2024", exact: true }).press("Enter");
  await expect(frame.locator("#scene-value-0")).toHaveText("42");
});

test("lets a reader try a changed phrase in context without scoring an alternative as wrong", async ({ page }) => {
  const fence = String.fromCharCode(96).repeat(3);
  const model = { view: "contrast", pattern: "Action and timing", items: [
    { label: "Already done", sentence: "I have sent the form.", focus: "have sent", why: "The form is on its way." },
    { label: "Still planned", sentence: "I will send the form.", focus: "will send", why: "This is a promise." },
  ] };
  await lesson(page, ["Change what the reader expects.", fence + "language-study", JSON.stringify(model), fence].join("\n"));
  await page.getByRole("button", { name: "Write from memory" }).click();
  const input = page.getByPlaceholder("Try from memory");
  await expect(input).toBeVisible();
  await expect(page.getByText("have sent", { exact: true })).not.toBeVisible();
  await input.fill("sent");
  await input.press("Enter");
  await expect(page.locator(".study-in-context")).toHaveText("I sent the form.");
  await expect(page.locator(".study-cue mark")).toHaveText("have sent");
  await expect(page.locator(".study-match")).toHaveCount(0);
  await input.fill("have sent");
  await input.press("Enter");
  await expect(page.getByText("Matches the model")).toBeVisible();
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
});

test("recalls a phrase without a visible model, accepts a natural alternative and preserves the result", async ({ page }) => {
  const scene = compileSceneRecipe({ v: 1, kind: "language-lab", lang: "en", exampleLang: "en", title: "At the ticket desk",
    situation: "You need a ticket there and back.", turns: [
      { target: "a return ticket", mode: "retrieve", task: "Recall the noun phrase for a ticket in both directions.",
        accept: ["a return ticket", "a round-trip ticket"], sample: "I'd like a return ticket, please.", note: "Both versions include the return trip." },
      { target: "polite request", mode: "write", task: "Ask if the ticket includes a seat.", sample: "Does the ticket include a seat?", note: "The question asks about a specific service." },
    ] });
  await lesson(page, "Use the phrases in realistic travel situations.\n\n<!-- any:practice -->", [scene]);
  const frame = page.frameLocator('iframe[title="At the ticket desk"]');
  const input = frame.getByRole("textbox", { name: "Your response" });
  const check = frame.getByRole("button", { name: "Check phrase" });
  await expect(frame.getByText("Recall the phrase")).toBeVisible();
  await expect(frame.locator("#lab-example")).toBeHidden();
  await input.fill("a ticket return");
  await expect(frame.locator("#lab-reveal")).toBeHidden();
  await input.press("Enter");
  await expect(frame.locator("#lab-check-reason")).toContainText("order");
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await input.fill("a single ticket");
  await clickActivity(check);
  await expect(frame.locator("#lab-check-status")).toContainText("Try again");
  await input.fill("A round-trip ticket.");
  await clickActivity(check);
  await expect(frame.locator("#lab-check-status")).toHaveText("That works.");
  await expect(frame.locator("#lab-check-reason")).toContainText("Both versions include the return trip.");
  await clickActivity(frame.getByRole("button", { name: "Next turn", exact: true }));
  await expect(input).toHaveValue("");
  await input.fill("Does the ticket reserve a seat?");
  await clickActivity(frame.getByRole("button", { name: "See a sample", exact: true }));
  await expect(frame.getByText("Does the ticket include a seat?", { exact: true })).toBeVisible();
  await clickActivity(frame.getByRole("button", { name: "Previous turn", exact: true }));
  await expect(input).toHaveValue("A round-trip ticket.");
  await expect(frame.locator("#lab-check-status")).toHaveText("That works.");
});

test("returns to a difficult expression in a new sentence and keeps answers attached to their cues", async ({ page }) => {
  const scene = compileSceneRecipe({ v: 1, kind: "recall-lab", lang: "en", exampleLang: "en", title: "Choose a time marker", items: [
    { cue: "I have lived here ___ May.", transfer: "He has worked here ___ graduation.", accept: ["since"],
      hint: "The date marks the starting point.", why: "Both expressions mark the start." },
    { cue: "We waited ___ three hours.", transfer: "The bakery was open ___ a decade.", accept: ["for"],
      hint: "Look at the duration.", why: "Both phrases say how long." },
    { cue: "They arrived ___ noon.", transfer: "She takes her break ___ midnight.", accept: ["at"],
      hint: "What time exactly?", why: "We use at for these points in the day." },
  ] });
  await lesson(page, "Distinguish a starting point from a duration.\n\n<!-- any:practice -->", [scene]);
  const frame = page.frameLocator("iframe.activity-frame");
  const input = frame.locator("#phrase-input");
  const submit = async (text: string) => {
    await input.fill(text);
    await input.press("Enter");
  };
  const advance = async (text: string) => {
    await submit(text);
    await frame.locator("#phrase-next").press("Enter");
  };
  await advance("since");
  await submit("since");
  await expect(frame.locator("#phrase-note")).toHaveText("Look at the duration.");
  await advance("for");
  await advance("at");
  await expect(frame.locator("#phrase-sentence")).toContainText("bakery");
  await advance("for");
  await expect(frame.locator("#phrase-sentence")).toContainText("graduation");
  await advance("since");
  await submit("at");
  await expect(frame.locator("#phrase-note")).toHaveText("We use at for these points in the day.");
});

test("revises an earlier sentence in context and assembles the learner's own Japanese paragraph", async ({ page }) => {
  const scene = compileSceneRecipe({ v: 1, kind: "writing", lang: "en", exampleLang: "ja", title: "Change a plan",
    prompt: "Write a note to a friend about a change of plan.", tip: "Give a reason and an alternative.",
    reveal: "Compare", format: "paragraph", joinDrills: true, example: "今日は雨です。明日行きましょう。", drills: [
      { pattern: "…です。", task: "Explain why today is difficult.", sample: "今日は雨です。", reason: "A reason first." },
      { pattern: "…ましょう。", task: "Suggest a new time.", sample: "明日行きましょう。", reason: "Make a suggestion." },
    ] });
  await lesson(page, "Tell a friend why your plan changed.\n\n<!-- any:practice -->", [scene]);
  const frame = page.frameLocator('iframe[title="Change a plan"]');
  const tip = frame.locator("#writing-tip");
  const main = frame.locator("#scene-draft");
  const hint = page.getByRole("button", { name: "Hint", exact:true });
  await expect(tip).toBeHidden();
  await expect(frame.locator("#scene-reveal")).toBeHidden();
  await expect(main).not.toHaveAttribute("aria-describedby", /writing-tip/);
  await hint.press("Enter");
  await expect(tip).toBeVisible();
  await expect(main).toHaveAttribute("aria-describedby", /writing-tip/);
  await hint.press("Enter");
  await expect(tip).toBeHidden();
  await clickActivity(frame.locator("#writing-drills-toggle"));
  const field = frame.locator("#writing-drill-draft");
  await field.fill("今日は風が強いです。");
  await field.press("Enter");
  await field.fill("来週行きましょう。");
  await clickActivity(frame.getByRole("button", { name: /^Revise sentence 1/ }));
  await expect(field).toHaveValue("今日は風が強いです。");
  await field.fill("今日は雪です。");
  await field.press("Enter");
  await expect(field).toHaveValue("来週行きましょう。");
  await field.press("Enter");
  await expect(frame.locator("#scene-draft")).toHaveValue("今日は雪です。来週行きましょう。");
  await expect(frame.locator("#scene-reveal")).toBeVisible();
  await expect(frame.locator("#writing-comparison")).toBeHidden();
});

test("keeps a repeated prompt in the header and exposes phrase starters only on request", async ({ page }) => {
  const scene = compileSceneRecipe({ v:1, kind:"language-lab", lang:"en", exampleLang:"en", title:"Ask for a table",
    situation:"Can you book a table?", turns:[
      { target:"A request", mode:"write", task:"Ask for a table.", cue:"You can book a table in advance.", patterns:["Could we …", "a table for two"],
        sample:"Could we have a table for two?", note:"A polite request." },
      { target:"Specify a time", mode:"write", task:"Say when you need it.", cue:"You can only book a table for tomorrow.",
        sample:"We'd like to eat now.", note:"Give the time." },
    ] });
  await lesson(page, "Plan a meal with a friend.\n\n<!-- any:practice -->", [scene]);
  const frame = page.frameLocator('iframe[title="Ask for a table"]');
  await expect(page.getByRole("heading", { name:"Ask for a table" })).toBeVisible();
  await expect(frame.locator("#lab-task")).toBeHidden();
  await expect(frame.locator(".lab-situation")).toBeHidden();
  await expect(frame.locator("#lab-patterns")).toBeHidden();
  await page.getByRole("button", { name:"Hint", exact:true }).click();
  await expect(frame.locator("#lab-patterns")).toBeVisible();
  await expect(frame.locator("#lab-tip")).toBeHidden();
  await frame.getByRole("button", { name:"Next turn" }).press("Enter");
  await expect(frame.locator("#lab-task")).toBeVisible();
  await expect(frame.locator(".lab-situation")).toBeVisible();
  await expect(frame.locator("#lab-patterns")).toBeHidden();
  await expect(page.getByRole("button", { name:"Hint", exact:true })).toHaveCount(0);
});

test("edits a curve directly and from the keyboard with its landmarks fixed", async ({ page }) => {
  const segments = [{op:"M",points:[[5,78]]},{op:"Q",points:[[48,24],[95,75]]}];
  const scene = compileSceneRecipe({v:1,lang:"en",kind:"illustration",title:"Shape the bend",task:"Move the bend while both ends stay fixed.",
    layers:[{shape:"panel",box:[20,15,160,90],color:"#39838c"}],
    pathEdit:{layer:0,segments,handles:[{segment:1,point:0,label:"Bend",axis:"both"}],
      landmarks:[{segment:0,point:0,label:"Bridge"},{segment:1,point:1,label:"Confluence"}]}});
  await lesson(page, "Change the route.\n\n<!-- any:practice -->", [scene]);
  const frame = page.frameLocator("iframe.activity-frame");
  const handle = frame.locator("#path-handle-0");
  await handle.scrollIntoViewIfNeeded();
  const box = (await handle.boundingBox())!;
  const center = {x:box.x+box.width/2,y:box.y+box.height/2};
  await page.mouse.move(center.x,center.y);
  await page.mouse.down();
  await page.mouse.move(center.x+30,center.y+12,{steps:5});
  await page.mouse.up();
  const value = frame.locator("#path-reading");
  await expect(value).not.toHaveText("48, 24");
  await frame.getByRole("slider",{name:"X (%)"}).press("End");
  await expect(value).toContainText("100, ");
  const path = frame.locator('path[data-outline="0"]').first();
  await expect(path).toHaveAttribute("d",/^M5 78 Q100 [\d.]+ 95 75$/);
  await page.reload();
  await expect(value).toContainText("100, ");
  await expect(frame.getByText("1 · Bridge　2 · Confluence")).toBeVisible();
});

test("plays pitched shapes with pointer and keyboard and measures the sounding interval", async ({ page }) => {
  const scene = compileSceneRecipe({
    v: 1, lang: "en", kind: "illustration", title: "Hear adjacent notes", task: "Compare two neighboring pitches.",
    layers: [0, 1, 2].map(i => ({ shape: "panel", box: [16 + 54 * i, 14, 42, 90 - i * 7], color: "#b2c4cd" })),
    pitches: [62, 64, 65].map((midi, layer) => ({ layer, midi })),
  });
  await lesson(page, "Strike two notes.\n\n<!-- any:practice -->", [scene]);
  const frame = page.frameLocator("iframe.activity-frame");
  await frame.getByRole("button", { name: "Play D4" }).click();
  await expect(frame.locator("#pitch-reading")).toHaveText("D4 · 293.66 Hz");
  await frame.getByRole("button", { name: "Play E4" }).press("Enter");
  await expect(frame.locator("#pitch-interval")).toHaveText("2 semitones up");
  await frame.getByRole("button", { name: "Play F4" }).press("Space");
  await expect(frame.locator("#pitch-reading")).toHaveText("F4 · 349.23 Hz");
  await expect(frame.locator("#pitch-interval")).toHaveText("1 semitone up");
});

test("a move-only canvas checks the arrangement without exposing authoring tools", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const scene = compileSceneRecipe({ v: 1, lang: "en", kind: "canvas", title: "Match the centerlines", mode: "arrange",
    task: "Move the sample so its center is level with the reference.", nodes: [["Sample", "circle", 28, 50], ["Reference", "box", 72, 58]],
    goal: { rules: [{ op: "align", a: 0, b: 1, axis: "y", tolerance: 2 }],
      success: "The centers share a horizontal line.", hint: "Move the sample down toward the reference center." } });
  await lesson(page, "<!-- any:practice -->", [{ ...scene, id: "canvas-arrange" }]);
  const frame = page.frameLocator("iframe.activity-frame");
  await expect(frame.locator("#canvas-add, .canvas-port, #canvas-rename, #canvas-remove")).toHaveCount(0);
  await frame.getByRole("button", { name: "Check answer", exact: true }).click();
  await expect(frame.locator("#canvas-feedback")).toContainText("Move the sample down");
  const sample = frame.getByRole("button", { name: "Sample", exact: true });
  for (let i = 0; i < 4; i++) await sample.press("ArrowDown");
  await frame.getByRole("button", { name: "Check answer", exact: true }).click();
  await expect(frame.locator("#canvas-feedback")).toContainText("The centers share a horizontal line.");
  expect(await frame.locator("body").evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("canvas add, label, and remove are independent and an edited board survives reload", async ({ page }) => {
  const scene = compileSceneRecipe({ v: 1, lang: "en", kind: "canvas", title: "Build a labeled board", mode: "arrange",
    task: "Replace the triangle with a named marker.", nodes: [["Reference", "box", 22, 30], ["Old marker", "triangle", 78, 70]],
    edit: { move: false, add: ["text", "star"], label: true, remove: true },
    goal: { rules: [{ op: "count", shape: "triangle", count: 0 }, { op: "count", shape: "text", count: 1 }],
      success: "The board now contains one text piece and no triangle.", hint: "Replace the triangle with a text piece." } });
  await lesson(page, "<!-- any:practice -->", [{ ...scene, id: "canvas-edit" }]);
  const frame = page.frameLocator("iframe.activity-frame");
  await clickActivity(frame.getByRole("button", { name: "Old marker" }));
  await clickActivity(frame.getByRole("button", { name: "Remove selected piece" }));
  await expect(frame.locator("#canvas-board")).toHaveAttribute("data-node-count", "1");
  const add = frame.getByRole("button", { name: "Add piece", exact: true });
  await add.press("Enter");
  await expect(add).toHaveAttribute("aria-expanded", "true");
  await expect(frame.getByRole("button", { name: "Text", exact: true })).toBeFocused();
  await clickActivity(frame.getByRole("button", { name: "Text", exact: true }));
  await expect(frame.locator("#canvas-node-1")).toHaveAttribute("data-shape", "text");
  await clickActivity(frame.getByRole("button", { name: "Edit label" }));
  const field = frame.getByRole("textbox", { name: "Piece label" });
  await field.fill("North");
  await clickActivity(frame.getByRole("button", { name: "Check answer", exact: true }));
  await expect(frame.locator("#canvas-feedback")).toContainText("one text piece");
  await expect(frame.getByRole("button", { name: "North", exact: true })).toBeVisible();
  await expect(frame.locator(".canvas-port")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("any-activity/teaching-quality-fixture/canvas-edit"))).toContain("North");
  await page.reload();
  await expect(frame.getByRole("button", { name: "North", exact: true })).toBeVisible();
  await expect(frame.getByRole("button", { name: "Old marker" })).toHaveCount(0);
  await frame.locator("#canvas-board").evaluate(async () => {
    dispatchEvent(new ErrorEvent("error", { message: "ResizeObserver loop completed with undelivered notifications." }));
    dispatchEvent(new ErrorEvent("error", { message: "Script error." }));
    dispatchEvent(new PromiseRejectionEvent("unhandledrejection", {
      promise: Promise.resolve(), reason: new Error("ResizeObserver loop limit exceeded"),
    }));
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  await expect(frame.getByRole("button", { name: "North", exact: true })).toBeVisible();
});

test("a Persian canvas demonstration builds its route one frame at a time", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const scene = compileSceneRecipe({ v: 1, kind: "canvas", lang: "fa", mode: "flow", intent: "demonstrate", title: "مسیر درخواست",
    task: "ساخت مسیر درخواست را دنبال کن.", nodes: [["برنامه", "client", 24, 44], ["سرویس", "server", 76, 44]], links: [[0, 1]],
    steps: [{ label: "برنامهٔ کاربر", nodes: [0] }, { label: "اتصال به سرویس", nodes: [0, 1], links: [0] }] });
  await lesson(page, "<!-- any:practice -->", [{ ...scene, id: "canvas-construction" }]);
  const frame = page.frameLocator("iframe.activity-frame");
  const board = frame.locator("#canvas-board");
  await expect(frame.locator("main")).toHaveAttribute("dir", "rtl");
  await expect(board).toHaveAttribute("dir", "ltr");
  await expect(board).toHaveAttribute("data-frame", "1");
  await expect(board.locator("button")).toHaveCount(0);
  await expect(frame.locator("#canvas-tool,#canvas-reset")).toHaveCount(0);
  await expect(frame.locator("#canvas-step-play")).toBeHidden();
  await frame.getByRole("button", { name: "گام بعد", exact: true }).press("Enter");
  await expect(board).toHaveAttribute("data-link-count", "1");
  await expect(board.locator(".canvas-wire")).toHaveAttribute("d", /^M/);
  await expect(frame.locator("#canvas-reading")).toHaveText("اتصال به سرویس");
  await frame.getByRole("button", { name: "گام قبل", exact: true }).press("Enter");
  await expect(board).toHaveAttribute("data-node-count", "1");
  expect(await frame.locator("body").evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("canvas checks the node name, shape and direction after contextual edits", async ({ page }) => {
  const scene = compileSceneRecipe({ v: 1, lang: "en", kind: "canvas", mode: "flow", intent: "exercise",
    title: "Prepare a worker", task: "Rename the service, choose a queue, and connect the client to it.",
    nodes: [["Client", "client", 23, 45], ["Service", "server", 77, 45]],
    edit: { connect: true, label: true, shape: ["queue"], add: ["code"], remove: true },
    goal: { rules: [{ op: "link", from: 0, to: 1 }, { op: "name", piece: 1, name: "Worker" }, { op: "shape", piece: 1, shape: "queue" }],
      success: "The directed worker route is ready.", hint: "Check the name, shape, and direction." } });
  await lesson(page, "<!-- any:practice -->", [{ ...scene, id: "canvas-worker-goal" }]);
  const frame = page.frameLocator("iframe.activity-frame");
  const check = frame.getByRole("button", { name: "Check answer", exact: true });
  await expect(frame.locator("#canvas-selection")).toBeHidden();
  await expect(frame.getByRole("button", { name: "Add piece" })).toHaveAttribute("aria-expanded", "false");
  await clickActivity(frame.getByRole("button", { name: "Service", exact: true }));
  await frame.getByRole("button", { name: "Change shape" }).press("Enter");
  await frame.getByRole("button", { name: "Queue", exact: true }).press("Enter");
  await frame.locator("#canvas-node-1 bdi").dblclick();
  const field = frame.getByRole("textbox", { name: "Piece label" });
  await expect(frame.locator('[data-canvas-piece="1"] #canvas-label')).toBeFocused();
  await field.fill("Worker");
  await field.press("Enter");
  const source = frame.getByRole("button", { name: "Connect Client · right edge" });
  const destination = frame.getByRole("button", { name: "Connect Worker · left edge" });
  await destination.press("Enter");
  await source.press("Enter");
  await clickActivity(check);
  await expect(frame.locator("#canvas-feedback")).toHaveText("Check the name, shape, and direction.");
  await source.press("Enter");
  await destination.press("Enter");
  await clickActivity(check);
  await expect(frame.locator("#canvas-feedback")).toHaveText("The directed worker route is ready.");
  await page.reload();
  await expect(frame.getByRole("button", { name: "Worker", exact: true })).toHaveAttribute("data-shape", "queue");
  await expect(frame.locator("#canvas-board")).toHaveAttribute("data-link-count", "2");
});

test("uses a custom pitched surface for a checkable phrase and replays its reference", async ({ page }) => {
  const activity = compileSceneRecipe({ v: 1, kind: "illustration", lang: "en", title: "Reproduce a phrase",
    task: "Listen to the three notes, then reproduce them on the pads.",
    layers: [{ shape: "panel", box: [24, 20, 58, 76], color: "#7392a6" },
      { shape: "oval", box: [112, 22, 56, 70], color: "#91b5a7" }],
    pitches: [{ layer: 0, label: "Long pad", midi: 62 }, { layer: 1, label: "Short pad", midi: 64 }],
    phrase: { notes: [0, 1, 0], beatMs: 260, reason: "You returned to the lower note.", retry: "Listen to the pitch of the last note." } });
  await lesson(page, "<!-- any:practice -->", [{ ...activity, id: "pitch-pattern" }]);
  const frame = page.frameLocator("iframe.activity-frame");
  const reference = frame.locator("#pitch-reference");
  for (let i = 0; i < 2; i++) {
    await reference.click();
    await expect(reference).toHaveAttribute("aria-label", "Pause reference");
    await expect(reference).toHaveAttribute("aria-label", "Play reference");
  }
  await frame.getByRole("button", { name: "Check phrase" }).click();
  await expect(frame.locator("#pitch-feedback")).toContainText("Play 3 notes");
  for (const name of ["Play Long pad", "Play Short pad", "Play Long pad"]) {
    await frame.getByRole("button", { name: new RegExp(name, "i") }).press("Enter");
  }
  await frame.getByRole("button", { name: "Check phrase" }).click();
  await expect(frame.locator("#pitch-feedback")).toHaveText("You returned to the lower note.");
});
