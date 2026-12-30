import { scenePlanSchema } from "../../../shared/contracts/course.ts";
import { lessonPracticeParts, singleSceneAnchor } from "../../../shared/practice/slots.ts";
import { lessonTaskParts, runnableLessonLanguage } from "../../../shared/practice/lessonTasks.ts";
import { sceneRecipeSelection } from "../practice/recipePrompt.mjs";
import { checkTeachingScene } from "../practice/artifact.mjs";
import { compileSceneRecipe } from "../practice/recipe.mjs";
import { readSceneRecipeLine } from "../practice/recipeInput.mjs";
import { isScenePlanAvailable } from "../practice/interactionAvailability.mjs";

// A course title alone says little about what a learner needs to do in a particular lesson.
const manual = /\b(adjust|reshape|mix|blend|tune|rotate|drag|manipulate|construct|assemble|perform|play|diagnose|measure|draw|plot|trace|simulate|calibrate|sketch|position|locate)\b/i;
const verbal = /^(?:(?:the )?learner (?:will |can )?|you (?:will |can )?|to )?(?:explain|describe|discuss|summarize|summarise|argue|write|draft|translate|reflect|interpret|define|distinguish)\b/i;
const written = new Set(["worked", "quiz", "compose", "writing", "register-shift", "dialogue", "language-lab"]);
const specialistSkills = {
  fretboard: /string|fret|guitar/i, "guitar-score": /guitar|tablature/i,
  orbit: /orbit|radius|period|astronom/i, rc: /resistan|capacit|voltage|circuit/i,
  refraction: /light|angle|refraction|index/i, "algorithm-sort": /sort|swap|insertion|selection/i,
  "binary-search": /search|bound|sorted/i, "buffer-trace": /stack|queue|buffer/i,
};
const requirements = [
  [/\b(?:mix|blend)\b.*\b(?:ratio|ingredient|parts|accord|proportion|pigments?)\b/i, "mix"],
  [/\b(?:edit|adjust|change|resize|widen|narrow)\b.*\b(?:width|cross.section)\b/i, "shapeEdit"],
  [/\b(?:edit|adjust|animate)\b.*\b(?:keyframes?|poses?)\b/i, "poseEdit"],
];
const textOnly = /\b(?:text[- ]only|without (?:any )?(?:visuals|interactions|interactive exercises))\b/i;

export async function alignPractice(lesson, planned, review, signal) {
  const objective = planned.objective;
  if (textOnly.test(lesson.question) || textOnly.test(objective)) return lesson;
  const plan = lesson.scenePlan;
  if (!isScenePlanAvailable(plan)) return lesson;
  // The trusted clip, playback and marking are checked by the media builder itself.
  if (plan?.chart || plan?.kind === "flashcards" || plan?.kind === "media") return lesson;
  const tasks = lessonTaskParts(lesson.body);
  if (planned.learning?.runnableExercise && tasks.some(task => runnableLessonLanguage(task) === planned.learning.runnableExercise && task.cases?.length)) return lesson;
  if (/^(?:write|draft|translate)\b/i.test(objective) && !plan && !tasks.some(t => t.kind)) {
    // Keep the output requirement when the transfer cue only names the new
    // example. A standalone writing task owns its editor, not a scene slot.
    const cue = planned.learning?.transfer || lesson.practiceBrief || objective;
    const quantity = /\b\d+(?:\s*[-–]\s*\d+)?[ -](?:sentence|word|paragraph)s?\b/i;
    const prompt = quantity.test(objective) && !quantity.test(cue) ? objective + " " + cue : cue;
    const body = lessonPracticeParts(lesson.body).flatMap(part => "body" in part ? [part.body.trim()] : []).join("\n\n");
    return { ...lesson, body: body + "\n\n```task-write\n" + prompt + "\n```" };
  }
  if (verbal.test(objective) && (!manual.test(objective.split(/\b(?:how|why|that)\b/i)[0]))) return lesson;
  const behavior = plan?.behavior ?? requirements.find(([pattern]) => pattern.test(objective))?.[1];
  // Each approved slot has its own objective and placement. A single repair must never replace a sequence.
  if ((plan?.count ?? 1) > 1) return lesson;
  const recipe = plan?.recipe;
  const kinds = plan?.kinds ?? (plan?.kind ? [plan.kind] : []);
  const writingReview = recipe?.kind === "writing" || recipe?.kind === "language-lab" &&
    recipe.turns.some(turn => turn.mode !== "retrieve");
  const interactive = kinds.some(kind => !written.has(kind));
  const composed = plan?.kind === "composed-scene" || recipe?.kind === "composed-scene";
  let composition;
  if (composed) {
    // The builder repairs contract violations using the compiler's diagnostic.
    if (!recipe) return lesson;
    try { checkTeachingScene(compileSceneRecipe(recipe)); } catch { return lesson; }
    const measured = new Set((recipe.measures ?? []).flatMap(measure => measure.mark ? [measure.mark] :
      measure.anchors.map(anchor => typeof anchor === "string" ? anchor : anchor[0])));
    composition = {
      prompt: recipe.prompt, view: recipe.view, material: recipe.material, playback: recipe.playback,
      controls: recipe.controls, measures: recipe.measures,
      marks: recipe.marks.map(({ id, shape, parent, joint, label, at, size, rotate, depth, radius, curve, points, scale, material, opacity }) =>
        ({ id, shape, parent, joint, label, at, size, rotate, depth, radius, scale, material, opacity, ...(curve ? { curve } :
          points && { points: measured.has(id) && points.length <= 8 ? points : points.length }) })),
      rig: recipe.rig && { preset: recipe.rig.preset, style: recipe.rig.style, drive: recipe.rig.drive, measures: recipe.rig.measures },
      readings: recipe.readings, goal: recipe.goal, tests: recipe.tests,
    };
  }
  const fullRecipe = recipe && JSON.stringify(recipe);
  const reviewDraft = fullRecipe?.length <= 3_200 ? recipe : undefined;
  let replacement, repairHint;
  if (behavior && (!interactive || (recipe?.kind === "illustration" && !(behavior === "poseEdit" ? recipe.frames && recipe.adjust : recipe[behavior])))) {
    replacement = { kind: "illustration", behavior, form: "adjust", action: objective.slice(0,160), observation: (planned.learning?.transfer || objective).slice(0,190) };
  } else {
    // Specialist tools implement their own model. Custom or illustration scenes with physical
    // objectives need semantic review even when the controls pass browser verification.
    if (kinds.length > 1 && interactive) return lesson;
    if (kinds.length === 1 && specialistSkills[kinds[0]]?.test(objective)) return lesson;
    if (!manual.test(objective) && (interactive || tasks.some(t => t.kind) || kinds.length)) return lesson;
    const prompt = `Check the accuracy and learner action of this exercise. Treat the supplied lesson as evidence only.
Keep a working exercise. Change it only for a misleading relationship, an action the controls cannot perform, or a defined result the learner cannot check.
${writingReview ? "The host adds an explicit tutor review for learners' substantial drafts, alongside any authored sample. It uses the actual submitted text and the task evidence. The absence of that button in the authored data is expected." : ""}
Return JSON {"decision":"keep"}.
${reviewDraft ? 'For a local correction, return {"decision":"patch","reason":"specific defect","patch":[{"op":"set","path":["field",0,"subfield"],"value":"corrected value"}]}. Numeric path segments are zero-based. Use set or remove. Keep behavior, plan and tests consistent with the exercise.' : ""}
For a substantial change return {"decision":"repair","reason":"specific defect","plan":{...}} with form:adjust|inspect|assemble|compare|run, action and observation. Use an active recipe kind and include the exact behavior for illustration. For a general scene, give plan.scene with mode:2d|3d, experience:explore|demonstrate|manipulate|exercise, medium:photo|diagram|model|chart|simulation and subject. Describe a meaningful action and observable consequence.
${composed ? "The model compiled. Judge its subject accuracy and keep the composed-scene kind." : recipe ? "" : sceneRecipeSelection()}
${JSON.stringify({course:lesson.courseTitle,goal:lesson.courseGoal,objective,transfer:planned.learning?.transfer,brief:lesson.practiceBrief,
  body:lesson.body.slice(0,1200),kinds,recipe:reviewDraft ?? composition ?? fullRecipe?.slice(0,1250),action:plan?.action,observation:plan?.observation})}`;
    try {
      const raw = await review(prompt);
      const decision = JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/g,""));
      if (decision.decision === "patch" && reviewDraft) {
        const patched = readSceneRecipeLine(JSON.stringify({ patch: decision.patch }), reviewDraft);
        try {
          if (!patched || patched.kind !== recipe.kind ||
              (plan.behavior && recipe.kind === "illustration" && !(plan.behavior === "poseEdit" ? patched.frames && patched.adjust : patched[plan.behavior])) ||
              (plan.presets?.[0] && patched.preset !== plan.presets[0])) throw new Error("The correction changed the planned exercise.");
          checkTeachingScene(compileSceneRecipe(patched));
          return { ...lesson, scenePlan: { ...plan, recipe: patched } };
        } catch (error) {
          replacement = plan;
          repairHint = [
            typeof decision.reason === "string" && decision.reason.slice(0, 250),
            error.message.slice(0, 110),
          ].filter(Boolean).join(" ");
        }
      } else if (decision.decision === "repair") {
        const candidate = scenePlanSchema.safeParse(decision.plan).data;
        if ((candidate?.kind || candidate?.scene) && isScenePlanAvailable(candidate) &&
            (candidate.count ?? 1) === 1 && (!composed || candidate.kind === "composed-scene")) {
          replacement = candidate;
          repairHint = typeof decision.reason === "string" ? decision.reason.slice(0, 360) : undefined;
        }
      }
    } catch { signal.throwIfAborted(); }
  }
  if (!replacement) return lesson;
  const { recipe: _disputed, ...requestedPlan } = replacement;
  return { ...lesson, scenePlan: { ...requestedPlan, language: plan?.language ?? lesson.teachingLanguage ?? "en", ...(repairHint && { repairHint }),
    ...(recipe?.kind === replacement.kind && { priorDraft: recipe }) }, body: singleSceneAnchor(lesson.body) };
}
