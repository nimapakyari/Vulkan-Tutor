import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { buildCourseQuizPrompt, readCourseQuizSet } from "./quizPrompts.mjs";
import { subjectVocabulary } from "../subjects/index.mjs";
import { inspectSceneRecipeLine, inspectNumberedSceneRecipes } from "./recipeInput.mjs";
import { checkTeachingScene, readPractice } from "./artifact.mjs";
import { demoPracticeFixture } from "../../adapters/ai/demo.mjs";
import { compileSceneRecipe } from "./recipe.mjs";
import { compileCourseQuiz } from "./recipeCourseQuiz.mjs";
import { buildSceneBatchRepair, buildSceneRecipeRepair } from "./recipePrompt.mjs";
import { interactionModuleEnabled, isInteractionAvailable, isScenePlanAvailable } from "./interactionAvailability.mjs";
import { recipeRegistry } from "./recipeRegistry.mjs";
import { sceneKindSchema } from "../../../shared/contracts/course.ts";
import { courseQuizSetSchema, fullReadingPractice } from "../../../shared/contracts/courseQuiz.ts";
import { flashcardTermKey } from "../../../shared/contracts/scene.ts";
import { profileStudyLanguage } from "../../../shared/subjectModules/studyLanguage.ts";
import { readingPractice } from "../../../shared/practice/fallback.ts";
import { alignWordScenes, lessonPracticeParts, maxLessonScenes } from "../../../shared/practice/slots.ts";
import { defaultSceneIntent, lessonChartIntent, missingAffordances, preferredSceneIntent, preserveAuthoredTool, sceneEngineEnabled } from "./scene/rollout.mjs";
import { generateSceneActivity } from "./scene/generate.mjs";
import { compileSceneArtifact } from "./scene/artifact.mjs";
import { algorithmExhibitFor } from "./scene/algorithmExhibits.mjs";
import { verifyReadingKeys } from "../subjects/english/readingValidation.mjs";

function lessonForScene(lesson, index, count, parts) {
  if (count === 1 && lesson.scenePlan) return lesson;
  const plan = lesson.scenePlan;
  const slot = plan?.sceneSlots?.[index];
  const position = parts.findIndex(part => part.practiceIndex === index);
  const before = (parts[position - 1]?.body ?? "").trim();
  const after = (parts[position + 1]?.body ?? "").trim();
  const title = plan?.items?.[index] ?? lesson.title;
  const nearby = (plan?.items?.[index] || before.split("\n").at(-1) || "").trim();
  const action = slot?.action || (count > 1 && nearby.length >= 4 ? nearby : undefined) ||
    plan?.action || lesson.practiceBrief || lesson.objective || "Inspect " + title;
  return { ...lesson, title, body: count > 1 ? [before.slice(-1800), after.slice(0, 1000)].filter(Boolean).join("\n\n") || lesson.body : lesson.body,
    scenePlan: { form: plan?.form ?? "inspect", action: action.slice(0, 160),
      observation: (slot?.observation || plan?.observation || lesson.objective || "Observe the parts of " + title).slice(0, 190),
      ...(slot && { scene: slot.scene, teaching: plan.teaching }) } };
}

function incompleteScene(lesson) {
  const fallback = readingPractice(lesson);
  return { ...fallback, id: randomUUID(), validation: { ...fallback.validation, keyCheck: "scene-build-incomplete" } };
}

function reportSceneFailure(lesson, error, index = 0) {
  const reason = String(error?.message ?? error).replace(/\s+/gu, " ").slice(0, 360);
  console.warn(`[Vulkan] Scene build failed for lesson ${lesson.id}, slot ${index + 1}:`, reason);
}

function existingMarkup(activity) {
  return activity?.validation?.state !== "fallback" ? activity?.html?.slice(0, 3200) : undefined;
}

function reusableScene(store, lesson, intent) {
  if (!intent.reuse) return;
  const path = store.courseOutline(lesson.courseId)?.lessons ?? [];
  const sourceIndex = intent.reuse.lesson - 1;
  const position = path.findIndex(entry => entry.id === lesson.id);
  if (sourceIndex < 0 || sourceIndex >= position || !path[sourceIndex]?.id) return;
  const source = store.read(path[sourceIndex].id);
  if (source?.courseId !== lesson.courseId) return;
  const activity = source.activities.find((candidate, index) => {
    const sourceIntent = source.scenePlan?.sceneSlots?.[index]?.scene ?? source.scenePlan?.scene;
    return candidate.scene && candidate.validation?.state === "verified" && candidate.scene.spec.presentation.mode === intent.mode &&
      (!intent.medium || candidate.scene.medium === intent.medium) && (!intent.subject || sourceIntent?.subject === intent.subject);
  });
  if (!activity || (intent.reuse.strategy === "same" && !intent.subject)) return;
  const hasContract = Object.values(intent.affordances ?? {}).some(Boolean);
  const unchanged = intent.reuse.strategy === "same" && intent.experience !== "exercise" &&
    activity.scene.experience === intent.experience && (intent.experience !== "manipulate" || hasContract) &&
    !missingAffordances(activity.scene.spec, intent.affordances).length;
  return { activity, unchanged, title: source.title };
}

export function createPracticeBuilder({ store, registry, validator, practices, resolvePhoto }) {
  return async function prepare(lesson, { instructions, provider, selection, signal, requireVerified = false, quiz, sceneIndex, revisionId,
    allowRepair = true } = {}) {
    signal?.throwIfAborted();
    if (!lesson) throw new Error("This lesson is unavailable.");
    const key = revisionId ? `revision:${revisionId}:${lesson.id}` : quiz
      ? `quiz:${lesson.courseId}:${JSON.stringify([quiz.lessonNumbers, quiz.options])}`
      : lesson.id;
    const task = practices.get(key);
    const current = revisionId ? lesson : store.read(lesson.id);
    if (!current) throw new Error("This lesson is unavailable.");
    const course = quiz?.course ?? store.course?.(current.courseId);
    const latest = store.builds.latest(current.courseId);
    const teachingLanguage = course?.teachingLanguage ?? current.scenePlan?.language ?? latest?.options?.language ?? "en";
    const activeProvider = selection?.provider ?? provider ?? latest?.provider;
    const parts = quiz ? [] : lessonPracticeParts(current.body ?? "");
    const count = current.scenePlan ? current.scenePlan.count ?? 1 : parts.reduce((total, part) =>
      Number.isInteger(part.practiceIndex) ? Math.max(total, part.practiceIndex + 1) : total, 1);
    if (count > maxLessonScenes) throw new Error("This lesson requests too many practice scenes.");
    const builtIn = !quiz && sceneKindSchema.safeParse(current.scenePlan?.kind).success;
    const recipeBatch = count > 1 && (builtIn || current.scenePlan?.kinds?.length || current.scenePlan?.recipes?.some(Boolean));
    const demoFixture = !quiz && process.env.ANY_DEMO === "1" && activeProvider === "demo";
    const useVisuals = !quiz && sceneEngineEnabled() && activeProvider !== "demo";
    const explicitIntent = !quiz && !demoFixture && count === 1 && current.scenePlan?.scene;
    const chartIntent = useVisuals && count === 1 && !explicitIntent && lessonChartIntent(current);
    const preserveRecipe = preserveAuthoredTool(current.scenePlan?.kind, course?.subjectModule,
      [current.question,current.title,current.scenePlan?.action].join(" "),current.scenePlan?.recipe);
    const exhibit = teachingLanguage === "en" && count === 1 && useVisuals && interactionModuleEnabled("computing") &&
      !instructions && !explicitIntent && !preserveRecipe && algorithmExhibitFor(current);
    const previousScene = !quiz && count === 1 && current.activities[0]?.scene;
    const genericBatch = !quiz && !demoFixture && count > 1 && !recipeBatch;
    const sceneIntent = !quiz && count === 1 && (exhibit?.intent || explicitIntent || chartIntent || (previousScene && !demoFixture ? {
      mode: previousScene.spec.presentation.mode, experience: previousScene.experience, medium: previousScene.medium, affordances: previousScene.affordances,
    } : useVisuals && !preserveRecipe && preferredSceneIntent(current)) || (!builtIn && !demoFixture && defaultSceneIntent(current)));
    const sameRequest = task?.instructions === instructions && task?.lessonVersion === current.version;
    const requested = sceneIndex === undefined ? current.activities : [current.activities[sceneIndex]].filter(Boolean);
    if (!quiz && !instructions && requested.some((activity) =>
      (!exhibit || activity.scene) &&
      (requireVerified ? activity.validation?.state === "verified" : activity.validation?.state !== "fallback"))) {
      return current.activities;
    }
    if (task) {
      if (!task.signal.aborted && (!(sceneIntent || genericBatch) || sameRequest) && (sceneIndex === undefined || sceneIndex === task.sceneIndex)) return task.promise;
      await task.promise.catch(() => {});
      return prepare(revisionId ? lesson : store.read(lesson.id), { instructions, provider, selection, signal, requireVerified, quiz, sceneIndex, revisionId, allowRepair });
    }
    const abort = new AbortController();
    const cancellation = signal ? AbortSignal.any([signal, abort.signal]) : abort.signal;
    const runSignal = AbortSignal.any([cancellation, AbortSignal.timeout(210_000)]);
    const promise = (async () => {
      const teaching = !quiz && Boolean(lesson.scenePlan);
      const targetLanguage = course?.subjectModule?.id === "english" ? profileStudyLanguage(course.subjectModule) : undefined;
      const revisionContext = { teachingLanguage, ...(course && { courseTitle: course.title, courseGoal: course.goal }) };
      let savedPlan;
      const selectedModel = () => {
        const latest = store.builds.latest(lesson.courseId);
        return selection ?? registry.selectionFor(latest?.options, provider ?? latest?.provider);
      };
      const generateWithModel = (task, prompt, maxOutputTokens, image) =>
        registry.generate(selectedModel(), task, prompt, () => {}, { signal: runSignal, maxOutputTokens, image });
      const verify = async (activity) => {
        if (!quiz && !activity.interaction?.steps) throw new Error('Include "interaction":{"steps":[...]} with checks for the learning scene.');
        if (teaching) checkTeachingScene(activity);
        const validation = await validator.validate(activity, runSignal);
        return { ...activity, id: randomUUID(), validation };
      };
      const eventImages = async (draft) => {
        const subjects = [...new Set(draft.events.map(event => event.imageSubject).filter(Boolean))].slice(0, 3);
        if (!resolvePhoto || !subjects.length) return;
        const references = store.builds.references(lesson.courseId);
        const research = store.builds.latest(lesson.courseId)?.options?.research !== false;
        const images = await Promise.all(subjects.map(subject => resolvePhoto(subject, references,
          { signal: runSignal, research, exact: true }).catch(() => undefined)));
        runSignal.throwIfAborted();
        return new Map(subjects.flatMap((subject, index) => images[index] ? [[subject, images[index]]] : []));
      };
      const render = async (draft, kind, language, { group, preset } = {}) => {
        if (!draft || (kind && draft.kind !== kind)) throw new Error(kind ? "Use the approved kind: " + kind : "A scene is missing.");
        if (!isInteractionAvailable(draft.kind)) throw new Error("This practice module is inactive.");
        const behavior = lesson.scenePlan?.behavior;
        if (kind === "illustration" && behavior && !(behavior === "poseEdit" ? draft.frames && draft.adjust : draft[behavior])) {
          throw new Error("The learner must be able to perform the planned illustration action: " + behavior);
        }
        if (preset && draft.preset !== preset) throw new Error("Use the approved studio preset: " + preset + ".");
        if (language && draft.lang.split("-")[0] !== language) throw new Error("Use the approved teaching language: " + language + ".");
        const draftLanguage = draft.exampleLang ?? draft.passageLang ?? draft.termLanguage ?? draft.audioLanguage;
        if (targetLanguage && draftLanguage && new Intl.Locale(draftLanguage).language !== targetLanguage) {
          throw new Error("Use the approved target language: " + targetLanguage + ".");
        }
        const chart = lesson.scenePlan?.chart;
        if (chart && !isDeepStrictEqual(draft.graph, chart)) {
          throw new Error("Copy the approved chart exactly, including labels, units and each series' values.");
        }
        const approvedMedia = lesson.scenePlan?.mediaAsset;
        if (approvedMedia && draft.asset !== approvedMedia) throw new Error("Use the approved media asset: " + approvedMedia + ".");
        if (draft.kind === "flashcards") {
          const { deckSize, deckTerms } = lesson.scenePlan ?? {};
          const expected = deckSize ?? deckTerms?.length;
          if (expected !== undefined && draft.cards?.length !== expected) throw new Error(`Include all ${expected} approved flashcards in one deck.`);
          if (deckTerms?.some((term, index) => flashcardTermKey(term) !== flashcardTermKey(draft.cards[index].term))) {
            throw new Error("Keep the approved flashcard terms in order: " + deckTerms.join(", "));
          }
        }
        if (group) {
          const targets = draft.turns?.map(({ target }) => target.normalize("NFKC").toLowerCase());
          if (targets?.length !== group.length ||
              group.some((target, index) => target.normalize("NFKC").toLowerCase() !== targets[index])) {
            throw new Error("Keep the approved targets in order: " + group.join(", "));
          }
        }
        if (draft.kind === "network-lab" && draft.goal.type === "path") {
          // A contrast lesson fails if a learner can ignore every weight and
          // still take the fewest-hop path. Give the usual repair pass a reason.
          const intent = [lesson.objective, lesson.scenePlan?.observation, lesson.title].join(" ");
          if (draft.goal.contrast == null && /\b(?:more|fewest|fewer)[ -](?:hops?|edges?|steps?)\b|یال(?:‌های)? کمتر/iu.test(intent) &&
              /\b(?:cheapest|weights?|costs?|weighted|fare)\b|ارزان|وزن|هزینه/iu.test(intent) && !/\btie[- ]?break/iu.test(intent)) {
            draft = { ...draft, goal:{ ...draft.goal, contrast:true } };
          }
        }
        return verify(compileSceneRecipe(draft, draft.kind === "timeline-lab" ? await eventImages(draft) : undefined));
      };
      const compose = async () => {
        const { kind, recipe, language = teachingLanguage, presets, priorDraft } = lesson.scenePlan;
        const slot = { preset: presets?.[0] };
        let reason = instructions ?? lesson.scenePlan.repairHint ?? "The lesson is missing valid scene data.";
        if (!instructions && recipe) {
          try { return [await render(recipe, kind, language, slot)]; }
          catch (error) {
            runSignal.throwIfAborted();
            reason = error instanceof Error ? error.message : String(error);
          }
        }
        let original = recipe ?? priorDraft;
        const previousMarkup = instructions && !original ? existingMarkup(current.activities[0]) : undefined;
        const recover = activeProvider !== "demo" && recipeRegistry.get(kind)?.module === "language";
        const budget = kind === "flashcards" ? 1000 + (lesson.scenePlan.deckSize ?? 24) * 195 :
          ["language-lab", "reading-evidence", "reading-headings", "listening-set", "composed-scene"].includes(kind) ? 3200 : 2400;
        for (let attempt = 0; attempt < (recover ? 2 : 1); attempt++) {
          const draftBefore = original;
          const repaired = await generateWithModel("repair", buildSceneRecipeRepair({ ...lesson, ...revisionContext }, reason, draftBefore,
            { instructions, previousMarkup, fullContract: recover, targetLanguage }), budget);
          const inspected = /^\s*:::scene\b/m.test(repaired) ? inspectSceneRecipeLine(repaired, draftBefore, lesson.body) :
            inspectSceneRecipeLine(":::scene " + repaired, draftBefore, lesson.body);
          const replacement = inspected.recipe;
          try {
            if (!replacement && inspected.issue) throw new Error(inspected.issue);
            const activity = await render(replacement, kind, language, slot);
            savedPlan = { ...lesson.scenePlan, recipe: replacement };
            delete savedPlan.repairHint;
            delete savedPlan.priorDraft;
            return [activity];
          } catch (error) {
            runSignal.throwIfAborted();
            if (!recover || attempt > 0) throw error;
            reason = `The previous replacement failed verification. ${error.message}`;
            // A failed patch can keep carrying the same invalid fields into every retry.
            const regenerate = draftBefore && kind === "language-lab" && !instructions && !recipe;
            original = regenerate ? undefined : [replacement, inspected.draft, draftBefore].find(candidate => candidate?.kind === kind);
          }
        }
      };
      const composeBatch = async () => {
        const { count, kind, kinds, language = teachingLanguage, recipes, items, groups, presets, repairHints, repairDrafts } = lesson.scenePlan;
        const indices = sceneIndex === undefined ? Array.from({ length: count }, (_, index) => index) : [sceneIndex];
        const result = Array.from({ length: count }, (_, index) => current.activities[index]);
        const revised = Array.from({ length: count }, (_, index) => recipes?.[index] ?? null);
        const authored = kind === "word" && items?.length === count ? alignWordScenes(items, revised) : revised;
        async function place(index, draft) {
          runSignal.throwIfAborted();
          try {
            if (kind === "word" && items?.[index] && draft?.term?.normalize("NFKC").toLowerCase() !== items[index].normalize("NFKC").toLowerCase()) {
              throw new Error("Keep the approved word: " + items[index]);
            }
            if (!draft && repairHints?.[index + 1]) throw new Error(repairHints[index + 1]);
            result[index] = await render(draft, kinds?.[index] ?? kind, language, { group: groups?.[index], preset: presets?.[index] });
            revised[index] = draft;
            return null;
          }
          catch (error) {
            runSignal.throwIfAborted();
            return { number: index + 1, reason: String(error.message).slice(0, 260) };
          }
        }
        const pending = instructions ? indices.map((index) => ({ number: index + 1, reason: "Requested revision." })) :
          (await Promise.all(indices.map((index) => place(index, authored[index])))).filter(Boolean);
        if (pending.length) {
          if (!allowRepair) throw new Error(pending.map(({ number, reason }) => `Activity ${number}: ${reason}`).join("\n"));
          try {
            const slots = pending.map(slot => ({ ...slot, original: authored[slot.number - 1] ?? repairDrafts?.[slot.number] }));
            const originals = new Map(slots.filter(slot => slot.original).map(slot => [slot.number, slot.original]));
            const repairTokens = pending.reduce((budget, { number }) => {
              const selected = kinds?.[number - 1] ?? kind;
              return budget + (selected === "composed-scene" ? 2800 :
                ["language-lab", "decision-lab", "timeline-lab", "motion-lab"].includes(selected) ? 1300 :
                ["reading-evidence", "reading-headings"].includes(selected) ? 1700 :
                ["illustration", "source-compare", "search-strategy", "step-motion", "code-trace", "canvas", "register-shift"].includes(selected) ? 1000 : 550);
            }, 450);
            const raw = await generateWithModel("repair", buildSceneBatchRepair({ ...lesson, ...revisionContext }, slots, instructions, targetLanguage),
              Math.min(10_000, repairTokens));
            const { recipes: replacements, issues } = inspectNumberedSceneRecipes(raw, originals, lesson.body);
            const remaining = await Promise.all(pending.map(({ number }) =>
              issues.has(number) ? { number, reason: issues.get(number) } : place(number - 1, replacements.get(number))));
            if (sceneIndex !== undefined && remaining.some(Boolean)) throw new Error("The selected scene could not be updated.");
            for (const issue of remaining.filter(Boolean)) reportSceneFailure(lesson, issue.reason, issue.number - 1);
          } catch (error) {
            runSignal.throwIfAborted();
            if (instructions || requireVerified) throw error;
          }
        }
        if ((instructions || requireVerified) && !result.some((activity) => activity?.validation?.state === "verified")) {
          throw new Error("No scene in the lesson passed verification.");
        }
        savedPlan = { ...lesson.scenePlan, recipes: revised };
        delete savedPlan.repairHints;
        const remainingDrafts = Object.fromEntries(Object.entries(repairDrafts ?? {}).filter(([number]) => !revised[Number(number) - 1]));
        if (Object.keys(remainingDrafts).length) savedPlan.repairDrafts = remainingDrafts;
        else delete savedPlan.repairDrafts;
        const parts = lessonPracticeParts(lesson.body);
        return result.map((activity, index) => {
          if (activity) return activity;
          const at = parts.findIndex((part) => part.practiceIndex === index);
          const context = parts[at - 1]?.body?.trim().split("\n").at(-1)?.slice(0, 160);
          const item = items?.[index];
          const objective = item ? `${item} · ${lesson.objective || lesson.title}` : context || lesson.objective;
          return incompleteScene({ title: lesson.title, objective });
        });
      };
      const generateQuiz = async (reason) => {
        const context = store.context(lesson.courseId, lesson.objective || lesson.title, lesson.id, undefined, quiz.lessonIds);
        const language = teachingLanguage;
        const course = { ...quiz.course, teachingLanguage };
        if (course.subjectModule?.id === "programming") context.subjectVocabulary = subjectVocabulary(course.subjectModule, store,
          quiz.lessons.map(({ title, objective }) => title + " " + (objective ?? "")).join(" ").slice(0, 3200));
        const englishReview = quiz.options.englishStudyPurpose === "practice" ? subjectVocabulary(course.subjectModule, store,
          quiz.lessons.map(({ title, objective }) => title + " " + (objective ?? "")).join(" ").slice(0, 3200))?.due : undefined;
        const checkReadingKeys = quiz.options.english?.skill === "reading" && selectedModel().provider !== "demo";
        const writeQuiz = async (options, passageNumber) => {
          const prompt = buildCourseQuizPrompt(course, quiz.lessons, context, reason, options, passageNumber, englishReview);
          const raw = await generateWithModel("quiz", prompt, Math.min(9600, (options.english ? 2100 : 550) + 340 * options.questionCount));
          const draft = readCourseQuizSet(raw, options, language, course.subjectModule, passageNumber);
          for (const question of draft.questions) {
            if (question.lessonNumber && !quiz.lessonNumbers.includes(question.lessonNumber)) throw new Error("Use a lessonNumber from the selected scope.");
            if (!question.lessonNumber && quiz.lessonNumbers.length===1) question.lessonNumber=quiz.lessonNumbers[0];
          }
          if (checkReadingKeys) {
            await verifyReadingKeys(draft, (prompt, budget) => generateWithModel("quiz", prompt, budget), passageNumber);
          }
          return draft;
        };
        let parsed;
        if (quiz.options.english?.fullReading) {
          const outcomes = await Promise.allSettled(fullReadingPractice.questions.map((questionCount, index) =>
            writeQuiz({ ...quiz.options, questionCount }, index + 1)));
          const failed = outcomes.find(outcome => outcome.status === "rejected");
          if (failed) throw failed.reason;
          const sections = outcomes.map(outcome => outcome.value);
          parsed = courseQuizSetSchema.parse({ lang: language,
            session: { ...sections[0].session, fullReading: true },
            passages: sections.map(section => section.passage),
            questions: sections.flatMap((section, index) => section.questions.map(question => ({ ...question,
              reading: { ...question.reading, passage: index + 1 },
            }))),
          });
        } else parsed = await writeQuiz(quiz.options);
        const activity = await verify(compileCourseQuiz(parsed));
        activity.reviewLessons = parsed.questions.map(q=>q.lessonNumber ?? null);
        if (checkReadingKeys) activity.validation.keyCheck = "reading-key-review";
        else if (parsed.questions.some(({ type }) => type === "numeric")) activity.validation.keyCheck = "quiz-calculation";
        return [activity];
      };
      const generateTyped = (item, intent, prior, sharedFrom, previousMarkup) => generateSceneActivity({ lesson: { ...item, ...revisionContext }, intent,
        generate: generateWithModel, validate: (artifact, signal) => validator.validate(artifact, signal), signal: runSignal,
        references: store.builds.references?.(lesson.courseId), research: store.builds.latest(lesson.courseId)?.options?.research !== false,
        imageInput: registry.supportsImageInput?.(activeProvider) ?? false, resolvePhoto,
        instructions, prior, sharedFrom, previousMarkup });
      const buildTyped = async (item, intent, previous) => {
        const reused = !instructions && !revisionId ? reusableScene(store, item, intent) : undefined;
        if (reused?.unchanged) {
          if (!intent.affordances) return reused.activity;
          const checked = { ...reused.activity, scene: { ...reused.activity.scene, affordances: intent.affordances } };
          try {
            const validation = await validator.validate(checked, runSignal);
            if (validation?.state === "verified") return { ...checked, validation };
          } catch { runSignal.throwIfAborted(); }
        }
        const prior = previous?.scene?.spec ?? reused?.activity.scene.spec;
        return generateTyped(item, intent, prior, reused?.title, instructions && !prior ? existingMarkup(previous) : undefined);
      };
      const composeTypedBatch = async () => {
        const indices = sceneIndex === undefined ? Array.from({ length: count }, (_, index) => index) : [sceneIndex];
        const activities = Array.from({ length: count }, (_, index) => current.activities[index]);
        for (const index of indices) {
          const item = lessonForScene(current, index, count, parts);
          const previous = activities[index]?.scene;
          const intent = item.scenePlan.scene ?? (previous ? { mode: previous.spec.presentation.mode,
            experience: previous.experience, medium: previous.medium } : defaultSceneIntent(item));
          try {
            const activity = await buildTyped(item, intent, activities[index]);
            activities[index] = { ...activity, id: randomUUID() };
          } catch (error) {
            runSignal.throwIfAborted();
            reportSceneFailure(item, error, index);
            if (instructions || revisionId) throw error;
            activities[index] ??= incompleteScene(item);
          }
        }
        if (requireVerified && !activities.some(activity => activity?.validation?.state === "verified")) {
          throw new Error("No scene in the lesson passed verification.");
        }
        savedPlan = { ...lessonForScene(current, 0, count, parts).scenePlan, ...current.scenePlan, count };
        return activities;
      };
      let activities;
      try {
        if (!quiz && !sceneIntent && !isScenePlanAvailable(current.scenePlan)) {
          throw new Error("This practice module is inactive.");
        }
        if (quiz) {
          try { activities = await generateQuiz(); }
          catch (error) {
            runSignal.throwIfAborted();
            activities = await generateQuiz(error instanceof Error ? error.message.slice(0, 500) : "Return a valid quiz.");
          }
        } else if (exhibit) {
          const activity = compileSceneArtifact(exhibit.spec, sceneIntent);
          activities = [{ ...activity, id: randomUUID(), validation: await validator.validate(activity, runSignal) }];
          savedPlan = { scene: sceneIntent, form: sceneIntent.experience === "demonstrate" ? "inspect" : "adjust",
            action: exhibit.spec.title, observation: exhibit.spec.description.slice(0, 190) };
        } else if (sceneIntent) {
          try {
            const activity = await buildTyped(lessonForScene(current, 0, count, parts), sceneIntent, current.activities[0]);
            activities = [{ ...activity, id: randomUUID() }];
            if (chartIntent) {
              const { kind: _kind, recipe: _recipe, repairHint: _repairHint, repairDraft: _repairDraft, ...plan } = current.scenePlan;
              savedPlan = { ...plan, scene: chartIntent };
            }
          } catch (error) {
            runSignal.throwIfAborted();
            if (!builtIn || explicitIntent || chartIntent || instructions || sceneIntent.mode === "3d") throw error;
            activities = await compose();
          }
        } else if (recipeBatch) activities = await composeBatch();
        else if (genericBatch) activities = await composeTypedBatch();
        else if (builtIn) activities = await compose();
        else if (demoFixture) {
          const fixture = readPractice(demoPracticeFixture(current)).activities[0];
          if (!fixture || count > 1) throw new Error("This demo does not include that practice.");
          activities = [await verify(fixture)];
        } else throw new Error("This lesson has no supported practice plan.");
        runSignal.throwIfAborted();
      } catch (error) {
        if (!quiz && !genericBatch && !cancellation.aborted) reportSceneFailure(current, error, sceneIndex);
        if (cancellation.aborted || requireVerified || quiz || ((sceneIntent || genericBatch) && instructions)) throw error;
        if (current.activities.some((activity) => activity.validation?.state !== "fallback")) {
          throw new Error("The existing activity is still available.");
        }
        activities = teaching || sceneIntent ? [incompleteScene(lesson)] : [{ ...readingPractice(lesson), id: randomUUID() }];
      }
      if (revisionId) {
        if (!activities.length || activities.some((activity) => activity.validation?.state !== "verified")) {
          throw new Error("The revised activities could not all be verified.");
        }
        if (savedPlan) lesson.scenePlan = savedPlan;
        return activities;
      }
      if (cancellation.aborted || !activities.length ||
          !(quiz ? store.saveQuiz(lesson, activities[0], quiz.lessonNumbers, quiz.options, quiz.lessonIds) : store.savePractice(lesson, activities, savedPlan,
            sceneIntent || genericBatch ? current.activities : undefined))) {
        throw new Error("Practice did not finish or the lesson was removed.");
      }
      return activities;
    })().finally(() => {
      practices.delete(key);
    });
    practices.set(key, { courseId: lesson.courseId, abort, signal: runSignal, promise, sceneIndex, instructions, lessonVersion: current.version });
    return promise;
  };
}
