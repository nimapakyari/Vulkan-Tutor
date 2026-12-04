export function createProgrammingAssessments(db) {
  const read = db.prepare("SELECT session FROM programming_assessments WHERE course_id=? AND chapter_id=? AND version=?");
  const insert = db.prepare(`INSERT INTO programming_assessments(course_id,chapter_id,version,revision,session)
    VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING`);
  const update = db.prepare(`UPDATE programming_assessments SET revision=?,session=?
    WHERE course_id=? AND chapter_id=? AND version=? AND revision=?`);
  return {
    read(courseId, chapterId, version) {
      const row = read.get(courseId, chapterId, version);
      return row && JSON.parse(row.session);
    },
    save(courseId, chapterId, version, session) {
      const value = JSON.stringify(session);
      const result = session.revision === 1 ? insert.run(courseId, chapterId, version, 1, value) :
        update.run(session.revision, value, courseId, chapterId, version, session.revision - 1);
      return result.changes === 1;
    },
  };
}
