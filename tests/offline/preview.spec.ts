import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const { version } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));

test.beforeEach(async ({ context, baseURL }) => {
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    return url.origin === baseURL || !/^https?:$/.test(url.protocol) ? route.continue() : route.abort();
  });
});

test("offers six sample courses and tracks an English exercise and lesson locally", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  const apiCalls: string[] = [];
  page.on("request", request => { if (new URL(request.url()).pathname.startsWith("/api/")) apiCalls.push(request.url()); });
  await page.goto("/");
  const courses = page.getByRole("region", { name: "Sample courses" });
  await expect(courses.locator("[data-course-id]")).toHaveCount(6);
  await expect(page.getByLabel(`Version ${version}`)).toBeVisible();
  await courses.getByRole("button", { name: /English for a Train Journey/ }).click();
  await expect(page.getByRole("heading", { name: "Ask for a return ticket" })).toBeVisible();
  const next = page.getByRole("button", { name: "Continue", exact: true });
  const tutor = page.getByRole("button", { name: /Ask Vulkan/i });
  await expect(next).toBeVisible();
  await expect(tutor).toBeVisible();
  expect(await tutor.locator(".tutor-launch-label").evaluate(label => {
    const [ask, product] = [...label.children];
    return ask.textContent === "Ask" && product.textContent === "Vulkan" &&
      parseFloat(getComputedStyle(ask).fontSize) > parseFloat(getComputedStyle(product).fontSize);
  })).toBe(true);
  await expect.poll(async () => {
    const [button, orb] = await Promise.all([next.boundingBox(), tutor.boundingBox()]);
    return Boolean(button && orb && button.x + button.width < orb.x);
  }).toBe(true);
  const actionRow = page.locator(".completion-switch");
  const actionBounds = () => actionRow.evaluate(node => {
    const box = node.getBoundingClientRect();
    return { top: Math.round(box.top + document.querySelector(".lesson-pane")!.scrollTop),
      left: Math.round(box.left), width: Math.round(box.width), height: Math.round(box.height) };
  });
  // Wait for the embedded activity to report its initial height before
  // measuring the course footer. Its placeholder can be shorter on cold starts.
  await expect(page.frameLocator('iframe[title="Choose the ticket"]').getByRole("button", {
    name: "a return ticket", exact: true,
  })).toBeVisible();
  await actionRow.scrollIntoViewIfNeeded();
  const resting = await actionBounds();
  await next.click();
  const skipChoice = page.getByRole("group", { name: "Unfinished activities" });
  await expect(skipChoice.getByText("You haven’t finished this lesson’s practice yet.")).toBeVisible();
  await expect(skipChoice.getByRole("button", { name: "Skip", exact: true })).toBeVisible();
  await expect(next).toHaveCount(0);
  await expect.poll(actionBounds).toEqual(resting);
  await skipChoice.getByRole("button", { name: "Keep practicing" }).click();
  const gap = page.frameLocator('iframe[title="Choose the ticket"]');
  const option = gap.getByRole("button", { name: "a return ticket", exact: true });
  const check = gap.getByRole("button", { name: "Check answer" });
  await expect(gap.getByRole("textbox", { name: "Missing words" })).toHaveCSS("border-top-width", "0px");
  const stage = gap.locator("body");
  await stage.evaluate(body => {
    const observer = new MutationObserver(records => {
      if (!records.some(record => Array.from(record.addedNodes).some(node => node instanceof Element && node.matches(".gap-flying-word")))) return;
      body.dataset.wordMoved = "true";
      observer.disconnect();
    });
    observer.observe(body, { childList: true });
  });
  await option.click();
  await expect(stage).toHaveAttribute("data-word-moved", "true");
  await check.press("Enter");
  const nextActivity = page.getByRole("button", { name: "Next activity" });
  await expect(nextActivity).toBeVisible();
  await expect(gap.locator("#gap-restart")).toBeHidden();
  await page.getByRole("button", { name: "Start over", exact: true }).click();
  await expect(gap.getByRole("textbox", { name: "Missing words" })).toHaveValue("");
  await option.click();
  await check.press("Enter");
  const compose = page.getByRole("tab", { name: "Ask at the ticket window" });
  await nextActivity.click();
  await expect(compose).toHaveAttribute("aria-selected", "true");
  const dialog = page.frameLocator('iframe[title="Ask at the ticket window"]');
  for (const tile of ["Could I have", "a return ticket", "to York"]) {
    await dialog.getByRole("button", { name: tile, exact: true }).press("Enter");
  }
  await dialog.getByRole("button", { name: "Send reply", exact: true }).press("Enter");
  await expect(dialog.getByText("Of course. When are you coming back?")).toBeVisible();
  await next.press("Enter");
  await expect(page.getByRole("heading", { name: "Read a platform change" })).toBeVisible();
  const evidence = page.frameLocator('iframe[title="Interpret the station notice"]');
  for (const [index, verdict] of ["True", "False", "Not Given"].entries()) {
    if (index < 2) await evidence.locator(`#reading-line-${index}`).press("Enter");
    await evidence.getByRole("button", { name: verdict, exact: true }).press("Enter");
    await evidence.getByRole("button", { name: "Check the evidence" }).press("Enter");
    if (index < 2) await evidence.getByRole("button", { name: "Next", exact: true }).press("Enter");
  }
  await next.click();
  const departure = page.frameLocator('iframe[title="Recall the departure question"]');
  await departure.getByRole("textbox").fill("What time does the train leave?");
  await departure.getByRole("button", { name: "Check phrase" }).press("Enter");
  await expect(departure.getByText("That works.")).toBeVisible();
  const finishChapter = page.getByRole("button", { name: "Finish chapter", exact: true });
  await finishChapter.press("Enter");
  await expect(page.getByRole("heading", { name: "Chapter complete" })).toBeVisible();
  const studyEnding = page.locator(".study-ending");
  await expect(studyEnding.locator(".dashboard-field")).toBeVisible();
  const markPosition = () => studyEnding.locator(".study-ending-mark").evaluate(async mark => {
    await Promise.allSettled(mark.closest(".study-ending-content")!.getAnimations().map(animation => animation.finished));
    return mark.getBoundingClientRect().top;
  });
  const chapterTop = await markPosition();
  await expect(studyEnding.getByRole("button", { name: "Back to home", exact: true })).toBeVisible();
  await expect(studyEnding.getByRole("button", { name: /Back to (lesson|course)/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Next chapter", exact: true }).click();
  const platform = page.frameLocator('iframe[title="Confirm before heading to the platform"]');
  for (const piece of ["Does", "it leave", "from Platform 4"]) await platform.getByRole("button", { name: piece, exact: true }).press("Enter");
  await platform.getByRole("button", { name: "Send reply" }).press("Enter");
  await expect(platform.getByText("Yes, that’s right. Follow the signs to Platform 4.")).toBeVisible();
  await next.click();
  await expect(page.getByRole("heading", { name: "Ask for an alternative" })).toBeVisible();
  const register = page.frameLocator('iframe[title="Change the plan for two listeners"]');
  await register.getByRole("button", { name: "Station agent" }).click();
  await register.getByRole("textbox", { name: "Your response" }).fill("Could I take the next train with this ticket?");
  await register.getByRole("button", { name: "Review answer" }).press("Enter");
  await expect(register.getByText(/specific alternative/)).toBeVisible();
  await next.press("Enter");
  const last = page.frameLocator('iframe[title="Set a clear expectation"]');
  await last.getByRole("button", { name: "by", exact: true }).press("Enter");
  await last.getByRole("button", { name: "Check answer" }).press("Enter");
  await expect(last.getByText("By six means no later than six.")).toBeVisible();
  await finishChapter.press("Enter");
  await expect(page.getByRole("heading", { name: "Chapter complete" })).toBeVisible();
  await page.getByRole("button", { name: "Finish course", exact: true }).click();
  await expect(studyEnding.getByRole("heading", { name: "Course complete" })).toBeVisible();
  await expect(studyEnding.locator(".dashboard-field")).toBeVisible();
  await expect.poll(markPosition).toBeCloseTo(chapterTop, 0);
  await page.getByRole("button", { name: "Next course", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Route a booking request" })).toBeVisible();
  await expect(page.locator(".lesson-inner")).toHaveAttribute("data-course-arrival", "true");
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await expect(courses.locator('[data-course-id="demo-english"]').getByRole("progressbar")).toHaveAttribute("value", "6");
  await page.reload();
  await expect(courses.locator('[data-course-id="demo-english"]').getByRole("progressbar")).toHaveAttribute("value", "0");
  expect(apiCalls).toEqual([]);
});

test("the offline demo enables a device voice through Settings", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(SpeechSynthesisUtterance.prototype, "voice", { set() {}, configurable: true });
    window.speechSynthesis.getVoices = () => [{ lang: "en-US", name: "Test voice", localService: true }] as SpeechSynthesisVoice[];
    window.speechSynthesis.speak = utterance => {
      document.documentElement.dataset.tts = utterance.text;
      queueMicrotask(() => utterance.onend?.(new SpeechSynthesisEvent("end", { utterance })));
    };
  });
  await page.goto("/?course=demo-programming&lesson=demo-programming-2");
  await expect(page.getByRole("heading", { name: "Read a value", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Read entire lesson" })).toHaveCount(0);
  await page.getByRole("link", { name: "Back to dashboard" }).click();
  await page.getByRole("button", { name: "Settings" }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  const narration = settings.getByRole("switch", { name: /Browser narration/ });
  await expect(narration).not.toBeChecked();
  await narration.press("Space");
  await expect(narration).toBeChecked();
  await settings.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: /Practical Programming/ }).click();
  await expect(page.getByRole("button", { name:"Read this paragraph" })).toHaveCount(0);
  await page.getByRole("button", { name:"Read this section" }).first().press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-tts", /index/i);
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
  await expect(code.locator(".cm-gutters")).toHaveCount(0);
  const wrap = code.getByRole("button", { name: "Wrap long lines" });
  await expect(wrap).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => code.locator(".cm-scroller").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await wrap.click();
  await expect(wrap).toHaveAttribute("aria-pressed", "false");
  await expect(code.getByRole("button", { name: /More editor options|Dictate into editor|Find in code/ })).toHaveCount(0);
  const search = () => content.press("ControlOrMeta+f");
  const panel = code.locator(".cm-search");
  await search();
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
  await panel.locator("input").first().press("Escape");
  await expect(panel).toHaveCount(0);
  await search();
  // The expanding panel can still move a focused search result into view.
  await panel.evaluate(async element => {
    await Promise.allSettled(element.getAnimations().map(animation => animation.finished));
  });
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
  await expect(page.locator(".lesson-layout")).toHaveCSS("display", "grid");
  const paragraph = page.locator("[data-lesson-section] p").first();
  const [reading, exercise] = await Promise.all([paragraph.boundingBox(), practice.boundingBox()]);
  expect(reading!.x + reading!.width).toBeLessThan(exercise!.x);
  const finish = page.locator("[data-lesson-completion]");
  await expect(finish).toBeVisible();
  await expect(page.locator(".picker-next")).toHaveCount(0);
  const inspect = () => finish.evaluate(node => {
    const layout = node.parentElement!;
    const visual = node.previousElementSibling!;
    const gap = Number.parseFloat(getComputedStyle(layout).rowGap);
    const footer = node.getBoundingClientRect();
    return { top: footer.top - layout.getBoundingClientRect().top,
      height: layout.parentElement!.getBoundingClientRect().height, gapError: Math.abs(footer.top - visual.getBoundingClientRect().bottom - gap) };
  });
  // Compare stable positions after the tab switch, code result and responsive reflow.
  await page.locator(".lesson-practice-stack").evaluate(async stack => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await Promise.allSettled(stack.getAnimations({ subtree: true })
      .filter(animation => animation.effect?.getTiming().iterations !== Infinity).map(animation => animation.finished));
  });
  const before = await inspect();
  await paragraph.evaluate(node => { (node as HTMLElement).style.minBlockSize = "1800px"; });
  await expect.poll(async () => (await inspect()).height).toBeGreaterThan(1400);
  await expect.poll(async () => (await inspect()).gapError).toBeLessThan(1);
  const { top, height } = await inspect();
  expect(top).toBeLessThan(height - 400);
  expect(Math.abs(top - before.top)).toBeLessThan(1);
  await practice.evaluate(node => { (node as HTMLElement).style.minBlockSize = (node.getBoundingClientRect().height + 80) + "px"; });
  await expect.poll(async () => (await inspect()).top).toBeGreaterThan(top + 70);
  await expect.poll(async () => (await inspect()).gapError).toBeLessThan(1);
});
