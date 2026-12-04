import { randomUUID } from "node:crypto";
import { englishNotebookTextPresent, inferEnglishNotebookKind, normalizeEnglishNotebookText,
  studyLanguageForCourse } from "../../../shared/contracts/englishNotebook.ts";

export function createEnglishNotebook(db) {
  const search = db.prepare("SELECT id,text,kind FROM english_notebook WHERE language=? AND normalized=?");
  const insert = db.prepare(`INSERT INTO english_notebook(id,language,normalized,text,kind,saved_at,updated) VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(language,normalized) DO NOTHING`);
  const update = db.prepare("UPDATE english_notebook SET saved_at=coalesce(saved_at,?), updated=? WHERE id=?");
  const save = db.prepare("UPDATE english_notebook SET text=?,kind=?,saved_at=coalesce(saved_at,?),updated=? WHERE id=?");
  const source = db.prepare(`INSERT OR IGNORE INTO english_notebook_sources
    (item_id,evidence,source_key,course_id,lesson_id,course_title,lesson_title,block_id,note,observed_at) VALUES(?,?,?,?,?,?,?,?,?,?)`);
  const activity = db.prepare("SELECT DISTINCT evidence FROM english_notebook_sources WHERE item_id=? ORDER BY evidence");
  const sources = db.prepare(`SELECT evidence,course_id AS courseId,lesson_id AS lessonId,course_title AS courseTitle,
    lesson_title AS lessonTitle,block_id AS blockId,note,observed_at AS observedAt FROM english_notebook_sources
    WHERE item_id=? ORDER BY evidence='saved' DESC,observed_at DESC LIMIT 8`);
  const selected = db.prepare("SELECT id,text,kind,saved_at AS savedAt FROM english_notebook WHERE id=? AND saved_at IS NOT NULL");
  const list = db.prepare("SELECT id,text,kind,saved_at AS savedAt FROM english_notebook WHERE language=? AND saved_at IS NOT NULL ORDER BY saved_at DESC,id");
  const remove = db.prepare("UPDATE english_notebook SET saved_at=NULL WHERE id=? AND language=? AND saved_at IS NOT NULL");
  const clearSavedSources = db.prepare("DELETE FROM english_notebook_sources WHERE item_id=? AND evidence='saved'");
  const contextRows = db.prepare("SELECT id,text,kind FROM english_notebook WHERE language=? ORDER BY updated DESC LIMIT 160");
  const candidates = db.prepare(`SELECT id,text,kind FROM english_notebook
    WHERE language=? AND kind IN ('word','phrase') AND instr(?,normalized)>0
    AND EXISTS (SELECT 1 FROM english_notebook_sources WHERE item_id=english_notebook.id
      AND evidence IN ('saved','encountered') AND lesson_id IS NOT ?) ORDER BY updated DESC LIMIT 32`);

  function transaction(work) {
    db.exec("BEGIN IMMEDIATE");
    try { const result = work(); db.exec("COMMIT"); return result; }
    catch (error) { db.exec("ROLLBACK"); throw error; }
  }

  function observe(item, course, lesson, evidence, blockId, observationId = blockId ?? "", now = Date.now(), note = null) {
    const key = JSON.stringify([lesson.id, observationId]);
    return source.run(item.id, evidence, key, course.id, lesson.id, course.title, lesson.title, blockId ?? null, note, now).changes > 0;
  }

  function add(input, course, lesson, evidence, language) {
    const normalized = normalizeEnglishNotebookText(input.text, language);
    const text = input.text.normalize("NFKC").replace(/\s+/gu, " ").trim();
    const kind = input.kind ?? inferEnglishNotebookKind(input.text);
    const now = Date.now();
    insert.run(randomUUID(), language, normalized, text, kind, evidence === "saved" ? now : null, now);
    const item = search.get(language, normalized);
    if (observe(item, course, lesson, evidence, input.blockId, undefined, now, input.note)) {
      if (evidence === "saved") save.run(text, kind, now, now, item.id);
      else update.run(null, now, item.id);
    }
    return item.id;
  }

  const evidenceFor = id => activity.all(id).map(row => row.evidence);
  const detail = row => ({ ...row, evidence: evidenceFor(row.id), sources: sources.all(row.id) });

  return {
    list: (language = "en") => list.all(language).map(detail),
    save: (course, lesson, input) => transaction(() =>
      detail(selected.get(add(input, course, lesson, "saved", studyLanguageForCourse(course) ?? "en")))),
    encounter: (course, lesson, entries) => transaction(() => {
      const language = studyLanguageForCourse(course) ?? "en";
      entries.forEach(entry => add(entry, course, lesson, "encountered", language));
    }),
    remove: (id, language = "en") => transaction(() => {
      if (!remove.run(id, language).changes) return false;
      clearSavedSources.run(id);
      return true;
    }),
    recordWriting(course, lesson, turnId, draft, excluded) {
      const language = studyLanguageForCourse(course) ?? "en";
      const matched = candidates.all(language, normalizeEnglishNotebookText(draft, language), lesson.id).filter(item =>
        englishNotebookTextPresent(draft, item.text, language) && !englishNotebookTextPresent(excluded, item.text, language)).slice(0, 8);
      if (matched.length) transaction(() => matched.forEach(item => {
        const now = Date.now();
        if (observe(item, course, lesson, "independent-writing", null, turnId, now)) update.run(null, now, item.id);
      }));
    },
    context(query = "", language = "en") {
      const list = contextRows.all(language).map(item => ({ text: item.text, kind: item.kind, evidence: evidenceFor(item.id) }));
      const score = item => (englishNotebookTextPresent(query, item.text, language) ? 4 : 0) + (item.evidence.includes("saved") ? 2 : 0);
      return list.filter(item => item.evidence.length).sort((a, b) => score(b) - score(a)).slice(0, 12);
    },
  };
}
