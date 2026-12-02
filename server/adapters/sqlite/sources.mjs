import { randomUUID } from "node:crypto";

export function normalizeSource(text) {
  return text.normalize("NFKC").toLowerCase();
}

export function createSourceRepository(db) {
  const list = db.prepare("SELECT id,name,kind,pages,created FROM course_sources WHERE course_id=? ORDER BY created DESC");
  const insert = db.prepare("INSERT INTO course_sources(id,course_id,name,kind,pages,created) VALUES(?,?,?,?,?,?)");
  const passage = db.prepare("INSERT INTO source_passages(source_id,page,part,body,normalized) VALUES(?,?,?,?,?)");
  const find = db.prepare(`SELECT s.id,s.name,s.kind,p.page,p.part,substr(p.body,1,1100) AS excerpt
    FROM source_search JOIN source_passages p ON p.id=source_search.rowid JOIN course_sources s ON s.id=p.source_id
    WHERE source_search MATCH ? AND s.course_id=? ORDER BY bm25(source_search),p.id LIMIT ?`);
  const first = db.prepare(`SELECT s.id,s.name,s.kind,p.page,p.part,substr(p.body,1,1100) AS excerpt
    FROM source_passages p JOIN course_sources s ON s.id=p.source_id WHERE s.course_id=? ORDER BY s.created DESC,p.id LIMIT ?`);
  const location = db.prepare(`SELECT s.id,s.name,s.kind,p.page,p.part,p.body
    FROM source_passages p JOIN course_sources s ON s.id=p.source_id WHERE s.course_id=? AND s.id=? AND p.page=? AND p.part=?`);
  const remove = db.prepare("DELETE FROM course_sources WHERE course_id=? AND id=?");
  return {
    list: (courseId) => list.all(courseId),
    get: (courseId, id, page, part) => location.get(courseId, id, page, part),
    remove: (courseId, id) => remove.run(courseId, id).changes > 0,
    add(courseId, name, kind, pages) {
      const source = { id: randomUUID(), name, kind, pages: pages.length, created: Date.now() };
      db.exec("BEGIN IMMEDIATE");
      try {
        insert.run(source.id, courseId, name, kind, source.pages, source.created);
        for (const [index, text] of pages.entries()) {
          for (let offset = 0, part = 1; offset < text.length; offset += 900, part++) {
            const body = text.slice(offset, offset + 1100).trim();
            if (body) passage.run(source.id, index + 1, part, body, normalizeSource(body));
          }
        }
        db.exec("COMMIT");
        return source;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    search(courseId, query, limit = 4) {
      const tokens = [...new Set(normalizeSource(query).match(/[\p{L}\p{N}]{3,35}/gu) ?? [])].slice(0, 14);
      const hits = tokens.length ? find.all(tokens.map((token) => `"${token}"`).join(" OR "), courseId, limit) : [];
      return hits.length ? hits : first.all(courseId, Math.min(limit, 2));
    },
  };
}
