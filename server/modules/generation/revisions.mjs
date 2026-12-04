import { courseRevisionApplySchema, courseRevisionPreviewSchema, outlineSchema, scenePlanSchema } from "../../../shared/contracts/course.ts";
import { readBody, responseSignal, sendJson } from "../../http/transport.mjs";
import { buildCourseRevisionPrompt, courseOutlineAvailabilityIssue, readCourseOutline } from "./prompts.mjs";
import { isScenePlanAvailable } from "../practice/interactionAvailability.mjs";
import { applySubjectProfile } from "../subjects/index.mjs";

function sameCourse(store, id) {
  const course = store.course(id);
  return course ? store.courseView(course.id) : null;
}

function unavailable(view) {
  return view.build && (["queued", "building", "waiting"].includes(view.build.state) ||
    (!Array.isArray(view.build.options.revision) && view.build.outline && view.build.ready < view.build.outline.lessons.length));
}

export async function reviseCourse({ id, action, request, response, registry, store, courseWorker, shutdownSignal, codeRunner }) {
  const input = action === "apply" ? courseRevisionApplySchema.parse(await readBody(request, 152_000)) :
    courseRevisionPreviewSchema.parse(await readBody(request));
  const view = sameCourse(store, id);
  if (!view) return sendJson(response, 404, { error: "This course is unavailable." });
  const { course } = view;
  const lessons = view.lessons.toReversed();
  if (action === "apply") {
    const duplicate = store.builds.get(input.requestId);
    if (duplicate) return duplicate.courseId === course.id && Array.isArray(duplicate.options.revision)
      ? sendJson(response, 202, { course, build: duplicate })
      : sendJson(response, 409, { error: "This revision request is already in use." });
    if (unavailable(view)) return sendJson(response, 409, { error: "Finish building the course before revising it." });
    if (courseOutlineAvailabilityIssue(input.plan)) {
      return sendJson(response, 400, { error: "The available tools changed. Preview the changes again." });
    }
    const ids = new Set(input.targets.map(({ id }) => id));
    const inOrder = lessons.filter(({ id }) => ids.has(id));
    if (inOrder.length !== ids.size || !input.targets.every((target, index) =>
      inOrder[index].id === target.id && store.read(target.id)?.version === target.version)) {
      return sendJson(response, 409, { error: "The course changed. Preview these edits again." });
    }
    const selection = registry.selectionFor(view.build?.options, view.build?.provider);
    const all = ids.size === lessons.length;
    const outline = applySubjectProfile({
      ...input.plan, title: all ? input.plan.title : course.title,
      goal: (all ? input.plan.goal : course.goal) || input.plan.goal,
      subject: undefined, references: undefined, memory: undefined,
    }, course.subjectModule, course.teachingLanguage);
    const { build, busy } = store.builds.enqueue({ id: input.requestId, courseId: course.id, question: input.instruction,
      provider: selection.provider, options: { ...selection, depth: view.build?.options.depth, difficulty: view.build?.options.difficulty,
        language: course.teachingLanguage,
        research: view.build?.options.research, revision: input.targets }, outline }, course);
    if (busy || build.courseId !== course.id || !Array.isArray(build.options.revision)) {
      return sendJson(response, 409, { error: "This course already has changes in progress." });
    }
    sendJson(response, 202, { course: store.course(course.id), build });
    courseWorker.wake();
    return true;
  }

  if (unavailable(view)) return sendJson(response, 409, { error: "Finish building the course before revising it." });
  const ids = new Set(input.lessonIds);
  const selected = lessons.filter(({ id }) => ids.has(id)).map(({ id }) => store.read(id));
  if (selected.length !== ids.size) return sendJson(response, 400, { error: "Choose ready lessons in this course." });
  const current = {
    title: course.title.slice(0, 95),
    goal: course.goal || course.title,
    subject: course.subject ?? undefined,
    subjectModule: course.subjectModule ?? undefined,
    language: course.teachingLanguage,
    lessons: selected.map((lesson) => {
      const scenePlan = scenePlanSchema.safeParse(lesson.scenePlan);
      return { title: lesson.title, objective: lesson.objective || lesson.title, practiceBrief: lesson.practiceBrief,
        scenePlan: scenePlan.success && isScenePlanAvailable(scenePlan.data) ? scenePlan.data : undefined, nextStep: lesson.nextStep || undefined };
    }),
  };
  const signal = responseSignal(response, shutdownSignal, AbortSignal.timeout(100_000));
  try {
    const selection = registry.selectionFor(view.build?.options, view.build?.provider);
    const all = selected.length === lessons.length;
    const path = lessons.map(({ id, title, objective }, index) => ({ number: index + 1, title, selected: ids.has(id), objective: objective.slice(0, 150) }));
    const compilerLanguages = await codeRunner?.languagesFor(`${course.title} ${course.goal}`) ?? [];
    const prompt = buildCourseRevisionPrompt(current, path, selected.map(({ body }) => body.slice(0, selected.length > 12 ? 420 : 1050)),
      input.instruction, all, view.build?.options, compilerLanguages);
    const raw = await registry.generate(selection, "course-plan", prompt, () => {}, { signal, maxOutputTokens: 12_000 });
    signal.throwIfAborted();
    const plan = readCourseOutline(raw);
    const result = plan && outlineSchema.safeParse(applySubjectProfile({ ...plan, title: all ? plan.title : current.title, goal: all ? plan.goal : current.goal,
      references: undefined, memory: undefined, subject: undefined }, current.subjectModule, current.language));
    if (!result?.success || result.data.lessons.length !== selected.length) {
      return sendJson(response, 502, { error: "The proposal didn’t cover the lessons you selected. Try previewing it again." });
    }
    return sendJson(response, 200, { plan: result.data, targets: selected.map(({ id, version }) => ({ id, version })) });
  } catch {
    if (response.destroyed) return true;
    return sendJson(response, 502, { error: "The tutor couldn’t finish the proposal. Try again." });
  }
}
