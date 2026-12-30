import { expect, test } from "vitest";
import { courseSubjects } from "../shared/contracts/course.ts";
import { inferCourseSubject } from "../shared/practice/courseSubject.ts";
import { lessonTaskParts } from "../shared/practice/lessonTasks.ts";
import { compileSceneRecipe } from "../server/modules/practice/recipe.mjs";
import { pedagogy } from "../server/modules/generation/subjectPedagogy.mjs";
import { earlierDecisions, latestPractice } from "../server/modules/generation/learningPath.mjs";
import { compactStudyContext } from "../server/modules/generation/context.mjs";
import { buildCoursePlanPrompt, buildCourseSectionPrompt, readCourseLessonBlocks } from "../server/modules/generation/prompts.mjs";
import { authorEnglishChapter, languagePageIssue } from "../server/modules/subjects/english/chapterAuthoring.mjs";
import { englishAssessmentEvidence } from "../server/modules/subjects/english/evidence.mjs";
import { recallFeedback } from "../server/modules/practice/interactions/language/recallFeedback.mjs";
import { englishSubject } from "../server/modules/subjects/english.mjs";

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

test("prioritizes earlier misses for spaced retrieval and distinguishes repeats from fresh answers", () => {
  const lessons = Array.from({ length: 8 }, (_, i) => ({ title: "Unit " + i, objective: "Method " + i }));
  const attempts = [
    { skill: "Method 6", question: "Fresh input", correct: true, help: "none" },
    { skill: "Method-5", question: "Same input", correct: true, help: "none" },
    { skill: "method 5", question: "Same input", correct: false },
    { skill: "Method 4", question: "Another input", correct: false },
    { skill: "Method 6", question: "Earlier input", correct: false },
  ];
  expect(latestPractice(attempts)).toEqual([
    { skill: "Method 6", result: "correct" },
    { skill: "Method-5", result: "correct on a repeat" },
    { skill: "Method 4", result: "miss" },
  ]);
  expect(earlierDecisions(lessons, 8, attempts)).toEqual([
    { number: 5, skill: "Method 4", result: "miss" },
    { number: 3, skill: "Method 2" },
  ]);
  expect(earlierDecisions(lessons, 8)[0]).toEqual({ number: 7, skill: "Method 6" });
  expect(earlierDecisions(lessons, 8, [{ skill: "Different widget title", lessonTitle: "Unit 3", correct: false }])[0])
    .toEqual({ number: 4, skill: "Method 3", result: "miss" });
  expect(earlierDecisions(lessons, 1, attempts)).toEqual([]);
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

test("distinguishes a phrase to teach from giving away a complete language response", () => {
  const recipe = { kind: "language-lab", turns: [{ sample: "I'd like a return ticket, please." }] };
  expect(languagePageIssue({ body: "Ask for **a return ticket** if you plan to come back.", recipe })).toBeUndefined();
  expect(languagePageIssue({ body: "You could say “I’d like a **return ticket**, please.”", recipe })).toContain("visible");
  expect(languagePageIssue({ body: "You could say “I’d like a ==mint|return ticket==, please.”", recipe })).toContain("visible");
  const page = { body: "In a casual message, ask if the person wants a return ticket for the evening.", recipe };
  expect(languagePageIssue(page, page)).toContain("duplicates");
  expect(languagePageIssue({ body: "Here is another example.", recipe }, page)).toContain("duplicates");
  expect(languagePageIssue({ ...page, recipe: { kind: "reading-evidence" } }, page)).toBeUndefined();
});

test("repairs only duplicated language pages, keeping a usable draft if an editorial retry fails", async () => {
  const first = "Tell someone about a change of plan. Mention when the new meeting will start.";
  const replacement = "Now request a late checkout in a formal email.";
  const block = (n, text) => `:::lesson ${n}\n${text}\n:::end`;
  for (const fail of [false, true]) {
    const requests = [];
    const registry = { generate: async (_, __, prompt) => {
      requests.push(prompt);
      if (requests.length === 1) return [block(1, first), block(2, first)].join("\n");
      if (fail) throw new Error("Provider unavailable");
      return block(2, replacement);
    } };
    const draft = await authorEnglishChapter({ job:{ id:"demo" }, owner:"test", outline:{ lessons:[{}, {}] },
      chapter:{ start:0, end:2 }, ready:0, directions:[], selection:{ provider:"stub" }, signal:new AbortController().signal,
      store:{ englishStudy:{ draft:() => "", saveChapterDraft:() => true }, builds:{ progress() {} } },
      registry, buildPrompt:(a,b) => `write ${a}–${b}`, readBlocks:readCourseLessonBlocks });
    expect(requests).toHaveLength(2);
    expect(requests[1]).toContain("write 2–2");
    expect(requests[1]).toContain("duplicates");
    expect(draft.blocks.get(1).body).toBe(first);
    expect(draft.blocks.get(2).body).toBe(fail ? first : replacement);
  }
});

test("gives bounded multilingual clues without prescribing a single form for open responses", () => {
  expect(recallFeedback("fruh", ["früh"], "en")).toContain("marks");
  expect(recallFeedback("maison la", ["la maison"], "en")).toContain("order");
  expect(recallFeedback("a round trip", ["a round-trip"], "en")).toContain("hyphens");
  expect(recallFeedback("a", ["a ticket"], "en")).toContain("Finish");
  expect(recallFeedback("un billet", ["une place"], "en")).toBe("");
  const guidance = englishSubject.guidance("write", { id: "english", targetLanguage:"fr", track:"general" });
  expect(guidance).toContain("selected teaching language");
  expect(guidance).not.toContain("Task 1");
  expect(guidance).not.toContain("The total for both branches");
});

test("uses the latest attempt per cue and verifies only predicted forms in a grammar chain", () => {
  const profile = { id: "english", track: "general" };
  expect(englishSubject.toolKinds(profile, "Verb agreement")).toContain("cascade-lab");
  expect(englishSubject.toolKinds(profile, "Order coffee")).not.toContain("cascade-lab");
  const recipe = { v: 1, kind: "cascade-lab", lang: "en", title: "Choose a verb", input: "Subject",
    prompt: "Which form of be fits?", values: ["Ana", "The twins", "I"], steps: [
      { label: "Pronoun", op: "map", pairs: [["Ana", "she"], ["The twins", "they"], ["I", "I"]] },
      { label: "Verb", op: "map", pairs: [["she", "is"], ["they", "are"], ["I", "am"]] },
    ], why: "Use the form that agrees with the subject." };
  const activity = { ...compileSceneRecipe(recipe), id: "grammar", validation: { state: "verified" } };
  const lesson = { activities: [activity], scenePlan: { recipe } };
  const attempt = (subject, answer) => englishAssessmentEvidence(lesson, activity, {
    question: recipe.prompt + " · Subject = " + subject, answer, help: "none",
  });
  expect(attempt("Ana", "is")).toBeUndefined();
  expect(attempt("The twins", "are").outcome).toBe("correct");
  const memory = () => [attempt("The twins", "are"), attempt("The twins", "is"), attempt("I", "are")];
  const { practice } = englishSubject.learnerContext({ englishStudy: { memory } }, "Verb choice", true, profile);
  expect(practice).toHaveLength(2);
  expect(practice[0].outcome).toBe("incorrect");
  expect(practice[1].outcome).toBe("correct");
});
