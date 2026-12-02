import { expect, test } from "vitest";
import { courseSubjects } from "../shared/contracts/course.ts";
import { inferCourseSubject } from "../shared/practice/courseSubject.ts";
import { lessonTaskParts } from "../shared/practice/lessonTasks.ts";
import { compileSceneRecipe } from "../server/modules/practice/recipe.mjs";
import { pedagogy } from "../server/modules/generation/subjectPedagogy.mjs";
import { compactStudyContext } from "../server/modules/generation/context.mjs";
import { buildCoursePlanPrompt, buildCourseSectionPrompt } from "../server/modules/generation/prompts.mjs";

test("uses subject-specific planning, writing and review guidance with a general route outside the catalogue", () => {
  for (const stage of ["plan", "write", "review"]) {
    expect(new Set(courseSubjects.map((subject) => pedagogy(stage, "", "", subject))).size).toBe(10);
  }
  expect(inferCourseSubject("Constitutional history")).toBe("humanities");
  expect(inferCourseSubject("System design through a booking app")).toBe("computing");
  expect(inferCourseSubject("Plant anatomy and botany")).toBeUndefined();
  expect(buildCoursePlanPrompt("Plant anatomy and botany", null)).toContain("Choose the subject's own methods");
  expect(buildCoursePlanPrompt("IELTS English Writing Task 1", null)).toContain("Teach useful chunks in context");
});

test("keeps references to explicit prerequisites and uses the saved lesson id for late lessons", () => {
  const lessons = Array.from({ length: 40 }, (_, i) => ({ id: "l" + i, title: "Same title", objective: "Goal " + i,
    learning: i === 39 ? { prerequisites: [3], recallFrom: 6 } : undefined }));
  const out = { title: "Python", subject: "computing", goal: "Debug loops", lessons };
  const prompt = buildCourseSectionPrompt({ question: "Write a Python course" }, out, 40, 40, null);
  expect(prompt).toContain('Earlier skills to retrieve: [{"lesson":40,"number":3,"title":"Same title","skill":"Goal 2"},{"lesson":40,"number":6,"title":"Same title","skill":"Goal 5"}]');
  expect(prompt).toContain("--- cases ---");
  const study = compactStudyContext(null, { id: "l39", title: "Same title" }, out);
  expect(study.currentPosition).toBe(40);
  expect(study.outline.at(-1)).toMatchObject({ number: 40, objective: "Goal 39" });
  expect(study.outline).toHaveLength(12);
});

test("separates executable starter code from optional case metadata and leaves legacy fences usable", () => {
  const fence = String.fromCharCode(96).repeat(3);
  const head = [fence + "task-javascript", "Complete the function.", "--- starter ---", "const n = 2;"];
  const cases = [{ name: "first", check: "console.log(n)", expected: "2" }, { name: "second", check: "console.log(n + 1)", expected: "3" }];
  expect(lessonTaskParts([...head, "--- cases ---", JSON.stringify(cases), fence].join("\n"))[0]).toMatchObject({ starter: "const n = 2;", cases });
  expect(lessonTaskParts([...head, "--- cases ---", "invalid", fence].join("\n"))[0]).toEqual({
    kind: "javascript", prompt: "Complete the function.", starter: "const n = 2;",
  });
  expect(lessonTaskParts([...head, fence].join("\n"))[0]).not.toHaveProperty("cases");
});

test("limits deterministic language assessment to bounded recall turns", () => {
  const recipe = { v: 1, kind: "language-lab", lang: "en", exampleLang: "en", title: "At the ticket desk", situation: "You want help.",
    turns: [{ target: "a return ticket", mode: "retrieve", task: "Name a ticket in both directions.", accept: ["a return ticket", "a round-trip ticket"],
      sample: "I'd like a return ticket, please.", note: "Both forms ask for a trip there and back." }] };
  expect(compileSceneRecipe(recipe).interaction.steps[1]).toMatchObject({ control: "lab-check" });
  expect(() => compileSceneRecipe({ ...recipe, turns: [{ ...recipe.turns[0], mode: "write" }] })).toThrow();
});
