import { roadmapPrompt, parseRoadmap } from "./stagedMap.mjs";
import { liveHandoff, prepareLiveOutline } from "./liveCourse.mjs";
import { outlineSchema } from "../../../shared/contracts/course.ts";
import { courseChapters, lessonChapter } from "../../../shared/practice/courseChapters.ts";
import { courseLength, courseLengthIssue } from "../../../shared/course/length.ts";
import { lessonPracticeParts, numberedSceneAnchors, singleSceneAnchor } from "../../../shared/practice/slots.ts";
import { lessonTaskParts, runnableLessonLanguage } from "../../../shared/practice/lessonTasks.ts";
import { hasAuthoredScene } from "../../../shared/practice/plannedScene.mjs";
import { randomUUID } from "node:crypto";
import { researchCourse } from "../sources/research.mjs";
import { coursePlanTimeout } from "./planBudget.mjs";
import { predecessorContext } from "./context.mjs";
import { applySubjectProfile, courseSubjectOptions, focusedEnglishStudy, mergeSubjectReferences, subjectVocabulary } from "../subjects/index.mjs";
import { authorEnglishChapter, englishChapterAuthoring, languagePageIssue, verifyEnglishReadingKeys } from "../subjects/english/chapterAuthoring.mjs";
import { arrayChapterVersion, referenceArrayChapter } from "../subjects/programming/referenceChapter.mjs";
import {
  buildChapterPlanPrompt, buildChapterRefinementPrompt, sqlTaskInstructions, buildCourseOpeningPrompt, buildCoursePlanPrompt,
  buildCourseSectionPrompt, chapterDirections, courseOutlineAvailabilityIssue, previewCourseSection,
  readChapterRefinement, readCourseOutline, readCourseLessonBlocks,
  caseInstructions,
} from "./prompts.mjs";

import { explanationOnly } from "./learningPath.mjs";
import { alignPractice } from "./practiceAlignment.mjs";
import { boardSolutionIssue } from "../practice/boards/transfer.mjs";
import { interactionModuleEnabled } from "../practice/interactionAvailability.mjs";
import { sceneEngineEnabled } from "../practice/scene/rollout.mjs";
import { algorithmExhibitFor } from "../practice/scene/algorithmExhibits.mjs";

const lease = 24_000;
const storageRetryDelay = 8_000;
const storageFull = error => error?.code === "ENOSPC" ||
  (error?.code === "ERR_SQLITE_ERROR" && (error.errcode & 255) === 13);
// Mixed batches sometimes leak an adjacent task into a worked example. Keep
// Markdown and ordinary code fences. A task with no explanation needs a retry.
function workedExample(body) {
  return lessonPracticeParts(body).flatMap(part => "body" in part ? lessonTaskParts(part.body) : [])
    .flatMap(part => "body" in part ? [part.body] : []).join("\n\n").trim();
}
const validBlock = (planned, block) => block && !planned.deferred &&
  (!explanationOnly(planned) || Boolean(workedExample(block.body))) && (!planned.learning?.runnableExercise ||
  lessonTaskParts(block.body).some(piece => "kind" in piece && runnableLessonLanguage(piece) === planned.learning.runnableExercise &&
    piece.starter && piece.cases?.length));

// A valid exercise can still reward a constant answer. Give it one targeted
// revision within the existing retry budget. Keep the original if repair fails.
function exerciseIssue(block) {
  for (const recipe of [block.recipe, ...(block.scenes?.values() ?? [])]) {
    if (recipe?.kind !== "rule-lab" && recipe?.kind !== "network-lab") continue;
    const issue = boardSolutionIssue(recipe, workedExample(block.body));
    if (issue) return issue;
  }
  for (const task of lessonTaskParts(block.body)) {
    if (!task.cases?.length) continue;
    if (new Set(task.cases.map(c => c.expected)).size === 1)
      return "All checks expect the same result. Add a contrasting case with a different correct output.";
    if (new Set(task.cases.map(c => c.check.trim())).size !== task.cases.length)
      return "Two tests run identical code. Change an input and verify the expected output.";
    if (["python", "javascript"].includes(runnableLessonLanguage(task)) &&
        task.starter.split("\n").every(line => /^\s*(?:$|#|\/\/)/.test(line)))
      return "The starter is only comments. Supply a callable stub without the solution.";
  }
}

function authoredLesson(job, planned, block, id) {
  const { body, scenes } = block;
  const recipe = block.recipe ?? (scenes?.size === 1 ? scenes.get(1) : undefined);
  const requested = planned.scenePlan;
  // A generic run instruction can describe the native editor itself. Preserve explicitly planned companion scenes.
  const editorOnly = Boolean(planned.learning?.runnableExercise && (!requested ||
    (requested.form === "run" && !requested.kind && !requested.kinds?.length &&
      (requested.count ?? 1) === 1 && !hasAuthoredScene(requested) && !requested.recipe)));
  const quiet = explanationOnly(planned);
  // An inferred example must not replace a chosen widget or add a second task.
  const exhibit = !quiet && !editorOnly && !recipe && !hasAuthoredScene(requested) && sceneEngineEnabled() &&
    job.provider !== "demo" && interactionModuleEnabled("computing") && !lessonTaskParts(body).some(part => "kind" in part) &&
    algorithmExhibitFor({ ...planned, body });
  const plan = quiet || editorOnly ? undefined : exhibit ? {
    scene: exhibit.intent, form: exhibit.intent.experience === "demonstrate" ? "inspect" : "adjust",
    action: exhibit.spec.title, observation: exhibit.spec.description.slice(0, 190),
  } : planned.scenePlan ?? (recipe ? {
    kind: recipe.kind, form: recipe.mix || recipe.adjust || recipe.pathEdit || recipe.shapeEdit ? "adjust" : "inspect",
    action: (recipe.task || recipe.title).slice(0, 160),
    observation: planned.objective.slice(0, 190),
  } : undefined);
  const language = job.outline?.language ?? job.options?.language ?? "en";
  const matches = (candidate, index = 0) => {
    const expected = plan?.kinds?.[index] ?? plan?.kind;
    return candidate && (!expected || expected === candidate.kind) &&
      (!plan?.presets?.[index] || candidate.preset === plan.presets[index]) &&
      candidate.lang === language ? candidate : undefined;
  };
  const count = plan?.count ?? 1;
  const hasScene = hasAuthoredScene(plan);
  const compatible = hasScene ? undefined : matches(recipe);
  const sceneDraft = hasScene ? undefined : matches(block.sceneDraft ?? block.sceneDrafts?.get(1));
  const repairHint = block.recipeIssue ?? block.sceneIssues?.get(1);
  const teaching = hasScene && {
    courseDepth: job.options?.depth === "auto" ? undefined : job.options?.depth,
    courseDifficulty: job.options?.difficulty === "auto" ? undefined : job.options?.difficulty,
    phase: planned.learning?.phase,
    depth: planned.learning?.depth,
    prerequisites: planned.learning?.prerequisites?.map(number => job.outline.lessons[number - 1]?.title).filter(Boolean),
  };
  const scenePlan = plan && (count > 1 ? { ...plan, language,
    ...(teaching && { teaching }),
    ...(!hasScene && { recipes: Array.from({ length: count }, (_, index) => matches(scenes?.get(index + 1), index) ?? null),
      ...(block.sceneIssues?.size && { repairHints: Object.fromEntries(block.sceneIssues) }),
      ...(block.sceneDrafts?.size && { repairDrafts: Object.fromEntries([...block.sceneDrafts].filter(([number, draft]) => matches(draft, number - 1))) }) }),
  } : { ...plan, language, kind: compatible?.kind ?? plan.kind ?? sceneDraft?.kind, recipe: compatible,
    ...(teaching && { teaching }),
    ...(!hasScene && !compatible && repairHint && { repairHint }),
    ...(!hasScene && !compatible && sceneDraft && { priorDraft: sceneDraft }) });
  return {
    ...planned, id, courseId: job.courseId, question: job.question, scenePlan,
    practiceBrief: editorOnly ? "" : planned.practiceBrief,
    body: quiet ? workedExample(body) : count > 1 ? numberedSceneAnchors(body, count) : scenePlan ? singleSceneAnchor(body) : body,
    courseTitle: job.outline.title, courseGoal: job.outline.goal, teachingLanguage: language, activities: [],
  };
}

export function startCourseWorker(store, registry, preparePractice, codeRunner, voiceEnabled = async () => false) {
  const owner = randomUUID();
  const active = new Map();
  let closed = false;
  let storageRetryAt = 0;

  function deferStorage() {
    const now = Date.now();
    if (now >= storageRetryAt) console.warn("[Vulkan] Course storage is full. Builds will retry from their saved checkpoints.");
    storageRetryAt = now + storageRetryDelay;
  }

  function writeBuild(operation) {
    try { return operation(); }
    catch (error) {
      if (!storageFull(error)) throw error;
      deferStorage();
    }
  }

  function reviewLesson(lesson, planned, selection, signal) {
    if (selection.provider === "demo" || explanationOnly(planned) || hasAuthoredScene(lesson.scenePlan)) return lesson;
    return alignPractice(lesson, planned, prompt => registry.generate(selection, "review", prompt, () => {},
      { signal: AbortSignal.any([signal, AbortSignal.timeout(25_000)]), maxOutputTokens: 480 }), signal);
  }

  async function expandChapter(job, outline, chapter, ready, selection, abortSignal, compilerLanguages) {
    const indices = [];
    const end = job.options.live ? ready + 1 : chapter.end;
    for (let index = ready; index < end; index++) {
      if (outline.lessons[index].deferred) indices.push(index);
    }
    const topic = [chapter.title, chapter.objective, job.question].join(" ");
    const evidence = subjectVocabulary(outline.subjectModule, store, topic);
    // Widget labels can differ from lesson titles. Join only persisted lessons
    // by id, without loading their bodies or passing database ids to the model.
    const attempts = ready > 0 ? store.records.evidence(job.courseId) : [];
    if (attempts.length && ready >= 2 && outline.subjectModule?.id !== "english") {
      const titles = new Map(store.courseOutline(job.courseId).lessons.filter(row => row.id).map(row => [row.id, row.title]));
      for (const attempt of attempts) attempt.lessonTitle = titles.get(attempt.lessonId);
    }
    const liveEvidence = job.options.live ? store.context(job.courseId, topic).liveEvidence : undefined;
    const prompt = buildChapterPlanPrompt(outline, chapter, indices, chapterDirections(job, chapter), compilerLanguages, job.options, job.question, evidence, attempts, liveEvidence);
    store.builds.progress(job, owner, "Planning " + chapter.title);
    for (let attempt = 0; attempt < 2; attempt++) {
      const request = attempt ? prompt + "\nThe previous plan was incomplete. Keep the listed titles and return a full lesson object for each one." : prompt;
      const signal = AbortSignal.any([abortSignal, AbortSignal.timeout(100_000)]);
      const raw = await registry.generate(selection, "course-plan", request, () => {},
        { signal, maxOutputTokens: Math.min(12_000, 900 + indices.length * 500) });
      signal.throwIfAborted();
      const candidate = readCourseOutline(raw, indices);
      if (!candidate || candidate.lessons.length !== indices.length || candidate.lessons.some((step, position) =>
        step.deferred || (!outline.lessons[indices[position]].deferredTitle &&
          step.title !== outline.lessons[indices[position]].title))) continue;
      const lessons = [...outline.lessons];
      indices.forEach((index, position) => { lessons[index] = candidate.lessons[position]; });
      const { success, data: updated } = outlineSchema.safeParse(applySubjectProfile({ ...outline, lessons }, outline.subjectModule));
      if (!success) continue;
      if (!store.builds.expandOutline(job.id, owner, ready, updated)) throw new Error("The course build changed.");
      return updated;
    }
    throw new Error("The chapter plan was incomplete.");
  }

  async function refineChapter(job, outline, ready, limits, selection, abortSignal) {
    const request = job.options.chapterRequest;
    const chapters = courseChapters(outline);
    const current = chapters.find(({ start }) => start === ready);
    if (!current || request.start !== ready) throw new Error("The chapter has already started.");
    const prompt = buildChapterRefinementPrompt(job, outline, current, chapters, limits);
    store.builds.progress(job, owner, "Applying your chapter instructions");
    for (let attempt = 0; attempt < 2; attempt++) {
      const raw = await registry.generate(selection, "course-plan", prompt + (attempt ? "\nReturn valid JSON within the course limits." : ""),
        () => {}, { signal: AbortSignal.any([abortSignal, AbortSignal.timeout(90_000)]), maxOutputTokens: 3600 });
      abortSignal.throwIfAborted();
      const refinement = readChapterRefinement(raw);
      if (!refinement) continue;
      const { path, directions, followUps } = refinement;
      const keptChapters = path?.scope === "later" ? current.number : current.number - 1;
      const nextChapters = path ? [
        ...outline.chapters.slice(0, keptChapters),
        ...path.chapters,
        ...(path.scope === "chapter" ? outline.chapters.slice(current.number) : []),
      ] : outline.chapters;
      const total = nextChapters.reduce((sum, chapter) => sum + chapter.lessonCount, 0);
      if (total < limits.min || total > limits.max) continue;
      const refinedEnd = ready + nextChapters[current.number - 1].lessonCount;
      const replaceFrom = path?.scope === "later" ? current.end : ready;
      const replaceUntil = path?.scope === "chapter" ? refinedEnd : total;
      const lessons = path ? [...outline.lessons.slice(0, replaceFrom), ...Array.from({ length: total - replaceFrom }, (_, offset) => {
        const index = replaceFrom + offset;
        const inherited = index >= replaceUntil ? outline.lessons[current.end + index - refinedEnd] : undefined;
        if (inherited && current.end === refinedEnd) return inherited;
        const title = inherited && !inherited.deferredTitle ? inherited.title : "Planned lesson " + (index + 1);
        return { title, objective: inherited?.objective ?? title, deferred: true, deferredTitle: inherited && !inherited.deferredTitle ? undefined : true };
      })] : outline.lessons;
      const { success, data } = outlineSchema.safeParse({ ...outline, chapters: nextChapters, lessons,
        followUps: path ? followUps : outline.followUps });
      if (!success) continue;
      const options = { ...job.options, chapterRequest: undefined,
        chapterDirections: [...(job.options.chapterDirections ?? []), ...directions.map(direction => ({ ...direction, from: current.number }))] };
      if (!store.builds.applyChapter(job, owner, ready, refinedEnd, data, options)) throw new Error("The course build changed.");
      job.options = options;
      return data;
    }
    throw new Error("The requested chapter plan was incomplete.");
  }

  async function runRevision(job, selection, signal) {
    const { outline } = job;
    const compilerLanguages = await codeRunner?.languagesFor(`${outline.title} ${outline.goal}`) ?? [];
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
      context.voiceEnabled = await voiceEnabled().catch(() => false);
      context.compilerLanguages = compilerLanguages;
      context.subjectVocabulary = subjectVocabulary(outline.subjectModule, store, planned.objective);
      store.builds.progress(job, owner, `Revising lesson ${index + 1} of ${outline.lessons.length}`);
      const prompt = buildCourseSectionPrompt(job, outline, index + 1, index + 1, previous, context.sourcePassages, context) +
        (focusedEnglishStudy(outline.subjectModule) ? "\n" + englishChapterAuthoring : "") +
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

  async function publishReferenceChapter(job, signal) {
    const reference = referenceArrayChapter(job.question, job.options, job.outline);
    if (!reference || !preparePractice) throw new Error("This reference chapter is unavailable.");
    const lessons = [];
    for (const [index, authored] of reference.lessons.entries()) {
      signal.throwIfAborted();
      const { recipes, body } = authored;
      const planned = reference.plan.lessons[index];
      const lesson = {
        ...planned, id: index === 0 ? job.id : randomUUID(), courseId: job.courseId, question: job.question,
        chapter: lessonChapter(reference.plan, job.id, index), courseTitle: reference.plan.title, courseGoal: reference.plan.goal,
        body, scenePlan: { ...planned.scenePlan, language: recipes[0].lang, recipes }, activities: [],
      };
      store.builds.progress(job, owner, `Checking chapter activities (${index + 1} of ${reference.lessons.length})`);
      lesson.activities = await preparePractice(lesson, {
        provider: job.provider, signal, requireVerified: true, revisionId: `reference-chapter:${job.id}`, allowRepair: false,
      });
      if (lesson.activities.length !== planned.scenePlan.count || lesson.activities.some(activity => activity.validation?.state !== "verified")) {
        throw new Error("The reference chapter has an incomplete activity.");
      }
      lessons.push(lesson);
    }
    signal.throwIfAborted();
    store.saveChapter(job, owner, lessons);
  }

  async function run(job, abort) {
    let { outline, ready } = job;
    const targetChapter = job.options.targetChapter;
    const openingRequest = job.options.chapterTitle
      ? "Append one chapter titled " + JSON.stringify(job.options.chapterTitle) + " to the existing course. Develop its lessons in sequence."
      : targetChapter ? `${job.question}\nAdd exactly one lesson to the existing chapter ${JSON.stringify(targetChapter.title)}. Its learning objective is ${JSON.stringify(targetChapter.objective)}. Build on that chapter's most recent lesson without replanning the course.` : job.question;
    let missed = 0;
    // Bound each response independently of the chapter length and checkpoint between batches.
    let programmingBatchSize = 3;
    let planIssue;
    let firstPractice;
    const paced = Boolean(job.paced);
    const live = Boolean(job.options.live);
    function mapGeneratedPlan(candidate) {
      if (!candidate) return;
      if (job.options.chapterTitle) return { ...candidate, chapters:[{
        ...candidate.chapters?.[0], title:job.options.chapterTitle,
        objective:candidate.goal.slice(0,320), lessonCount:candidate.lessons.length,
      }] };
      return live ? prepareLiveOutline(candidate) : candidate;
    }

    try {
      if (job.options.referenceChapter === arrayChapterVersion) {
        await publishReferenceChapter(job, abort.signal);
        return;
      }
      const selected = registry.selectionFor(job.options, job.provider);
      const selection = selected.provider ? selected : { ...selected, provider: job.provider };
      if (job.options.revision) {
        await runRevision(job, selection, abort.signal);
        return;
      }
      if (outline && courseOutlineAvailabilityIssue(outline)) {
        store.builds.fail(job.id, owner, "The available tools changed. Start a fresh plan for this course.");
        return;
      }
      const currentCourse = store.course(job.courseId);
      const predecessor = predecessorContext(store, currentCourse?.parentCourseId);
      const persistedProfile = currentCourse?.subjectModule ?? (job.id === job.courseId ? undefined : null);
      const persistedLanguage = job.id === job.courseId ? outline?.language ?? job.options.language : currentCourse?.teachingLanguage;
      const subjectOptions = courseSubjectOptions(job.question, job.options, persistedProfile, persistedLanguage);
      if (outline && !outline.language) outline = { ...outline, language: subjectOptions.language };
      const profile = subjectOptions.subjectModule;
      const research = {};
      // Compiler discovery and reading public sources are independent. Wait for
      // both before planning so a supplied source is never treated as optional.
      const [compilerLanguages, researched] = await Promise.all([
        codeRunner?.languagesFor(`${job.question} ${currentCourse?.title ?? ""}`) ?? [],
        !outline && selection.provider !== "demo" ? researchCourse(job.question, {
          signal: abort.signal, metrics: research, programming: profile?.id === "programming", discover: job.options?.research !== false,
        }) : [],
      ]);
      abort.signal.throwIfAborted();
      const focusedEnglish = focusedEnglishStudy(profile);
      const programmingChapterWriting = profile?.id === "programming" && selection.provider !== "demo" && !targetChapter;
      const legacyFirstPractice = Boolean(!focusedEnglish && !programmingChapterWriting && !paced && preparePractice && job.id === job.courseId);
      const openingReferences = mergeSubjectReferences(profile, researched, [], openingRequest);
      function prepareFirstLesson() {
        if (!legacyFirstPractice || firstPractice) return;
        const opening = store.read(job.id);
        if (!opening?.scenePlan && !opening?.practiceBrief) return;
        // Handle failure immediately, even while the text writer is still streaming.
        firstPractice = preparePractice(opening, { selection, signal: abort.signal, requireVerified: true })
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
      async function publishLesson(block, verifyBeforeSaving = false) {
        const planned = outline.lessons[ready];
        let lesson = authoredLesson({ ...job, outline }, planned, block, ready ? randomUUID() : job.id);
        if (targetChapter) {
          const { afterLessonId, count, ...chapter } = targetChapter;
          lesson.chapter = { ...chapter, count: count + 1, position: count + 1 };
          lesson.insertAfterLessonId = afterLessonId;
        } else lesson.chapter = lessonChapter(outline, job.id, ready);
        if (selection.provider !== "demo") lesson = await reviewLesson(lesson, planned, selection, abort.signal);
        if (verifyBeforeSaving && (lesson.scenePlan || lesson.practiceBrief)) {
          store.builds.progress(job, owner, `Checking the activity for ${lesson.title}`);
          if (preparePractice) lesson.activities = await preparePractice(lesson, { selection, signal: abort.signal,
            requireVerified: true, revisionId: `${focusedEnglish ? "english" : "programming"}-chapter:${job.id}` });
          // A repair may replace the recipe. Check the key that will actually be published.
          if (focusedEnglish) await verifyEnglishReadingKeys(lesson, registry, selection, abort.signal);
        }
        abort.signal.throwIfAborted();
        const last = ready + 1 === outline.lessons.length;
        store.saveLesson(lesson, {
          notes: ready === 0 ? outline.memory : [],
          build: { id: job.id, owner, index: ready, finished: last && !paced && !legacyFirstPractice,
            message: last && legacyFirstPractice ? "Preparing the first practice" : undefined },
        });
        ready++;
        if (ready === 1) prepareFirstLesson();
        if (paced) await settleLesson(lesson);
      }
      if (ready) prepareFirstLesson();
      if (paced && job.practiceReady < ready) {
        const lastId = store.course(job.courseId)?.latestLessonId;
        await settleLesson(lastId && store.read(lastId));
      }
      const { min, max } = courseLength(subjectOptions);
      // Commit the route before requesting any detailed lesson or activity.
      if (!outline && live && !targetChapter && selection.provider !== "demo" &&
          max > 20) {
        store.builds.progress(job, owner, "Mapping chapters and milestones");
        const prompt = roadmapPrompt(openingRequest, subjectOptions, openingReferences, liveHandoff(store.live, job), predecessor);
        for (let attempt = 0; attempt < 2 && !outline; attempt++) {
          const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(coursePlanTimeout(job.options))]);
          const raw = await registry.generate(selection, "course-plan", attempt ?
            prompt + "\nCorrect the JSON, lesson counts and unique titles. Omit optional titles if necessary." : prompt,
            () => {}, { signal, maxOutputTokens: 4500 });
          signal.throwIfAborted();
          const plan = parseRoadmap(raw, subjectOptions);
          if (!plan) continue;
          const mapped = prepareLiveOutline({ ...applySubjectProfile(plan, profile, subjectOptions.language),
            references: openingReferences.length ? openingReferences : undefined,
            research: "requests" in research ? research : undefined });
          if (!store.builds.plan(job, owner, mapped)) throw new Error("Course build changed.");
          outline = mapped;
        }
        if (!outline) throw new Error("The course plan was incomplete.");
      }
      // Live courses combine a compact roadmap and just the opening page in
      // one call. An incomplete body falls back to the saved plan below.
      const combinedOpening = !outline && !targetChapter && selection.provider !== "demo" &&
        (live || (min === 1 && max === 1 && (focusedEnglish || programmingChapterWriting)));
      if (!outline && !combinedOpening && (job.options.chapterSteps || focusedEnglish || programmingChapterWriting)) {
        const context = store.context(job.courseId, job.question);
        const prompt = buildCoursePlanPrompt(openingRequest, { ...context, course: null, compilerLanguages,
          subjectVocabulary: subjectVocabulary(profile, store, job.question) }, subjectOptions,
          undefined, undefined, openingReferences, predecessor);
        for (let attempt = 0; attempt < 2 && !outline; attempt++) {
          const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(coursePlanTimeout(job.options))]);
          const request = attempt && planIssue ? prompt + "\nCorrect the plan: " + planIssue : prompt;
          let raw;
          try {
            raw = await registry.generate(selection, "course-plan", request, () => {}, { signal, maxOutputTokens: 8500 });
            signal.throwIfAborted();
          } catch (error) {
            // Share the two-attempt budget with outline validation. Respect cancellations and lost leases.
            abort.signal.throwIfAborted();
            if (attempt || (error?.name !== "TimeoutError" && signal.reason?.name !== "TimeoutError")) throw error;
            store.builds.progress(job, owner, "Planning timed out. Retrying once");
            continue;
          }
          const plan = readCourseOutline(raw, issue => { planIssue = issue; }, { completeChapters: true, courseOptions: subjectOptions });
          if (!plan) continue;
          planIssue = courseLengthIssue(plan.lessons.length, subjectOptions);
          if (planIssue || (!plan.chapters && (job.options.chapterSteps || focusedEnglish))) continue;
          const candidate = { ...applySubjectProfile(plan, profile, subjectOptions.language), references: openingReferences.length ? openingReferences : undefined,
            research: "requests" in research ? research : undefined };
          const mapped = mapGeneratedPlan(candidate);
          if (store.builds.plan(job, owner, mapped)) outline = mapped;
        }
        if (!outline) throw new Error("The course plan was incomplete.");
      }
      if (job.options.chapterRequest) outline = await refineChapter(job, outline, ready, { min, max }, selection, abort.signal);
      while (true) {
        if (abort.signal.aborted) return;
        const currentBuild = paced ? store.builds.get(job.id) : null;
        const target = paced ? currentBuild?.targetReady ?? 0 : Infinity;
        if (outline && ready >= Math.min(target, outline.lessons.length)) break;
        const chapter = outline && courseChapters(outline).find(({ start, end }) => ready >= start && ready < end);
        if (outline?.lessons[ready]?.deferred && chapter) outline = await expandChapter(job, outline, chapter, ready, selection, abort.signal, compilerLanguages);
        const before = ready;
        const beforeOutline = outline;
        const limit = chapter?.end ?? outline?.lessons.length ?? 1;
        const pair = outline?.lessons.slice(ready, Math.min(ready + 2, limit, target)) ?? [];
        const batch = ready > 0 && currentBuild?.finishInBackground && !missed && pair.length === 2 &&
          pair.every(step => !step.deferred) && pair.reduce((total, step) => total + (step.scenePlan?.count ?? 1), 0) <= 4;
        const through = outline ? Math.min(ready + (!paced || batch ? 2 : 1), limit, target) : 1;
        const previousId = targetChapter?.afterLessonId ?? store.course(job.courseId)?.latestLessonId;
        const previous = previousId ? store.read(previousId) : null;
        const focusEnd = !live && (focusedEnglish || programmingChapterWriting) && chapter ? chapter.end : through;
        const objectives = outline?.lessons.slice(ready, focusEnd).map(step => step.objective).join(" ");
        const context = store.context(job.courseId, objectives || job.question, job.previousId, job.previousActivity);
        if (live && !outline) context.liveHandoff = liveHandoff(store.live,job);
        context.voiceEnabled = await voiceEnabled().catch(() => false);
        context.compilerLanguages = compilerLanguages;
        context.subjectVocabulary = subjectVocabulary(profile, store, objectives || job.question);
        if (!previousId) context.course = null;
        // Keep editor contracts and local commands visible across generation batches.
        const previousText = previous && (programmingChapterWriting
          ? previous.body.replace(/<!-- any:tts[\s\S]*?-->/g, "").trim()
          : previous.body);
        const excerptSize = programmingChapterWriting ? 2400 : 900;
        const buildSection = (from, end) => buildCourseSectionPrompt(job, outline, from, end, previous && {
          title: previous.title, excerpt: previousText.slice(0, excerptSize),
          conclusion: previousText.slice(excerptSize).slice(-450), nextStep: previous.nextStep,
        }, context.sourcePassages, context, predecessor);
        if (focusedEnglish && chapter) {
          const draft = await authorEnglishChapter({ job, owner, outline, chapter, ready, directions: chapterDirections(job, chapter),
            selection, signal: abort.signal, store, registry, buildPrompt: buildSection, readBlocks: readCourseLessonBlocks });
          while (ready < Math.min(limit, target)) {
            abort.signal.throwIfAborted();
            const number = ready + 1;
            try { await publishLesson(draft.blocks.get(number), true); }
            catch (error) {
              if (!abort.signal.aborted && !storageFull(error) && ready + 1 === number) draft.invalidate(number);
              throw error;
            }
          }
          continue;
        }
        if (programmingChapterWriting && chapter) {
          const end = Math.min(limit, target, ready + programmingBatchSize);
          const numbers = Array.from({ length: end - ready }, (_, index) => ready + index + 1);
          const drafted = new Map();
          const provisional = new Map();
          for (let attempt = 0; attempt < 2 && numbers.some(number => !drafted.has(number)); attempt++) {
            const missing = numbers.filter(number => !drafted.has(number));
            const scope = attempt ? "\nPrevious blocks were missing or need revision. For tested code, verify the starter, case limits and JSON syntax. Keep the planned exercise types. Return the missing complete lesson blocks: " + missing.join(", ") + "." +
              [...provisional].map(([n, block]) => "\nLesson " + n + ": " + exerciseIssue(block)).join("") :
              "\nWrite these lessons as a coherent programming chapter. Build on the last result. Demonstrate the decision in explain lessons and let the learner make it in practice lessons.";
            store.builds.progress(job, owner, `Writing ${chapter.title}`);
            const deadline = AbortSignal.timeout(180_000);
            const signal = AbortSignal.any([abort.signal, deadline]);
            let raw = "";
            let timeoutError;
            try {
              raw = await registry.generate(selection, "course", buildSection(missing[0], missing.at(-1)) + scope,
                text => { raw = text; }, { signal, maxOutputTokens: 7000 + missing.length * 1250 });
            } catch (error) {
              abort.signal.throwIfAborted();
              if (missing.every(n => provisional.has(n))) break;
              if (!deadline.aborted && error?.name !== "TimeoutError") throw error;
              timeoutError = error;
              programmingBatchSize = 1;
            }
            const blocks = readCourseLessonBlocks(raw);
            for (const number of missing) {
              const block = blocks.get(number);
              if (!validBlock(outline.lessons[number - 1], block)) continue;
              if (!timeoutError && !attempt && exerciseIssue(block)) provisional.set(number, block);
              else drafted.set(number, block);
            }
            if (attempt) for (const [n, block] of provisional) if (!drafted.has(n)) drafted.set(n, block);
            if (timeoutError) {
              // Only publish a contiguous prefix of complete, validated blocks.
              const gap = numbers.findIndex(number => !drafted.has(number));
              if (gap > 0) numbers.length = gap;
              if (gap === 0) {
                if (attempt) throw timeoutError;
                numbers.length = 1;
              }
            }
          }
          for (const number of numbers) {
            const planned = outline.lessons[number - 1];
            let block = drafted.get(number) ?? provisional.get(number);
            if (!block) {
              const runtime = planned.learning?.runnableExercise;
              const format = runtime ? [
                caseInstructions,
                "Use this exact structure. Replace the sample exercise with the actual objective.",
                "~~~task-" + runtime,
                runtime === "sql" ? sqlTaskInstructions : "Implement the requested function.",
                "--- starter ---",
                runtime === "python" ? "def solve(value):\n    return None" : runtime === "javascript" ?
                  "function solve(value) { return undefined; }" : runtime === "sql" ? "-- Editable SQLite setup and view" : "// Editable starter source",
                "--- cases ---",
                'Return one raw JSON array with 2–4 objects. Each has string fields "name", "check", and "expected". Do not use a nested code fence.',
                "~~~",
              ].join("\n") : explanationOnly(planned)
                ? "Show one complete worked example with its result. No response, task or scene."
                : "Include the planned learner action and its response format.";
              store.builds.progress(job, owner, "Rebuilding lesson " + number);
              const recovery = `Write exactly one complete lesson. Start with :::lesson ${number} on its own line and close with :::end on its own line. Start with a short explanation in plain language. Write in ${outline.language === "fa" ? "Persian" : "English"}. Do not wrap the whole lesson in a fence.
Course goal: ${JSON.stringify(outline.goal)}
${format}
Lesson: ${JSON.stringify(planned)}`;
              const raw = await registry.generate(selection, "course", recovery, () => {},
                { signal: AbortSignal.any([abort.signal, AbortSignal.timeout(130_000)]), maxOutputTokens: 3500 });
              block = readCourseLessonBlocks(raw).get(number);
              if (!validBlock(planned, block)) throw new Error("Missing required lesson content or runnable test cases.");
            }
            await publishLesson(block, true);
          }
          continue;
        }
        const prompt = outline ? buildSection(ready + 1, through) :
          buildCourseOpeningPrompt(openingRequest, context, subjectOptions, openingReferences, predecessor);
        const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(outline ? 130_000 : coursePlanTimeout(job.options) + 30_000)]);
        let updateAt = 0;
        let callbackError;
        let lastPreview = "";
        let latestText = "";
        let generationError;
        let acceptedOpening;
        function readOutline(raw, final = false) {
          if (outline) return;
          const parsed = readCourseOutline(raw, issue => { if (final) planIssue = issue; }, { completeChapters: true, courseOptions: subjectOptions });
          const candidate = parsed && { ...applySubjectProfile(parsed, profile, subjectOptions.language), references: openingReferences.length ? openingReferences : undefined,
            research: "requests" in research ? research : undefined };
          const plan = mapGeneratedPlan(candidate);
          const issue = plan && courseLengthIssue(plan.lessons.length, subjectOptions);
          if (plan && !issue && store.builds.plan(job, owner, plan)) {
            outline = plan;
            acceptedOpening = raw.split(/^:::lesson[ \t]+1[ \t]*$/m, 1)[0].trim();
          } else if (final && issue) planIssue = issue;
        }
        function preview(text) {
          latestText = text;
          if (abort.signal.aborted || callbackError || Date.now() - updateAt < 220) return;
          updateAt = Date.now();
          try {
            readOutline(text);
            if (!outline) return;
            const body = previewCourseSection(text, before + 1);
            if (body && body !== lastPreview) {
              lastPreview = body;
              store.builds.progress(job, owner, `Writing lesson ${before + 1} of ${outline.lessons.length}`,
                { title: outline.lessons[before].title, body });
            }
          } catch (error) { callbackError = error; }
        }
        let raw;
        const maxOutputTokens = paced && outline && through === ready + 1 ?
          Math.max(7000, 1400 + 430 * (outline.lessons[ready]?.scenePlan?.count ?? 1)) : 14_000;
        try {
          const correction = missed ? planIssue ??
            "The previous output missed a complete lesson or its required editable code exercise with valid cases. Return the full block and follow the requested formats." : "";
          raw = await registry.generate(selection, "course", prompt + (correction ? `\n${correction}` : ""),
            preview, { signal, maxOutputTokens, planning: !beforeOutline });
        } catch (error) {
          generationError = error;
          raw = latestText;
        }
        if (callbackError) throw callbackError;
        if (abort.signal.aborted) return;
        readOutline(raw, true);
        // A preempted local writer can restart with a different plan. The
        // published map wins. Write the opening against that saved map.
        if (acceptedOpening && !raw.trimStart().startsWith(acceptedOpening)) continue;
        if (outline) {
          const blocks = readCourseLessonBlocks(raw);
          while (ready < through && validBlock(outline.lessons[ready], blocks.get(ready + 1))) {
            const block = blocks.get(ready + 1);
            if (combinedOpening && !beforeOutline) {
              const issue = focusedEnglish ? languagePageIssue(block) : exerciseIssue(block);
              if (issue) break; // Re-enter the normal chapter author with this approved plan.
            }
            await publishLesson(block, combinedOpening && (focusedEnglish || programmingChapterWriting));
            if (abort.signal.aborted) return;
          }
        }
        if (ready > before || (!beforeOutline && outline)) {
          missed = 0;
          planIssue = undefined;
        } else if (missed++ >= 1) {
          throw generationError ?? new Error("The next planned block was missing or incomplete.");
        }
      }
      if (paced && !abort.signal.aborted) {
        if (ready === outline.lessons.length) store.builds.finish(job.id, owner);
        else store.builds.wait(job.id, owner);
      } else if (legacyFirstPractice && !abort.signal.aborted) {
        if (firstPractice) store.builds.progress(job, owner, "Preparing the first practice");
        const error = await firstPractice;
        if (error) throw error;
        if (!abort.signal.aborted) store.builds.finish(job.id, owner);
      }
    } catch (error) {
      if (abort.signal.aborted) return;
      if (storageFull(error)) {
        deferStorage();
        abort.abort();
        return;
      }
      const message = job.options.referenceChapter ? "The chapter’s activities couldn’t finish checking. Retry the chapter build." :
        job.options.revision ? "The revision couldn’t finish. Your lessons are unchanged." :
        job.options.chapterRequest ? "The chapter instructions couldn’t be applied. Your plan and lessons are unchanged." :
        outline && ready === outline.lessons.length ? "The first practice couldn’t finish. Your lessons are saved." :
        outline && error?.name === "TimeoutError" ? `Generation timed out. Retry to resume at lesson ${ready + 1}.` :
        outline ? `Lesson ${ready + 1} couldn’t finish. Ready lessons are saved.` :
        "The course plan couldn’t finish. Your request is saved.";
      if (!closed && writeBuild(() => store.builds.fail(job.id, owner, message))?.changes) console.error("[Vulkan] course:", error.name);
    } finally {
      if (abort.signal.aborted) writeBuild(() => store.builds.release(job.id, owner));
      active.delete(job.id);
      wake();
    }
  }

  function wake() {
    if (closed || Date.now() < storageRetryAt) return;
    while (active.size < 2) {
      const now = Date.now();
      const job = writeBuild(() => store.builds.take(owner, now, now + lease));
      if (!job) break;
      if (active.has(job.id)) {
        writeBuild(() => store.builds.release(job.id, owner));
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
      if (!writeBuild(() => store.builds.renew(job.id, owner, until))) abort.abort();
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
        writeBuild(() => store.builds.release(job.id, owner));
      }
      await Promise.allSettled(jobs.map((entry) => entry.done));
    },
    abort: (id) => active.get(id)?.abort.abort(),
    abortCourse: (courseId) => {
      for (const { job, abort } of active.values()) if (job.courseId === courseId) abort.abort();
    },
  };
}
