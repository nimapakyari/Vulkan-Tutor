import { createHash, randomUUID } from "node:crypto";
import { createEnglishNotebook } from "./englishNotebook.mjs";

export function lessonVersion(lesson) {
  return createHash("sha256").update(lesson.body).digest("hex").slice(0, 20);
}

export function createSavedRepository(db) {
  const fields = `s.id,s.course_id AS courseId,s.lesson_id AS lessonId,l.title AS lessonTitle,s.kind,
    s.block_id AS blockId,s.heading,s.excerpt,s.lesson_version AS lessonVersion,s.activity_id AS activityId,
    s.note,s.category,s.created,s.updated`;
  const all = db.prepare(`SELECT ${fields} FROM saved_items s JOIN lessons l ON l.id=s.lesson_id
    WHERE s.course_id=? ORDER BY s.created DESC,s.rowid DESC`);
  const one = db.prepare(`SELECT ${fields} FROM saved_items s JOIN lessons l ON l.id=s.lesson_id WHERE s.course_id=? AND s.id=?`);
  const insert = db.prepare(`INSERT INTO saved_items(id,course_id,lesson_id,kind,block_id,heading,excerpt,lesson_version,activity_id,note,category,created,updated)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const update = db.prepare("UPDATE saved_items SET note=?,category=?,updated=? WHERE course_id=? AND id=?");
  const existingExcerpt = db.prepare(`SELECT id FROM saved_items WHERE course_id=? AND lesson_id=? AND kind=?
    AND block_id IS ? AND excerpt=? AND activity_id IS ? AND category=? AND note=? LIMIT 1`);
  const existingTarget = db.prepare(`SELECT id FROM saved_items WHERE course_id=? AND lesson_id=? AND kind='quote'
    AND block_id=? AND excerpt=? AND category IN ('vocabulary','structure') ORDER BY updated DESC LIMIT 1`);
  const remove = db.prepare("DELETE FROM saved_items WHERE course_id=? AND id=?");
  const record = db.prepare("INSERT OR IGNORE INTO practice_versions(id,lesson_id,artifact,created) VALUES (?,?,?,?)");
  const version = db.prepare("SELECT artifact FROM practice_versions WHERE id=? AND lesson_id=?");
  function rememberActivity(lesson, activity) {
    const id = activity.id ?? randomUUID();
    const snapshot = { ...activity, id };
    record.run(id, lesson.id, JSON.stringify(snapshot), Date.now());
    return id;
  }
  return {
    english: createEnglishNotebook(db),
    list: (courseId) => all.all(courseId),
    get: (courseId, id) => one.get(courseId, id),
    rememberActivity,
    save(lesson, item, activity) {
      const id = randomUUID();
      const now = Date.now();
      const activityId = activity ? rememberActivity(lesson, activity) : null;
      const blockId = item.blockId ?? null;
      const category = item.kind === "practice" ? "practice" : item.category === "practice" ? "note" : item.category ?? "note";
      const duplicate = item.kind === "quote" && /^activity-\d+$/.test(blockId ?? "") && ["vocabulary", "structure"].includes(category)
        ? existingTarget.get(lesson.courseId, lesson.id, blockId, item.excerpt)
        : existingExcerpt.get(lesson.courseId, lesson.id, item.kind, blockId, item.excerpt || "", activityId, category, item.note);
      if (duplicate) return one.get(lesson.courseId, duplicate.id);
      insert.run(id, lesson.courseId, lesson.id, item.kind, blockId,
        item.heading || activity?.title || lesson.title, item.excerpt || "", lessonVersion(lesson), activityId,
        item.note, category, now, now);
      return one.get(lesson.courseId, id);
    },
    edit(courseId, id, patch) {
      const saved = one.get(courseId, id);
      if (!saved) return undefined;
      const category = saved.kind === "practice" || patch.category === "practice" ? saved.category : patch.category ?? saved.category;
      update.run(patch.note ?? saved.note, category, Date.now(), courseId, id);
      return one.get(courseId, id);
    },
    remove: (courseId, id) => remove.run(courseId, id).changes > 0,
    activity(item) {
      const row = item.activityId ? version.get(item.activityId, item.lessonId) : null;
      return row ? JSON.parse(row.artifact) : null;
    },
  };
}
