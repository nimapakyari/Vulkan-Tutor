import { beginStream, pollStream, readBody, responseSignal, sendJson } from "../../http/transport.mjs";
import { randomUUID } from "node:crypto";
import { chapterBuildRequestSchema, courseBuildRequestSchema, coursePlanRequestSchema, outlineSchema } from "../../../shared/contracts/course.ts";
import { courseChapters } from "../../../shared/practice/courseChapters.ts";
import { completeCourseChapters } from "../../../shared/course/chapters.ts";
import { courseLengthIssue } from "../../../shared/course/length.ts";
import { streamGenerationEvents } from "../../http/generationEvents.mjs";
import { buildCoursePlanPrompt, courseOutlineAvailabilityIssue, readCourseOutline } from "./prompts.mjs";
import { researchCourse } from "../sources/research.mjs";
import { explicitDocumentURLs } from "../sources/publicDocument.mjs";
import { predecessorContext } from "./context.mjs";
import { enhancePrompt } from "./enhancePrompt.mjs";
import { reviseCourse } from "./revisions.mjs";
import { coursePlanTimeout } from "./planBudget.mjs";
import { prepareLiveOutline } from "./liveCourse.mjs";
import { applySubjectProfile, availableSubjectModules, courseSubjectOptions, focusedEnglishStudy, mergeSubjectReferences, subjectVocabulary } from "../subjects/index.mjs";
import { arrayChapterVersion, referenceArrayChapter } from "../subjects/programming/referenceChapter.mjs";

const planBodyLimit = 192_000;

async function generatePlan({ request, response, registry, store, shutdownSignal, codeRunner }) {
  const { question, options: inputOptions, outline, refinement, parentCourseId } = coursePlanRequestSchema.parse(await readBody(request, planBodyLimit));
  const options = courseSubjectOptions(question, inputOptions, outline ? outline.subjectModule ?? null : undefined, outline?.language);
  const predecessor = predecessorContext(store, parentCourseId);
  if (parentCourseId && !predecessor) return sendJson(response, 404, { error: "The course you want to continue is unavailable." });
  const lessonIndices = refinement?.lessonIndices?.toSorted((a, b) => a - b) ??
    (refinement?.lessonIndex === undefined ? undefined : [refinement.lessonIndex]);
  if (Boolean(outline) !== Boolean(refinement) ||
      lessonIndices?.some((index) => !outline?.lessons[index])) {
    return sendJson(response, 400, { error: "Choose lessons in the current plan." });
  }
  if (outline && courseOutlineAvailabilityIssue(outline)) {
    return sendJson(response, 400, { error: "The available tools changed. Preview a fresh plan for this course." });
  }
  const reference = !options.live && !outline && !parentCourseId && referenceArrayChapter(question, options);
  if (reference) return sendJson(response, 200, { outline: reference.plan });
  let selection;
  try {
    if (options?.provider && options.model) await registry.listModels();
    selection = registry.select(options);
  } catch (error) { return sendJson(response, 422, { error: error.message }); }
  const signal = responseSignal(response, shutdownSignal, AbortSignal.timeout(coursePlanTimeout(options)));
  try {
    const research = {};
    const newSource = refinement && explicitDocumentURLs(refinement.instruction).length;
    const [compilerLanguages, incoming] = await Promise.all([
      codeRunner?.languagesFor(question) ?? [],
      selection.provider === "demo" || (outline?.references?.length && !newSource) ? [] :
        researchCourse(question, { signal, metrics: research, discover: options?.research !== false && !outline?.references?.length,
          programming: options.subjectModule?.id === "programming", suppliedBy: refinement ? [refinement.instruction] : [] }),
    ]);
    const references = mergeSubjectReferences(options.subjectModule, incoming, outline?.references, question);
    signal.throwIfAborted();
    const context = { subjectVocabulary: subjectVocabulary(options.subjectModule, store, question), compilerLanguages };
    const prompt = buildCoursePlanPrompt(question, context, options, outline, refinement && { ...refinement, lessonIndices }, references, predecessor);
    let planIssue;
    for (let attempt = 0; attempt < 2; attempt++) {
      const request = attempt ? prompt + "\nThe first reply did not contain a complete plan. Return one compact :::plan JSON object with the requested lesson count and valid scene kinds. Omit commentary and all optional fields that add no new information." +
        (planIssue ? `\n${planIssue}` : "") : prompt;
      const text = await registry.generate(selection, "course-plan", request, () => {}, { signal, maxOutputTokens: 12_000 });
      signal.throwIfAborted();
      let proposed = readCourseOutline(text, issue => { planIssue = issue; }, {
        positions: lessonIndices, completeChapters: !lessonIndices, courseOptions: outline ? undefined : options,
      });
      if (proposed && lessonIndices) {
        const replacements = proposed.lessons.length === outline.lessons.length
          ? lessonIndices.map((index) => proposed.lessons[index]) : proposed.lessons;
        if (replacements.length !== lessonIndices.length) proposed = null;
        else {
          const lessons = [...outline.lessons];
          lessonIndices.forEach((index, position) => { lessons[index] = replacements[position]; });
          proposed = completeCourseChapters({ ...outline, lessons });
        }
      }
      if (proposed) {
        const validated = outlineSchema.safeParse(applySubjectProfile(proposed, options.subjectModule, options.language));
        planIssue = courseLengthIssue(proposed.lessons.length, options) ?? validated.error?.issues[0]?.message;
        if (validated.success && !planIssue) {
          const result = { ...validated.data, references: references.length ? references : undefined,
            research: "requests" in research ? research : outline?.research };
          return sendJson(response, 200, { outline: options.live ? prepareLiveOutline(result) : result });
        }
      }
    }
    return sendJson(response, 502, { error: "The tutor returned an incomplete plan. Your request is still here." });
  } catch {
    if (response.destroyed) return true;
    if (signal.aborted && signal.reason?.name === "TimeoutError") {
      return sendJson(response, 504, { error: "Planning took longer than expected. Your request is still here." });
    }
    return sendJson(response, 502, { error: "The plan couldn’t finish. Your request is still here." });
  }
}

export async function generationRoutes({ request, response, url, store, registry, courseWorker, shutdownSignal, codeRunner }) {
  const method = request.method;
  const pathname = url.pathname;
  if (method === "GET" && pathname === "/api/providers") return sendJson(response, 200, await registry.listModels());
  if (method === "GET" && pathname === "/api/subject-modules") {
    return sendJson(response, 200, { modules: availableSubjectModules().map(({ id, version }) => ({ id, version,
      ...(focusedEnglishStudy({ id, version }) && { capabilities: { focusedStudy: true } }) })) });
  }
  if (method === "GET" && pathname === "/api/model-usage") return sendJson(response, 200, { usage: store.records.usage.summary() });
  if (method === "POST" && (pathname === "/api/course-prompts/enhance" || pathname === "/api/course-prompts/intake")) {
    return enhancePrompt({ request, response, registry, store, shutdownSignal, intake: pathname.endsWith("/intake") });
  }
  if (method === "POST" && pathname === "/api/course-plans") return generatePlan({ request, response, registry, store, shutdownSignal, codeRunner });
  const revisionPath = /^\/api\/course\/([^/]+)\/revisions\/(preview|apply)$/.exec(pathname);
  if (method === "POST" && revisionPath) return reviseCourse({ id: decodeURIComponent(revisionPath[1]), action: revisionPath[2],
    request, response, registry, store, courseWorker, shutdownSignal, codeRunner });
  if (method === "GET" && pathname === "/api/generation/events") {
    streamGenerationEvents(request, response, url, store.records.events, shutdownSignal);
    return true;
  }
  if (method === "GET" && pathname === "/api/course-builds") {
    const courseId = url.searchParams.get("course");
    return sendJson(response, 200, { courses: store.courses(), build: courseId ? store.builds.latest(courseId) ?? null : null });
  }
  const chapterPath = /^\/api\/course-builds\/([^/]+)\/chapter$/.exec(pathname);
  if (method === "POST" && chapterPath) {
    const id = decodeURIComponent(chapterPath[1]);
    const { start, instruction } = chapterBuildRequestSchema.parse(await readBody(request, 9000));
    const job = store.builds.get(id);
    if (!job) return sendJson(response, 404, { error: "This course build is unavailable." });
    const chapter = job.options.chapterSteps && job.outline?.chapters?.length > 1 &&
      courseChapters(job.outline).find(({ start: first }) => start === first);
    if (!chapter || !store.builds.stageChapter(job, chapter, instruction)) {
      return sendJson(response, 409, { error: "This chapter can’t be started right now. Check the course and try again." });
    }
    sendJson(response, 202, { courses: store.courses(), build: store.builds.get(id) });
    courseWorker.wake();
    return true;
  }
  if (method === "POST" && /^\/api\/course-builds\/[^/]+\/(stop|retry|finish)$/.test(pathname)) {
    const [, , , id, action] = pathname.split("/");
    if (action === "finish" && store.builds.get(id)?.options.live) {
      return sendJson(response, 409, { error: "Continue from the current lesson to prepare the next step." });
    }
    if (action === "stop" && store.builds.stop(id)) courseWorker.abort(id);
    if (action === "retry" && store.builds.retry(id)) courseWorker.wake();
    if (action === "finish" && store.builds.finishAll(id)) courseWorker.wake();
    const build = store.builds.get(id);
    if (action === "finish" && build && build.state !== "complete" &&
        (!build.finishInBackground || build.state === "stopped" || build.state === "failed")) {
      return sendJson(response, 409, { error: "This build can’t continue right now. Check its status and try again." });
    }
    return sendJson(response, build ? 200 : 404, { courses: store.courses(), build: build ?? null });
  }
  if (method === "POST" && /^\/api\/course-builds\/[^/]+\/(activity|leave)$/.test(pathname)) {
    const [, , , id, action] = pathname.split("/");
    const build = store.builds.get(id);
    if (!build) return sendJson(response, 404, { error: "This course build is unavailable." });
    // Older clients still send leave notifications. Requested work survives navigation.
    if (action === "activity") {
      const { lessonId, intent } = await readBody(request, 1024);
      const position = typeof lessonId === "string" ? store.lessonPosition(build.courseId, lessonId) : 0;
      if (lessonId != null && !position) return sendJson(response, 404, { error: "This lesson is unavailable." });
      // Old clients report visits on mount and reconnect. Only a deliberate
      // advance from the latest published lesson can release a live step.
      if ((!build.options.live || (intent === "continue" && position > 0 && position === build.ready)) &&
          store.builds.attend(id, position)) courseWorker.wake();
    }
    response.writeHead(204, { "Cache-Control": "no-store" });
    response.end();
    return true;
  }
  if (method === "POST" && pathname === "/api/learn") {
    const input = courseBuildRequestSchema.parse(await readBody(request, planBodyLimit));
    const live = input.options?.live === true;
    if (live && (!input.requestId || input.courseId || input.targetChapterId)) {
      return sendJson(response, 400, { error: "Start a live course with a new request ID." });
    }
    const id = input.requestId ?? randomUUID();
    const repeated = store.builds.get(id);
    const existing = typeof input.courseId === "string" && input.courseId ? store.course(input.courseId) : null;
    if (input.courseId && !existing) return sendJson(response, 404, { error: "This course is unavailable. Open it again from Courses." });
    if (input.options?.chapterTitle && (!existing || input.targetChapterId || !input.options.lessonCount || input.options.lessonCount > 20))
      return sendJson(response,422,{error:"Choose an existing course and a chapter length from 1 to 20."});
    const parent = input.parentCourseId && store.course(input.parentCourseId);
    if (!repeated && input.parentCourseId && !parent) return sendJson(response, 404, { error: "The course you want to continue is unavailable." });
    if (parent && (existing || parent.id === id)) return sendJson(response, 400, { error: "Choose a different parent for the new course." });
    const options = courseSubjectOptions(input.question, input.options,
      existing ? existing.subjectModule ?? null : input.outline ? input.outline.subjectModule ?? null : undefined,
      existing?.teachingLanguage ?? input.outline?.language);
    if (input.outline && (existing || courseLengthIssue(input.outline.lessons.length, options) || courseOutlineAvailabilityIssue(input.outline))) {
      return sendJson(response, 400, { error: "Preview a plan for this course and its current options first." });
    }
    if (repeated && (repeated.courseId !== (existing?.id ?? id) || repeated.options.revision ||
      repeated.options.chapterTitle !== input.options?.chapterTitle || repeated.options.targetChapter?.id !== input.targetChapterId)) {
      return sendJson(response, 409, { error: "This course request is already in use." });
    }
    const prior = existing ? store.builds.latest(existing.id) : null;
    let targetChapter = repeated?.options.targetChapter;
    if (input.targetChapterId && !repeated) {
      const anchor = existing && store.courseView(existing.id)?.lessons.find(({ chapter }) => chapter?.id === input.targetChapterId);
      if (!anchor) return sendJson(response, 422, { error: "Choose a chapter that has a ready lesson." });
      const { id, title, objective, count } = anchor.chapter;
      targetChapter = { id, title, objective, count, afterLessonId: anchor.id };
    }
    let selection;
    let size;
    try {
      if (input.options?.provider && input.options.model) await registry.listModels();
      selection = repeated ? registry.selectionFor(repeated.options, repeated.provider) :
        input.options?.provider || input.options?.model || input.provider || !prior ? registry.select(input.options, input.provider) :
          registry.selectionFor(prior.options, prior.provider);
      size = repeated?.options.size ?? input.options?.size ?? prior?.options.size ?? "auto";
    } catch (error) { return sendJson(response, 422, { error: error.message }); }
    const question = input.question;
    const reference = !live && !existing && !parent && !repeated && referenceArrayChapter(question, options, input.outline);
    const outline = reference ? reference.plan : input.outline && completeCourseChapters(applySubjectProfile(input.outline, options.subjectModule, options.language));
    const { build, busy } = store.builds.enqueue({
      id, courseId: existing?.id ?? id, question, parentCourseId: parent?.id,
      provider: selection.provider, options: repeated?.options ?? { ...selection, size, buildAll: live ? false : targetChapter ? true : options.buildAll,
        ...(!existing && {lessonExperience:1}), ...(live && { live: true }),
        lessonCount: targetChapter ? 1 : options.lessonCount, lessonCountMode: targetChapter ? "exact" : options.lessonCountMode,
        chapterTitle: input.options?.chapterTitle, subjectModule: options.subjectModule, subjectMode: options.subjectMode,
        referenceChapter: reference ? arrayChapterVersion : undefined,
        difficulty: input.options?.difficulty ?? prior?.options.difficulty, depth: input.options?.depth ?? prior?.options.depth,
        language: options.language, research: input.options?.research ?? prior?.options.research,
        chapterSteps: !live && !reference && !existing && input.options?.buildAll === false,
        openAfterChapter: !live && !existing && typeof input.options?.buildAll === "boolean" ? true : undefined, targetChapter },
      previousId: targetChapter?.afterLessonId ?? (typeof input.previousId === "string" ? input.previousId : null),
      previousActivity: Number.isInteger(input.previousActivity) ? input.previousActivity : null,
      outline: live && outline ? prepareLiveOutline(outline) : outline,
    }, existing);
    if (busy) return sendJson(response, 409, { error: "This course already has lessons in progress." });
    const course = store.course(build.courseId);
    if (input.requestId) {
      sendJson(response, 202, { course, build });
      courseWorker.wake();
      return true;
    }
    // Older clients can follow the same saved build with their existing stream.
    const emit = beginStream(response);
    emit({ type: "start", id, courseId: build.courseId, question });
    let lastBody = "";
    let lastMessage = "";
    const tick = () => {
      const latest = store.builds.get(id);
      if (!latest || latest.state === "failed" || latest.state === "stopped") {
        emit({ type: "error", message: latest?.message ?? "The course is unavailable." });
        return response.end();
      }
      if (latest.state === "complete") {
        emit({ type: "done", courses: store.courses(), view: store.courseView(build.courseId, latest.resultId) });
        return response.end();
      }
      if (latest.message !== lastMessage) {
        lastMessage = latest.message;
        emit({ type: "status", message: lastMessage });
      }
      if (latest.previewBody && latest.previewBody !== lastBody) {
        lastBody = latest.previewBody;
        emit({ type: "text", title: latest.previewTitle, body: lastBody });
      }
    };
    courseWorker.wake();
    pollStream(response, shutdownSignal, tick, 650);
    return true;
  }
  return false;
}
