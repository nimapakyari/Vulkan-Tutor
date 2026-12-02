import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createStore } from "../server/adapters/sqlite/store.mjs";
import { resolveStateDirectory } from "../server/api.mjs";
import { readLessonAnswer } from "../server/modules/generation/prompts.mjs";
import { savedFieldsSchema } from "../shared/contracts/study.ts";
import { createScheduler } from "../server/modules/generation/scheduler.mjs";

const lesson = { id: "lesson", courseId: "rust", question: "Teach Rust borrowing", title: "Borrowing",
  body: "A borrowed value remains with its owner.", objective: "Trace references", activities: [] };
const activity = { id: "original", title: "Borrowing exercise", skill: "borrowing", html: "<p>Fixture practice</p>" };

describe("durable learning data", () => {
  it("rejects state directories under public build roots before initializing SQLite", () => {
    const workspace = mkdtempSync(join(tmpdir(), "vulkan-state-check-"));
    try {
      for (const folder of ["public", "dist", "storybook-static"]) {
        const target = join(workspace, folder, "study-data");
        expect(() => resolveStateDirectory(workspace, target)).toThrow("outside the app’s static directories");
        expect(existsSync(join(target, "any.sqlite"))).toBe(false);
      }
      const local = join(workspace, ".local-study");
      expect(resolveStateDirectory(workspace, local)).toBe(realpathSync(local));
    } finally {
      rmSync(workspace, { recursive: true, force: true });
    }
  });
  it("upgrades tables from the baseline and recovers the same lesson, notes, attempt and checkpoint", () => {
    const temp = mkdtempSync(join(tmpdir(), "any-migrate-"));
    const file = join(temp, "legacy.sqlite");
    let db;
    let store;
    try {
      db = new DatabaseSync(file);
      db.exec(`
        CREATE TABLE lessons(id TEXT PRIMARY KEY,question TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,activities TEXT NOT NULL,created TEXT NOT NULL DEFAULT (datetime('now')));
        CREATE TABLE notes(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,note TEXT NOT NULL,evidence TEXT NOT NULL,updated TEXT NOT NULL,UNIQUE(kind,note));
        CREATE TABLE attempts(id INTEGER PRIMARY KEY,lesson TEXT NOT NULL,skill TEXT NOT NULL,question TEXT NOT NULL,answer TEXT NOT NULL,expected TEXT NOT NULL,correct INTEGER NOT NULL,created TEXT NOT NULL DEFAULT (datetime('now')));
        INSERT INTO lessons VALUES('lesson','Teach Rust','Borrowing','A borrowed reference','[]','2020-01-01');
        INSERT INTO notes VALUES(17,'difficulty','Mutable references','Teach Rust','2020-01-01');
        INSERT INTO attempts VALUES(19,'lesson','borrowing','Which valid?','B','A',0,'2020-01-01');
      `);
      db.close();
      db = undefined;
      store = createStore(file);
      const first = store.courses()[0];
      expect(store.read("lesson").id).toBe("lesson");
      expect(store.memory(first.id).notes[0].note).toBe("Mutable references");
      expect(store.memory(first.id).evidence[0]).toMatchObject({ id: 19, correct: false, help: "unknown" });
      const id = "next-job";
      store.builds.enqueue({ id, courseId: first.id, question: "Continue", provider: "codex", previousId: "lesson", previousActivity: null,
        options: { size: "short", provider: "codex", model: "gpt-6.2-sol", speed: "fast", effort: "medium" } }, first);
      const job = store.builds.take("before", 500, 501);
      store.builds.plan(job, "before", { title: "Rust", goal: "Borrow values", lessons: [{ title: "Reborrow" }, { title: "Lifetimes" }] });
      store.saveLesson({ ...lesson, id: "checkpoint", courseId: first.id },
        { build: { id, owner: "before", index: 0, finished: false } });
      store.close();
      store = createStore(file);
      expect(store.builds.take("after", 502, 1000)).toMatchObject({ id, ready: 1, resultId: "checkpoint",
        options: { size: "short", speed: "fast" } });
      expect(store.courseView(first.id, "lesson").lesson.id).toBe("lesson");
      expect(store.records.events.after(0).map((event) => event.kind)).toContain("lesson.ready");
    } finally {
      db?.close();
      store?.close();
      rmSync(temp, { force: true, recursive: true });
    }
  });

  it("keeps saved quotes and retired practice usable and isolates courses", () => {
    const store = createStore(":memory:");
    try {
      store.saveLesson(lesson);
      store.saveLesson({ ...lesson, id: "other-lesson", courseId: "other" });
      store.savePractice(lesson, [activity]);
      const fields = savedFieldsSchema.parse({ category: "vocabulary", note: "Revisit with a Vec" });
      const quote = store.saved.save(lesson, { ...fields, kind: "quote", excerpt: "borrowed value", blockId: "intro" });
      expect(store.saved.save(lesson, { ...fields, kind: "quote", excerpt: "borrowed value", blockId: "intro" }).id).toBe(quote.id);
      const target = { ...fields, kind: "quote", excerpt: "borrow", blockId: "activity-0" };
      const savedWord = store.saved.save(lesson, target);
      store.saved.edit("rust", savedWord.id, { note: "My example" });
      expect(store.saved.save(lesson, target)).toMatchObject({ id: savedWord.id, note: "My example" });
      const old = store.saved.save(lesson, { ...fields, kind: "practice" }, activity);
      expect(old.category).toBe("practice");
      store.savePractice(lesson, [{ ...activity, id: "new-version", html: "<p>New</p>" }]);
      expect(store.saved.activity(old).html).toBe(activity.html);
      expect(store.saved.edit("rust", quote.id, { note: "New note", category: "structure" })).toMatchObject({
        note: "New note", category: "structure", excerpt: "borrowed value", lessonVersion: quote.lessonVersion,
      });
      expect(store.saved.get("other", old.id)).toBeUndefined();
      store.attempt(lesson.id, "rust", "borrowing", { question: "Which?", answer: "B", expected: "A", correct: false, help: "hint" });
      expect(store.memory("other").evidence).toHaveLength(0);
      expect(store.memory("rust").evidence[0].help).toBe("hint");
      store.removeCourse("rust");
      expect(store.saved.list("rust")).toHaveLength(0);
      expect(store.saved.activity(old)).toBeNull();
    } finally { store.close(); }
  });

  it("keeps an upgraded course and its bookmarks when the new practice matches a legacy group", () => {
    const temp = mkdtempSync(join(tmpdir(), "any-course-"));
    const file = join(temp, "test.sqlite");
    let store = createStore(file);
    try {
      const upgraded = { ...lesson, courseId: "saved-old", activities: [] };
      store.saveLesson(upgraded);
      store.savePractice(upgraded, [{ ...activity, skill: "IELTS Task 1" }]);
      const item = store.saved.save(upgraded, { ...savedFieldsSchema.parse({}), kind: "quote", excerpt: "borrowed value", blockId: "intro" });
      store.close();
      store = undefined;
      store = createStore(file);
      expect(store.read(upgraded.id).courseId).toBe(upgraded.courseId);
      expect(store.saved.get(upgraded.courseId, item.id)).toMatchObject({ excerpt: "borrowed value" });
    } finally {
      store?.close();
      rmSync(temp, { force: true, recursive: true });
    }
  });

  it("learns quoted preferences from a lesson conversation and keeps metadata out of the response", () => {
    const store = createStore(":memory:");
    try {
      store.saveLesson(lesson);
      const asked = "I confuse the lifetime of the owner and the borrow.";
      const raw = 'Here is a fresh example.\n:::memory [{"kind":"difficulty","note":"Distinguishes owner from borrow","quote":"lifetime of the owner and the borrow"},{"kind":"goal","note":"Unrelated claim","quote":"Never appeared"}]';
      const result = readLessonAnswer(raw);
      expect(result.answer).toBe("Here is a fresh example.");
      store.saveQuestion("lesson", { id: randomUUID(), created: Date.now(), question: asked, answer: result.answer }, result.notes);
      expect(store.memory("rust").notes).toMatchObject([{ note: "Distinguishes owner from borrow" }]);
    } finally { store.close(); }
  });

  it("finds an indexed phrase in a previously stored source while reading its original text", () => {
    const store = createStore(":memory:");
    try {
      store.saveLesson(lesson);
      const source = store.sources.add(lesson.courseId, "Notes.md", "markdown", ["Overview for trees.", "Forest structure and trees."]);
      expect(store.sources.search(lesson.courseId, "forest")[0]).toMatchObject({ id: source.id, page: 2, part: 1 });
      expect(store.sources.get(lesson.courseId, source.id, 2, 1).body).toBe("Forest structure and trees.");
      store.sources.remove(lesson.courseId, source.id);
      expect(store.sources.search(lesson.courseId, "forest")).toHaveLength(0);
    } finally { store.close(); }
  });
});

describe("model work lanes", () => {
  const tick = () => new Promise(setImmediate);
  const barrier = () => {
    let release;
    const waiting = new Promise((resolve) => { release = resolve; });
    return { release, waiting };
  };
  it("lets a foreground question start while both independent hosted jobs are active", async () => {
    const schedule = createScheduler();
    const hosted = { id: "remote", local: false };
    const first = barrier();
    const second = barrier();
    const seen = [];
    const a = schedule(hosted, "course", null, () => { seen.push("A"); return first.waiting; });
    const b = schedule(hosted, "course", null, () => { seen.push("B"); return second.waiting; });
    await schedule(hosted, "question", null, () => seen.push("question"));
    expect(seen).toEqual(["A", "B", "question"]);
    first.release();
    second.release();
    await Promise.all([a, b]);
  });

  it("runs the queued question ahead of another local course and honours cancellation", async () => {
    const schedule = createScheduler();
    const local = { id: "local", local: true };
    const first = barrier();
    const abort = new AbortController();
    const seen = [];
    const a = schedule(local, "course", null, () => { seen.push("A"); return first.waiting; });
    const followup = schedule(local, "question-practice", null, () => seen.push("follow-up"));
    const b = schedule(local, "course", null, () => seen.push("B"));
    const question = schedule(local, "question", null, () => seen.push("question"));
    const discarded = schedule(local, "practice", abort.signal, () => seen.push("discarded"));
    abort.abort();
    await expect(discarded).rejects.toMatchObject({ name: "AbortError" });
    await tick();
    expect(seen).toEqual(["A"]);
    first.release();
    await Promise.all([a, b, question, followup]);
    expect(seen).toEqual(["A", "question", "B", "follow-up"]);
  });

  it("does not call the provider when cancellation arrives just before a task starts", async () => {
    const schedule = createScheduler();
    const abort = new AbortController();
    const called = [];
    const work = schedule({ id: "local", local: true }, "course", abort.signal, () => called.push("course"));
    abort.abort();
    await expect(work).rejects.toMatchObject({ name: "AbortError" });
    expect(called).toEqual([]);
  });
});
