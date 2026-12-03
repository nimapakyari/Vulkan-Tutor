import { randomUUID } from "node:crypto";
import { buildCourseQuizPrompt, buildPracticePrompt, readCourseQuizSet, readNumberedSceneRecipes, readSceneRecipeLine } from "../generation/prompts.mjs";
import { checkTeachingScene, readPractice } from "./artifact.mjs";
import { compileSceneRecipe } from "./recipe.mjs";
import { compileCourseQuiz } from "./recipeCourseQuiz.mjs";
import { buildSceneBatchRepair, buildSceneRecipeRepair } from "./recipePrompt.mjs";
import { sceneKindSchema } from "../../../shared/contracts/course.ts";
import { readingPractice } from "../../../shared/practice/fallback.ts";
import { alignWordScenes, lessonPracticeParts } from "../../../shared/practice/slots.ts";

export function createPracticeBuilder({ store, registry, validator, practices }) {
  return async function prepare(lesson, { instructions, provider, selection, signal, requireVerified = false, quiz, sceneIndex, revisionId } = {}) {
    signal?.throwIfAborted();
    if (!lesson) throw new Error("This lesson is unavailable.");
    const key = revisionId ? `revision:${revisionId}:${lesson.id}` : quiz
      ? `quiz:${lesson.courseId}:${JSON.stringify([quiz.lessonNumbers, quiz.options])}`
      : lesson.id;
    const task = practices.get(key);
    const current = revisionId ? lesson : store.read(lesson.id);
    if (!current) throw new Error("This lesson is unavailable.");
    const requested = sceneIndex === undefined ? current.activities : [current.activities[sceneIndex]].filter(Boolean);
    if (!quiz && !instructions && requested.some((activity) =>
      requireVerified ? activity.validation?.state === "verified" : activity.validation?.state !== "fallback")) return current.activities;
    if (task) {
      if (!task.signal.aborted && (sceneIndex === undefined || sceneIndex === task.sceneIndex)) return task.promise;
      await task.promise.catch(() => {});
      return prepare(revisionId ? lesson : store.read(lesson.id), { instructions, provider, selection, signal, requireVerified, quiz, sceneIndex, revisionId });
    }
    const abort = new AbortController();
    const cancellation = signal ? AbortSignal.any([signal, abort.signal]) : abort.signal;
    const runSignal = AbortSignal.any([cancellation, AbortSignal.timeout(210_000)]);
    const promise = (async () => {
      const teaching = !quiz && Boolean(lesson.scenePlan);
      const batch = teaching && (lesson.scenePlan.count ?? 1) > 1;
      const builtIn = teaching && sceneKindSchema.safeParse(lesson.scenePlan.kind).success;
      let savedPlan;
      const numberedScenes = quiz ? 0 : teaching ? 1 : lessonPracticeParts(lesson.body ?? "").reduce((count, part) =>
        "practiceIndex" in part && part.practiceIndex !== null ? Math.max(count, part.practiceIndex + 1) : count, 0);
      const generateWithModel = (task, prompt, maxOutputTokens) => {
        const latest = store.builds.latest(lesson.courseId);
        const model = selection ?? registry.selectionFor(latest?.options, provider ?? latest?.provider);
        return registry.generate(model, task, prompt, () => {}, { signal: runSignal, maxOutputTokens });
      };
      const verify = async (activity) => {
        if (!quiz && !activity.interaction?.steps) throw new Error('Include "interaction":{"steps":[...]} with checks for the learning scene.');
        if (teaching) checkTeachingScene(activity);
        const validation = await validator.validate(activity, runSignal);
        return { ...activity, id: randomUUID(), validation };
      };
      const render = async (draft, kind, language, { group, preset } = {}) => {
        if (!draft || (kind && draft.kind !== kind)) throw new Error(kind ? "Use the approved kind: " + kind : "A scene is missing.");
        const behavior = lesson.scenePlan?.behavior;
        if (kind === "illustration" && behavior && !(behavior === "poseEdit" ? draft.frames && draft.adjust : draft[behavior])) {
          throw new Error("The learner must be able to perform the planned illustration action: " + behavior);
        }
        if (preset && draft.preset !== preset) throw new Error("Use the approved studio preset: " + preset + ".");
        if (language && draft.lang.split("-")[0] !== language) throw new Error("Use the approved teaching language: " + language + ".");
        if (group) {
          const targets = draft.turns?.map(({ target }) => target.normalize("NFKC").toLowerCase());
          if (targets?.length !== group.length ||
              group.some((target, index) => target.normalize("NFKC").toLowerCase() !== targets[index])) {
            throw new Error("Keep the approved targets in order: " + group.join(", "));
          }
        }
        return verify(compileSceneRecipe(draft));
      };
      const compose = async () => {
        const { kind, recipe, language, presets, priorDraft } = lesson.scenePlan;
        const slot = { preset: presets?.[0] };
        let reason = instructions ?? lesson.scenePlan.repairHint ?? "The lesson is missing valid scene data.";
        if (!instructions && recipe) {
          try { return [await render(recipe, kind, language, slot)]; }
          catch (error) {
            runSignal.throwIfAborted();
            reason = error instanceof Error ? error.message : String(error);
          }
        }
        const original = recipe ?? priorDraft;
        const repaired = await generateWithModel("repair", buildSceneRecipeRepair(lesson, reason, original),
          ["language-lab", "reading-evidence", "reading-headings", "composed-scene"].includes(kind) ? 3200 : 2400);
        const replacement = readSceneRecipeLine(repaired, original);
        const activity = await render(replacement, kind, language, slot);
        savedPlan = { ...lesson.scenePlan, recipe: replacement };
        delete savedPlan.repairHint;
        delete savedPlan.priorDraft;
        return [activity];
      };
      const composeBatch = async () => {
        const { count, kind, kinds, language, recipes, items, groups, presets, repairHints, repairDrafts } = lesson.scenePlan;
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
            const raw = await generateWithModel("repair", buildSceneBatchRepair(lesson, slots, instructions),
              Math.min(10_000, repairTokens));
            const replacements = readNumberedSceneRecipes(raw, originals);
            const remaining = await Promise.all(pending.map(({ number }) => place(number - 1, replacements.get(number))));
            if (sceneIndex !== undefined && remaining.some(Boolean)) throw new Error("The selected scene could not be updated.");
          } catch (error) {
            runSignal.throwIfAborted();
            if (instructions || requireVerified) throw error;
          }
        }
        if (!result.some((activity) => activity?.validation?.state === "verified")) throw new Error("No scene in the lesson passed verification.");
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
          return { ...readingPractice({ title: lesson.title, objective }), id: randomUUID() };
        });
      };
      const generateQuiz = async (reason) => {
        const context = store.context(lesson.courseId, lesson.objective || lesson.title, lesson.id, undefined, quiz.lessonIds);
        const language = "en";
        const prompt = buildCourseQuizPrompt({ ...quiz.course, language }, quiz.lessons, context, reason, quiz.options);
        const raw = await generateWithModel("quiz", prompt, Math.min(9600, 550 + 340 * quiz.options.questionCount));
        const parsed = readCourseQuizSet(raw, quiz.options, language);
        const activity = await verify(compileCourseQuiz(parsed));
        if (parsed.questions.some(({ type }) => type === "numeric")) activity.validation.keyCheck = "quiz-calculation";
        return [activity];
      };
      let previousDraft;
      const generate = async (repair, reason) => {
        const context = store.context(lesson.courseId, lesson.objective || lesson.title, lesson.id);
        const prompt = buildPracticePrompt(lesson, context, reason || instructions, repair, previousDraft);
        const task = repair ? "repair" : "practice";
        previousDraft = await generateWithModel(task, prompt, 10_000);
        const { activities, failed } = readPractice(previousDraft);
        if (numberedScenes && (activities.length !== numberedScenes || failed)) {
          throw new Error(`Return exactly ${numberedScenes} complete activity blocks in lesson order.`);
        }
        if (!activities.length || activities.length > 5) {
          throw new Error("The activity response was incomplete.");
        }
        const checks = await Promise.allSettled(activities.map(verify));
        runSignal.throwIfAborted();
        const verified = checks.flatMap((check) => check.status === "fulfilled" ? [check.value] : []);
        if (!verified.length || (numberedScenes && verified.length !== numberedScenes)) {
          throw checks.find((check) => check.status === "rejected").reason;
        }
        return verified;
      };
      let activities;
      try {
        if (quiz) {
          try { activities = await generateQuiz(); }
          catch (error) {
            runSignal.throwIfAborted();
            activities = await generateQuiz(error instanceof Error ? error.message.slice(0, 500) : "Return a valid quiz.");
          }
        } else if (batch) activities = await composeBatch();
        else if (builtIn) activities = await compose();
        else {
          try { activities = await generate(false); }
          catch (error) {
            runSignal.throwIfAborted();
            const reason = error instanceof Error ? error.message : String(error);
            activities = await generate(true, [instructions, reason.slice(0, 220)].filter(Boolean).join("\n"));
          }
        }
        runSignal.throwIfAborted();
      } catch (error) {
        if (cancellation.aborted || requireVerified || quiz) throw error;
        if (current.activities.some((activity) => activity.validation?.state !== "fallback")) {
          throw new Error("The existing activity is still available.");
        }
        activities = [{ ...readingPractice(lesson), id: randomUUID() }];
      }
      if (revisionId) {
        if (!activities.length || activities.some((activity) => activity.validation?.state !== "verified")) {
          throw new Error("The revised activities could not all be verified.");
        }
        if (savedPlan) lesson.scenePlan = savedPlan;
        return activities;
      }
      if (cancellation.aborted || !activities.length ||
          !(quiz ? store.saveQuiz(lesson, activities[0], quiz.lessonNumbers, quiz.options) : store.savePractice(lesson, activities, savedPlan))) {
        throw new Error("Practice did not finish or the lesson was removed.");
      }
      return activities;
    })().finally(() => {
      practices.delete(key);
    });
    practices.set(key, { courseId: lesson.courseId, abort, signal: runSignal, promise, sceneIndex });
    return promise;
  };
}
