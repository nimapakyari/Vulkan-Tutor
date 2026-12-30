import { backupForLive, createLiveRepository } from "./liveSessions.mjs";
import { DatabaseSync } from "node:sqlite";
import { migrateCourses, migrateCurriculum } from "./legacyMigrations.mjs";
import { createCourseBuildStore, initializeCourseBuilds, pacedBuildWaiting, stagedChapterBuild } from "./courseBuilds.mjs";
import { migrateStudyFeatures } from "./migrations.mjs";
import { createSavedRepository, lessonVersion } from "./saved.mjs";
import { createSourceRepository } from "./sources.mjs";
import { createStudyRecords } from "./studyRecords.mjs";
import { createEnglishStudyRepository } from "./englishStudy.mjs";
import { englishAssessmentEvidence } from "../../modules/subjects/english/evidence.mjs";
import { createProgrammingAssessments } from "./programmingAssessments.mjs";
import { subjectModuleSchema, subjectModules } from "../../../shared/subjectModules/registry.ts";
import { studyLanguageForCourse } from "../../../shared/contracts/englishNotebook.ts";
import { activeInteractionModules } from "../../../shared/practice/interactionModules.ts";

const skillKey = (value) => value.normalize("NFKC").toLowerCase().replace(/[\s_-]+/g, " ").trim();

function summarizePractice(attempts) {
  const groups = new Map();
  for (const attempt of attempts) {
    const key = skillKey(attempt.skill);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(attempt);
  }

  return [...groups.values()].map((rows) => {
    const distinct = [];
    const questions = new Set();
    for (const row of rows) {
      const question = skillKey(row.question);
      if (questions.has(question)) continue;
      questions.add(question);
      distinct.push(row);
    }
    const latest = distinct.slice(0, 3);
    const misses = rows.filter((row) => !row.correct).length;
    const last = rows[0];
    const steady = latest.length === 3 && latest.every((row) => row.correct && row.help === "none") &&
      new Set(latest.map((row) => row.lesson)).size >= 2;
    let stage = "observed";
    if (steady) stage = "steady";
    else if (last.correct && misses) stage = "improving";
    else if (distinct.filter((row) => !row.correct).length >= 2) stage = "needs_practice";
    else if (misses) stage = "checking";
    return {
      skill: last.skill, attempts: rows.length, misses, correct: rows.length - misses, stage,
      lastId: last.id, lastPractice: last.created,
    };
  });
}

export function createStore(path) {
  const db = new DatabaseSync(path);
  try { backupForLive(db, path); } catch (error) { db.close(); throw error; }
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS lessons (
      id TEXT PRIMARY KEY, question TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
      activities TEXT NOT NULL, created TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY, kind TEXT NOT NULL, note TEXT NOT NULL,
      evidence TEXT NOT NULL, updated TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(kind, note)
    );
    CREATE TABLE IF NOT EXISTS attempts (
      id INTEGER PRIMARY KEY, lesson TEXT NOT NULL, skill TEXT NOT NULL,
      question TEXT NOT NULL, answer TEXT NOT NULL, expected TEXT NOT NULL,
      correct INTEGER NOT NULL, created TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS attempts_skill ON attempts(skill, id);
    CREATE TABLE IF NOT EXISTS learner_profile (
      key TEXT PRIMARY KEY, skill TEXT, summary TEXT NOT NULL, next_step TEXT NOT NULL,
      evidence TEXT NOT NULL, last_evidence INTEGER NOT NULL,
      observed_at INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1
    );
  `);
  migrateCourses(db);
  migrateCurriculum(db);
  initializeCourseBuilds(db);
  migrateStudyFeatures(db);
  const live = createLiveRepository(db);
  const builds = createCourseBuildStore(db);
  const saved = createSavedRepository(db);
  const sources = createSourceRepository(db);
  const records = createStudyRecords(db);
  const englishStudy = createEnglishStudyRepository(db, courseId => studyLanguageForCourse(courseAt(courseId)));
  const programmingAssessments = createProgrammingAssessments(db);
  const courseColumns = "c.id, c.title, c.updated, c.goal, c.resume_lesson_id AS resumeLessonId, c.parent_course_id AS parentCourseId, " +
    "(SELECT json_extract(CASE WHEN json_valid(o.outline) THEN o.outline ELSE '{}' END, '$.subject') FROM course_builds o " +
    "WHERE o.course_id=c.id AND o.outline<>'' ORDER BY o.rowid LIMIT 1) AS subject, " +
    "(SELECT coalesce(json_extract(CASE WHEN json_valid(o.outline) THEN o.outline ELSE '{}' END, '$.subjectModule'),json_extract(o.options,'$.subjectModule')) FROM course_builds o " +
    "WHERE o.course_id=c.id AND json_type(o.options,'$.revision') IS NULL ORDER BY o.rowid LIMIT 1) AS subjectModule, " +
    "(SELECT json_extract(o.options,'$.referenceChapter') FROM course_builds o WHERE o.id=c.id AND o.course_id=c.id) AS referenceChapter, " +
    "(SELECT l.title FROM lessons l WHERE l.id=c.resume_lesson_id AND l.course_id=c.id) AS resumeTitle, " +
    "(SELECT count(*) FROM lessons l WHERE l.course_id=c.id AND coalesce(l.sort_position,l.rowid) <= " +
    "(SELECT coalesce(position.sort_position,position.rowid) FROM lessons position WHERE position.id=c.resume_lesson_id)) AS resumeLessonNumber, " +
    "(SELECT count(*) FROM lessons l WHERE l.course_id=c.id) AS lessonCount, " +
    "(SELECT count(*) FROM lessons l WHERE l.course_id=c.id AND l.completed=1) AS completedLessonCount, " +
    "coalesce((SELECT coalesce(json_extract(CASE WHEN json_valid(o.outline) THEN o.outline ELSE '{}' END,'$.language'),json_extract(o.options,'$.language')) " +
    "FROM course_builds o WHERE o.course_id=c.id AND json_type(o.options,'$.revision') IS NULL ORDER BY o.rowid LIMIT 1), " +
    "(SELECT json_extract(l.scene_plan,'$.language') FROM lessons l WHERE l.course_id=c.id AND l.scene_plan IS NOT NULL ORDER BY l.rowid LIMIT 1), " +
    "'en') AS teachingLanguage, " +
    "(SELECT id FROM lessons l WHERE l.course_id=c.id ORDER BY l.rowid DESC LIMIT 1) AS latestLessonId, " +
    "(SELECT next_step FROM lessons l WHERE l.course_id=c.id ORDER BY l.rowid DESC LIMIT 1) AS nextStep," +
    `b.id AS buildId,CASE WHEN ${pacedBuildWaiting} THEN 'waiting' ELSE b.state END AS buildState,` +
    `CASE WHEN ${pacedBuildWaiting} AND ${stagedChapterBuild}
      THEN 'Ready to build' ELSE b.message END AS buildMessage,b.ready AS buildReady, ` +
    "CASE WHEN b.paced=1 THEN b.practice_ready END AS buildSettled, " +
    "CASE WHEN b.id=c.id AND json_extract(b.options,'$.openAfterChapter')=1 THEN coalesce(" +
    "json_extract(nullif(b.outline,''),'$.chapters[0].lessonCount'),json_extract(nullif(b.outline,''),'$.chapters[0].through')," +
    "json_array_length(nullif(b.outline,''),'$.lessons'),1) END AS buildOpeningTotal, " +
    "(SELECT json_extract(initial.options,'$.lessonExperience') FROM course_builds initial WHERE initial.course_id=c.id ORDER BY initial.rowid LIMIT 1) AS lessonExperience, " +
    "json_extract(b.options,'$.live') AS buildLive, b.finish_in_background AS buildFinishing, " +
    `CASE WHEN NOT b.finish_in_background AND ${stagedChapterBuild} THEN 1 END AS buildChapterMode, ` +
    "CASE WHEN json_type(b.options,'$.revision')='array' THEN 'revision' END AS buildKind, " +
    "CASE WHEN b.outline<>'' THEN json_array_length(b.outline,'$.lessons') END AS buildTotal";
  const courseRows = "SELECT " + courseColumns + " FROM courses c LEFT JOIN course_builds b ON b.id=" +
    "(SELECT id FROM course_builds WHERE course_id=c.id ORDER BY rowid DESC LIMIT 1)";
  const listCourses = db.prepare(courseRows + " ORDER BY c.updated DESC, c.rowid DESC");
  const selectCourse = db.prepare(courseRows + " WHERE c.id=coalesce((SELECT course_id FROM course_aliases WHERE id=?),?)");
  function decodeCourse(row) {
    if (!row?.subjectModule) return row;
    const result = subjectModuleSchema.safeParse(JSON.parse(row.subjectModule));
    const enabled = activeInteractionModules(process.env.ANY_INTERACTION_MODULES);
    const definition = result.success && subjectModules.find(module => module.id === result.data.id);
    return { ...row, subjectModule: definition && enabled.has(definition.interactionModule) ? result.data : null };
  }
  const courseAt = (id) => decodeCourse(selectCourse.get(id, id));
  const courses = () => listCourses.all().map(decodeCourse);
  const upsertCourse = db.prepare("INSERT INTO courses (id,title,updated,goal,resume_lesson_id) VALUES(?,?,?,?,?) " +
    "ON CONFLICT(id) DO UPDATE SET updated=max(updated,excluded.updated), " +
    "resume_lesson_id=CASE WHEN ? THEN coalesce(courses.resume_lesson_id,excluded.resume_lesson_id) ELSE excluded.resume_lesson_id END, " +
    "goal=CASE WHEN goal='' THEN excluded.goal ELSE goal END");
  const courseData = ["attempts", "course_notes", "course_profile", "lessons"].map((table) =>
    db.prepare(`DELETE FROM ${table} WHERE course_id=? OR course_id IN (SELECT id FROM course_aliases WHERE course_id=?)`));
  const deleteAliases = db.prepare("DELETE FROM course_aliases WHERE course_id=?");
  const deleteCourse = db.prepare("DELETE FROM courses WHERE id=?");
  const selectLessons = db.prepare("SELECT id,question,title,objective,created,completed,chapter,next_step AS nextStep,course_id AS courseId FROM lessons WHERE course_id=? ORDER BY coalesce(sort_position,rowid) DESC");
  const selectRecentLessonTitles = db.prepare("SELECT title FROM lessons WHERE course_id=? ORDER BY rowid DESC LIMIT 4");
  const selectLesson = db.prepare("SELECT id,question,title,body,activities,objective,practice_brief AS practiceBrief,scene_plan AS scenePlan,created,completed,chapter,course_id AS courseId,previous_id AS previousId,next_step AS nextStep FROM lessons WHERE id=?");
  const lessonPosition = db.prepare("SELECT count(*) AS position FROM lessons WHERE course_id=? AND coalesce(sort_position,rowid) <= " +
    "(SELECT coalesce(sort_position,rowid) FROM lessons WHERE id=? AND course_id=?)");
  const markCompletion = db.prepare("UPDATE lessons SET completed=? WHERE id=?");
  const selectLatest = db.prepare("SELECT id FROM lessons WHERE course_id=? ORDER BY rowid DESC LIMIT 1");
  const lastSortPosition = db.prepare("SELECT coalesce(max(coalesce(sort_position,rowid)),0) AS position FROM lessons WHERE course_id=?");
  const sortPosition = db.prepare("SELECT coalesce(sort_position,rowid) AS position FROM lessons WHERE id=? AND course_id=?");
  const makeRoomForLesson = db.prepare("UPDATE lessons SET sort_position=coalesce(sort_position,rowid)+1 WHERE course_id=? AND coalesce(sort_position,rowid)>=?");
  const insertLesson = db.prepare("INSERT INTO lessons (id,question,title,body,activities,course_id,previous_id,next_step,objective,practice_brief,scene_plan,chapter,sort_position) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)");
  const insertRevisionDraft = db.prepare("INSERT INTO course_revision_drafts (build_id,position,lesson) VALUES (?,?,?)");
  const revisionDrafts = db.prepare("SELECT lesson FROM course_revision_drafts WHERE build_id=? ORDER BY position");
  const clearRevisionDrafts = db.prepare("DELETE FROM course_revision_drafts WHERE build_id=?");
  const replaceLesson = db.prepare("UPDATE lessons SET title=?,body=?,activities=?,next_step=?,objective=?,practice_brief=?,scene_plan=? WHERE id=? AND course_id=?");
  const reviseCourse = db.prepare("UPDATE courses SET title=?,goal=?,updated=? WHERE id=?");
  const writePractice = db.prepare("UPDATE lessons SET activities=? WHERE id=? AND course_id=?");
  const writePracticePlan = db.prepare("UPDATE lessons SET scene_plan=? WHERE id=? AND course_id=?");
  const readQuiz = db.prepare("SELECT lesson_id AS lessonId, artifact FROM course_quizzes WHERE course_id=?");
  const writeQuiz = db.prepare("INSERT INTO course_quizzes(course_id,lesson_id,artifact) VALUES(?,?,?) " +
    "ON CONFLICT(course_id) DO UPDATE SET lesson_id=excluded.lesson_id,artifact=excluded.artifact");
  const quizColumns = "lesson_id AS lessonId,artifact,lesson_numbers AS selection,question_count AS questionCount,difficulty,format,instruction";
  const readQuizSelection = db.prepare(`SELECT ${quizColumns} FROM course_quiz_selections WHERE course_id=? AND lesson_numbers=?`);
  const readLatestQuiz = db.prepare(`SELECT ${quizColumns} FROM course_quiz_selections WHERE course_id=? ORDER BY updated DESC,rowid DESC LIMIT 1`);
  const quizSelections = db.prepare("SELECT rowid,lesson_numbers AS selection FROM course_quiz_selections WHERE course_id=?");
  const updateQuizSelection = db.prepare("UPDATE course_quiz_selections SET lesson_numbers=? WHERE rowid=?");
  const findQuizActivity = db.prepare(`SELECT ${quizColumns} FROM course_quiz_selections WHERE lesson_id=? AND json_extract(artifact,'$.id')=?`);
  const findLegacyQuizActivity = db.prepare("SELECT lesson_id AS lessonId,artifact FROM course_quizzes WHERE lesson_id=? AND json_extract(artifact,'$.id')=?");
  const writeQuizSelection = db.prepare("INSERT INTO course_quiz_selections(course_id,lesson_id,artifact,lesson_numbers,updated,question_count,difficulty,format,instruction) VALUES(?,?,?,?,?,?,?,?,?) " +
    "ON CONFLICT(course_id,lesson_numbers) DO UPDATE SET lesson_id=excluded.lesson_id,artifact=excluded.artifact,updated=excluded.updated," +
    "question_count=excluded.question_count,difficulty=excluded.difficulty,format=excluded.format,instruction=excluded.instruction");
  const writeResume = db.prepare("UPDATE courses SET resume_lesson_id=? WHERE id=? AND EXISTS (SELECT 1 FROM lessons WHERE id=? AND course_id=?)");
  const questionColumns = "id,question,answer,created,exercise,saved_heading AS savedHeading,json_extract(practice,'$.state') AS practiceState";
  const selectQuestions = db.prepare(`SELECT ${questionColumns} FROM lesson_questions WHERE lesson_id=? ORDER BY rowid DESC LIMIT ?`);
  const courseQuestions = db.prepare(`SELECT ${questionColumns}, lesson_id AS sourceLessonId,
    (SELECT title FROM lessons WHERE id=lesson_id) AS sourceTitle FROM lesson_questions
    WHERE lesson_id IN (SELECT id FROM lessons WHERE course_id=?) ORDER BY rowid`);
  const pastConversation = db.prepare(`SELECT l.title, q.question, q.answer
    FROM lesson_questions q JOIN lessons l ON l.id=q.lesson_id
    WHERE l.course_id=? AND l.id<>? ORDER BY q.rowid DESC LIMIT 20`);
  const selectQuestion = db.prepare(`SELECT ${questionColumns},practice FROM lesson_questions WHERE lesson_id=? AND id=?`);
  const writeQuestionPractice = db.prepare("UPDATE lesson_questions SET practice=? WHERE lesson_id=? AND id=?");
  const findQuestionActivity = db.prepare("SELECT practice FROM lesson_questions WHERE lesson_id=? AND json_extract(practice,'$.activity.id')=?");
  const insertQuestion = db.prepare("INSERT INTO lesson_questions(id,lesson_id,question,answer,created,exercise,saved_heading) VALUES(?,?,?,?,?,?,?)");
  const insertNote = db.prepare("INSERT INTO course_notes (course_id,kind,note,evidence) VALUES (?,?,?,?) ON CONFLICT(course_id,kind,note) DO UPDATE SET evidence=excluded.evidence, updated=datetime('now')");
  const insertAttempt = db.prepare("INSERT INTO attempts (lesson,course_id,skill,question,answer,expected,correct,help,misconception,activity_id) VALUES(?,?,?,?,?,?,?,?,?,?)");
  const selectNotes = db.prepare("SELECT id,kind,note,evidence FROM course_notes WHERE course_id=? ORDER BY updated DESC,id DESC LIMIT 100");
  const selectRecentAttempts = db.prepare(
    "WITH recent AS (SELECT *,row_number() OVER (PARTITION BY lower(replace(skill,'-',' ')) ORDER BY id DESC) AS position " +
    "FROM attempts WHERE course_id=?) " +
    "SELECT id,lesson,skill,question,answer,expected,correct,created,help,misconception FROM recent WHERE position<=12 ORDER BY id DESC LIMIT 1200"
  );
  const selectProfile = db.prepare(
    "SELECT key,skill,summary,next_step AS nextStep,last_evidence AS lastEvidence,revision " +
    "FROM course_profile WHERE course_id=? ORDER BY observed_at DESC LIMIT 100"
  );
  const forgetNote = db.prepare("DELETE FROM course_notes WHERE course_id=? AND id=?");

  function read(id) {
    const lesson = selectLesson.get(id);
    return lesson ? { ...lesson, scenePlan: lesson.scenePlan ? JSON.parse(lesson.scenePlan) : null,
      chapter: lesson.chapter ? JSON.parse(lesson.chapter) : undefined,
      completed: Boolean(lesson.completed), version: lessonVersion(lesson), activities: JSON.parse(lesson.activities) } : null;
  }

  function decodeQuiz(row) {
    if (!row) return null;
    const { artifact, selection, ...details } = row;
    const lessonNumbers = selection?.split(",").map(Number);
    return { ...details, activity: JSON.parse(artifact),
      ...(lessonNumbers && { lessonNumbers, startLesson: lessonNumbers[0], endLesson: lessonNumbers.at(-1) }) };
  }

  function focusedQuizScope(quiz) {
    if (!quiz) return null;
    const courseId = selectLesson.get(quiz.lessonId)?.courseId;
    const lessonNumbers = quiz.lessonIds.map(id => lessonPosition.get(courseId, id, courseId).position).sort((a, b) => a - b);
    return { ...quiz, lessonNumbers, startLesson: lessonNumbers[0], endLesson: lessonNumbers.at(-1) };
  }

  const questions = (lessonId, limit = -1) => selectQuestions.all(lessonId, limit).reverse();

  function memory(courseId) {
    return {
      notes: selectNotes.all(courseId),
      skills: summarizePractice(selectRecentAttempts.all(courseId)),
      evidence: records.evidence(courseId),
      profile: selectProfile.all(courseId),
    };
  }

  function context(courseId, question, previousId, previousActivity, lessonIds) {
    const attempts = selectRecentAttempts.all(courseId);
    const rows = lessonIds ? attempts.filter(({ lesson }) => lessonIds.includes(lesson)) : attempts;
    const latest = selectLatest.get(courseId);
    const candidate = typeof previousId === "string" ? read(previousId) : null;
    const continuation = /^(?:(?:please\s+)?(?:continue|keep going|what(?:'|’)s next|next lesson))[.!?\s]*$/iu.test(question.trim());
    const prior = candidate?.courseId === courseId && !continuation ? candidate : latest ? read(latest.id) : null;
    const selected = Number.isInteger(previousActivity) ? prior?.activities[previousActivity] : null;
    const words = (text) => new Set(skillKey(text).match(/[\p{L}\p{N}]{3,}/gu) ?? []);
    const target = words(question + " " + (prior?.title ?? "") + " " + (selected?.skill ?? ""));
    const relevance = (text) => [...words(text)].filter((word) => target.has(word)).length;
    const dialogue = previousId ? pastConversation.all(courseId, previousId)
      .map(turn => ({ turn, score: relevance(turn.title + " " + turn.question) }))
      .filter(item => item.score > 0).sort((a,b) => b.score - a.score).slice(0, 2)
      .map(({ turn }) => ({ lesson:turn.title, question:turn.question.slice(0,300), answer:turn.answer.slice(0,420) })) : [];
    const weight = { needs_practice: 4, checking: 2, improving: 1, observed: 0, steady: 0 };
    const ranked = summarizePractice(rows).sort((a, b) =>
      (relevance(b.skill) - relevance(a.skill)) * 10 + weight[b.stage] - weight[a.stage]
    ).slice(0, 8);
    const profile = selectProfile.all(courseId).sort((a, b) =>
      relevance((b.skill ?? "") + " " + b.summary) - relevance((a.skill ?? "") + " " + a.summary)
    ).slice(0, 10);
    const recentEvidence = ranked.flatMap(({ skill }) => rows.filter((row) => skillKey(row.skill) === skillKey(skill)).slice(0, 4))
      .sort((a, b) => b.id - a.id).slice(0, 20)
      .map(({ id, skill, question: prompt, answer, expected, correct, help, misconception }) =>
        ({ id, skill, question: prompt, answer, expected, correct: Boolean(correct), help, misconception }));
    return {
      course: courseAt(courseId) ?? null,
      continuation, dialogue, liveEvidence: live.context(courseId),
      explicitNotes: selectNotes.all(courseId).sort((a,b) => relevance(b.note) - relevance(a.note)).slice(0, 12).map(({ kind, note }) => ({ kind, note })),
      learnerProfile: profile,
      skillStages: ranked.map(({ skill, stage, attempts, lastPractice }) => ({ skill, stage, attempts, lastPractice })),
      recentEvidence,
      sourcePassages: sources.search(courseId, question).map((passage) => ({ ...passage, courseId })),
      recentLessons: selectRecentLessonTitles.all(courseId),
      previousLesson: prior ? { id: prior.id, title: prior.title, objective: prior.objective, body: prior.body, nextStep: prior.nextStep } : null,
    };
  }

  function saveLearnerNotes(courseId, request, notes) {
    for (const item of notes) {
      if (!item || !["goal", "preference", "difficulty"].includes(item.kind)) continue;
      const { note, quote } = item;
      if (typeof note !== "string" || !note.trim() || typeof quote !== "string" ||
          quote.trim().length < 5 || !request.includes(quote)) continue;
      insertNote.run(courseId, item.kind, note.trim().slice(0, 280), quote.slice(0, 300));
    }
  }

  function writeLesson(lesson, { notes = [], build, observedAt = Date.now() }) {
    const { id, courseId, question, title, body, activities } = lesson;
    const courseTitle = lesson.courseTitle || title;
    if (build) {
      if (!builds.record(build, courseId, id)) throw new Error("The build no longer owns this course.");
      builds.renameDraft(courseId, courseTitle);
    }
    upsertCourse.run(courseId, courseTitle, observedAt, lesson.courseGoal ?? "", id, Number(Boolean(build)));
    const previousId = lesson.insertAfterLessonId ?? selectLatest.get(courseId)?.id ?? null;
    const anchor = lesson.insertAfterLessonId && sortPosition.get(previousId, courseId);
    if (lesson.insertAfterLessonId && !anchor) throw new Error("The lesson to insert after is no longer available.");
    const position = (anchor?.position ?? lastSortPosition.get(courseId).position) + 1;
    if (anchor) {
      const after = lessonPosition.get(courseId, previousId, courseId).position;
      const moved = quizSelections.all(courseId).flatMap(({ rowid, selection }) => {
        const shifted = selection.split(",").map(Number).map(number => number > after ? number + 1 : number).join(",");
        return shifted === selection ? [] : [{ rowid, shifted }];
      });
      for (const { rowid } of moved) updateQuizSelection.run(`pending:${rowid}`, rowid);
      for (const { rowid, shifted } of moved) updateQuizSelection.run(shifted, rowid);
      makeRoomForLesson.run(courseId, position);
    }
    insertLesson.run(id, question, title, body, JSON.stringify(activities), courseId, previousId,
      lesson.nextStep ?? "", lesson.objective ?? "", lesson.practiceBrief ?? "", lesson.scenePlan ? JSON.stringify(lesson.scenePlan) : null,
      lesson.chapter ? JSON.stringify(lesson.chapter) : null, position);
    saveLearnerNotes(courseId, question, notes);
  }

  function saveLesson(lesson, options = {}) {
    db.exec("BEGIN IMMEDIATE");
    try {
      writeLesson(lesson, options);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function saveChapter(job, owner, lessons) {
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const [index, lesson] of lessons.entries()) {
        writeLesson(lesson, { notes: index === 0 ? job.outline.memory : [], build: { id: job.id, owner, index } });
        for (const activity of lesson.activities) saved.rememberActivity(lesson, activity);
      }
      if (!builds.settlePractice(job.id, owner, lessons.length) || !builds.finish(job.id, owner)) {
        throw new Error("The build no longer owns this chapter.");
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function courseView(id, lessonId, courseThread = false) {
    const course = courseAt(id);
    if (!course) return null;
    const chosen = typeof lessonId === "string" ? read(lessonId) : null;
    const fallback = course.resumeLessonId ? read(course.resumeLessonId) : null;
    const lesson = chosen?.courseId === course.id ? chosen : fallback?.courseId === course.id
      ? fallback : course.latestLessonId ? read(course.latestLessonId) : null;
    const stored = selectLessons.all(course.id);
    const build = builds.latest(course.id) ?? null;
    const followUps = build?.options.revision || build?.options.targetChapter ? builds.previousFollowUps(course.id) : build?.outline?.followUps;
    const ranges = builds.chapterRanges(course.id, build?.id, stored.length);
    const lessons = stored.map((item, index) => {
      const position = stored.length - index - 1;
      const originalChapter = item.chapter ? JSON.parse(item.chapter) : undefined;
      const range = ranges.find(({ start, through }) => position >= start && position < through);
      const chapter = range?.chapter && (!originalChapter || originalChapter.id === range.chapter.id) ? {
        ...range.chapter, position: position - range.start + 1,
      } : originalChapter;
      return { ...item, completed: Boolean(item.completed), chapter };
    });
    const chapters = ranges.map(({ chapter: _chapter, ...range }) => range);
    return { course, build, chapters, followUps, lessons, memory: memory(course.id), references: builds.references(course.id),
      lesson: lesson ? { ...lesson, chapter: lessons.find(item => item.id === lesson.id)?.chapter ?? lesson.chapter,
        questions: courseThread ? courseQuestions.all(course.id) : questions(lesson.id) } : null };
  }

  function courseOutline(courseId) {
    const course = courseAt(courseId);
    if (!course) return null;
    const build = builds.latest(course.id);
    const saved = selectLessons.all(course.id).reverse().map(({ id, title, objective, nextStep }) => ({ id, title, objective: objective || title, nextStep }));
    const upcoming = build?.options.revision ? [] : build?.outline?.lessons.slice(build.ready) ?? [];
    const anchor = saved.findIndex(({ id }) => id === build?.options.targetChapter?.afterLessonId);
    saved.splice(anchor < 0 ? saved.length : anchor + 1, 0, ...upcoming);
    return { title: course.title, goal: course.goal, subject: course.subject, subjectModule: course.subjectModule, lessons: saved };
  }

  function stageRevision(job, owner, index, lesson) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const targets = job.options.revision;
      const finished = index + 1 === targets.length;
      if (!builds.record({ id: job.id, owner, index, finished, message: "Preparing your revisions" }, job.courseId, lesson.id)) {
        throw new Error("The revision no longer owns this course.");
      }
      insertRevisionDraft.run(job.id, index, JSON.stringify(lesson));
      if (finished) {
        const ready = revisionDrafts.all(job.id).map(({ lesson }) => JSON.parse(lesson));
        for (const [position, revised] of ready.entries()) {
          const current = read(revised.id);
          const target = targets[position];
          if (current?.courseId !== job.courseId || target.id !== revised.id || current.version !== target.version) {
            throw new Error("A lesson changed after the revision was previewed.");
          }
          replaceLesson.run(revised.title, revised.body, JSON.stringify(revised.activities),
            revised.nextStep ?? "", revised.objective, revised.practiceBrief ?? "", revised.scenePlan ? JSON.stringify(revised.scenePlan) : null,
            revised.id, job.courseId);
          for (const activity of revised.activities) saved.rememberActivity(revised, activity);
        }
        reviseCourse.run(job.outline.title, job.outline.goal, Date.now(), job.courseId);
        clearRevisionDrafts.run(job.id);
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function removeCourse(id) {
    db.exec("BEGIN IMMEDIATE");
    try {
      for (const remove of courseData) remove.run(id, id);
      deleteAliases.run(id);
      deleteCourse.run(id);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  return {
    recentDiscussion: (lessonId) => questions(lessonId, 3).map(({ question, answer, exercise, savedHeading }, index, turns) => {
      const limit = index === turns.length - 1 ? 5000 : 800;
      const excerpt = question.length <= limit ? question :
        question.slice(0, limit / 2) + "\n[…]\n" + question.slice(-limit / 2);
      return { question: excerpt, answer: answer.slice(0, 1200), exercise: exercise?.slice(0, 300), savedHeading: savedHeading ?? undefined };
    }),
    live, builds, saved, sources, records, programmingAssessments, englishStudy: {
      ...englishStudy,
      quiz: (...args) => focusedQuizScope(englishStudy.quiz(...args)),
      totals(language) {
        const studyCourses = courses().filter(course => course.subjectModule && studyLanguageForCourse(course) === language);
        const quiz = englishStudy.quizTotals(studyCourses.map(course => course.id));
        return {
          courses: studyCourses.length,
          lessonsComplete: studyCourses.reduce((sum, course) => sum + course.completedLessonCount, 0),
          lessonsTotal: studyCourses.reduce((sum, course) => sum + Math.max(course.lessonCount, course.buildTotal ?? 0), 0),
          ...quiz,
        };
      },
      recordEvidence(lesson, activity, report) {
        if (process.env.ANY_ENGLISH_FOCUSED_STUDY === "0" || courseAt(lesson.courseId)?.subjectModule?.id !== "english") return false;
        const evidence = englishAssessmentEvidence(lesson, activity, report);
        return evidence ? englishStudy.recordEvidence(lesson, activity, evidence) : false;
      },
    },
    course: courseAt, courses, courseView, courseOutline, removeCourse, read, saveLesson, saveChapter, stageRevision, memory, context, questions,
    quiz(courseId, lessonNumbers) {
      return decodeQuiz(lessonNumbers ? readQuizSelection.get(courseId, lessonNumbers.join(",")) :
        readLatestQuiz.get(courseId) ?? readQuiz.get(courseId));
    },
    quizForActivity(lessonId, activityId) {
      return focusedQuizScope(englishStudy.quizByActivity(lessonId, activityId)) ??
        decodeQuiz(findQuizActivity.get(lessonId, activityId) ?? findLegacyQuizActivity.get(lessonId, activityId));
    },
    saveQuiz(lesson, activity, lessonNumbers, options, lessonIds) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const scope = lessonIds?.map(id => lessonPosition.get(lesson.courseId, id, lesson.courseId).position).sort((a, b) => a - b) ?? lessonNumbers;
        let written = false;
        if (selectLesson.get(lesson.id) && !scope?.includes(0)) {
          const artifact = JSON.stringify(activity);
          if (options?.englishStudyPurpose && lessonIds?.length) written = englishStudy.saveQuiz(lesson, activity, options, lessonIds);
          else written = (scope ? writeQuizSelection.run(lesson.courseId, lesson.id, artifact, scope.join(","), Date.now(),
              options?.questionCount ?? null, options?.difficulty ?? null, options?.format ?? null, options?.instruction ?? null) :
              writeQuiz.run(lesson.courseId, lesson.id, artifact)).changes > 0;
        }
        db.exec("COMMIT");
        return written;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    savePractice(lesson, activities, scenePlan, expectedActivities) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const current = read(lesson.id);
        const written = current?.version === (lesson.version ?? lessonVersion(lesson)) &&
          (!expectedActivities || JSON.stringify(current.activities) === JSON.stringify(expectedActivities)) &&
          writePractice.run(JSON.stringify(activities), lesson.id, lesson.courseId).changes > 0;
        if (written) {
          if (scenePlan) writePracticePlan.run(JSON.stringify(scenePlan), lesson.id, lesson.courseId);
          for (const activity of activities) saved.rememberActivity(lesson, activity);
        }
        db.exec("COMMIT");
        return written;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    resume: (courseId, lessonId) => writeResume.run(lessonId, courseId, lessonId, courseId).changes > 0,
    lessonPosition: (courseId, lessonId) => lessonPosition.get(courseId, lessonId, courseId).position,
    completeLesson: (lessonId, completed) => markCompletion.run(Number(completed), lessonId).changes > 0,
    saveQuestion(lessonId, turn, notes = [], attempt) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const lesson = read(lessonId);
        if (!lesson) throw new Error("The lesson was removed.");
        insertQuestion.run(turn.id, lessonId, turn.question, turn.answer, turn.created, turn.exercise ?? null, turn.savedHeading ?? null);
        if (attempt) insertAttempt.run(lessonId, lesson.courseId, attempt.skill, attempt.question, attempt.answer,
          attempt.expected, Number(attempt.correct), "unknown", null, attempt.activityId ?? null);
        saveLearnerNotes(lesson.courseId, turn.question, notes);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    question(lessonId, id) {
      const row = selectQuestion.get(lessonId, id);
      return row ? { ...row, practice: row.practice ? JSON.parse(row.practice) : null } : null;
    },
    saveQuestionPractice(lessonId, id, practice) {
      return writeQuestionPractice.run(JSON.stringify(practice), lessonId, id).changes > 0;
    },
    questionActivity(lessonId, id) {
      const row = findQuestionActivity.get(lessonId, id);
      return row ? JSON.parse(row.practice).activity : null;
    },
    attempt: (lesson, courseId, skill, { question, answer, expected, correct, help, misconception, activityId }) =>
      insertAttempt.run(lesson, courseId, skill, question, answer, expected, Number(correct),
        help ?? "unknown", misconception ?? null, activityId ?? null),
    close: () => db.close(),
    forget: (courseId, id) => forgetNote.run(courseId, id),
  };
}
