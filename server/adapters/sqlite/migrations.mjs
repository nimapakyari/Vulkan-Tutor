import { migrateEnglishQuizDrafts, migrateEnglishQuizDraftTime, migrateEnglishStudy } from "./englishStudy.mjs";

const columns = (db, table) => new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name));

function addColumn(db, table, name, definition) {
  if (!columns(db, table).has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
}

const migrations = [
  [1, "Course options and study library", (db) => {
    addColumn(db, "course_builds", "options", "TEXT NOT NULL DEFAULT '{}'");
    addColumn(db, "attempts", "help", "TEXT NOT NULL DEFAULT 'unknown'");
    addColumn(db, "attempts", "misconception", "TEXT");
    addColumn(db, "attempts", "activity_id", "TEXT");
    db.exec(`
      CREATE TABLE IF NOT EXISTS practice_versions (
        id TEXT PRIMARY KEY, lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
        artifact TEXT NOT NULL, created INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS saved_items (
        id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
        lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
        kind TEXT NOT NULL CHECK (kind IN ('section','quote','practice')),
        block_id TEXT, heading TEXT NOT NULL, excerpt TEXT NOT NULL, lesson_version TEXT NOT NULL,
        activity_id TEXT REFERENCES practice_versions(id), note TEXT NOT NULL, review_on TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS saved_items_by_course ON saved_items(course_id,review_on,created);
      CREATE TABLE IF NOT EXISTS learning_proposals (
        id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
        lesson_id TEXT REFERENCES lessons(id) ON DELETE CASCADE, title TEXT NOT NULL, reason TEXT NOT NULL,
        evidence TEXT NOT NULL, state TEXT NOT NULL CHECK (state IN ('pending','applied','dismissed')),
        job_id TEXT, created INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS proposals_by_course ON learning_proposals(course_id,state,created);
      CREATE TABLE IF NOT EXISTS course_sources (
        id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
        name TEXT NOT NULL, kind TEXT NOT NULL, pages INTEGER NOT NULL, created INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS source_passages (
        id INTEGER PRIMARY KEY, source_id TEXT NOT NULL REFERENCES course_sources(id) ON DELETE CASCADE,
        page INTEGER NOT NULL, part INTEGER NOT NULL, body TEXT NOT NULL, normalized TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS passages_by_source ON source_passages(source_id);
      CREATE VIRTUAL TABLE IF NOT EXISTS source_search USING fts5(normalized,content='source_passages',content_rowid='id',tokenize='unicode61');
      CREATE TRIGGER IF NOT EXISTS source_index_insert AFTER INSERT ON source_passages BEGIN
        INSERT INTO source_search(rowid,normalized) VALUES (new.id,new.normalized); END;
      CREATE TRIGGER IF NOT EXISTS source_index_delete AFTER DELETE ON source_passages BEGIN
        INSERT INTO source_search(source_search,rowid,normalized) VALUES ('delete',old.id,old.normalized); END;
    `);
  }],
  [2, "Generation events and provider usage", (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS generation_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, course_id TEXT NOT NULL, lesson_id TEXT
      );
      CREATE TRIGGER IF NOT EXISTS course_generation_enqueued AFTER INSERT ON course_builds BEGIN
        INSERT INTO generation_events(kind,course_id) VALUES ('build.changed',new.course_id); END;
      CREATE TRIGGER IF NOT EXISTS course_generation_updated AFTER UPDATE OF state,message,outline ON course_builds
      WHEN new.state<>old.state OR new.message<>old.message OR new.outline<>old.outline BEGIN
        INSERT INTO generation_events(kind,course_id) VALUES ('build.changed',new.course_id); END;
      CREATE TRIGGER IF NOT EXISTS course_lesson_ready AFTER INSERT ON lessons WHEN new.course_id IS NOT NULL BEGIN
        INSERT INTO generation_events(kind,course_id,lesson_id) VALUES ('lesson.ready',new.course_id,new.id); END;
      CREATE TRIGGER IF NOT EXISTS course_generation_removed AFTER DELETE ON courses BEGIN
        INSERT INTO generation_events(kind,course_id) VALUES ('course.changed',old.id); END;
      CREATE TABLE IF NOT EXISTS model_usage (
        id INTEGER PRIMARY KEY, task TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
        input_tokens INTEGER, output_tokens INTEGER, cached_input_tokens INTEGER, input_bytes INTEGER NOT NULL,
        duration_ms INTEGER NOT NULL, first_output_ms INTEGER, succeeded INTEGER NOT NULL, created INTEGER NOT NULL
      );
    `);
  }],
  [3, "Streaming previews and evidence lookup", (db) => {
    db.exec(`
      DROP TRIGGER IF EXISTS course_generation_updated;
      CREATE TRIGGER course_generation_updated AFTER UPDATE OF state,message,outline,preview_body ON course_builds
      WHEN new.state<>old.state OR new.message<>old.message OR new.outline<>old.outline OR new.preview_body<>old.preview_body BEGIN
        INSERT INTO generation_events(kind,course_id) VALUES ('build.changed',new.course_id); END;
      CREATE INDEX IF NOT EXISTS attempt_recency ON attempts(course_id,id);
    `);
  }],
  [4, "Course quizzes", (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS course_quizzes (
        course_id TEXT PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE,
        lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
        artifact TEXT NOT NULL
      );
    `);
  }],
  [5, "Approved plans and lesson progress", (db) => {
    addColumn(db, "course_builds", "paced", "INTEGER NOT NULL DEFAULT 0");
    addColumn(db, "course_builds", "target_ready", "INTEGER NOT NULL DEFAULT 0");
    addColumn(db, "course_builds", "practice_ready", "INTEGER NOT NULL DEFAULT 0");
    addColumn(db, "course_builds", "active_until", "INTEGER NOT NULL DEFAULT 0");
    addColumn(db, "lessons", "completed", "INTEGER NOT NULL DEFAULT 0");
    db.exec(`
      CREATE TABLE IF NOT EXISTS course_quiz_ranges (
        course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
        lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
        start_lesson INTEGER NOT NULL, end_lesson INTEGER NOT NULL,
        artifact TEXT NOT NULL, updated INTEGER NOT NULL,
        PRIMARY KEY (course_id,start_lesson,end_lesson)
      );
      CREATE TRIGGER IF NOT EXISTS course_lesson_completed AFTER UPDATE OF completed ON lessons
      WHEN new.completed<>old.completed BEGIN
        INSERT INTO generation_events(kind,course_id,lesson_id) VALUES ('course.changed',new.course_id,new.id);
      END;
      CREATE TRIGGER IF NOT EXISTS course_lesson_practice_ready AFTER UPDATE OF activities ON lessons
      WHEN new.activities<>old.activities BEGIN
        INSERT INTO generation_events(kind,course_id,lesson_id) VALUES ('lesson.ready',new.course_id,new.id);
      END;
    `);
  }],
  [6, "Configurable course quizzes", (db) => {
    addColumn(db, "course_quiz_ranges", "question_count", "INTEGER");
    addColumn(db, "course_quiz_ranges", "difficulty", "TEXT");
  }],
  [7, "Lesson teaching scenes", (db) => {
    addColumn(db, "lessons", "scene_plan", "TEXT");
  }],
  [8, "Delayed lesson reviews", (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS lesson_reviews (
        lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
        stage TEXT NOT NULL CHECK(stage IN ('recall','transfer')),
        lang TEXT NOT NULL CHECK(lang = 'en'),
        item TEXT NOT NULL,
        due_at INTEGER,
        answered_at INTEGER,
        answer TEXT,
        correct INTEGER CHECK(correct IN (0,1)),
        PRIMARY KEY(lesson_id,stage)
      );
      CREATE INDEX IF NOT EXISTS lesson_review_due ON lesson_reviews(lesson_id,due_at) WHERE answered_at IS NULL;
    `);
  }],
  [9, "Quiz formats and optional instructions", (db) => {
    addColumn(db, "course_quiz_ranges", "format", "TEXT");
    addColumn(db, "course_quiz_ranges", "instruction", "TEXT");
  }],
  [10, "Practice attached to answered questions", (db) => {
    addColumn(db, "lesson_questions", "practice", "TEXT");
  }],
  [11, "Notebook categories", (db) => {
    addColumn(db, "saved_items", "category", "TEXT NOT NULL DEFAULT 'note'");
    db.exec("UPDATE saved_items SET category='practice' WHERE kind='practice'");
  }],
  [12, "Build remaining lessons in the background", (db) => {
    addColumn(db, "course_builds", "finish_in_background", "INTEGER NOT NULL DEFAULT 0");
  }],
  [13, "Connected courses", (db) => {
    addColumn(db, "courses", "parent_course_id", "TEXT REFERENCES courses(id) ON DELETE SET NULL");
    db.exec("CREATE INDEX IF NOT EXISTS courses_by_parent ON courses(parent_course_id)");
  }],
  [14, "Atomic course revisions", (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS course_revision_drafts (
        build_id TEXT NOT NULL REFERENCES course_builds(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        lesson TEXT NOT NULL,
        PRIMARY KEY(build_id,position)
      );
      CREATE TRIGGER IF NOT EXISTS lesson_revision_event AFTER UPDATE OF body,title ON lessons
      WHEN OLD.body<>NEW.body OR OLD.title<>NEW.title BEGIN
        INSERT INTO generation_events(kind,course_id,lesson_id) VALUES ('lesson.ready',NEW.course_id,NEW.id);
      END;
    `);
  }],
  [15, "Exercise context in lesson conversations", (db) => {
    addColumn(db, "lesson_questions", "exercise", "TEXT");
  }],
  [16, "Individual lesson choices for course quizzes", (db) => {
    db.exec(`
      CREATE TABLE course_quiz_selections (
        course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
        lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
        lesson_numbers TEXT NOT NULL, artifact TEXT NOT NULL, updated INTEGER NOT NULL,
        question_count INTEGER, difficulty TEXT, format TEXT, instruction TEXT,
        PRIMARY KEY(course_id, lesson_numbers)
      );
    `);
    const insert = db.prepare("INSERT INTO course_quiz_selections VALUES(?,?,?,?,?,?,?,?,?)");
    for (const row of db.prepare("SELECT * FROM course_quiz_ranges ORDER BY rowid").iterate()) {
      const numbers = Array.from({ length: row.end_lesson - row.start_lesson + 1 }, (_, index) => row.start_lesson + index);
      insert.run(row.course_id, row.lesson_id, numbers.join(","), row.artifact, row.updated,
        row.question_count, row.difficulty, row.format, row.instruction);
    }
    db.exec("DROP TABLE course_quiz_ranges");
  }],
  [17, "Lesson chapters", (db) => {
    addColumn(db, "lessons", "chapter", "TEXT");
  }],
  [18, "Start a single chapter directly", (db) => {
    db.exec(`UPDATE course_builds SET target_ready=1
      WHERE paced=1 AND finish_in_background=0 AND ready=0 AND target_ready=0 AND state<>'complete'
        AND json_extract(options,'$.chapterSteps')=1 AND json_array_length(nullif(outline,''),'$.chapters')=1`);
  }],
  [19, "Saved context in lesson conversations", (db) => {
    addColumn(db, "lesson_questions", "saved_heading", "TEXT");
  }],
  [20, "English notebook and vocabulary evidence", (db) => {
    db.exec(`
      CREATE TABLE english_notebook (
        id TEXT PRIMARY KEY, normalized TEXT NOT NULL UNIQUE, text TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('word','phrase','sentence','pattern')),
        saved_at INTEGER, updated INTEGER NOT NULL
      );
      CREATE TABLE english_notebook_sources (
        item_id TEXT NOT NULL REFERENCES english_notebook(id) ON DELETE CASCADE,
        evidence TEXT NOT NULL CHECK(evidence IN ('encountered','saved','independent-writing')),
        source_key TEXT NOT NULL, course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
        lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
        course_title TEXT NOT NULL, lesson_title TEXT NOT NULL, block_id TEXT, note TEXT, observed_at INTEGER NOT NULL,
        PRIMARY KEY(item_id,evidence,source_key)
      );
      CREATE INDEX english_notebook_sources_recent ON english_notebook_sources(item_id,observed_at DESC);
      CREATE INDEX english_notebook_saved ON english_notebook(saved_at DESC) WHERE saved_at IS NOT NULL;
    `);
  }],
  [21, "Focused English study progress and drafts", migrateEnglishStudy],
  [22, "English quiz session drafts", migrateEnglishQuizDrafts],
  [23, "English quiz draft timestamps", migrateEnglishQuizDraftTime],
  [24, "Language-scoped study library and activity outcomes", (db) => {
    db.exec(`
      CREATE TABLE language_notebook_v2 (
        id TEXT PRIMARY KEY, language TEXT NOT NULL, normalized TEXT NOT NULL, text TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('word','phrase','sentence','pattern')),
        saved_at INTEGER, updated INTEGER NOT NULL, UNIQUE(language,normalized)
      );
      CREATE TABLE language_notebook_sources_v2 (
        item_id TEXT NOT NULL REFERENCES language_notebook_v2(id) ON DELETE CASCADE,
        evidence TEXT NOT NULL CHECK(evidence IN ('encountered','saved','independent-writing')),
        source_key TEXT NOT NULL, course_id TEXT REFERENCES courses(id) ON DELETE SET NULL,
        lesson_id TEXT REFERENCES lessons(id) ON DELETE SET NULL,
        course_title TEXT NOT NULL, lesson_title TEXT NOT NULL, block_id TEXT, note TEXT, observed_at INTEGER NOT NULL,
        PRIMARY KEY(item_id,evidence,source_key)
      );
      INSERT INTO language_notebook_v2 SELECT id,'en',normalized,text,kind,saved_at,updated FROM english_notebook;
      INSERT INTO language_notebook_sources_v2 SELECT * FROM english_notebook_sources;
      DROP TABLE english_notebook_sources;
      DROP TABLE english_notebook;
      ALTER TABLE language_notebook_v2 RENAME TO english_notebook;
      ALTER TABLE language_notebook_sources_v2 RENAME TO english_notebook_sources;
      CREATE INDEX english_notebook_sources_recent ON english_notebook_sources(item_id,observed_at DESC);
      CREATE INDEX english_notebook_saved ON english_notebook(language,saved_at DESC) WHERE saved_at IS NOT NULL;
      CREATE INDEX english_notebook_context ON english_notebook(language,updated DESC);
      ALTER TABLE english_study_activity ADD COLUMN outcome TEXT CHECK(outcome IN ('correct','incorrect','reviewed','finished'));
      ALTER TABLE english_study_evidence ADD COLUMN language TEXT NOT NULL DEFAULT 'en';
      ALTER TABLE english_study_evidence ADD COLUMN learner_note TEXT;
      DROP INDEX english_study_evidence_recent;
      CREATE INDEX english_study_evidence_recent ON english_study_evidence(language,created_at DESC);
    `);
  }],
  [25, "Programming chapter assessments", (db) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS programming_assessments (
        course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
        chapter_id TEXT NOT NULL, version INTEGER NOT NULL,
        revision INTEGER NOT NULL, session TEXT NOT NULL,
        PRIMARY KEY(course_id,chapter_id,version)
      );
    `);
  }],
  [26, "Start pending first chapters", (db) => {
    db.exec("UPDATE course_builds SET options=json_set(options,'$.openAfterChapter',json('true'))," +
      "target_ready=coalesce(json_extract(outline,'$.chapters[0].lessonCount'),json_extract(outline,'$.chapters[0].through'),1) " +
      "WHERE id=course_id AND paced=1 AND finish_in_background=0 AND ready=0 AND target_ready=0 " +
      "AND state IN ('queued','failed','stopped') AND outline<>'' AND json_extract(options,'$.chapterSteps')=1");
  }],
];

export function migrateStudyFeatures(db) {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY, name TEXT NOT NULL)");
  const done = db.prepare("SELECT version FROM schema_migrations WHERE version=?");
  const record = db.prepare("INSERT INTO schema_migrations(version,name) VALUES(?,?)");
  for (const [version, name, migrate] of migrations) {
    db.exec("BEGIN IMMEDIATE");
    try {
      if (!done.get(version)) { migrate(db); record.run(version, name); }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}
