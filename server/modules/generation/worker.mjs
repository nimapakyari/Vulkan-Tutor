import { courseSizes } from "../../../shared/contracts/course.ts";
import { numberedSceneAnchors, singleSceneAnchor } from "../../../shared/practice/slots.ts";
import { lessonTaskParts } from "../../../shared/practice/lessonTasks.ts";
import { randomUUID } from "node:crypto";
import { researchCourse } from "../sources/research.mjs";
import { predecessorContext } from "./context.mjs";
import {
  buildCourseOpeningPrompt, buildCourseSectionPrompt, previewCourseSection, readCourseOutline, readCourseLessonBlocks,
} from "./prompts.mjs";

import { alignPractice } from "./practiceAlignment.mjs";

const lease = 24_000;
const validBlock = (planned, block) => block && (!planned.learning?.runnableExercise ||
  lessonTaskParts(block.body).some((piece) => piece.kind === planned.learning.runnableExercise && piece.starter && piece.cases?.length));

function authoredLesson(job, planned, block, id) {
  const { body, scenes } = block;
  const recipe = block.recipe ?? (scenes?.size === 1 ? scenes.get(1) : undefined);
  const plan = planned.scenePlan ?? (recipe ? {
    kind: recipe.kind, form: recipe.mix || recipe.adjust || recipe.pathEdit || recipe.shapeEdit ? "adjust" : "inspect",
    action: (recipe.task || recipe.title).slice(0, 160),
    observation: planned.objective.slice(0, 190),
  } : undefined);
  const language = "en";
  const matches = (candidate, index = 0) => {
    const expected = plan?.kinds?.[index] ?? plan?.kind;
    return candidate && (!expected || expected === candidate.kind) &&
      (!plan?.presets?.[index] || candidate.preset === plan.presets[index]) &&
      candidate.lang === language ? candidate : undefined;
  };
  const count = plan?.count ?? 1;
  const compatible = matches(recipe);
  const scenePlan = plan && (count > 1 ? { ...plan, language,
    recipes: Array.from({ length: count }, (_, index) => matches(scenes?.get(index + 1), index) ?? null),
  } : { ...plan, language, kind: compatible?.kind ?? plan.kind, recipe: compatible,
    ...(!compatible && block.recipeIssue && { repairHint: block.recipeIssue }) });
  return {
    ...planned, id, courseId: job.courseId, question: job.question, scenePlan,
    body: count > 1 ? numberedSceneAnchors(body, count) : scenePlan ? singleSceneAnchor(body) : body,
    courseTitle: job.outline.title, courseGoal: job.outline.goal, activities: [],
  };
}

export function startCourseWorker(store, registry, preparePractice) {
  const owner = randomUUID();
  const active = new Map();
  let closed = false;

  function reviewLesson(lesson, planned, selection, signal) {
    if (selection.provider === "demo") return lesson;
    return alignPractice(lesson, planned, prompt => registry.generate(selection, "review", prompt, () => {},
      { signal: AbortSignal.any([signal, AbortSignal.timeout(25_000)]), maxOutputTokens: 480 }), signal);
  }

  async function runRevision(job, selection, signal) {
    const { outline } = job;
    const fullPath = store.courseView(job.courseId).lessons.toReversed();
    for (let index = job.ready; index < job.options.revision.length; index++) {
      const { id, version } = job.options.revision[index];
      const current = store.read(id);
      if (current?.courseId !== job.courseId || current.version !== version) throw new Error("A selected lesson has changed.");
      signal.throwIfAborted();
      const position = fullPath.findIndex((lesson) => lesson.id === id);
      const previous = fullPath[position - 1];
      const planned = outline.lessons[index];
      const context = store.context(job.courseId, planned.objective, id);
      store.builds.progress(job, owner, `Revising lesson ${index + 1} of ${outline.lessons.length}`);
      const prompt = buildCourseSectionPrompt(job, outline, index + 1, index + 1, previous, context.sourcePassages, context) +
        `\nRevision of a saved lesson. Keep links to untouched lessons. Its actual course position is ${position + 1}.
Full course path: ${JSON.stringify(fullPath.map(({ title }) => title))}
Original lesson excerpt: ${JSON.stringify(current.body.slice(0, 4600))}`;
      let block;
      for (let attempt = 0; attempt < 2 && !block; attempt++) {
        const raw = await registry.generate(selection, "course", prompt + (attempt ? "\nReturn a complete lesson with the exact requested block number." : ""),
          () => {}, { signal: AbortSignal.any([signal, AbortSignal.timeout(130_000)]),
            maxOutputTokens: Math.max(7000, 1400 + 430 * (planned.scenePlan?.count ?? 1)) });
        const candidate = readCourseLessonBlocks(raw).get(index + 1);
        if (validBlock(planned, candidate)) block = candidate;
      }
      if (!block) throw new Error("The revised lesson was incomplete.");
      const lesson = await reviewLesson(authoredLesson(job, planned, block, id), planned, selection, signal);
      if (preparePractice && (lesson.scenePlan || lesson.practiceBrief)) {
        store.builds.progress(job, owner, `Checking activities for revision ${index + 1}`);
        lesson.activities = await preparePractice(lesson, { selection, signal, requireVerified: true, revisionId: job.id });
      }
      signal.throwIfAborted();
      store.stageRevision(job, owner, index, lesson);
    }
  }

  async function run(job, abort) {
    let { outline, ready } = job;
    let missed = 0;
    let firstPractice;
    const paced = Boolean(job.paced);
    const legacyFirstPractice = Boolean(!paced && preparePractice && job.id === job.courseId);
    const target = () => paced ? store.builds.get(job.id)?.targetReady ?? 0 : Infinity;
    try {
      const selected = registry.selectionFor(job.options, job.provider);
      const selection = selected.provider ? selected : { ...selected, provider: job.provider };
      if (job.options.revision) {
        await runRevision(job, selection, abort.signal);
        return;
      }
      const predecessor = predecessorContext(store, store.course(job.courseId)?.parentCourseId);
      const research = {};
      const openingReferences = !outline && job.options?.research !== false && selection.provider !== "demo" ?
        await researchCourse(job.question, { signal: abort.signal, metrics: research }) : [];
      function prepareFirstLesson() {
        if (!legacyFirstPractice || firstPractice) return;
        // Handle failure immediately, even while the text writer is still streaming.
        firstPractice = preparePractice(store.read(job.id), { selection, signal: abort.signal, requireVerified: true })
          .then((activities) => activities.some((activity) => activity.validation?.state === "verified")
            ? null : new Error("The first practice has not passed verification."), (error) => error);
      }
      async function settleLesson(lesson) {
        if (preparePractice && (lesson?.scenePlan || lesson?.practiceBrief) && !lesson.activities.length) {
          store.builds.progress(job, owner, `Preparing interaction for lesson ${ready}`);
          try {
            await preparePractice(lesson, { selection, signal: abort.signal });
          } catch {
            if (abort.signal.aborted) return;
            // A failed optional scene leaves the lesson available for reading and manual retry.
          }
        }
        if (!abort.signal.aborted) store.builds.settlePractice(job.id, owner, ready);
      }
      if (ready) prepareFirstLesson();
      if (paced && job.practiceReady < ready) {
        const lastId = store.course(job.courseId)?.latestLessonId;
        await settleLesson(lastId && store.read(lastId));
      }
      const size = courseSizes[job.options?.size] ?? courseSizes.auto;
      const min = job.options?.lessonCount ?? size.min;
      const max = job.options?.lessonCount ?? size.max;
      while (!outline || ready < Math.min(target(), outline.lessons.length)) {
        if (abort.signal.aborted) return;
        const before = ready;
        const beforeOutline = outline;
        const through = outline ? Math.min(paced ? ready + 1 : ready + 2, outline.lessons.length) : 1;
        const previousId = store.course(job.courseId)?.latestLessonId;
        const previous = previousId ? store.read(previousId) : null;
        const requestedStep = outline?.lessons[ready];
        const context = store.context(job.courseId, requestedStep?.objective ?? job.question, job.previousId, job.previousActivity);
        if (!previousId) context.course = null;
        const prompt = outline ? buildCourseSectionPrompt(job, outline, ready + 1, through, previous && {
          title: previous.title, excerpt: previous.body.slice(0, 900), conclusion: previous.body.slice(-450), nextStep: previous.nextStep,
        }, context.sourcePassages, context, predecessor) : buildCourseOpeningPrompt(job.question, context, job.options, openingReferences, predecessor);
        const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(130_000)]);
        let updateAt = 0;
        let callbackError;
        let lastPreview = "";
        let latestText = "";
        let generationError;
        let savedLesson;
        async function consume(raw, force = false) {
          if (abort.signal.aborted || callbackError || (!force && Date.now() - updateAt < 220)) return;
          updateAt = Date.now();
          try {
            if (!outline) {
              const parsed = readCourseOutline(raw);
              const plan = parsed && { ...parsed, references: openingReferences.length ? openingReferences : undefined,
                research: "requests" in research ? research : undefined };
              if (plan && plan.lessons.length >= min && plan.lessons.length <= max && store.builds.plan(job, owner, plan)) outline = plan;
            }
            if (!outline) return;
            const blocks = readCourseLessonBlocks(raw);
            while ((force || selection.provider === "demo") && ready < through && validBlock(outline.lessons[ready], blocks.get(ready + 1))) {
              const planned = outline.lessons[ready];
              let lesson = authoredLesson({ ...job, outline }, planned, blocks.get(ready + 1), ready ? randomUUID() : job.id);
              if (selection.provider !== "demo") lesson = await reviewLesson(lesson, planned, selection, abort.signal);
              abort.signal.throwIfAborted();
              const last = ready + 1 === outline.lessons.length;
              store.saveLesson(lesson, {
                notes: ready === 0 ? outline.memory : [],
                build: { id: job.id, owner, index: ready, finished: last && !paced && !legacyFirstPractice,
                  message: last && legacyFirstPractice ? "Preparing the first practice" : undefined },
              });
              ready++;
              savedLesson = lesson;
              if (ready === 1) prepareFirstLesson();
            }
            if (ready >= through) return;
            const body = previewCourseSection(raw, ready + 1);
            if (body && body !== lastPreview) {
              lastPreview = body;
              store.builds.progress(job, owner, `Writing lesson ${ready + 1} of ${outline.lessons.length}`,
                { title: outline.lessons[ready].title, body });
            }
          } catch (error) { callbackError = error; }
        }
        try {
          const raw = await registry.generate(selection, "course", prompt + (missed ?
            "\nThe previous output missed a complete lesson or its required editable code exercise with valid cases. Return the full block and follow the requested formats." : ""),
            (text) => {
              latestText = text;
              consume(text);
            }, { signal, maxOutputTokens: paced ? Math.max(7000, 1400 + 430 * (outline?.lessons[ready]?.scenePlan?.count ?? 1)) : 14_000 });
          await consume(raw, true);
        } catch (error) {
          generationError = error;
          await consume(latestText, true);
        }
        if (callbackError) throw callbackError;
        if (abort.signal.aborted) return;
        if (paced && savedLesson) await settleLesson(savedLesson);
        if (ready > before || (!beforeOutline && outline)) {
          missed = 0;
        } else if (missed++ >= 1) {
          throw generationError ?? new Error("The next planned block was missing or incomplete.");
        }
      }
      if (paced && !abort.signal.aborted) {
        if (ready === outline.lessons.length) store.builds.finish(job.id, owner);
        else store.builds.wait(job.id, owner);
      } else if (legacyFirstPractice && !abort.signal.aborted) {
        store.builds.progress(job, owner, "Preparing the first practice");
        const error = await firstPractice;
        if (error) throw error;
        if (!abort.signal.aborted) store.builds.finish(job.id, owner);
      }
    } catch (error) {
      if (abort.signal.aborted) return;
      const message = job.options.revision ? "The revision couldn’t finish. Your lessons are unchanged." :
        outline && ready === outline.lessons.length ? "The first practice couldn’t finish. Your lessons are saved." :
        outline ? `Lesson ${ready + 1} couldn’t finish. Ready lessons are saved.` :
        "The course plan couldn’t finish. Your request is saved.";
      if (!closed && store.builds.fail(job.id, owner, message).changes) console.error("[Vulkan] course:", error.name);
    } finally {
      if (abort.signal.aborted) store.builds.release(job.id, owner);
      active.delete(job.id);
      wake();
    }
  }

  function wake() {
    if (closed) return;
    while (active.size < 2) {
      const now = Date.now();
      const job = store.builds.take(owner, now, now + lease);
      if (!job) break;
      if (active.has(job.id)) {
        store.builds.release(job.id, owner);
        break;
      }
      const abort = new AbortController();
      const entry = { job, abort, done: null };
      active.set(job.id, entry);
      entry.done = run(job, abort);
    }
  }

  const heartbeat = setInterval(() => {
    const until = Date.now() + lease;
    for (const { job, abort } of active.values()) {
      if (!store.builds.renew(job.id, owner, until)) abort.abort();
    }
    wake();
  }, 4_000);
  heartbeat.unref();
  setImmediate(wake);

  return {
    wake,
    async close() {
      closed = true;
      clearInterval(heartbeat);
      const jobs = [...active.values()];
      for (const { job, abort } of jobs) {
        abort.abort();
        store.builds.release(job.id, owner);
      }
      await Promise.allSettled(jobs.map((entry) => entry.done));
    },
    abort: (id) => active.get(id)?.abort.abort(),
    abortCourse: (courseId) => {
      for (const { job, abort } of active.values()) if (job.courseId === courseId) abort.abort();
    },
  };
}
