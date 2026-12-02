import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { courseOptionsSchema } from "../shared/contracts/course.ts";
import { sceneRecipeSchema } from "../shared/contracts/scene.ts";
import { createApi } from "../server/api.mjs";
import { readCourseLessonBlocks, readCourseOutline } from "../server/modules/generation/prompts.mjs";

it("ignores old private review metadata while reading a lesson", () => {
  const source = ':::lesson 1\nA complete explanation of current.\n:::review {"private":true}\n:::end';
  expect(readCourseLessonBlocks(source).get(1)).toEqual({ body: "A complete explanation of current.", recipe: undefined });
});

const initial = {
  title: "Connected circuits", goal: "Explain what affects current",
  lessons: ["Read a circuit", "Predict a change", "Explain the result"].map((title) => ({
    title, objective: "Explain current in a simple circuit", practiceBrief: "", nextStep: "Compare another circuit",
  })),
};

it("accepts English course settings and keeps language practice in English", () => {
  expect(courseOptionsSchema.safeParse({}).success).toBe(true);
  expect(courseOptionsSchema.safeParse({ language: "en" }).success).toBe(true);
  expect(courseOptionsSchema.safeParse({ language: "fr" }).success).toBe(false);
  const scene = { v: 1, lang: "en", kind: "word", title: "Platform", exampleLang: "en", term: "platform",
    examples: [{ cue: "Departing", line: "Which platform is it?", gloss: "the area beside the track", icon: "train" },
      { cue: "Waiting", line: "Meet me on the platform.", gloss: "the area beside the track", icon: "person" }] };
  expect(sceneRecipeSchema.safeParse(scene).success).toBe(true);
  expect(sceneRecipeSchema.safeParse({ ...scene, lang: "fr" }).success).toBe(false);
  expect(sceneRecipeSchema.safeParse({ ...scene, exampleLang: "fr" }).success).toBe(false);
});

it("rejects malformed numeric fields in a plan", () => {
  expect(readCourseOutline(':::plan {"lessons":[{"minutes":nine}]}')).toBeNull();
});

it("keeps turn labels flexible for one workshop and preserves multiple approved groups", () => {
  const scenePlan = { kind: "language-lab", form: "run", action: "Speak, write and rewrite the report.", observation: "Compare the two tenses." };
  const groups = [["Present Perfect"], ["Past Simple"]];
  const outline = { ...initial, lessons: [
    { ...initial.lessons[0], scenePlan: { ...scenePlan, groups: [["One grammar concept can be practiced across several speaking and writing turns."]] } },
    { ...initial.lessons[1], scenePlan: { ...scenePlan, count: 2, groups } },
  ] };
  const parsed = readCourseOutline(":::plan " + JSON.stringify(outline));
  expect(parsed.lessons[0].scenePlan).toEqual(scenePlan);
  expect(parsed.lessons[1].scenePlan.groups).toEqual(groups);
});

it("previews and revises without generating lessons, then persists the approved path and progress", async () => {
  const stateDir = await mkdtemp(join(tmpdir(), "any-approval-"));
  const generated = [];
  const api = createApi({ directory: process.cwd(), stateDir, providerAdapters: [{
    id: "fixture", name: "Fixture", available: true, defaultModel: "fixture", local: false,
    models: [{ id: "fixture", name: "Fixture", efforts: [], speeds: [] }],
    async run(prompt, update) {
      generated.push(prompt);
      const draft = generated.length === 1 ? initial : { ...initial, title: "Unexpected new title",
        lessons: initial.lessons.map((lesson) => ({ ...lesson, title: `Revised ${lesson.title}` })) };
      const lesson = prompt.match(/Write only lessons (\d+) through/);
      const result = lesson ? `:::lesson ${lesson[1]}\nIncrease resistance and explain why current decreases at fixed voltage.\n:::end\n` :
        `:::plan ${JSON.stringify(draft)}\n`;
      update(result);
      return result;
    },
  }] });
  const server = createServer((request, response) => api(request, response, () => response.end()));
  try {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const post = (path, data) => fetch(origin + path, { method: "POST", body: JSON.stringify(data),
      headers: { origin, "Content-Type": "application/json" } });
    const get = async (path) => (await fetch(origin + path)).json();
    const question = "Teach me simple circuits";
    const options = { provider: "fixture", model: "fixture", research: false };
    const draft = await post("/api/course-plans", { question, options });
    expect(draft.status).toBe(200);
    const { outline } = await draft.json();
    expect(outline.lessons).toHaveLength(3);
    const revised = await post("/api/course-plans", { question, options, outline,
      refinement: { lessonIndex: 1, instruction: "Revise only the second lesson" } });
    expect(revised.status).toBe(200);
    const { outline: approved } = await revised.json();
    expect(approved.title).toBe(outline.title);
    expect(approved.lessons.map(({ title }) => title)).toEqual(["Read a circuit", "Revised Predict a change", "Explain the result"]);
    const subset = await post("/api/course-plans", { question, options, outline,
      refinement: { lessonIndices: [2, 0], instruction: "Revise the outside lessons" } });
    expect(subset.status).toBe(200);
    expect((await subset.json()).outline.lessons.map(({ title }) => title))
      .toEqual(["Revised Read a circuit", "Predict a change", "Revised Explain the result"]);
    expect((await get("/api/bootstrap")).courses).toEqual([]);
    expect(generated).toHaveLength(3);

    const courseId = randomUUID();
    expect((await post("/api/learn", { requestId: courseId, question, options, outline: approved })).status).toBe(202);
    const coursePath = "/api/course/" + courseId;
    await vi.waitFor(async () => expect((await get(coursePath)).build).toMatchObject({ ready: 1, state: "waiting" }));
    const firstView = await get(coursePath);
    expect(firstView.lesson).toMatchObject({ completed: false, activities: [] });
    expect((await post(`/api/lesson/${firstView.lesson.id}/completion`, { completed: true })).status).toBe(200);
    expect((await get(coursePath)).course.completedLessonCount).toBe(1);

    expect((await post(`/api/course-builds/${courseId}/activity`, { lessonId: firstView.lesson.id })).status).toBe(204);
    await vi.waitFor(async () => expect((await get(coursePath)).build).toMatchObject({ ready: 2, state: "waiting" }));
    const secondView = await get(coursePath);
    expect(secondView.lessons.map(({ title }) => title)).toEqual(["Revised Predict a change", "Read a circuit"]);
    expect(secondView.lessons[1].completed).toBe(true);
    expect(generated).toHaveLength(5);
  } finally {
    server.close();
    server.closeAllConnections();
    await api.close();
    await rm(stateDir, { recursive: true, force: true });
  }
});
