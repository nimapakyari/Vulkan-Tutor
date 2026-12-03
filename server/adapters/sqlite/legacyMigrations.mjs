const normalizedSkill = (value) => (typeof value === "string" ? value.toLowerCase().replace(/[\s_-]+/g, " ").trim() : "");

function topicFor(skill) {
  const name = normalizedSkill(skill);
  if (name === "ai mcp basics") return ["saved-mcp-basics", "MCP Basics"];
  if (name === "algorithms binary search") return ["saved-binary-search", "Binary Search"];
  if (/^ielts (?:academic )?task ?1(?: |$)/.test(name)) return ["saved-ielts-writing", "IELTS Writing Task 1"];
  if (/^(?:describe (?:place|people|work)(?: |$)|choose form by description purpose$)/.test(name)) {
    return ["saved-english-description", "Describing in English"];
  }
  return null;
}

function groupLegacyCourses(db) {
  const rows = db.prepare("SELECT c.id,c.updated,l.activities FROM courses c JOIN lessons l ON l.course_id=c.id WHERE c.id LIKE 'saved-%'").all();
  const matches = new Map();
  for (const row of rows) {
    const topic = topicFor(JSON.parse(row.activities)[0]?.skill);
    if (!matches.has(row.id)) matches.set(row.id, { updated: row.updated, topic });
    else if (matches.get(row.id).topic?.[0] !== topic?.[0]) matches.get(row.id).topic = null;
  }
  const create = db.prepare("INSERT INTO courses(id,title,updated) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET updated=max(updated,excluded.updated)");
  const moveLessons = db.prepare("UPDATE lessons SET course_id=? WHERE course_id=?");
  const moveAttempts = db.prepare("UPDATE attempts SET course_id=? WHERE course_id=?");
  const moveNotes = db.prepare("UPDATE OR IGNORE course_notes SET course_id=? WHERE course_id=?");
  const moveProfile = db.prepare(
    "INSERT INTO course_profile SELECT ?,key,skill,summary,next_step,evidence,last_evidence,observed_at,revision FROM course_profile WHERE course_id=? " +
    "ON CONFLICT(course_id,key) DO UPDATE SET skill=excluded.skill,summary=excluded.summary,next_step=excluded.next_step, " +
    "evidence=excluded.evidence,last_evidence=excluded.last_evidence,observed_at=excluded.observed_at,revision=excluded.revision " +
    "WHERE excluded.observed_at > course_profile.observed_at"
  );
  const updateAliases = db.prepare("UPDATE course_aliases SET course_id=? WHERE course_id=?");
  const addAlias = db.prepare("INSERT OR REPLACE INTO course_aliases VALUES(?,?)");
  const dropEmptyCourse = db.prepare("DELETE FROM courses WHERE id=?");
  const touched = new Set();
  for (const [source, { updated, topic }] of matches) {
    if (!topic || topic[0] === source) continue;
    const [target, title] = topic;
    create.run(target, title, updated);
    moveLessons.run(target, source);
    moveAttempts.run(target, source);
    moveNotes.run(target, source);
    moveProfile.run(target, source);
    updateAliases.run(target, source);
    addAlias.run(source, target);
    dropEmptyCourse.run(source);
    touched.add(target);
  }

  const ordered = db.prepare("SELECT id FROM lessons WHERE course_id=? ORDER BY rowid");
  const link = db.prepare("UPDATE lessons SET previous_id=? WHERE id=? AND (previous_id IS NULL OR previous_id NOT IN (SELECT id FROM lessons WHERE course_id=?))");
  for (const courseId of touched) {
    let previous = null;
    for (const { id } of ordered.all(courseId)) {
      link.run(previous, id, courseId);
      previous = id;
    }
  }

  const noteProfiles = db.prepare("SELECT * FROM course_profile WHERE course_id='past-learning-notes'").all();
  const locate = db.prepare("SELECT course_id AS courseId FROM attempts WHERE id=?");
  const addProfile = db.prepare("INSERT OR IGNORE INTO course_profile VALUES(?,?,?,?,?,?,?,?,?)");
  const dropProfile = db.prepare("DELETE FROM course_profile WHERE course_id='past-learning-notes' AND key=?");
  for (const insight of noteProfiles) {
    const { ids = [] } = JSON.parse(insight.evidence);
    const owners = new Set(ids.map((id) => locate.get(id)?.courseId).filter(Boolean));
    if (owners.size !== 1 || !touched.has(owners.values().next().value)) continue;
    const id = owners.values().next().value;
    addProfile.run(id, insight.key, insight.skill, insight.summary, insight.next_step, insight.evidence,
      insight.last_evidence, insight.observed_at, insight.revision);
    dropProfile.run(insight.key);
  }
  db.exec("DELETE FROM courses WHERE id='past-learning-notes' AND NOT EXISTS " +
    "(SELECT 1 FROM course_notes WHERE course_id='past-learning-notes') AND NOT EXISTS " +
    "(SELECT 1 FROM course_profile WHERE course_id='past-learning-notes') AND NOT EXISTS " +
    "(SELECT 1 FROM lessons WHERE course_id='past-learning-notes')");
}

export function migrateCourses(db) {
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(
      "CREATE TABLE IF NOT EXISTS courses (id TEXT PRIMARY KEY, title TEXT NOT NULL, updated INTEGER NOT NULL);" +
      "CREATE TABLE IF NOT EXISTS course_aliases (id TEXT PRIMARY KEY, course_id TEXT NOT NULL);" +
      "CREATE TABLE IF NOT EXISTS course_notes (id INTEGER PRIMARY KEY, course_id TEXT NOT NULL, kind TEXT NOT NULL," +
      " note TEXT NOT NULL, evidence TEXT NOT NULL, updated TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(course_id, kind, note));" +
      "CREATE TABLE IF NOT EXISTS course_profile (course_id TEXT NOT NULL, key TEXT NOT NULL, skill TEXT, summary TEXT NOT NULL," +
      " next_step TEXT NOT NULL, evidence TEXT NOT NULL, last_evidence INTEGER NOT NULL, observed_at INTEGER NOT NULL," +
      " revision INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(course_id, key));"
    );
    const hasColumn = (table, column) => db.prepare("PRAGMA table_info(" + table + ")").all().some((item) => item.name === column);
    if (hasColumn("lessons", "course_id")) {
      // Existing study data can reference these courses once the numbered migrations start.
      if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='schema_migrations'").get()) {
        groupLegacyCourses(db);
      }
      db.exec("COMMIT");
      return;
    }

    db.exec(
      "ALTER TABLE lessons ADD COLUMN course_id TEXT;" +
      "ALTER TABLE lessons ADD COLUMN previous_id TEXT;" +
      "ALTER TABLE lessons ADD COLUMN next_step TEXT NOT NULL DEFAULT '';" +
      "ALTER TABLE attempts ADD COLUMN course_id TEXT;" +
      "CREATE INDEX lessons_course ON lessons(course_id, created);" +
      "CREATE INDEX attempts_course ON attempts(course_id, skill, id);"
    );

    const rows = db.prepare("SELECT id, title, question, activities, created FROM lessons ORDER BY rowid").all();
    const clusters = new Map();
    const lessonCourse = new Map();
    const personNotesCourse = "past-learning-notes";
    const upsert = db.prepare("INSERT INTO courses (id,title,updated) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET updated=max(updated,excluded.updated)");
    const move = db.prepare("UPDATE lessons SET course_id=?,previous_id=? WHERE id=?");
    for (const lesson of rows) {
      const name = normalizedSkill(JSON.parse(lesson.activities)[0]?.skill);
      const cluster = name.split(" ").length >= 2 ? name : lesson.id;
      const existing = clusters.get(cluster);
      const id = existing?.id ?? "saved-" + lesson.id;
      upsert.run(id, lesson.title, Date.parse(lesson.created + "Z") || 0);
      move.run(id, existing?.previous ?? null, lesson.id);
      lessonCourse.set(lesson.id, id);
      clusters.set(cluster, { id, previous: lesson.id });
    }
    const courseForQuote = (quote) => quote && [...rows].reverse().find((row) => row.question.includes(quote));
    const courseForNote = (quote) => lessonCourse.get(courseForQuote(quote)?.id) ?? personNotesCourse;
    function ensureNotesCourse(id) {
      if (id === personNotesCourse) upsert.run(id, "Past learning notes", 0);
    }
    db.exec("UPDATE attempts SET course_id=(SELECT course_id FROM lessons WHERE lessons.id=attempts.lesson)");
    const addNote = db.prepare("INSERT OR IGNORE INTO course_notes(course_id,kind,note,evidence,updated) VALUES(?,?,?,?,?)");
    for (const note of db.prepare("SELECT kind,note,evidence,updated FROM notes").all()) {
      const id = courseForNote(note.evidence);
      ensureNotesCourse(id);
      addNote.run(id,note.kind,note.note,note.evidence,note.updated);
    }
    const getAttempt = db.prepare("SELECT course_id AS courseId FROM attempts WHERE id=?");
    const addInsight = db.prepare("INSERT OR IGNORE INTO course_profile VALUES(?,?,?,?,?,?,?,?,?)");
    for (const entry of db.prepare("SELECT * FROM learner_profile").all()) {
      const evidence = JSON.parse(entry.evidence);
      const ids = new Set((evidence.ids ?? []).map((id) => getAttempt.get(id)?.courseId).filter(Boolean));
      const id = ids.size === 1 ? ids.values().next().value : courseForNote(evidence.quote);
      ensureNotesCourse(id);
      addInsight.run(id,entry.key,entry.skill,entry.summary,entry.next_step,entry.evidence,entry.last_evidence,entry.observed_at,entry.revision);
    }
    groupLegacyCourses(db);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function migrateCurriculum(db) {
  const hasColumn = (table, column) => db.prepare("PRAGMA table_info(" + table + ")").all().some((item) => item.name === column);
  db.exec("BEGIN IMMEDIATE");
  try {
    if (!hasColumn("courses", "goal")) db.exec("ALTER TABLE courses ADD COLUMN goal TEXT NOT NULL DEFAULT ''");
    if (!hasColumn("courses", "resume_lesson_id")) {
      db.exec("ALTER TABLE courses ADD COLUMN resume_lesson_id TEXT;" +
        "UPDATE courses SET resume_lesson_id=(SELECT id FROM lessons WHERE course_id=courses.id ORDER BY rowid DESC LIMIT 1)");
    }
    if (!hasColumn("lessons", "objective")) db.exec("ALTER TABLE lessons ADD COLUMN objective TEXT NOT NULL DEFAULT ''");
    if (!hasColumn("lessons", "practice_brief")) db.exec("ALTER TABLE lessons ADD COLUMN practice_brief TEXT NOT NULL DEFAULT ''");
    if (!hasColumn("lessons", "sort_position")) db.exec("ALTER TABLE lessons ADD COLUMN sort_position INTEGER");
    db.exec(`
      CREATE TABLE IF NOT EXISTS lesson_questions (
        id TEXT PRIMARY KEY, lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
        question TEXT NOT NULL, answer TEXT NOT NULL, created INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS lesson_questions_lesson ON lesson_questions(lesson_id);
    `);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
