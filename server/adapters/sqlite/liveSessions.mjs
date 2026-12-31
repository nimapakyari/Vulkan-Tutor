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
    CREATE INDEX IF NOT EXISTS live_turns_by_session ON live_turns(session,created DESC);
    CREATE TABLE IF NOT EXISTS live_course_preferences (
      course_id TEXT PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE, note TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS live_actions (
      session TEXT NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE, id TEXT NOT NULL,
      board TEXT NOT NULL, step TEXT, action TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(session,id)
    );
    CREATE TABLE IF NOT EXISTS live_preference (id INTEGER PRIMARY KEY CHECK(id=1), note TEXT NOT NULL);
  `);
  // An index of teaching cues, not another transcript. One pointer per skill
  // and session keeps recall fast even after thousands of messages. An
  // observation never replaces an assessed attempt. Deletion cascades.
  const indexTurn = `INSERT INTO live_cues(session,skill,id,created,assessed)
    SELECT session,lower(json_extract(payload,'$.skill')),id,created,
      json_extract(payload,'$.stage') IS NOT NULL
    FROM live_turns WHERE json_extract(payload,'$.skill') IS NOT NULL
      AND (json_extract(payload,'$.stage') IS NOT NULL OR json_extract(payload,'$.finding') IS NOT NULL)`;
  const updateCue = `ON CONFLICT(session,skill) DO UPDATE SET
    id=excluded.id,created=excluded.created,assessed=excluded.assessed
    WHERE excluded.assessed>=live_cues.assessed`;
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='live_cues'").get()) {
    db.exec(`BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS live_cues (
        session TEXT NOT NULL, skill TEXT NOT NULL, id TEXT NOT NULL, created INTEGER NOT NULL, assessed INTEGER NOT NULL,
        FOREIGN KEY(session,id) REFERENCES live_turns(session,id) ON DELETE CASCADE,
        PRIMARY KEY(session,skill)
      );
      CREATE INDEX IF NOT EXISTS live_cues_by_turn ON live_cues(session,id);
      ${indexTurn} ORDER BY rowid ${updateCue};
      COMMIT;`);
  }
  const cue = db.prepare(`${indexTurn} AND session=? AND id=? ${updateCue}`);
  const cues = db.prepare(`WITH candidates AS (
    SELECT c.skill,c.session,c.id,c.created,c.rowid AS seq,
      (SELECT count(*) FROM json_each(?) WHERE instr(c.skill,value)>0) AS relevance
    FROM live_cues c WHERE c.session IN (SELECT id FROM live_sessions WHERE course_id=? UNION ALL SELECT ?)
    ORDER BY relevance DESC,c.created DESC,c.rowid DESC LIMIT 40
  ) SELECT c.skill,c.session,c.id,l.title,c.relevance,
    json_extract(t.payload,'$.stage') AS stage,
    substr(coalesce(json_extract(t.payload,'$.mistake'), json_extract(t.payload,'$.finding')),1,155) AS point
    FROM candidates c JOIN live_sessions s ON c.session=s.id
    JOIN live_turns t ON c.session=t.session AND c.id=t.id
    LEFT JOIN lessons l ON l.course_id=s.course_id AND l.id=s.lesson_id
    ORDER BY c.created DESC, c.seq DESC`);
  function recall(session, focus, skip = [], limit = 3, question = "") {
    const words = new Set(focus.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu));
    const terms = [...new Set(question.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu))].slice(0,10);
    const seen = new Set();
    const items = [];
    for (const row of cues.all(JSON.stringify(terms),session.courseId ?? null, session.id)) {
      if (seen.has(row.skill)) continue;
      seen.add(row.skill);
      if (row.session === session.id && skip.includes(row.id)) continue;
      const overlap = new Set(row.skill.match(/[\p{L}\p{N}]{3,}/gu)?.filter(w=>words.has(w))).size;
      const score = row.relevance * 16 + Math.min(overlap,3) * 3 + Number(row.stage === "retry") + Number(row.session !== session.id);
      items.push({score, value:{
        skill:row.skill.slice(0,100), stage:row.stage ?? "seen", point:row.point ?? undefined,
        lesson:row.session === session.id ? undefined : row.title?.slice(0,80),
      }});
    }
    return items.sort((a,b)=>b.score-a.score).slice(0,limit).map(item=>item.value);
  }
  // Index only classroom questions. Older courses gain the index on open.
  db.exec(`CREATE INDEX IF NOT EXISTS live_class_questions ON live_turns(session,created DESC)
    WHERE json_extract(payload,'$.action')='aside'`);
  const discussions = db.prepare(`WITH exchanges AS (
    SELECT l.title AS lesson,t.created,
      substr(json_extract(t.payload,'$.message'),1,320) AS question,
      substr(json_extract(t.payload,'$.answer'),1,500) AS answer
    FROM live_sessions s JOIN live_turns t ON t.session=s.id
    LEFT JOIN lessons l ON l.id=s.lesson_id AND l.course_id=s.course_id
    WHERE s.course_id=? AND s.id<>? AND json_extract(t.payload,'$.action')='aside'
      AND json_extract(t.payload,'$.message') <> 'Voice question'
  ) SELECT lesson,question,answer FROM exchanges
    ORDER BY (SELECT count(*) FROM json_each(?) WHERE instr(lower(question || ' ' || answer),value)>0) DESC,
      created DESC LIMIT 3`);
  function previousQuestions(session, message) {
    if (!session.courseId) return [];
    const terms = [...new Set(message.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu))].slice(0,12);
    return discussions.all(session.courseId, session.id, JSON.stringify(terms));
  }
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
  const preference = courseId => courseId ?
    db.prepare("SELECT note FROM live_course_preferences WHERE course_id=?").get(courseId)?.note ?? "" : db.prepare("SELECT note FROM live_preference WHERE id=1").get()?.note ?? "";
  const recent = db.prepare(`SELECT json_remove(payload,'$.sources') AS payload FROM live_turns
    WHERE session=? ORDER BY created DESC,rowid DESC LIMIT 16`);
  const recentTopics = db.prepare(`SELECT json_extract(payload,'$.skill') AS skill FROM live_turns
    WHERE session=? ORDER BY created DESC,rowid DESC LIMIT 16`);
  const assessed = db.prepare(`SELECT json_remove(t.payload,'$.sources') AS payload FROM live_cues c
    JOIN live_turns t ON c.session=t.session AND c.id=t.id
    WHERE c.session=? AND c.assessed=1 ORDER BY t.rowid DESC LIMIT 60`);
  const sourceFor = db.prepare("SELECT json_extract(payload,'$.sources') AS sources FROM live_turns WHERE session=? AND id=?");
  // Board IDs are the immutable creating turn IDs. Never renumber a board
  // merely because a learner restored it or moved it off the active stack.
  const exerciseOrder = db.prepare(`WITH titles AS (
    SELECT key AS id, value AS title FROM json_each(?)
    UNION ALL SELECT id, json_extract(frame,'$.board.title') FROM live_parked_boards WHERE session=?
  ) SELECT a.id, a.title FROM titles a LEFT JOIN live_turns t ON t.session=? AND t.id=a.id
    WHERE a.title IS NOT NULL ORDER BY t.rowid DESC LIMIT 8`);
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
    const { stack, assisted, unopened, sourceTurn, anchorSourceTurn, guidedBookmark, ...work } = state;
    const skills = assessed.all(info.id).map(r => JSON.parse(r.payload));
    const sources = sourceTurn && sourceFor.get(info.id,sourceTurn)?.sources;
    const titles = Object.fromEntries([work,...stack].filter(f=>f.board?.title).map(f=>[f.boardId ?? info.id,f.board.title]));
    const exercises = exerciseOrder.all(JSON.stringify(titles),info.id,info.id).reverse();
    if (work.board && !exercises.some(item=>item.id===(work.boardId ?? info.id))) {
      exercises.unshift({id:work.boardId ?? info.id,title:work.board.title});
    }
    return { ...info, ...work, preference: preference(info.courseId), depth: stack.length, previous: stack.at(-1)?.board?.title || stack.at(-1)?.next,
      ...(sources && { sources:JSON.parse(sources) }), ...(exercises.length && { exercises }),
      turns: recent.all(entry.id).reverse().map(r => JSON.parse(r.payload)), skills };
  }
  function save(entry, state, turn, pref, actions=[]) {
    if (turn) {
      state = { ...state, sourceTurn: turn.sources?.length ? turn.id : undefined };
      if (state.anchor === state.prompt) state.anchorSourceTurn = state.sourceTurn;
    }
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
        if (turn.stage || turn.finding) cue.run(entry.id,turn.id);
      }
      for (const event of actions) db.prepare("INSERT OR IGNORE INTO live_actions VALUES(?,?,?,?,?,?)")
        .run(entry.id,event.id,event.boardId,event.stepId ?? null,event.action,Date.now());
      if (pref !== undefined) {
        if (entry.courseId) db.prepare("INSERT OR REPLACE INTO live_course_preferences VALUES(?,?)").run(entry.courseId,pref);
        else db.prepare("INSERT OR REPLACE INTO live_preference VALUES(1,?)").run(pref);
      }
      db.exec("COMMIT");
      return read(entry.id);
    } catch (error) { db.exec("ROLLBACK"); throw error; }
  }
  return {
    read, view, save, branches, parked, recall, previousQuestions, preference,
    topics: id => [...new Set(recentTopics.all(id).map(r=>r.skill?.trim().toLowerCase()).filter(skill=>skill && skill!=="practice"))],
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
    list: () => db.prepare(`SELECT id,course_id AS courseId,lesson_id AS lessonId,goal,revision,updated,
      json_extract(state,'$.next') AS next,json_extract(state,'$.board.title') AS title
      FROM live_sessions WHERE json_extract(state,'$.unopened') IS NOT 1
        OR json_array_length(state,'$.notes')>0 OR trim(json_extract(state,'$.draft'))<>''
      ORDER BY updated DESC`).all(),
    has: (id,turnId) => Boolean(db.prepare("SELECT 1 FROM live_turns WHERE session=? AND id=?").get(id,turnId)),
    forget: (id,revision) => db.prepare("DELETE FROM live_sessions WHERE id=? AND revision=?").run(id,revision).changes,
    // Transfer only aggregate signals for an exact matching skill. Never transfer submissions.
    history: (skill, session) => db.prepare(`SELECT e.stage,e.created,json_extract(t.payload,'$.boardId') AS boardId
      FROM live_evidence e JOIN live_turns t ON t.session=e.session AND t.id=e.id
      WHERE e.skill=? AND e.session IN (SELECT id FROM live_sessions WHERE course_id=? UNION ALL SELECT ?)
      ORDER BY e.created DESC LIMIT 4`).all(skill.toLowerCase(), session?.courseId ?? null, session?.id ?? null),
    context: courseId => db.prepare(`SELECT json_extract(t.payload,'$.skill') AS skill,e.stage,
      json_extract(t.payload,'$.mistake') AS mistake FROM live_sessions s JOIN live_evidence e ON e.session=s.id
      JOIN live_turns t ON t.session=s.id AND t.id=e.id WHERE s.course_id=? ORDER BY e.created DESC LIMIT 4`).all(courseId),
  };
}
