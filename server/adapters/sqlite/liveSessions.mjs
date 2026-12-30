import { existsSync, renameSync } from "node:fs";
import { randomUUID } from "node:crypto";

// VACUUM reads committed WAL pages too. A copied .sqlite alone may omit them.
export function backupForLive(db, path) {
  if (!path || typeof path !== "string" || path === ":memory:" || !db.prepare(
    "SELECT 1 FROM sqlite_master WHERE type='table' AND name='courses'").get() ||
    db.prepare("SELECT 1 FROM sqlite_master WHERE name='live_sessions'").get()) return;
  const target = path + ".pre-0.9";
  if (existsSync(target)) return;
  const staging = target + "." + randomUUID();
  db.prepare("VACUUM INTO ?").run(staging);
  renameSync(staging, target);
}

export function createLiveRepository(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS live_sessions (
      id TEXT PRIMARY KEY, course_id TEXT REFERENCES courses(id) ON DELETE CASCADE,
      lesson_id TEXT, goal TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0,
      updated INTEGER NOT NULL, state TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS live_resume ON live_sessions(course_id,lesson_id,updated);
    CREATE TABLE IF NOT EXISTS live_turns (
      session TEXT NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
      id TEXT NOT NULL, created INTEGER NOT NULL, payload TEXT NOT NULL,
      PRIMARY KEY(session,id)
    );
    CREATE TABLE IF NOT EXISTS live_evidence (
      session TEXT NOT NULL, id TEXT NOT NULL, skill TEXT NOT NULL, created INTEGER NOT NULL, stage TEXT NOT NULL,
      FOREIGN KEY(session,id) REFERENCES live_turns(session,id) ON DELETE CASCADE,
      PRIMARY KEY(session,id)
    );
    CREATE INDEX IF NOT EXISTS live_skill ON live_evidence(skill,created);
    CREATE TABLE IF NOT EXISTS live_preference (id INTEGER PRIMARY KEY CHECK(id=1), note TEXT NOT NULL);
  `);
  const row = db.prepare("SELECT id,course_id AS courseId,lesson_id AS lessonId,goal,revision,updated,state FROM live_sessions WHERE id=?");
  const preference = () => db.prepare("SELECT note FROM live_preference WHERE id=1").get()?.note ?? "";
  const recent = db.prepare("SELECT payload FROM live_turns WHERE session=? ORDER BY rowid DESC LIMIT 16");
  const write = db.prepare("UPDATE live_sessions SET revision=revision+1,state=?,updated=?,course_id=? WHERE id=? AND revision=?");
  const insert = db.prepare("INSERT INTO live_turns VALUES(?,?,?,?)");
  const evidence = db.prepare("INSERT INTO live_evidence VALUES(?,?,?,?,?)");
  function read(id) {
    const raw = row.get(id);
    if (!raw) return;
    const { state, ...meta } = raw;
    return { ...meta, state: JSON.parse(state) };
  }
  function view(entry) {
    const { state, ...info } = entry;
    const { stack, assisted, ...work } = state;
    const skills = db.prepare(`SELECT payload FROM live_turns WHERE session=? AND id IN
      (SELECT id FROM live_evidence WHERE session=? AND rowid IN
       (SELECT max(rowid) FROM live_evidence WHERE session=? GROUP BY skill)) ORDER BY rowid DESC LIMIT 60`)
      .all(info.id,info.id,info.id).map(r => JSON.parse(r.payload));
    return { ...info, ...work, preference: preference(), depth: stack.length, previous: stack.at(-1)?.board?.title || stack.at(-1)?.next,
      turns: recent.all(entry.id).reverse().map(r => JSON.parse(r.payload)), skills };
  }
  function save(entry, state, turn, pref) {
    db.exec("BEGIN IMMEDIATE");
    try {
      if (!write.run(JSON.stringify(state),Date.now(),entry.courseId ?? null,entry.id,entry.revision).changes) {
        db.exec("ROLLBACK"); return;
      }
      if (turn) {
        insert.run(entry.id,turn.id,turn.created,JSON.stringify(turn));
        if (turn.stage) evidence.run(entry.id,turn.id,turn.skill.toLowerCase(),turn.created,turn.stage);
      }
      if (pref !== undefined) db.prepare("INSERT OR REPLACE INTO live_preference VALUES(1,?)").run(pref);
      db.exec("COMMIT");
      return read(entry.id);
    } catch (error) { db.exec("ROLLBACK"); throw error; }
  }
  return {
    read, view, save,
    start({ id, goal, courseId, lessonId, board }) {
      const existing = read(id) ?? (lessonId && read(db.prepare(
        "SELECT id FROM live_sessions WHERE course_id=? AND lesson_id=? ORDER BY updated DESC LIMIT 1"
      ).get(courseId,lessonId)?.id ?? ""));
      if (existing) return existing;
      const state = { board: board ?? null, draft: "", scroll: 0, notes: [], stack: [], next: "", prompt: "", points: [], assisted: false };
      db.prepare("INSERT INTO live_sessions(id,course_id,lesson_id,goal,updated,state) VALUES(?,?,?,?,?,?)")
        .run(id,courseId ?? null,lessonId ?? null,goal,Date.now(),JSON.stringify(state));
      return read(id);
    },
    list: () => db.prepare(`SELECT id,course_id AS courseId,lesson_id AS lessonId,goal,updated,
      json_extract(state,'$.next') AS next,json_extract(state,'$.board.title') AS title
      FROM live_sessions ORDER BY updated DESC`).all(),
    has: (id,turnId) => Boolean(db.prepare("SELECT 1 FROM live_turns WHERE session=? AND id=?").get(id,turnId)),
    forget: (id,revision) => db.prepare("DELETE FROM live_sessions WHERE id=? AND revision=?").run(id,revision).changes,
    // Transfer only aggregate signals for an exact matching skill. Never transfer submissions.
    history: skill => db.prepare(`SELECT e.stage,e.created,json_extract(t.payload,'$.boardId') AS boardId
      FROM live_evidence e JOIN live_turns t ON t.session=e.session AND t.id=e.id
      WHERE e.skill=? ORDER BY e.created DESC LIMIT 4`).all(skill.toLowerCase()),
    context: courseId => db.prepare(`SELECT json_extract(t.payload,'$.skill') AS skill,e.stage,
      json_extract(t.payload,'$.mistake') AS mistake FROM live_sessions s JOIN live_evidence e ON e.session=s.id
      JOIN live_turns t ON t.session=s.id AND t.id=e.id WHERE s.course_id=? ORDER BY e.created DESC LIMIT 4`).all(courseId),
  };
}
