import { expect, test } from "@playwright/test";

test("writes, runs Python, gets contextual feedback and restores a draft on mobile", async ({ page }) => {
  const id = "test-inline";
  const course = {id, title:"Workshop", lessonCount:1, buildState:"complete", completedLessonCount:0};
  const lesson = {id, courseId:id, title:"Search", question:"Search a list", objective:"Find the target", activities:[], questions:[],
    body:["## Search", "Look up a ticket.", "```task-python", "Count the comparisons.", "--- starter ---",
      "from collections import deque", "print(deque([2, 4]).pop())", "```", "", "```task-write", "Explain the result.", "```", "",
      "```task-code", "language: typescript", "Add a return type.", "--- starter ---", "const double = (n: number) => n * 2;", "```", "",
      "## Vocabulary", "| Word | Example |", "| --- | --- |", "| threshold | Choose a threshold. |"].join("\n")};
  const view = {course, build:null, lesson, lessons:[lesson], memory:{notes:[], evidence:[], stages:[]}};
  await page.route("**/api/bootstrap?*", route => route.fulfill({json:{courses:[course], view, voice:false}}));
  await page.route("**/api/course/test-inline*", route => route.fulfill({json:view}));
  await page.route("**/api/course/test-inline/saved", async route => {
    const entry = route.request().postDataJSON();
    expect(entry).toMatchObject({ excerpt: "threshold", category: "vocabulary", blockId: "part-vocabulary" });
    await route.fulfill({ json: { item: { id: "vocab-1", ...entry } } });
  });
  await page.route("**/api/lesson-question", async route => {
    const payload = route.request().postDataJSON();
    expect(payload.exercise.draft).toContain("The last ticket");
    expect(payload.exercise.prompt).toBe("Explain the result.");
    expect(payload.exercise.intent).toBe(payload.question === "Review my answer" ? "review" : "ask");
    await route.fulfill({json:{turn:{id:"q1",question:payload.question,answer:"Explain why the rightmost ticket is last."}}});
  });
  await page.setViewportSize({width:1500,height:950});
  await page.goto("/?course="+id);
  const lab=page.locator("[data-task-kind=python]");
  expect(await page.locator(".lesson-inner").evaluate(el=>el.getBoundingClientRect().width)).toBeGreaterThan(900);
  await lab.getByRole("button",{name:"Run code"}).click();
  await expect(lab.locator("pre").last()).toHaveText("4",{timeout:25000});
  const writing=page.locator("[data-task-kind=write]");
  await writing.getByLabel("Your answer").fill("The last ticket has ID 4.");
  await writing.getByRole("button",{name:"Review my answer"}).click();
  await expect(writing).toContainText("rightmost ticket");
  await writing.getByText("Ask the tutor",{exact:true}).click();
  await writing.getByLabel("Ask about this exercise or course").fill("What if I remove the first ticket?");
  await writing.getByRole("button",{name:"Send question"}).click();
  await expect(writing.locator(".task-turn")).toHaveCount(2);
  const tsEditor = page.locator("[data-task-kind=code] .cm-content");
  await expect(tsEditor).toContainText("const double");
  await expect(tsEditor.locator("span").first()).toBeVisible();
  await tsEditor.fill("const double = (n: number): number => n * 2;");
  await page.setViewportSize({width:390,height:844});
  await page.reload();
  await expect(writing.getByLabel("Your answer")).toHaveValue("The last ticket has ID 4.");
  await expect(tsEditor).toContainText("): number =>");
  await page.getByRole("button", { name: "Save threshold" }).click();
  await expect(page.getByRole("button", { name: "Saved threshold" })).toBeVisible();
  expect(await writing.evaluate(el=>el.getBoundingClientRect().right)).toBeLessThanOrEqual(391);
});
