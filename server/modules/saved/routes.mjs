import { saveItemSchema, savedEditSchema } from "../../../shared/contracts/study.ts";
import { readBody, sendJson } from "../../http/transport.mjs";

export function savedRoutes({ request, response, url, store }) {
  const match = url.pathname.match(/^\/api\/course\/([^/]+)\/saved(?:\/([^/]+))?$/);
  if (!match) return false;
  return handle();

  async function handle() {
    const course = store.course(decodeURIComponent(match[1]));
    if (!course) return sendJson(response, 404, { error: "Open an available course." });
    const id = match[2] ? decodeURIComponent(match[2]) : null;
    const method = request.method;
    const saved = store.saved;
    if (method === "GET" && !id) return sendJson(response, 200, { items: saved.list(course.id) });
    if (method === "GET" && id) {
      const item = saved.get(course.id, id);
      return sendJson(response, item ? 200 : 404, item ? { item, activity: saved.activity(item) } : { error: "This saved item is unavailable." });
    }
    if (method === "POST" && !id) {
      const input = saveItemSchema.parse(await readBody(request, 40_000));
      const lesson = store.read(input.lessonId);
      if (!lesson || lesson.courseId !== course.id) return sendJson(response, 404, { error: "This lesson is unavailable." });
      const activity = input.kind === "practice" ? (input.activityId ? lesson.activities.find((value) => value.id === input.activityId) :
        lesson.activities[input.activityIndex ?? 0]) : null;
      if (input.kind === "practice" && !activity) return sendJson(response, 409, { error: "Open the latest practice before saving it." });
      if (input.kind !== "practice" && !input.excerpt) return sendJson(response, 400, { error: "Choose text or a section to save." });
      return sendJson(response, 201, { item: saved.save(lesson, input, activity) });
    }
    if (method === "PATCH" && id) {
      const item = saved.edit(course.id, id, savedEditSchema.parse(await readBody(request)));
      return sendJson(response, item ? 200 : 404, item ? { item } : { error: "This saved item is unavailable." });
    }
    if (method === "DELETE" && id) {
      return sendJson(response, 200, { removed: saved.remove(course.id, id) });
    }
    return false;
  }
}
