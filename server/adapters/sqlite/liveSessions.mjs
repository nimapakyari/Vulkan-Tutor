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
    CREATE TABLE IF NOT EXISTS live_parked_boards (
      session TEXT NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
      id TEXT NOT NULL, frame TEXT NOT NULL, PRIMARY KEY(session,id)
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
  const exact = db.prepare(`SELECT id FROM live_sessions WHERE course_id=? AND lesson_id=?
    ORDER BY updated DESC,rowid DESC LIMIT 1`);
  // Prefer a converted /course conversation (same ID), otherwise accept
  // only an unambiguous course-level conversation. Keep revision and recency.
  const bindFirst = db.prepare(`UPDATE live_sessions SET lesson_id=?
    WHERE course_id=? AND lesson_id IS NULL AND (id=course_id OR
      (SELECT count(*) FROM live_sessions WHERE course_id=? AND lesson_id IS NULL)=1)
    AND ?=(SELECT id FROM lessons WHERE course_id=? ORDER BY coalesce(sort_position,rowid) LIMIT 1)
    RETURNING id`);
  const preference = () => db.prepare("SELECT note FROM live_preference WHERE id=1").get()?.note ?? "";
  const recent = db.prepare("SELECT payload FROM live_turns WHERE session=? ORDER BY rowid DESC LIMIT 16");
  const write = db.prepare("UPDATE live_sessions SET revision=revision+1,state=?,updated=?,course_id=? WHERE id=? AND revision=?");
  const insert = db.prepare("INSERT INTO live_turns VALUES(?,?,?,?)");
  const evidence = db.prepare("INSERT INTO live_evidence VALUES(?,?,?,?,?)");
  const park = db.prepare("INSERT OR REPLACE INTO live_parked_boards(session,id,frame) VALUES(?,?,?)");
  const unpark = db.prepare("DELETE FROM live_parked_boards WHERE session=? AND id=?");
  const prune = db.prepare(`DELETE FROM live_parked_boards WHERE rowid IN
    (SELECT rowid FROM live_parked_boards WHERE session=? ORDER BY rowid DESC LIMIT -1 OFFSET 32)`);
  // Keep the active stack small. Popped work stays available without being
  // copied into every checkpoint, sent to the model, or exposed in summaries.
  function parkDeparted(entry, state) {
    const { stack, notes, unopened, ...current } = entry.state;
    if (current.boardId === state.boardId && stack.length === state.stack.length) return;
    const key = frame => frame.board && (frame.boardId ?? entry.id);
    const retained = new Set([...state.stack,state].map(key));
    if (state.board) unpark.run(entry.id,key(state));
    let parked = false;
    for (const frame of [...stack,current]) {
      if (!frame.board || retained.has(key(frame))) continue;
      park.run(entry.id,key(frame),JSON.stringify(frame));
      parked = true;
    }
    if (parked) prune.run(entry.id);
  }
  function parked(id, targetBoardId) {
    const item = targetBoardId
      ? db.prepare("SELECT frame FROM live_parked_boards WHERE session=? AND id=?").get(id,targetBoardId)
      : db.prepare(`SELECT frame FROM live_parked_boards WHERE session=? AND json_extract(frame,'$.board.kind')='code'
          ORDER BY rowid DESC LIMIT 1`).get(id);
    return item && JSON.parse(item.frame);
  }
  function branches(courseId) {
    // Match the exact session that the lesson dock will resume. Return only
    // navigable labels, never draft text, questions, notes or board payloads.
    return db.prepare(`WITH linked AS (
      SELECT s.id,s.lesson_id,s.updated,s.state FROM live_sessions s
      JOIN lessons l ON l.course_id=s.course_id AND l.id=s.lesson_id
      WHERE s.course_id=? AND s.revision>0 AND json_extract(s.state,'$.unopened') IS NOT 1
      AND s.id=(SELECT id FROM live_sessions WHERE course_id=s.course_id AND lesson_id=s.lesson_id
                ORDER BY updated DESC,rowid DESC LIMIT 1)
    ), boards AS (
      SELECT coalesce(json_extract(state,'$.boardId'),id) AS id,lesson_id AS lessonId,
        json_extract(state,'$.board.title') AS title,updated,2 AS priority,0 AS position FROM linked
      UNION ALL
      SELECT coalesce(json_extract(f.value,'$.boardId'),s.id),s.lesson_id,
        json_extract(f.value,'$.board.title'),s.updated,1,f.key FROM linked s,json_each(s.state,'$.stack') f
      UNION ALL
      SELECT p.id,s.lesson_id,json_extract(p.frame,'$.board.title'),s.updated,0,p.rowid
        FROM linked s JOIN live_parked_boards p ON p.session=s.id
    ) SELECT id,lessonId,title FROM boards WHERE trim(title)<>''
      ORDER BY updated DESC,lessonId,priority DESC,position DESC`).all(courseId);
  }
  function read(id) {
    const raw = row.get(id);
    if (!raw) return;
    const { state, ...meta } = raw;
    return { ...meta, state: JSON.parse(state) };
  }
  function view(entry) {
    const { state, ...info } = entry;
    const { stack, assisted, unopened, ...work } = state;
    const skills = db.prepare(`SELECT payload FROM live_turns WHERE session=? AND id IN
      (SELECT id FROM live_evidence WHERE session=? AND rowid IN
       (SELECT max(rowid) FROM live_evidence WHERE session=? GROUP BY skill)) ORDER BY rowid DESC LIMIT 60`)
      .all(info.id,info.id,info.id).map(r => JSON.parse(r.payload));
    return { ...info, ...work, preference: preference(), depth: stack.length, previous: stack.at(-1)?.board?.title || stack.at(-1)?.next,
      turns: recent.all(entry.id).reverse().map(r => JSON.parse(r.payload)), skills };
  }
  function save(entry, state, turn, pref) {
    // Keep "return to the original exercise" working after a long detour.
    // The displaced intermediate example is parked in the same transaction.
    if (state.branch && state.stack.length===16 && !state.stack.some(f=>f.board && !f.branch)) {
      const root = entry.state.stack.findLast(f=>f.board && !f.branch);
      if (root) state = { ...state, stack:[root,...state.stack.slice(1)] };
    }
    if (state.unopened && (turn || JSON.stringify(state.board) !== JSON.stringify(entry.state.board))) {
      state = { ...state, unopened: undefined };
    }
    db.exec("BEGIN IMMEDIATE");
    try {
      if (!write.run(JSON.stringify(state),Date.now(),entry.courseId ?? null,entry.id,entry.revision).changes) {
        db.exec("ROLLBACK"); return;
      }
      parkDeparted(entry,state);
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
    read, view, save, branches, parked,
    start({ id, goal, courseId, lessonId, board, resumeLesson }) {
      // Another tab can open the same lesson before the first POST returns.
      // Resolve and create under one lock. Never replace a learner's session.
      db.exec("BEGIN IMMEDIATE");
      try {
        let sessionId = lessonId && exact.get(courseId,lessonId)?.id;
        if (!sessionId && resumeLesson) {
          sessionId = bindFirst.get(lessonId,courseId,courseId,lessonId,courseId)?.id;
        }
        if (!sessionId) {
          const taken = db.prepare("SELECT 1 FROM live_sessions WHERE id=?").get(id);
          sessionId = taken && resumeLesson ? randomUUID() : id;
          if (!taken || resumeLesson) {
            const state = { board: board ?? null, boardId: board ? sessionId : undefined, draft: "", scroll: 0, notes: [], stack: [], next: "", prompt: "", points: [],
              assisted: false, unopened: resumeLesson || undefined };
            db.prepare("INSERT INTO live_sessions(id,course_id,lesson_id,goal,updated,state) VALUES(?,?,?,?,?,?)")
              .run(sessionId,courseId ?? null,lessonId ?? null,goal,Date.now(),JSON.stringify(state));
          }
        }
        const entry = read(sessionId);
        db.exec("COMMIT");
        return entry;
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    },
    list: () => db.prepare(`SELECT id,course_id AS courseId,lesson_id AS lessonId,goal,updated,
      json_extract(state,'$.next') AS next,json_extract(state,'$.board.title') AS title
      FROM live_sessions WHERE json_extract(state,'$.unopened') IS NOT 1
        OR json_array_length(state,'$.notes')>0 OR trim(json_extract(state,'$.draft'))<>''
      ORDER BY updated DESC`).all(),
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
