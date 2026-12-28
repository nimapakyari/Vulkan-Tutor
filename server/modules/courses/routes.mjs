import { readBody, sendJson } from "../../http/transport.mjs";
import { hasLocalVoice } from "../../voice.mjs";
import { sceneBookmarks } from "../practice/sceneBookmarks.mjs";
import { labLayoutMarker, compileSceneRecipe, figurePanelAttribute, hasFigurePanel, isVisualRecipe, tracksEnglishProgress } from "../practice/recipe.mjs";
import { englishProgressAttribute } from "../../../shared/subjectModules/english/study.ts";
import { supportsCompactScene } from "../../../shared/practice/composedProjection.mjs";
import { activityDesign } from "../../../shared/practice/activityDesign.ts";
import { recordCompletedEnglishLesson } from "../saved/englishLessonEvidence.mjs";
import { focusedEnglishStudy } from "../subjects/index.mjs";

const discreteSceneKinds = new Set(["chart", "algorithm-sort", "buffer-trace", "step-motion"]);
const activityDesignMarker = `data-activity-design="${activityDesign.version}"`;
const canvasLayoutMarker = 'data-canvas-layout="object-tools"';

function publicView(view) {
  const lesson = view?.lesson;
  if (!lesson) return view;
  const { count, recipe, recipes } = lesson.scenePlan ?? {};
  const focused = focusedEnglishStudy(view.course?.subjectModule);
  const activities = lesson.activities.map((stored, index) => {
    const activity = isVisualRecipe(stored.recipe?.kind) && !stored.recipe.visual
      ? { ...stored, recipe: { ...stored.recipe, visual: true } } : stored;
    const source = recipes?.[index] ?? (index === 0 ? recipe : undefined);
    if (!source || activity.recipe?.kind !== source.kind) return activity;
    if (!activity.html.includes(activityDesignMarker) || !activity.html.includes(labLayoutMarker(source.kind)) ||
        (focused && tracksEnglishProgress(source.kind) && !activity.html.includes(englishProgressAttribute)) ||
        (source.kind === "canvas" && !activity.html.includes(canvasLayoutMarker)) ||
        (source.kind === "compose" && !activity.html.includes('data-compose-layout="conversation"')) ||
        (source.kind === "language-lab" && !activity.html.includes('data-lab-layout="card-header"')) ||
        (source.kind === "flashcards" && !activity.html.includes('data-deck-control-layout="review"')) ||
        (source.kind === "writing" && !activity.html.includes('data-writing-layout="in-context"')) ||
        (hasFigurePanel(source.kind) && !activity.html.includes(figurePanelAttribute)) ||
        (source.kind === "composed-scene" && (!activity.html.includes('data-composition-layout="adaptive-controls"') ||
          supportsCompactScene(source) && !activity.html.includes('data-composition-frame="adaptive"'))) ||
        (source.kind === "worked" && !activity.html.includes('aria-label="Choose a practice step"')) ||
        (discreteSceneKinds.has(source.kind) && !activity.html.includes("data-scene-step-picker")) ||
        (source.kind === "orbit" && !activity.html.includes("data-scene-quantity"))) {
      try {
        // The layout before explicit intent always exposed movement and the stored palette.
        const legacyCanvas = source.kind === "canvas" && !source.intent && !source.edit && !source.steps &&
          !activity.html.includes('data-canvas-layout="capabilities');
        const recipe = legacyCanvas ? { ...source, tools: undefined, edit: {
          move: true, connect: Boolean(source.tools?.length), add: source.tools,
        } } : source;
        return { ...activity, ...compileSceneRecipe(recipe) };
      }
      catch { return activity; }
    }
    if (activity.recipe?.bookmarks) return activity;
    const bookmarks = sceneBookmarks(source);
    return bookmarks ? { ...activity, recipe: { ...activity.recipe, bookmarks } } : activity;
  });
  return { ...view, lesson: { ...lesson, activities,
    ...(lesson.scenePlan && { scenePlan: { count: count ?? 1 } }) } };
}

export async function courseRoutes({ request, response, url, store, courseWorker, cancelStudy }) {
  const method = request.method;
  const pathname = url.pathname;
  if (method === "GET" && pathname === "/api/bootstrap") {
    const courses = store.courses();
    const preferred = url.searchParams.get("course");
    const lessonId = url.searchParams.get("lesson");
    const selected = preferred ? store.course(preferred) : null;
    const current = selected
      ?? courses.find((course) => course.id === (lessonId ? store.read(lessonId)?.courseId : null))
      ?? courses[0];
    return sendJson(response, 200, {
      courses, view: current ? publicView(store.courseView(current.id, lessonId, url.searchParams.get("thread") === "course")) : null,
      voice: hasLocalVoice, openai: Boolean(process.env.OPENAI_API_KEY),
    });
  }
  if (method === "GET" && /^\/api\/course\/[^/]+$/.test(pathname)) {
    const id = decodeURIComponent(pathname.split("/").pop());
    const view = store.courseView(id, url.searchParams.get("lesson"), url.searchParams.get("thread") === "course");
    return sendJson(response, view ? 200 : 404, publicView(view) ?? { error: "Course unavailable. Choose another course." });
  }
  if (method === "DELETE" && /^\/api\/course\/[^/]+$/.test(pathname)) {
    const course = store.course(decodeURIComponent(pathname.split("/").pop()));
    if (course) {
      store.removeCourse(course.id);
      courseWorker.abortCourse(course.id);
      cancelStudy(course.id);
    }
    return sendJson(response, 200, { courses: store.courses() });
  }
  if (method === "DELETE" && /^\/api\/course\/[^/]+\/memory\/\d+$/.test(pathname)) {
    const [, , , encoded, , id] = pathname.split("/");
    const course = store.course(decodeURIComponent(encoded));
    if (!course) return sendJson(response, 404, { error: "Course unavailable." });
    store.forget(course.id, Number(id));
    return sendJson(response, 200, { memory: store.memory(course.id) });
  }
  if (method === "POST" && pathname === "/api/resume") {
    const { courseId, lessonId } = await readBody(request);
    if (typeof courseId !== "string" || typeof lessonId !== "string" || !store.resume(courseId, lessonId)) {
      return sendJson(response, 404, { error: "This lesson is unavailable." });
    }
    return sendJson(response, 200, { saved: true });
  }
  if (method === "POST" && /^\/api\/lesson\/[^/]+\/completion$/.test(pathname)) {
    const lessonId = decodeURIComponent(pathname.split("/")[3]);
    const { completed } = await readBody(request, 1024);
    if (typeof completed !== "boolean") return sendJson(response, 400, { error: "Choose whether this lesson is complete." });
    if (!store.completeLesson(lessonId, completed)) return sendJson(response, 404, { error: "This lesson is unavailable." });
    const saved = store.read(lessonId);
    const course = saved && store.course(saved.courseId);
    if (completed) {
      try { recordCompletedEnglishLesson(store, course, saved); }
      catch (error) { console.warn("[Vulkan] English notebook evidence:", error.name); }
    }
    return sendJson(response, 200, { completed, completedLessonCount: course?.completedLessonCount });
  }
  return false;
}
