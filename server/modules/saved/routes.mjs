import { saveItemSchema, savedEditSchema } from "../../../shared/contracts/study.ts";
import { englishNotebookEncounterSchema, englishNotebookSaveSchema, englishNotebookTextPresent,
  isEnglishNotebookCourse, studyLanguageForCourse } from "../../../shared/contracts/englishNotebook.ts";
import { lessonSections } from "../../../shared/practice/lessonSections.ts";
import { englishLessonParts } from "../../../shared/practice/englishLessonBlocks.ts";
import { readBody, sendJson } from "../../http/transport.mjs";
import { interactionModuleEnabled } from "../practice/interactionAvailability.mjs";

export const englishNotebookAvailable = course => interactionModuleEnabled("language") && isEnglishNotebookCourse(course);

export function savedRoutes({ request, response, url, store }) {
  const notebook = url.pathname.match(/^\/api\/course\/([^/]+)\/english-notebook(?:\/([^/]+))?$/);
  if (notebook) return handleNotebook(notebook);
  const match = url.pathname.match(/^\/api\/course\/([^/]+)\/saved(?:\/([^/]+))?$/);
  if (!match) return false;
  return handle();

  async function handle() {
    const course = store.course(decodeURIComponent(match[1]));
    if (!course) return sendJson(response, 404, { error: "Open an available course." });
    const id = match[2] ? decodeURIComponent(match[2]) : null;
    const method = request.method;
    const saved = store.saved;
    if (method === "GET" && !id) return sendJson(response, 200, { items: saved.list(course.id), englishNotebook: englishNotebookAvailable(course) });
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
      return sendJson(response, 201, { item: saved.save(lesson, { ...input, category: input.kind === "practice" ? "practice" : "note" }, activity) });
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

  async function handleNotebook(match) {
    const course = store.course(decodeURIComponent(match[1]));
    if (!englishNotebookAvailable(course)) return sendJson(response, 404, { error: "The language notebook is unavailable for this course." });
    const language = studyLanguageForCourse(course);
    const action = match[2] ? decodeURIComponent(match[2]) : null;
    const repo = store.saved.english;
    if (request.method === "GET" && !action) return sendJson(response, 200, { language, entries: repo.list(language) });
    if (request.method === "DELETE" && action) return sendJson(response, 200, { removed: repo.remove(action, language) });
    if (request.method !== "POST" || (action && action !== "encounter")) return false;
    const body = await readBody(request, 9000);
    const input = action === "encounter" ? englishNotebookEncounterSchema.parse(body) : englishNotebookSaveSchema.parse(body);
    const lesson = store.read(input.lessonId);
    if (!lesson || lesson.courseId !== course.id) return sendJson(response, 404, { error: "This lesson is unavailable." });
    if ("entries" in input) {
      const sections = new Map(lessonSections(lesson.body).map(section => [section.id, section.body]));
      const actual = input.entries.filter(item => {
        const activity = /^activity-(\d+)$/.exec(item.blockId ?? "");
        const recipe = activity ? lesson.activities[Number(activity[1])]?.recipe : null;
        const text = recipe ? [recipe.term, ...(recipe.bookmarks ?? []).map(bookmark => bookmark?.term)].join("\n") :
          sections.get(item.blockId) ?? lesson.body;
        return englishNotebookTextPresent(text, item.text, language) || (item.kind === "pattern" && englishLessonParts(text)
          .some(block => (block.kind === "pattern" || block.kind === "study") && englishNotebookTextPresent(block.pattern, item.text, language)));
      });
      if (actual.length) repo.encounter(course, lesson, actual);
      response.writeHead(204, { "Cache-Control": "no-store" });
      response.end();
      return true;
    }
    return sendJson(response, 201, { entry: repo.save(course, lesson, input) });
  }
}
