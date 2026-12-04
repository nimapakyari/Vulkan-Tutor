import { createHash, randomUUID } from "node:crypto";
import { englishReviewSummary } from "../../../shared/subjectModules/english/review.ts";

export function migrateEnglishStudy(db) {
  db.exec(`
    CREATE TABLE english_chapter_drafts (
      build_id TEXT NOT NULL REFERENCES course_builds(id) ON DELETE CASCADE,
      chapter_start INTEGER NOT NULL, plan_digest TEXT NOT NULL, body TEXT NOT NULL,
      PRIMARY KEY(build_id, chapter_start, plan_digest)
    );
    CREATE TABLE english_study_activity (
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      activity_id TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('in-progress','complete','skipped')),
      draft TEXT, updated_at INTEGER NOT NULL,
      PRIMARY KEY(lesson_id, activity_id)
    );
    CREATE TABLE english_study_celebrations (
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE, chapter_id TEXT NOT NULL,
      PRIMARY KEY(course_id, chapter_id)
    );
    CREATE TABLE english_study_quizzes (
      activity_id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE, lesson_ids TEXT NOT NULL,
      purpose TEXT NOT NULL CHECK(purpose IN ('practice','quiz')), artifact TEXT NOT NULL,
      settings TEXT NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE INDEX english_study_quizzes_scope ON english_study_quizzes(course_id, lesson_ids, purpose, created_at DESC);
    CREATE TABLE english_study_quiz_results (
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL, chapter_id TEXT NOT NULL,
      purpose TEXT NOT NULL CHECK(purpose IN ('practice','quiz')), questions INTEGER NOT NULL,
      PRIMARY KEY(course_id, session_id)
    );
    CREATE TABLE english_study_evidence (
      id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      activity_id TEXT NOT NULL, fingerprint TEXT NOT NULL, skill TEXT NOT NULL, question TEXT NOT NULL,
      outcome TEXT NOT NULL CHECK(outcome IN ('correct','incorrect','reviewed')),
      help TEXT NOT NULL, note TEXT, created_at INTEGER NOT NULL,
      UNIQUE(lesson_id, activity_id, fingerprint)
    );
    CREATE TABLE english_study_forgotten (digest TEXT PRIMARY KEY);
    CREATE INDEX english_study_evidence_recent ON english_study_evidence(created_at DESC);
  `);
}

export function migrateEnglishQuizDrafts(db) {
  db.exec(`CREATE TABLE english_study_quiz_drafts (
    course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    session_id TEXT NOT NULL, draft TEXT NOT NULL,
    PRIMARY KEY(course_id, lesson_id, session_id)
  )`);
}

export function migrateEnglishQuizDraftTime(db) {
  db.exec("ALTER TABLE english_study_quiz_drafts ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0");
}

const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const quizScope = ids => JSON.stringify([...ids].sort());

export function createEnglishStudyRepository(db, languageForCourse = () => "en") {
  const chapterDraft = db.prepare("SELECT body FROM english_chapter_drafts WHERE build_id=? AND chapter_start=? AND plan_digest=?");
  const writeChapterDraft = db.prepare(`INSERT INTO english_chapter_drafts(build_id,chapter_start,plan_digest,body)
    SELECT id,?,?,? FROM course_builds WHERE id=? AND owner=? AND state='building'
    ON CONFLICT(build_id,chapter_start,plan_digest) DO UPDATE SET body=excluded.body`);
  const selectActivity = db.prepare(`SELECT status,outcome,draft,updated_at AS updatedAt FROM english_study_activity
    WHERE lesson_id=? AND activity_id=?`);
  const selectActivities = db.prepare(`SELECT activity_id AS activityId,status,outcome,draft,updated_at AS updatedAt
    FROM english_study_activity WHERE lesson_id=?`);
  const writeActivity = db.prepare(`INSERT INTO english_study_activity(lesson_id,activity_id,status,draft,outcome,updated_at) VALUES(?,?,?,?,?,?)
    ON CONFLICT(lesson_id,activity_id) DO UPDATE SET
      status=excluded.status,draft=excluded.draft,outcome=excluded.outcome,updated_at=excluded.updated_at
    WHERE status<>excluded.status OR draft IS NOT excluded.draft OR outcome IS NOT excluded.outcome`);
  const claimCelebration = db.prepare("INSERT OR IGNORE INTO english_study_celebrations VALUES(?,?)");
  const selectCelebrations = db.prepare("SELECT chapter_id AS chapterId FROM english_study_celebrations WHERE course_id=?");
  const quizColumns = "lesson_id AS lessonId,lesson_ids AS lessonIds,purpose,artifact,settings";
  const selectQuiz = db.prepare(`SELECT ${quizColumns} FROM english_study_quizzes
    WHERE course_id=? AND lesson_ids=? AND purpose=? ORDER BY created_at DESC,rowid DESC LIMIT 1`);
  const findQuiz = db.prepare(`SELECT ${quizColumns} FROM english_study_quizzes WHERE lesson_id=? AND activity_id=?`);
  const selectQuizSession = db.prepare("SELECT purpose,settings,lesson_ids AS lessonIds FROM english_study_quizzes WHERE course_id=? AND activity_id=?");
  const selectQuizDraft = db.prepare("SELECT draft,updated_at AS updatedAt FROM english_study_quiz_drafts WHERE course_id=? AND lesson_id=? AND session_id=?");
  const writeQuizDraft = db.prepare(`INSERT INTO english_study_quiz_drafts(course_id,lesson_id,session_id,draft,updated_at) VALUES(?,?,?,?,?)
    ON CONFLICT(course_id,lesson_id,session_id) DO UPDATE SET draft=excluded.draft,updated_at=excluded.updated_at WHERE draft<>excluded.draft`);
  const writeQuiz = db.prepare("INSERT OR IGNORE INTO english_study_quizzes VALUES(?,?,?,?,?,?,?,?)");
  const writeQuizResult = db.prepare("INSERT OR IGNORE INTO english_study_quiz_results VALUES(?,?,?,?,?)");
  const selectQuizResults = db.prepare(`SELECT chapter_id AS chapterId,
    SUM(CASE WHEN purpose='practice' THEN questions ELSE 0 END) AS practiceQuestions,
    SUM(CASE WHEN purpose='quiz' THEN 1 ELSE 0 END) AS quizAttempts
    FROM english_study_quiz_results WHERE course_id=? GROUP BY chapter_id`);
  const quizTotals = db.prepare(`SELECT
    coalesce(SUM(CASE WHEN purpose='practice' THEN questions ELSE 0 END),0) AS practiceQuestions,
    count(CASE WHEN purpose='quiz' THEN 1 END) AS quizAttempts
    FROM english_study_quiz_results WHERE course_id IN (SELECT value FROM json_each(?))`);
  const summarizeEvidence = db.prepare(`SELECT id,course_id AS courseId,lesson_id AS lessonId,skill,question,
    outcome,help,coalesce(learner_note,note) AS note,created_at AS createdAt
    FROM english_study_evidence WHERE language=? ORDER BY created_at DESC,rowid DESC LIMIT ?`);
  const selectFingerprint = db.prepare("SELECT fingerprint FROM english_study_evidence WHERE id=? AND language=?");
  const noteEvidence = db.prepare("UPDATE english_study_evidence SET learner_note=? WHERE id=? AND language=?");
  const forgetEvidence = db.prepare("DELETE FROM english_study_evidence WHERE id=? AND language=?");
  const writeForgotten = db.prepare("INSERT OR IGNORE INTO english_study_forgotten VALUES(?)");
  const writeEvidence = db.prepare(`INSERT OR IGNORE INTO english_study_evidence
    (id,course_id,lesson_id,activity_id,fingerprint,skill,question,outcome,help,note,created_at,language)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`);
  const forgotten = db.prepare("SELECT digest FROM english_study_forgotten WHERE digest=?");

  function decodeActivity(row) {
    if (!row) return null;
    const { status, outcome, draft, updatedAt } = row;
    return { status, ...(outcome && { outcome }), ...(draft === null ? {} : { draft: JSON.parse(draft) }), updatedAt };
  }

  function decodeQuiz(row) {
    if (!row) return null;
    const { lessonId, lessonIds, purpose, artifact, settings } = row;
    return { ...JSON.parse(settings), lessonId, lessonIds: JSON.parse(lessonIds), purpose, activity: JSON.parse(artifact) };
  }

  function recordEvidence(lesson, activity, evidence) {
    const { skill, question, answer, outcome, help = "unknown", note } = evidence;
    const language = languageForCourse(lesson.courseId);
    if (!language) return false;
    const fingerprint = digest([lesson.id, activity.id, question, answer, outcome, help]);
    if (forgotten.get(fingerprint)) return false;
    return writeEvidence.run(randomUUID(), lesson.courseId, lesson.id, activity.id, fingerprint,
      skill.slice(0, 100), question.slice(0, 300), outcome, help, note?.slice(0, 220) ?? null, Date.now(), language).changes > 0;
  }

  const recentEvidence = (language, limit) => summarizeEvidence.all(language, limit)
    .map(({ note, ...entry }) => ({ ...entry, ...(note && { note }) }));

  return {
    draft: (buildId, start, planDigest) => chapterDraft.get(buildId, start, planDigest)?.body ?? "",
    saveChapterDraft: (buildId, owner, start, planDigest, body) =>
      writeChapterDraft.run(start, planDigest, body, buildId, owner).changes > 0,
    activities(lessonId, allowed) {
      return Object.fromEntries(selectActivities.all(lessonId).filter(({ activityId }) => allowed.has(activityId))
        .map(row => [row.activityId, decodeActivity(row)]));
    },
    activity(lessonId, activityId) { return decodeActivity(selectActivity.get(lessonId, activityId)); },
    updateActivity(lessonId, activityId, { status, draft, outcome }) {
      const previous = selectActivity.get(lessonId, activityId);
      const next = previous?.status === "complete" ? "complete" : status ?? previous?.status ?? "in-progress";
      const body = draft === undefined ? previous?.draft ?? null : JSON.stringify(draft);
      const updatedAt = draft === undefined && previous ? previous.updatedAt : Date.now();
      writeActivity.run(lessonId, activityId, next, body, outcome ?? previous?.outcome ?? null, updatedAt);
      return decodeActivity(selectActivity.get(lessonId, activityId));
    },
    celebrate: (courseId, chapterId) => claimCelebration.run(courseId, chapterId).changes > 0,
    celebrations: courseId => selectCelebrations.all(courseId).map(({ chapterId }) => chapterId),
    quizResults: courseId => selectQuizResults.all(courseId),
    quizTotals: courseIds => quizTotals.get(JSON.stringify(courseIds)),
    quiz: (courseId, ids, purpose) => decodeQuiz(selectQuiz.get(courseId, quizScope(ids), purpose)),
    quizByActivity: (lessonId, activityId) => decodeQuiz(findQuiz.get(lessonId, activityId)),
    quizDraft(courseId, lessonId, sessionId) {
      const row = selectQuizDraft.get(courseId, lessonId, sessionId);
      return row ? { draft: JSON.parse(row.draft), updatedAt: row.updatedAt } : {};
    },
    saveQuizDraft(courseId, lessonId, sessionId, draft) {
      writeQuizDraft.run(courseId, lessonId, sessionId, JSON.stringify(draft), Date.now());
      return selectQuizDraft.get(courseId, lessonId, sessionId).updatedAt;
    },
    saveQuiz(lesson, activity, options, lessonIds) {
      const { englishStudyPurpose, ...settings } = options;
      return writeQuiz.run(activity.id, lesson.courseId, lesson.id, quizScope(lessonIds), englishStudyPurpose,
        JSON.stringify(activity), JSON.stringify(settings), Date.now()).changes > 0;
    },
    recordQuizResult(lesson, chapterId, { sessionId, purpose, questions }, evidence = []) {
      const { id: lessonId, courseId } = lesson;
      const quiz = selectQuizSession.get(courseId, sessionId);
      if (!quiz || quiz.purpose !== purpose || !JSON.parse(quiz.lessonIds).includes(lessonId) ||
        questions > JSON.parse(quiz.settings).questionCount) return null;
      db.exec("BEGIN IMMEDIATE");
      try {
        const recorded = writeQuizResult.run(courseId, sessionId, chapterId, purpose, questions).changes > 0;
        if (recorded) for (const item of evidence) recordEvidence(lesson, { id: sessionId }, item);
        db.exec("COMMIT");
        return recorded;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    recordEvidence,
    memory: (language = "en") => recentEvidence(language, 48),
    review: (language = "en") => englishReviewSummary(recentEvidence(language, 512), Date.now()),
    editNote: (id, note, language = "en") => noteEvidence.run(note, id, language).changes > 0,
    forget(id, language = "en") {
      const match = selectFingerprint.get(id, language);
      if (!match) return false;
      db.exec("BEGIN IMMEDIATE");
      try {
        writeForgotten.run(match.fingerprint);
        const removed = forgetEvidence.run(id, language).changes > 0;
        db.exec("COMMIT");
        return removed;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
