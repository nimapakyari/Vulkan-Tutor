import { expect, test } from "@playwright/test";
import type { CodeRuntimeAvailability } from "../../shared/contracts/codeRuntime";

const examples = {
  rust: { name: "Rust", source: 'fn main() { println!("Rust result: {}", 6 * 7); }', output: "Rust result: 42" },
  go: { name: "Go", source: 'package main\nimport "fmt"\nfunc main() { fmt.Println("Go result:", 6 * 7) }', output: "Go result: 42" },
  python: { name: "Python", source: 'print("Python result:", 6 * 7)', output: "Python result: 42" },
  javascript: { name: "JavaScript", source: 'console.log("JavaScript result:", 6 * 7)', output: "JavaScript result: 42" },
} as const;

for (const language of ["rust", "go", "python", "javascript"] as const) {
  const { name, source, output } = examples[language];
  const native = language === "rust" || language === "go";
  test(`runs ${name} in the lesson ${native ? "with a local compiler" : "in the browser"}`, async ({ page, request }, testInfo) => {
    test.setTimeout(60_000);
    if (native) {
      const response = await request.get("/api/code-runtimes");
      expect(response.ok()).toBe(true);
      const { runtimes }: CodeRuntimeAvailability = await response.json();
      test.skip(!runtimes[language].available, runtimes[language].reason);
    }

    const id = "test-native-code";
    const course = { id, title: "Local code practice", lessonCount: 1, buildState: "complete", completedLessonCount: 0 };
    const lesson = { id, courseId: id, title: `${name} compiler`, question: `Run a ${name} program`, objective: "Print a computed result",
      activities: [], questions: [],
      body: ["```task-" + language, "Run the program and inspect the printed number.", "--- starter ---", source, "```"].join("\n") };
    const view = { course, build: null, lesson, lessons: [lesson], memory: { notes: [], evidence: [], stages: [] } };
    await page.route("**/api/bootstrap?*", route => route.fulfill({ json: { courses: [course], view, voice: false } }));
    await page.route(`**/api/course/${id}*`, route => route.fulfill({ json: view }));
    await page.goto("/?course=" + id);
    const lab = page.locator(`[data-task-kind=${language}]`);
    const ran = native ? page.waitForResponse(item => item.url().endsWith("/api/code-run") && item.request().method() === "POST") : undefined;
    const apiRuns: string[] = [];
    page.on("request", item => { if (item.url().endsWith("/api/code-run")) apiRuns.push(item.method()); });
    await lab.getByRole("button", { name: "Run code" }).click();
    if (ran) expect(await (await ran).json()).toMatchObject({ status: "ok", stdout: output + "\n" });
    await expect(lab.getByRole("status")).toContainText(output, { timeout: 45_000 });
    expect(apiRuns).toEqual(native ? ["POST"] : []);
    await lab.screenshot({ path: testInfo.outputPath(`${language}-run.png`) });
  });
}

test("keeps a diagnostic line out of JavaScript case grading in a Persian lesson", async ({ page }) => {
  const id = "test-diagnostic-output";
  const course = { id, title: "تمرین کد", lessonCount: 1, buildState: "complete", completedLessonCount: 0,
    subjectModule: { id: "programming", version: 1, track: "general" }, teachingLanguage: "fa" };
  const lesson = { id, courseId: id, title: "خروجی و خطا", question: "خطا را بررسی کن", objective: "خروجی صحیح را چاپ کن",
    activities: [], questions: [],
    body: ["```task-javascript", "مقدار ۴۲ را چاپ کن.", "--- starter ---", "function answer() { console.warn(42); return 0; }",
      "--- cases ---", JSON.stringify([{ name: "مقدار", check: "console.log(answer()); console.warn(42);", expected: "42" },
        { name: "تکرار", check: "console.log(answer()); console.warn(42);", expected: "42" }]), "```"].join("\n") };
  const view = { course, build: null, lesson, lessons: [lesson], memory: { notes: [], evidence: [], stages: [] } };
  await page.route("**/api/bootstrap?*", route => route.fulfill({ json: { courses: [course], view, voice: false } }));
  await page.route(`**/api/course/${id}*`, route => route.fulfill({ json: view }));
  await page.goto("/?course=" + id);
  const lab = page.locator("[data-task-kind=javascript]");
  await expect(lab).toHaveAttribute("dir", "rtl");
  await lab.getByRole("button", { name: "اجرای آزمون‌ها" }).click();
  await expect(lab.getByRole("status")).toContainText("0 آزمون از 2 موفق بود");
  const editor = lab.locator(".cm-content");
  await editor.fill("function answer() { console.warn('note'); return 42; }");
  await lab.getByRole("button", { name: "اجرای آزمون‌ها" }).click();
  await expect(lab.getByRole("status")).toContainText("2 آزمون از 2 موفق بود");
});
