export function initializeCourseBuilds(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS course_builds (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      provider TEXT NOT NULL,
      previous_id TEXT,
      previous_activity INTEGER,
      state TEXT NOT NULL CHECK (state IN ('queued','building','complete','failed','stopped')),
      message TEXT NOT NULL,
      preview_title TEXT NOT NULL DEFAULT '',
      preview_body TEXT NOT NULL DEFAULT '',
      outline TEXT NOT NULL DEFAULT '',
      ready INTEGER NOT NULL DEFAULT 0,
      result_id TEXT,
      owner TEXT,
      lease_until INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS latest_course_build ON course_builds(course_id);
    CREATE UNIQUE INDEX IF NOT EXISTS one_live_course_build ON course_builds(course_id) WHERE state IN ('queued','building');
  `);
}

const attendance = 45_000;
export const pacedBuildWaiting = "b.paced=1 AND b.finish_in_background=0 AND b.state IN ('queued','building') AND " +
  "(b.active_until <= unixepoch('subsec')*1000 OR (b.state='queued' AND b.ready>=b.target_ready AND b.practice_ready>=b.ready))";

export function createCourseBuildStore(db) {
  const fields = "id,course_id AS courseId,question,provider,previous_id AS previousId,previous_activity AS previousActivity," +
    "state,message,preview_title AS previewTitle,preview_body AS previewBody,result_id AS resultId,ready,outline,options," +
    "paced,target_ready AS targetReady,practice_ready AS practiceReady,active_until AS activeUntil,finish_in_background AS finishInBackground";
  const byId = db.prepare("SELECT " + fields + " FROM course_builds WHERE id=?");
  const latest = db.prepare("SELECT " + fields + " FROM course_builds WHERE course_id=? ORDER BY rowid DESC LIMIT 1");
  const references = db.prepare("SELECT DISTINCT value FROM course_builds, json_each(CASE WHEN json_valid(outline) THEN outline ELSE '{}' END, '$.references') " +
    "WHERE course_id=? AND outline<>'' ORDER BY course_builds.rowid DESC LIMIT 24");
  const active = db.prepare("SELECT id FROM course_builds WHERE course_id=? AND state IN ('queued','building')");
  const insertCourse = db.prepare("INSERT INTO courses(id,title,updated,parent_course_id) VALUES(?,?,?,?)");
  const insertBuild = db.prepare("INSERT INTO course_builds(id,course_id,question,provider,previous_id,previous_activity,options,outline,paced,target_ready,active_until,state,message) " +
    "VALUES(?,?,?,?,?,?,?,?,?,?,?,'queued','In queue')");
  const renameDraft = db.prepare("UPDATE courses SET title=? WHERE id=? AND NOT EXISTS (SELECT 1 FROM lessons WHERE course_id=?)");
  const saveOutline = db.prepare("UPDATE course_builds SET outline=?,message='Writing the first lesson' " +
    "WHERE id=? AND owner=? AND state='building' AND outline=''");
  const eligible = "(state='queued' OR (state='building' AND lease_until<=?)) AND " +
    "(paced=0 OR finish_in_background=1 OR (active_until>? AND (ready<target_ready OR practice_ready<ready OR ready=json_array_length(outline,'$.lessons'))))";
  const next = db.prepare(`SELECT id FROM course_builds WHERE ${eligible} ORDER BY rowid LIMIT 1`);
  const claim = db.prepare("UPDATE course_builds SET state='building', message=CASE WHEN paced=0 THEN 'Planning the lessons' " +
    "ELSE 'Preparing the next lesson' END, owner=?,lease_until=? WHERE id=? AND " + eligible);
  const renew = db.prepare("UPDATE course_builds SET lease_until=? WHERE id=? AND owner=? AND state='building' " +
    "AND (paced=0 OR finish_in_background=1 OR active_until>?)");
  const progress = db.prepare("UPDATE course_builds SET message=?,preview_title=coalesce(?,preview_title),preview_body=coalesce(?,preview_body) " +
    "WHERE id=? AND owner=? AND state='building'");
  const record = db.prepare("UPDATE course_builds SET ready=ready+1,result_id=coalesce(result_id,?),state=?,message=?,preview_title='',preview_body='' " +
    "WHERE id=? AND course_id=? AND owner=? AND state='building' AND ready=?");
  const finish = db.prepare("UPDATE course_builds SET state='complete',message='',owner=NULL,lease_until=0 " +
    "WHERE id=? AND owner=? AND state='building' AND ready=json_array_length(outline,'$.lessons')");
  const release = db.prepare("UPDATE course_builds SET state='queued',message='In queue',owner=NULL,lease_until=0 " +
    "WHERE id=? AND owner=? AND state='building'");
  const wait = db.prepare("UPDATE course_builds SET state='queued',message='Open the latest lesson to continue',owner=NULL,lease_until=0 " +
    "WHERE id=? AND owner=? AND state='building'");
  const settlePractice = db.prepare("UPDATE course_builds SET practice_ready=? WHERE id=? AND owner=? AND state='building' AND ready=?");
  const attend = db.prepare("UPDATE course_builds SET active_until=?,target_ready=max(target_ready,min(?,json_array_length(outline,'$.lessons'))) " +
    "WHERE id=? AND paced=1 AND finish_in_background=0 AND state IN ('queued','building')");
  const leave = db.prepare("UPDATE course_builds SET active_until=0,message='Paused while you’re away' WHERE id=? AND paced=1 " +
    "AND finish_in_background=0 AND state IN ('queued','building') AND active_until>0");
  const finishAll = db.prepare("UPDATE course_builds AS current SET finish_in_background=1,target_ready=json_array_length(outline,'$.lessons')," +
    "state=CASE WHEN state IN ('failed','stopped') THEN 'queued' ELSE state END,message='Building all lessons' " +
    "WHERE id=? AND paced=1 AND ((finish_in_background=0 AND state IN ('queued','building')) OR state IN ('failed','stopped')) " +
    "AND id=(SELECT id FROM course_builds WHERE course_id=current.course_id ORDER BY rowid DESC LIMIT 1)");
  const fail = db.prepare("UPDATE course_builds SET state='failed',message=?,owner=NULL,lease_until=0 WHERE id=? AND owner=? AND state='building'");
  const stop = db.prepare("UPDATE course_builds SET state='stopped',message='Build stopped',owner=NULL,lease_until=0 WHERE id=? " +
    "AND state IN ('queued','building')");
  const retry = db.prepare("UPDATE course_builds SET state='queued',message='In queue',owner=NULL,lease_until=0,active_until=? WHERE id=? " +
    "AND state IN ('failed','stopped') AND id=(SELECT id FROM course_builds WHERE course_id=? ORDER BY rowid DESC LIMIT 1) " +
    "AND NOT EXISTS (SELECT 1 FROM course_builds WHERE course_id=? AND state IN ('queued','building'))");
  const decode = (row) => row && { ...row, outline: row.outline ? JSON.parse(row.outline) : null, options: JSON.parse(row.options) };
  const display = (row) => {
    const job = decode(row);
    if (job?.paced && !job.finishInBackground && ["queued", "building"].includes(job.state)) {
      if (job.activeUntil <= Date.now()) return { ...job, state: "waiting", message: "Paused while you’re away" };
      if (job.state === "queued" && job.ready >= job.targetReady && job.practiceReady >= job.ready) {
        return { ...job, state: "waiting", message: "Open the latest lesson to continue" };
      }
    }
    return job;
  };
  return {
    get: (id) => display(byId.get(id)),
    latest: (id) => display(latest.get(id)),
    references: (id) => references.all(id).map(({ value }) => JSON.parse(value)),
    enqueue({ id, courseId, question, provider, previousId = null, previousActivity = null, parentCourseId = null, options = {}, outline }, existing) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const duplicate = byId.get(id);
        if (duplicate) {
          db.exec("COMMIT");
          return { build: display(duplicate) };
        }
        if (existing && active.get(courseId)) {
          db.exec("COMMIT");
          return { busy: true };
        }
        if (!existing) {
          const brief = question.replace(/\s+/g, " ").trim();
          const title = brief.length > 74 ? brief.slice(0, 73).trimEnd() + "…" : brief;
          insertCourse.run(courseId, outline?.title ?? title, Date.now(), parentCourseId);
        }
        const paced = Boolean(outline && !options.revision);
        insertBuild.run(id, courseId, question, provider, previousId, previousActivity, JSON.stringify(options),
          outline ? JSON.stringify(outline) : "", Number(paced), paced ? 1 : 0, paced ? Date.now() + attendance : 0);
        db.exec("COMMIT");
        return { build: decode(byId.get(id)) };
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    take(owner, now, until) {
      const candidate = next.get(now, now);
      if (!candidate || !claim.run(owner, until, candidate.id, now, now).changes) return null;
      return decode(byId.get(candidate.id));
    },
    renew: (id, owner, until) => renew.run(until, id, owner, Date.now()).changes > 0,
    progress: (job, owner, message, { title = null, body = null } = {}) =>
      progress.run(message, title, body, job.id, owner),
    plan(job, owner, outline) {
      if (!saveOutline.run(JSON.stringify(outline), job.id, owner).changes) return false;
      renameDraft.run(outline.title, job.courseId, job.courseId);
      return true;
    },
    record: (job, courseId, lessonId) => record.run(lessonId, job.finished ? "complete" : "building",
      job.finished ? "" : job.message ?? "Writing the next lesson", job.id, courseId, job.owner, job.index).changes > 0,
    finish: (id, owner) => finish.run(id, owner).changes > 0,
    renameDraft: (id, title) => renameDraft.run(title, id, id),
    wait: (id, owner) => wait.run(id, owner),
    settlePractice: (id, owner, ready) => settlePractice.run(ready, id, owner, ready).changes > 0,
    attend: (id, position) => attend.run(Date.now() + attendance, position + 1, id).changes > 0,
    leave: (id) => leave.run(id).changes > 0,
    finishAll: (id) => finishAll.run(id).changes > 0,
    fail: (id, owner, message) => fail.run(message, id, owner),
    release: (id, owner) => release.run(id, owner),
    stop: (id) => stop.run(id).changes > 0,
    retry(id) {
      const job = byId.get(id);
      return Boolean(job && retry.run(Date.now() + attendance, id, job.courseId, job.courseId).changes);
    },
  };
}
