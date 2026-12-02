import { randomUUID } from "node:crypto";

export function createStudyRecords(db) {
  const events = db.prepare("SELECT id,kind,course_id AS courseId,lesson_id AS lessonId FROM generation_events WHERE id>? ORDER BY id LIMIT 150");
  const eventCursor = db.prepare("SELECT coalesce(max(id),0) AS id FROM generation_events");
  const evidence = db.prepare(`SELECT id,lesson AS lessonId,skill,question,answer,correct,help,misconception,created
    FROM attempts WHERE course_id=? ORDER BY id DESC LIMIT 30`);
  const proposals = db.prepare(`SELECT id,course_id AS courseId,lesson_id AS lessonId,title,reason,evidence AS evidenceIds,state,job_id AS jobId,created
    FROM learning_proposals WHERE course_id=? ORDER BY created DESC LIMIT 20`);
  const proposed = db.prepare(`INSERT INTO learning_proposals(id,course_id,lesson_id,title,reason,evidence,state,created)
    VALUES(?,?,?,?,?,?,'pending',?)`);
  const change = db.prepare("UPDATE learning_proposals SET state=?,job_id=? WHERE course_id=? AND id=? AND state='pending'");
  const usage = db.prepare(`INSERT INTO model_usage(task,provider,model,input_tokens,output_tokens,cached_input_tokens,input_bytes,duration_ms,first_output_ms,succeeded,created)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  const usageByTask = db.prepare(`SELECT task,provider,model,count(*) AS calls,sum(succeeded) AS successes,
    sum(input_tokens) AS inputTokens,sum(output_tokens) AS outputTokens,sum(cached_input_tokens) AS cachedInputTokens,
    sum(input_bytes) AS inputBytes,round(avg(duration_ms)) AS averageMs,round(avg(first_output_ms)) AS firstOutputMs
    FROM model_usage GROUP BY task,provider,model ORDER BY task,provider,model`);
  const courseProposals = (courseId) => proposals.all(courseId).map((row) => ({ ...row, evidenceIds: JSON.parse(row.evidenceIds) }));
  return {
    events: { after: (id) => events.all(id), current: () => eventCursor.get().id },
    evidence: (courseId) => evidence.all(courseId).map((row) => ({ ...row, correct: Boolean(row.correct) })),
    proposals: courseProposals,
    propose(courseId, lessonId, title, reason, ids) {
      const pending = courseProposals(courseId).find((item) => item.state === "pending" && item.lessonId === lessonId && item.title === title);
      if (pending) return pending;
      const value = { id: randomUUID(), courseId, lessonId, title, reason, evidenceIds: ids, state: "pending", jobId: null, created: Date.now() };
      proposed.run(value.id, courseId, lessonId, title, reason, JSON.stringify(ids), value.created);
      return value;
    },
    changeProposal: (courseId, id, state, jobId = null) => change.run(state, jobId, courseId, id).changes > 0,
    usage: {
      record: (m) => usage.run(m.task,m.provider,m.model,m.inputTokens ?? null,m.outputTokens ?? null,m.cachedInputTokens ?? null,
        m.inputBytes,m.durationMs,m.firstOutputMs ?? null,Number(m.succeeded),Date.now()),
      summary: () => usageByTask.all(),
    },
  };
}
