import { earlierDecisions, explanationOnly, learningPath, lessonSequence, practiceGuidance } from "./learningPath.mjs";
import { caseLimits } from "../../../shared/practice/lessonTasks.ts";
import { chapterRefinementSchema, courseSubjects, maxChapterLessons, maxCourseChapters } from "../../../shared/contracts/course.ts";
import { courseChapters } from "../../../shared/practice/courseChapters.ts";
import { readPlannedCourse } from "../../../shared/course/readOutline.mjs";
import { readModelJsonObject } from "../../../shared/model/readJsonObject.mjs";
import { chapterFormat, courseLanguageFor, coursePlanningPreferences, courseTeachingStructure, lessonTeachingPreferences, vulkanTutorVoiceFor } from "../../../shared/course/teaching.ts";
import { resolveTeachingLanguage } from "../../../shared/course/teachingLanguage.ts";
import { pedagogy } from "./subjectPedagogy.mjs";
import { recallCandidates } from "../subjects/english/progression.mjs";
import { inferCourseSubject } from "../../../shared/practice/courseSubject.ts";
import { subjectDefinition } from "../../../shared/subjectModules/registry.ts";
import { activeSubjectProfile, courseSubjectOptions, subjectAuthoring, subjectGuidance } from "../subjects/index.mjs";
import { hasAuthoredScene } from "../../../shared/practice/plannedScene.mjs";
import { compactCourseContext, sourceContext, sourceGuidance } from "../../../shared/model/learningContext.mjs";
import { inspectNumberedSceneRecipes, inspectSceneRecipeLine } from "../practice/recipeInput.mjs";
import { interactionModuleEnabled, isInteractionAvailable, isScenePlanAvailable } from "../practice/interactionAvailability.mjs";
import { openingRecipeKinds, sceneRecipeDirections, sceneRecipeSelection } from "../practice/recipePrompt.mjs";
import { recipeRegistry } from "../practice/recipeRegistry.mjs";
import { openingSceneRecipes, sceneEngineEnabled, scenePlanningDirections } from "../practice/scene/rollout.mjs";

export { readNumberedSceneRecipes, readSceneRecipeLine } from "../practice/recipeInput.mjs";
export { buildCourseQuizPrompt, readCourseQuizSet } from "../practice/quizPrompts.mjs";
export { buildLessonQuestionPrompt, readLessonAnswer } from "../learner/tutorPrompts.mjs";

const courseStructure = `${courseTeachingStructure} Use a scene where inspecting or changing something makes the skill easier to understand. Specify the object, the action and a visible outcome. Respect explicit requests for distinct practice targets.`;
const pathStructure = profile => subjectAuthoring("path", profile) ?? courseStructure;
const activityPlanning = (profile, focus) => subjectAuthoring("activities", profile, focus) ?? scenePlanningDirections();
const subjectLessonLayout = profile => subjectAuthoring("layout", profile) ?? "";
function courseSceneChoices(subject, goal, profile) {
  const kinds = openingSceneRecipes(openingRecipeKinds(subject, goal, profile), profile);
  return `${sceneEngineEnabled() ? "Use the general scene engine for newly composed visual material. " : ""}${sceneRecipeSelection(kinds)}
For a requested flashcard deck use scenePlan.kind flashcards and one scene. Set deckSize to the exact number of cards requested and deckTerms to the ordered terms if supplied.`;
}
const courseFollowUps = "Suggest up to two next courses in followUps:[{title (≤64),goal (≤155)}]. Give each a distinct capability that builds on this course, with a specific outcome rather than a repeat of a lesson exercise.";

function outlineFormat() {
  const languageTargets = interactionModuleEnabled("language")
    ? ", optional languageTargets (2–12 exact short forms, ≤60 each, for productive language lessons)"
    : "";
  const languageGroups = isInteractionAvailable("language-lab")
    ? " Use groups:[[targets for scene 1],[targets for scene 2]] only when distributing target phrases across multiple language-lab scenes. Keep each group to 1–6 labels (≤48 chars each). For standalone word sequences put the target words in items."
    : "";
  return `Start with one :::plan line containing valid JSON. Use ASCII digits for numeric fields. Use title (≤95), a short plain-text goal, and ordered lessons with title, objective, topics and minutes. Name the actual subject or method in each title. Put the learning outcome in objective (one sentence, target 160 characters, never exceed 400). Save formulas and Markdown for the lesson body. For substantive lessons add learning {phase:model|guided|transfer, transfer (one concrete new case, ≤200), optional recallFrom (1-based earlier lesson)${languageTargets}}. In the model phase show a method, in guided fade help, in transfer prioritize independent use. The app uses objective as the skill and transfer as the next step. Include learning.skill or nextStep only if distinct. Use 2–4 compact topic terms. For useful interactions use scenePlan {form:adjust|compare|inspect|assemble|run, optional kind from the available tools, action (≤160), observation (≤190), count (omit for one), optional items (≤56 chars each, same count and order)}. For a mixed lesson specify kinds:[kind per numbered slot] with count matching its length and omit kind.${languageGroups} Optional memory has up to three objects with kind, note and a verbatim quote from the request.`;
}
const inlineTasks = programming => `Put each learner action inside a matching scene or fenced task-write, task-read, task-solve, task-choice, task-speak, task-python, task-javascript, task-sql or task-code block. Supply the actual inputs and evidence in or directly above the action. Use one decision per exercise and give the learner a check, feedback or delayed model answer. ${programming ? "A complete scene or tested program is the entire exercise unless the learner explicitly requests more. Put the transfer case inside it. Do not append a second task." : "A complete scene can be the main exercise. Add another task only if it tests a distinct skill the learner needs."} If a task asks to draw or arrange something, supply controls to do it here. For a question with one numerical answer and no explanation, use task-solve with the prompt, a line containing exactly --- answer ---, then one bare number. The app checks it locally. Reserve --- answer --- for numerical task-solve. Keep the answer outside open-response blocks. For one choice question in the flow of a lesson, use task-choice with the prompt, a line containing exactly --- choices ---, then one JSON object {options: [2–4 distinct short plain-text options, ≤160 each], answer: 0-based index, reason: explanation ≤320 characters}. Use choices for a meaningful misconception. Keep choice and number checks in lesson text and leave interactive scene slots for visual, audible or manipulable activities. Use an open response only where reasoning, code review or expression actually needs feedback. Use one prompt per response; omit exercise headings that repeat the question. For Python, JavaScript or SQL put editable code after a line containing exactly --- starter --- inside the fence. Use print or console.log, inline inputs and no interactive stdin. Keep all work in the lesson.`;
const lessonWriting = profile => `${inlineTasks(profile?.id === "programming")}
Write one connected explanation. Use a detail from the example to explain what changed and why. The next sentence must follow from that result. Keep examples, symbols and units consistent with the activity. Read the paragraph back silently, remove repeated definitions and repair unclear pronouns or abrupt topic changes. Give instructions once, next to the action.
Write short sentences with natural pauses at clause boundaries. Split a long chain of qualifications into complete sentences, and give a genuine question its question mark.
Use editable code for implementation or debugging. For predicting behavior, a single trace can be sufficient. For other skills, let learners complete the task with the scene controls or a short response.
For a planned histogram that inspects or regroups observations, give the raw values for each group in the lesson body, with units and repeats, before the scene anchor. Keep counts and summaries consistent with those values. If a source has only grouped counts, use the published counts without inventing exact observations. Use a labeled illustrative dataset when learning the effect of changing bins needs access to raw observations.
Use authentic examples or label made-up numbers as illustrative. Explain new terms where they are needed. For a practice lesson give the approved transfer a new input, constraint or situation and a success criterion that is observable. Keep its solution hidden until the learner has a chance to try. For specialist depth include an assumption, boundary case or tradeoff where it matters. Be brief around visuals and let the scene show the changing state. Put single or numbered <!-- any:practice --> markers on their own lines where learners need them, in approved order. Omit markers for text-only lessons. Skip repeated H1, extra HTML and end-of-lesson recaps that repeat the worked example.`;
const spokenLesson = (profile, language) => `Narration is enabled. Write like a calm tutor speaking one thought at a time. Use punctuation to pace a contrast, question or example. Read ordinary prose as written. Only if pronunciation is ambiguous or a passage needs a different voice, put one hidden single-line Markdown comment immediately BEFORE the matching paragraph or table with a blank line between them. Example for a paragraph reading "The response took 2.5 ms.": <!-- any:tts en-US | The response took two point five milliseconds. -->
The comment speaks only the immediately following block. Never repeat a previous paragraph, summarize a future task or place it before a heading, quotation, list, code fence, task, diagram or practice marker. Match the language of that block (for example, fa-IR for Persian). Preserve its meaning, numbers and units. Read decimals, ranges, symbols and inline code naturally. Keep each spoken alternative under 1,700 characters. Omit acting directions, speech markup and visible duplicates.${profile?.id === "english" && (profile.targetLanguage ?? "en") !== language ?
  " This lesson is bilingual. Within explanatory prose, wrap each complete target-language example in **bold**, including names and punctuation. Reserve bold for these examples. Leave translations and teaching prose unbolded. In vocabulary tables, name the target column after the language. Keep mixed sentences intact without a single-language TTS override." : ""}`;
const concreteOpening = "Open with a small, realistic example from the requested subject. Introduce the concept through a small observation the learner can understand. Use specific input or evidence. Prefer one tiny worked case in the actual language, tool, or domain. Reuse its entities across nearby lessons when that keeps attention on the new idea. Save analogies, extra setup, generalization and edge cases for after the basic example. Introduce jargon at its first use in plain language. Match the starting point to the learner. In an advanced course keep the example small and make the reasoning deeper.";
const progression = `Compare adjacent objectives. If the same reasoning solves both, combine them and use any required spare slot for a new decision, failure case or application. Keep explicit lengths. Bridge missing prerequisites. Raise one demand at a time (concept, complexity or amount of guidance). Add a second activity only for distinct evidence or a requested format.`;
const concretePlanning = progression + " Open with one recognizable case at the learner’s level. Give a concrete input and observable result. Introduce vocabulary where it matters. Preserve advanced goals.";
const generalLessonOpening = "Ground the lesson in one concrete case. Show the deciding step and why it works, then contrast a tempting alternative that changes the outcome. Ask for a prediction where it reveals understanding.";
const depthAndPrerequisites = "For each later lesson list up to three prerequisite lesson numbers in learning.prerequisites when the connection is real. Use learning.depth foundation for vocabulary and first methods, core for guided decisions, advanced for conditions or tradeoffs. Prefer a small prerequisite bridge to reteaching the previous lesson. Give the last substantial lesson an independent task with an observable standard.";
export const caseInstructions = `Tests run in a fresh isolated browser runtime. Use ${caseLimits.min}–${caseLimits.max} distinct cases. Hard character limits per string: name ≤${caseLimits.name}, check ≤${caseLimits.check}, expected ≤${caseLimits.expected}. Total JSON ≤${caseLimits.total}. Keep each check a short call. Move repeated fixtures and test helpers into the starter, leaving the core function for the learner. Use deterministic output: round decimals, sort unordered collections, avoid time and random IDs. No network, external files, external databases, browser APIs or package installation in checks. For library or backend projects test a pure function with small in-memory data and show how it connects to the real framework separately.`;
function lessonOpening(profile, from = 1) {
  if (profile?.id !== "programming") return from === 1 ? concreteOpening : "";
  const orientation = from === 1 ? `Lesson 1 must make sense to someone who has read only the course title. Open with two short sentences about what we will build or understand and how this step helps. Assume no domain background beyond the request. For language models, connect autocomplete to predicting one piece at a time before discussing architecture. Distinguish an illustration from actual output.` : "";
  return [orientation, `When changing tools, first explain what problem the new tool solves and what its first check proves. Keep a worked example and the first attempt close together. In practice ask for one new decision.
Before returning, read just the opening and the exercise as the intended learner. Rewrite if the learner must guess the setting, terminology, reason for the task or success criterion. Check every occurrence in tiny datasets, including repeated whitespace and separators.`].filter(Boolean).join("\n");
}
export const sqlTaskInstructions = `For SQLite tasks set learning.runnableExercise to sql. Write a task-sql fence with one plain prompt, --- starter ---, self-contained CREATE TABLE and INSERT statements, an editable partial or buggy CREATE VIEW result AS SELECT ...; and a SELECT to see rows. Use --- cases --- with a raw JSON array of 2–4 {name,check,expected} strings. Each check runs after the starter in a fresh in-memory database. Only check output is graded. Test the view with SELECT, including changed data. A row prints values separated by " | " and NULL prints NULL. Each check must return exactly one row. Prefer one deterministic scalar per check. Use ORDER BY when order matters. No host database, files or external services. Use SQLite syntax and state any other dialect explicitly.`;
const programmingTasks = caseInstructions + "\n" + "For task-code put language: <name> before the prompt and editable starter code after the --- starter --- divider. For every bounded implement-or-debug exercise in Python or JavaScript, include one task-python or task-javascript fence with the actual editable starter and 2–4 runnable cases. Append --- cases --- on its own line, then one JSON array of {name,check,expected}. A check prints one small function call's result; expected is the exact one-line stdout string. Cover a typical input and a boundary or counterexample and mentally verify them against a correct implementation. Never substitute a code scene or a prose checklist for these cases. Give the learner runnable partial or buggy code. Use self-contained sample inputs and avoid assuming external files or packages. Show one realistic input and expected output before asking them to implement the behavior. For independent implementation from memory, provide an executable empty function with the exact signature and a neutral placeholder return, no solution steps. Running it unchanged must reach the checks rather than fail with an undefined function. Keep setup helpers outside the function. Every nontrivial exercise must include a check that would fail a constant answer. Vary expected outputs, not just input names. Hide incidental harness complexity in named helpers. Give one small test call that the learner can adapt.";
const codeGuidance = (subject, approved = false, sql = false) =>
  approved || subject === "computing" || subject === "ai" ? programmingTasks + "\n" + (sql ? sqlTaskInstructions + "\n" : "") : "";
function compilerGuidance(languages = [], writing = false) {
  if (!languages.length) return "Rust and Go can use task-code for editable examples. Do not promise compilation or set their runnableExercise when a local compiler is unavailable.";
  const guidance = [`Local compilers available: ${languages.join(", ")}. Use learning.runnableExercise only for installed compilers, Python, SQL or JavaScript. Compiled exercises use one source file, the standard library, and no interactive stdin.`];
  if (writing) {
    guidance.push("Use task-rust or task-go for the corresponding compiler. Supply a complete program for Run code, or pair a starter without main with two to four cases. Each appended check supplies one complete main function and prints exactly one result. A case is {name,check,expected}; write the JSON array after a line containing exactly --- cases ---.");
    if (languages.includes("rust")) guidance.push('Rust: use `fn main() { println!("{}", solve(...)); }` as an example check; the starter defines solve.');
    if (languages.includes("go")) guidance.push('Go: put `package main` and any `import "fmt"` in the starter. A case can append `func main() { fmt.Println(solve(...)) }`; stdout is used to check the answer.');
  }
  return guidance.join("\n");
}
const lessonLayout = `Use short, concrete ## headings only when the topic changes. Open with the explanation when a heading would repeat the lesson title. Keep short passages and inline exercises in the normal flow. Use ### only to orient the learner in a long section and **bold** for the key idea. Avoid generic labels like “The Key Insight”, “Your Turn”, or “What to Notice”. Use TeX for formulas, with standard digits inside $inline$ or separate $$ display blocks. Write definitions outside the equation. For parallel material put <!-- any:columns -->, <!-- any:column --> and <!-- /any:columns --> on their own lines around the two Markdown parts. Columns stack in reading order. Keep a sequence in one column. Use ==mint|text==, ==blue|text==, ==violet|text==, ==amber|text== or ==rose|text== for meaningful highlights. Name the distinction too. Keep one primary scene full size. Use <!-- any:practice 1 compact --> only for a short supporting interaction beside the explanation when a full scene follows. Adjacent numbered markers group multiple interactions into one exercise. Give each instruction once.`;
const blockFormat = `For each requested lesson put :::lesson N on its own line (N is the exact numeric position), then the Markdown body, then :::end on its own line. A completed block is saved immediately. Do not include narration between blocks.`;
const subjectPath = `Choose the primary subject actually being learned, even if the lesson uses a tool or example from another field. Return subject as one of ${courseSubjects.join(", ")} when it fits. Use arts for UX, HCI and visual design; computing for implementing an interface. Use humanities for history, literature, social sciences and philosophy. Omit subject for a course outside these ten. End a broad course with an independent task and explicit success criteria.`;


const suppliedSourceGuidance = "Use relevant learner-supplied sources as primary evidence. Follow their ordered topics or curriculum allocation when that serves the request. Explain the specific ideas, add your own teaching examples, and use independent references for context. Cite the exact supplied URL beside a supported claim. Do not claim to have read a URL absent from the evidence.";

function publicEvidence(references, focus = "") {
  const terms = new Set(focus.toLowerCase().match(/[\p{L}\p{N}_]{3,}/gu) ?? []);
  const relevance = ({ heading, text }) => [...new Set((heading + " " + text).toLowerCase().match(/[\p{L}\p{N}_]{3,}/gu) ?? [])]
    .filter(word => terms.has(word)).length;
  return references.map(({ title, url, excerpt, image, supplied, sections, passages }) => ({
    title, url, excerpt: passages?.length ? excerpt.slice(0, 340) : excerpt,
    ...(supplied && { supplied, orderedSections: sections?.length ? sections : undefined,
      passages: passages?.toSorted((a, b) => relevance(b) - relevance(a)).slice(0, focus ? 3 : 2) }),
    ...(image && { availableImage: image.alt }),
  }));
}

function suppliedGuidance(references) {
  return references.some(reference => reference.supplied) ? suppliedSourceGuidance + "\n" : "";
}

function referenceImageInstruction(references) {
  return references.some(reference => reference.image)
    ? 'A verified picture is available. If learners need to inspect it, place <!-- any:reference-image --> on its own line beside the explanation and give them a visible detail to inspect. Use the marker once in the most relevant lesson. If the scene already displays that picture, use the scene alone. Do not invent image URLs.'
    : "";
}

function availableLessonForPrompt(lesson) {
  const available = isScenePlanAvailable(lesson.scenePlan) ? lesson : { ...lesson, scenePlan: undefined, practiceBrief: "" };
  if (!available.learning?.languageTargets || interactionModuleEnabled("language")) return available;
  const { languageTargets: _forms, ...learning } = available.learning;
  return { ...available, learning };
}

export function buildCoursePlanPrompt(question, context, options = {}, priorOutline, refinement, references = [], predecessor) {
  const language = resolveTeachingLanguage(question, options.language ?? priorOutline?.language ?? context?.course?.teachingLanguage);
  options = courseSubjectOptions(question, { ...options, language }, priorOutline ? priorOutline.subjectModule ?? null : context?.course ? context.course.subjectModule ?? null : undefined);
  const profile = options.subjectModule;
  const selected = refinement?.lessonIndices ?? (Number.isInteger(refinement?.lessonIndex) ? [refinement.lessonIndex] : undefined);
  const subject = subjectDefinition(profile?.id)?.subject ?? inferCourseSubject(priorOutline?.title ?? question, priorOutline?.goal ?? predecessor?.goal, priorOutline?.subject);
  const editScope = selected?.length ?
    `Revise only lesson numbers ${selected.map((index) => index + 1).join(", ")}. Use their existing course positions for prerequisites and recallFrom. Return the replacements in order with the course title and goal. Omit chapters. The app preserves all other lessons and chapter positions.` :
    "Revise the plan according to the refinement. Keep unaffected useful material and keep chapter counts consistent.";
  const currentPlan = priorOutline && selected ? { title: priorOutline.title, goal: priorOutline.goal, chapters: priorOutline.chapters,
    lessons: selected.map(index => ({ number: index + 1, ...priorOutline.lessons[index] })) } : priorOutline;
  return `${vulkanTutorVoiceFor(language)}

Plan the course outline only.
${pathStructure(profile)}
${courseSceneChoices(subject, question, profile)}
${subjectPath}
Subject teaching method: ${subjectGuidance("plan", profile, context?.subjectVocabulary) || pedagogy("plan", priorOutline?.title ?? question, priorOutline?.goal ?? predecessor?.goal, priorOutline?.subject)}
${selected?.length ? `Return exactly ${selected.length} replacement ${selected.length === 1 ? "lesson" : "lessons"}. ${courseLanguageFor(profile, language)}` : coursePlanningPreferences(options)}
${outlineFormat()}
${learningPath(profile)}
${selected?.length ? "" : chapterFormat + "\n" + courseFollowUps}
${activityPlanning(profile, question)}
${concretePlanning}
${profile?.id === "programming" || context?.compilerLanguages?.length ? compilerGuidance(context?.compilerLanguages) : ""}
${depthAndPrerequisites}
${sourceGuidance}
${suppliedGuidance(references)}Use the available syllabus headings and teaching references to identify prerequisites, sequence practice and choose lesson depth. Adapt them to the learner’s goal and time. Never invent a curriculum source.
Public reference excerpts: ${JSON.stringify(publicEvidence(references))}
${predecessor ? `This is a new course continuing the predecessor below. Check a relevant prior difficulty in a fresh case. Completion alone says nothing about independent use. Introduce a new capability and avoid repeating material unless it is a brief prerequisite check. Predecessor: ${JSON.stringify(predecessor)}\n` : ""}

Learner context: ${JSON.stringify(compactCourseContext(context))}
Request: ${question}${priorOutline && refinement ? `
Current plan: ${JSON.stringify({ ...currentPlan, lessons: currentPlan.lessons.map(availableLessonForPrompt) })}
${editScope}
Refinement: ${refinement.instruction}` : ""}`;
}

export function buildCourseOpeningPrompt(question, context, options = {}, references = [], predecessor) {
  const language = resolveTeachingLanguage(question, options.language ?? context?.course?.teachingLanguage);
  options = courseSubjectOptions(question, { ...options, language }, context?.course ? context.course.subjectModule ?? null : undefined);
  const profile = options.subjectModule;
  const subject = subjectDefinition(profile?.id)?.subject ?? inferCourseSubject(question, context?.course?.goal, context?.course?.subject);
  return `${vulkanTutorVoiceFor(language)}

Plan the course and write only its first lesson.
${progression}
${pathStructure(profile)}
${courseSceneChoices(subject, question, profile)}
${subjectPath}
Subject planning method: ${subjectGuidance("plan", profile) || pedagogy("plan", question, context?.course?.goal, context?.course?.subject)}
Lesson teaching method: ${subjectGuidance("write", profile, context?.subjectVocabulary) || pedagogy("write", question, context?.course?.goal, context?.course?.subject)}
${coursePlanningPreferences(options)}
${lessonWriting(profile)}
${lessonSequence(profile, 1, 1, options.lessonCount ?? Infinity)}
${lessonOpening(profile)}${context?.voiceEnabled ? "\n" + spokenLesson(profile, language) : ""}${profile ? "" : "\n" + generalLessonOpening}
${subjectLessonLayout(profile)}
${codeGuidance(subject, false, /\bsql(?:ite)?\b/i.test(question))}${lessonLayout}
${profile?.id === "programming" || context?.compilerLanguages?.length ? compilerGuidance(context?.compilerLanguages, true) : ""}
${sceneRecipeDirections(openingSceneRecipes(openingRecipeKinds(subject, question, profile), profile), { focus: question, language, targetLanguage: profile?.id === "english" ? profile.targetLanguage ?? "en" : undefined })}

${outlineFormat()}
${learningPath(profile)} ${chapterFormat} ${courseFollowUps} ${activityPlanning(profile, question)} ${depthAndPrerequisites} After the full plan, write only lesson 1. ${blockFormat}

${sourceGuidance}
${suppliedGuidance(references)}Use the available syllabus headings and teaching references to identify prerequisites, sequence practice and choose lesson depth. Adapt them to the learner’s goal and time. Never invent a curriculum source.
Public reference excerpts: ${JSON.stringify(publicEvidence(references, question))}. Cite the exact page for the claim it supports.
${referenceImageInstruction(references)}
${predecessor ? "Build on the preceding course and recheck a relevant prior difficulty within the new task: " + JSON.stringify(predecessor) : ""}
Learner context: ${JSON.stringify(compactCourseContext(context))}
Request: ${question}`;
}

export function buildCourseRevisionPrompt(current, path, excerpts, instruction, all, options, compilerLanguages = []) {
  const profile = activeSubjectProfile(current.subjectModule ?? options?.subjectModule);
  const subject = inferCourseSubject(current.title, current.goal, current.subject);
  const language = current.language ?? options?.language ?? "en";
  return `${vulkanTutorVoiceFor(language)}
Plan the course outline only.
${courseSceneChoices(subject, current.goal || instruction, profile)}
Subject teaching method: ${subjectGuidance("plan", profile) || pedagogy("plan", current.title, current.goal, current.subject)}
Propose revisions to existing course lessons. Return exactly ${current.lessons.length} selected lessons in their current order. Each proposal maps to the original lesson at the same position.
Revise only lesson numbers ${current.lessons.map((_, index) => index + 1).join(", ")}.
Preserve the role of every selected lesson in the full path and its bridge to the surrounding lessons. Preserve each selected title unless the revision needs a different title. Make the objective concrete enough to review the change. Use topics to describe what changes, with a scene only where discovery or practice benefits. For studio, record the selected preset IDs in scenePlan.presets in slot order.
${all ? "Preserve the course title and goal unless the learner explicitly asks to change them." : "Preserve the course title and goal."}
${outlineFormat()}
${learningPath(profile)}
${activityPlanning(profile, [current.goal, instruction].join(" "))}
${concretePlanning}
${profile?.id === "programming" || compilerLanguages.length ? compilerGuidance(compilerLanguages) : ""}
${courseLanguageFor(profile, language)}
Full ordered course path: ${JSON.stringify(path)}
Selected lesson excerpts in order: ${JSON.stringify(excerpts)}
Current plan: ${JSON.stringify({ ...current, lessons: current.lessons.map(availableLessonForPrompt) })}
Refinement: ${instruction}`;
}

export function buildChapterRefinementPrompt(job, outline, current, chapters, limits) {
  const language = outline.language ?? job.options?.language ?? "en";
  return `${vulkanTutorVoiceFor(language)}

Interpret the learner's instruction before chapter ${current.number} is built. Return one JSON object with directions:[{scope,text}] and optional path:{scope,chapters}.
Scope "chapter" applies only to the chapter about to be built. Default to it for unqualified requests such as more practice, clearer explanations or different examples. Scope "remaining" applies to this chapter and all following chapters, including explicit course-wide preferences. Scope "later" applies only after this chapter. Never revise written lessons.
Split instructions with different scopes into separate directions. Preserve the learner's specific examples, exclusions, quantities and wording, and include only an instruction that should reach the lesson writer. Use directions:[] when the requested change is fully described by a new path.
Return a path only for changes to chapter topics, sequence or lesson counts. Use scope "chapter" and exactly one replacement for just this chapter, "remaining" and the full replacement from this chapter onward, or "later" and the full replacement after this chapter (empty if the learner explicitly ends the course here). Use {title,objective,lessonCount}. Preserve unaffected material. The full course must have ${limits.min}–${limits.max} lessons across up to ${maxCourseChapters} chapters, up to ${maxChapterLessons} lessons per chapter.
If the path changes, include followUps:[{title (≤64),goal (≤155)}] for up to two distinct new capabilities that follow the revised end point.
${courseLanguageFor(outline.subjectModule, language)}
Original learning request: ${JSON.stringify(job.question)}
Course goal: ${JSON.stringify(outline.goal)}
Relevant references: ${JSON.stringify(publicEvidence(outline.references ?? [], current.title + " " + current.objective))}
${suppliedGuidance(outline.references ?? [])}Respect the sequence and emphasis already agreed on unless the learner asks to change them.
Earlier continuing preferences: ${JSON.stringify(chapterDirections(job, current))}
Chapter path and completed prefix: ${JSON.stringify(chapters.map(({ number, title, objective, lessonCount }) => ({ number, title, objective, lessonCount, written: number < current.number })))}
Learner instruction: ${JSON.stringify(job.options.chapterRequest.instruction)}`;
}

export function readChapterRefinement(text) {
  const json = readModelJsonObject(text, 24_000);
  if (!json) return null;
  try { return chapterRefinementSchema.safeParse(JSON.parse(json)).data ?? null; }
  catch { return null; }
}

export function chapterDirections(job, chapter) {
  return (job.options?.chapterDirections ?? []).filter(({ from, scope }) =>
    scope === "chapter" ? chapter.number === from :
    chapter.number >= from + Number(scope === "later")).map(({ text }) => text);
}

export function buildChapterPlanPrompt(outline, chapter, indices, directions = [], compilerLanguages = [], options = {}, question = "", evidence = [], attempts = []) {
  const objective = chapter.objective;
  const profile = activeSubjectProfile(outline.subjectModule);
  const recall = profile?.id === "english"
    ? "Earlier planned language, not proof of mastery. Reuse relevant forms with recallFrom and new cues: " + JSON.stringify(recallCandidates(outline.lessons, chapter.start))
    : chapter.start >= 2 ? "Possible earlier skills for recallFrom, only if the new objective uses them: " + JSON.stringify(earlierDecisions(outline.lessons, chapter.start)) : "";
  const focus = [chapter.title, objective, ...indices.map(index => outline.lessons[index].title), ...directions].join(" ");
  const surrounding = courseChapters(outline).filter(({ number }) => Math.abs(number - chapter.number) === 1)
    .map(({ title, objective }) => ({ title, objective }));
  const lessons = indices.map(index => ({
    number: index + 1, title: outline.lessons[index].deferredTitle ? undefined : outline.lessons[index].title,
  }));
  return `${vulkanTutorVoiceFor(outline.language)}

Expand the listed lessons from chapter ${chapter.number}, "${chapter.title}", in "${outline.title}".
Return one :::plan JSON object with the course title, chapter objective as goal, and exactly the listed lessons as complete objects in order.
Keep any given titles. Give unnamed positions specific lesson titles. Do not write lesson bodies or plans for other chapters.
${progression}
${lessonTeachingPreferences(options)}
Previous two lessons (build on these outcomes and avoid duplicating the same action): ${JSON.stringify(outline.lessons.slice(Math.max(0, chapter.start - 2), chapter.start).map(({ title, objective, scenePlan }) => ({ title, objective, action: scenePlan?.action, tools: scenePlan?.kinds ?? scenePlan?.kind })))}
Explain one skill per lesson. Sequence prerequisites inside this chapter and let learners practice in a new situation. Use global lesson numbers for prerequisites and recallFrom.
${subjectGuidance("plan", profile, evidence)}
${recall}
${practiceGuidance(attempts)}
${outlineFormat()}
${learningPath(profile)}
${courseSceneChoices(outline.subject, focus, profile)}
${activityPlanning(profile, focus)}
${outline.subjectModule?.id === "programming" || compilerLanguages.length ? compilerGuidance(compilerLanguages) : ""}
${courseLanguageFor(outline.subjectModule, outline.language)}
Course goal: ${outline.goal}
${question ? "Original learner request and starting level: " + JSON.stringify(question) : ""}
Chapter objective: ${objective}
Other lessons in the chapter: ${JSON.stringify(outline.lessons.slice(chapter.start, chapter.end).filter(lesson => !lesson.deferred).map(({ title, objective }) => ({ title, objective })))}
Adjacent chapters: ${JSON.stringify(surrounding)}
Lessons to expand: ${JSON.stringify(lessons)}
${directions.length ? "Learner instructions for this chapter (newest last): " + JSON.stringify(directions) + "\n" : ""}${suppliedGuidance(outline.references ?? [])}Public reference excerpts: ${JSON.stringify(publicEvidence(outline.references ?? [], chapter.title + " " + objective))}`;
}

export function buildCourseSectionPrompt(job, outline, from, through, previous, sources = [], context, predecessor) {
  const lessons = outline.lessons.slice(from - 1, through).map(availableLessonForPrompt);
  const request = outline.goal || job.question;
  const profile = courseSubjectOptions(request, job.options, outline.subjectModule ?? context?.course?.subjectModule ?? null).subjectModule;
  const language = outline.language ?? job.options?.language ?? context?.course?.teachingLanguage ?? "en";
  const subject = subjectDefinition(profile?.id)?.subject ?? inferCourseSubject(outline.title, request, outline.subject ?? context?.course?.subject);
  // The editor supplies the interaction for code-only plans. In a mixed batch, keep
  // the neighboring visual schemas without inviting a second exercise on the code.
  const onlyExplanation = lessons.length > 0 && lessons.every(explanationOnly);
  const recipeLessons = lessons.filter(({ scenePlan, learning }) =>
    !hasAuthoredScene(scenePlan) && (scenePlan || (!learning?.runnableExercise && learning?.delivery !== "explain")));
  const recipeKinds = recipeLessons.some(({ scenePlan }) => scenePlan && !scenePlan.kind && !scenePlan.kinds) ? undefined :
    recipeLessons.flatMap(({ scenePlan }) => scenePlan?.kinds ?? (scenePlan?.kind ? [scenePlan.kind] : []));
  const lessonFocus = recipeLessons.map(({ title, objective, practiceBrief, scenePlan }) =>
    [title, objective, practiceBrief, scenePlan?.action, scenePlan?.observation].filter(Boolean).join(" ")).join(" ");
  const flexibleKinds = openingRecipeKinds(subject, lessonFocus, profile);
  const flexible = recipeLessons.some(({ scenePlan }) => !scenePlan);
  const chapter = courseChapters(outline).find(({ start, end }) => from - 1 >= start && from - 1 < end);
  const windowStart = outline.lessons.length > maxChapterLessons ? Math.max(0, from - 5) : 0;
  const windowEnd = outline.lessons.length > maxChapterLessons ? Math.min(outline.lessons.length, through + 4) : outline.lessons.length;
  const outlineSummary = outline.lessons.slice(windowStart, windowEnd).map(({ title, objective, learning, scenePlan }, index) => {
    const number = windowStart + index + 1;
    return { number, title, objective: (number >= from - 2 && number <= through + 2) || (profile?.id === "programming" && number < from) ? objective.slice(0, 180) : undefined,
      stage: learning?.phase, nearbyPractice: number >= from - 4 && number < from && isScenePlanAvailable(scenePlan) ? { action: scenePlan?.action, tools: scenePlan?.kinds ?? scenePlan?.kind } : undefined };
  });
  const learner = compactCourseContext(context);
  const recall = lessons.flatMap(({ learning }, index) => {
    const lesson = from + index;
    const earlierNumbers = new Set([...(learning?.prerequisites ?? []), learning?.recallFrom]);
    return [...earlierNumbers].flatMap((number) => {
      const earlier = Number.isInteger(number) && number > 0 && number < lesson ? outline.lessons[number - 1] : undefined;
      return earlier ? [{ lesson, number, title: earlier.title, skill: earlier.learning?.skill ?? earlier.objective,
        forms: interactionModuleEnabled("language") ? earlier.learning?.languageTargets?.slice(0, 4) : undefined }] : [];
    });
  });
  return `${vulkanTutorVoiceFor(language)}

Write only lessons ${from} through ${through}, in order, for the saved course "${outline.title}".
${profile?.id === "programming" && from === 1 ? "Assume only prerequisites the learner states. Orient them to the project before its first decision." : "Treat earlier lessons as material introduced, not evidence of mastery. Begin at the next useful decision."} When the plan overlaps, test a different consequence or boundary case within its objective. Before a difficult step, show the missing link on the same example. Honor required activities and omit optional drills that repeat their answers.
${onlyExplanation ? "Give only a short worked explanation, usually under 120 words. Show why each step follows. Use a plain code example if useful. No exercise, task markup, interactive scene or extra assignment." :
  `Subject teaching method: ${subjectGuidance("write", profile, context?.subjectVocabulary) || pedagogy("write", "", "", subject)}
${lessonWriting(profile)}
${subjectLessonLayout(profile)}
${codeGuidance(subject, lessons.some(({ learning }) => Boolean(learning?.runnableExercise)),
  lessons.some(({ learning }) => learning?.runnableExercise === "sql") || /\bsql(?:ite)?\b/i.test(outline.title + " " + lessonFocus))}${lessonLayout}
${profile?.id === "programming" || context?.compilerLanguages?.length ? compilerGuidance(context?.compilerLanguages, true) : ""}` }
${lessonSequence(profile, from, through, outline.lessons.length)}
${onlyExplanation ? "" : lessonOpening(profile, from)}${context?.voiceEnabled ? "\n" + spokenLesson(profile, language) : ""}${profile || onlyExplanation ? "" : "\n" + generalLessonOpening}
${flexible ? "For an unplanned lesson add a single scene only if the learner can change, inspect or build something that the explanation alone cannot show. Omit redundant scenes for tested code or a standalone response. Keep an explicitly text-only lesson in words." : ""}
${recipeLessons.length ? sceneRecipeDirections(recipeKinds ? flexible ? [...recipeKinds, ...flexibleKinds] : recipeKinds : flexibleKinds,
  { focus: lessonFocus, language, targetLanguage: profile?.id === "english" ? profile.targetLanguage ?? "en" : undefined }) : ""}
${lessons.some(({ scenePlan }) => hasAuthoredScene(scenePlan)) ? "For scenePlan.scene, place one <!-- any:practice --> marker. For scenePlan.sceneSlots, place <!-- any:practice 1 --> and <!-- any:practice 2 --> beside each planned phenomenon in order. The app builds the scenes separately. Describe the starting observation. Present a challenge only for a planned exercise. Leave recipes and control labels to the scene builder." : ""}
${isInteractionAvailable("writing") && recipeKinds?.includes("writing") ? "For a writing workshop, the scene JSON must include the drills array. Give at least two separate prompt, sample and reason sets before the main draft. If the approved objective is a short paragraph, use format paragraph." : ""}
${isInteractionAvailable("language-lab") && recipeKinds?.includes("language-lab") ? "For an IELTS Task 2 writing workshop, put patterns on each guided writing turn. If there is a full essay, include at least three different guided turns before it." : ""}
${courseLanguageFor(profile, language)}
${lessonTeachingPreferences(job.options)}
${blockFormat}
${chapter && through === chapter.end && through !== outline.lessons.length ? "Finish this chapter with an observable result and explain what it lets the learner do next. Avoid adding another quiz." : ""}
Follow the saved objectives and the depth specified for each lesson. Check nearby practice and change the decision, material or constraint as the learner advances. For practice with recallFrom, let the learner retrieve the earlier decision before showing it. Build that cue into the existing task. For explanations, work it through instead. Reserve upcoming methods for their own lesson. Carry forward a previous artifact only when the learner will use or improve it here.

Course goal: ${outline.goal}
${outline.chapters?.length && chapter ? `Current chapter: ${JSON.stringify(chapter)}\n` : ""}Ordered course path: ${JSON.stringify(outlineSummary)}
${chapter && job.options?.chapterDirections?.length ? `Learner instructions for this chapter (newest last, take precedence where the original request differs): ${JSON.stringify(chapterDirections(job, chapter))}\n` : ""}Lessons to write: ${JSON.stringify(lessons)}
${recall.length ? `Earlier skills to retrieve: ${JSON.stringify(recall)}\n` : ""}Previous completed lesson: ${JSON.stringify(previous)}
References: ${JSON.stringify(sourceContext(sources))}
Public reference excerpts: ${JSON.stringify(publicEvidence(outline.references ?? [], lessons.map(({ title, objective }) => title + " " + objective).join(" ")))}
${referenceImageInstruction(outline.references ?? [])}
${predecessor ? `Predecessor course: ${JSON.stringify(predecessor)}\n` : ""}
${onlyExplanation ? "" : practiceGuidance(context?.recentEvidence)}
Learner evidence: ${JSON.stringify({ profile: learner.learnerProfile?.slice(0, 2), attempts: learner.recentEvidence?.slice(0, 3), notes: learner.notes?.slice(0, 2) })}
${sourceGuidance}
${suppliedGuidance(outline.references ?? [])}Prefer the primary source closest to this decision. Link a supported claim where the learner uses it, using the exact supplied URL. Flag any unresolved conflict and identify invented practice data as illustrative. Leave out a source list when nothing was cited.
Learner request: ${job.question}
${profile?.id === "english" ? "" : "Final edit for each lesson unless more detail was requested: aim for 5–7 short sentences in two or three small paragraphs. Keep the reason, one worked example and its consequence. Let a table or code show the values once. Remove duplicate walkthroughs, editor disclaimers unrelated to this step and repeated task instructions. Keep required setup, safety, tests and links intact."}`;
}

export function courseOutlineAvailabilityIssue(outline) {
  const index = outline.lessons.findIndex(({ scenePlan }) => !isScenePlanAvailable(scenePlan));
  return index < 0 ? undefined : `In lesson ${index + 1}, replace the unavailable tool with a documented active tool, or omit the scene.`;
}

export function readCourseOutline(text, reportIssue = () => {}, options = {}) {
  const positions = Array.isArray(reportIssue) ? reportIssue : options.positions;
  return readPlannedCourse(text, { ...options, positions,
    reportIssue: typeof reportIssue === "function" ? reportIssue : undefined, checkAvailability: courseOutlineAvailabilityIssue });
}

// A restarted model stream can append the same page header mid-sentence.
// Keep the latest attempt within this page, never the next lesson's content.
function latestLessonAttempt(markdown, number) {
  let start = 0;
  for (const match of markdown.matchAll(/:::lesson[ \t]+([1-9]\d*)[ \t]*\r?\n/g)) {
    if (match[1] !== String(number)) break;
    start = match.index + match[0].length;
  }
  return markdown.slice(start);
}

export function readCourseLessonBlocks(text) {
  const lessons = new Map();
  const pattern = /^:::lesson[ \t]+([1-9]\d*)[ \t]*\r?\n([\s\S]*?)^:::end[ \t]*\r?$/gm;
  const directive = /^[ \t]*:::(scene|review)(?:\s|$)/;
  for (const [, number, markdown] of text.matchAll(pattern)) {
    const lines = latestLessonAttempt(markdown, number).trim().split(/\r?\n/);
    const firstDirective = lines.findIndex((line) => directive.test(line));
    const privateStart = firstDirective < 0 ? lines.length : firstDirective;
    const trailers = new Map();
    let previousKind;
    for (const line of lines.slice(privateStart)) {
      const type = directive.exec(line)?.[1];
      const number = type === "scene" ? line.trimStart().match(/^:::scene[ \t]+([1-9]\d*)(?=[ \t]|$)/)?.[1] : undefined;
      const kind = number ? "scene-" + number : type;
      if (kind) {
        trailers.set(kind, trailers.has(kind) ? "" : line.trimStart());
        previousKind = kind;
      } else if (trailers.get(previousKind)) {
        trailers.set(previousKind, trailers.get(previousKind) + "\n" + line);
      }
    }
    const sceneLine = trailers.get("scene");
    const single = sceneLine ? inspectSceneRecipeLine(sceneLine) : {};
    const { recipes: scenes, issues, drafts } = inspectNumberedSceneRecipes(lines.slice(privateStart).join("\n"));
    const { recipe, issue, draft } = single;
    const body = lines.slice(0, privateStart).join("\n").trimEnd().slice(0, 20_000);
    if (body.length < 12 || /^:::/m.test(body)) continue;
    if (!lessons.has(Number(number))) lessons.set(Number(number), { body, recipe, ...(issue && { recipeIssue: issue }),
      ...(draft && { sceneDraft: draft }), ...(scenes.size && { scenes }),
      ...(issues.size && { sceneIssues: issues }), ...(drafts.size && { sceneDrafts: drafts }) });
  }
  return lessons;
}

export function readCourseSection(text) {
  return new Map([...readCourseLessonBlocks(text)].map(([number, { body }]) => [number, body]));
}

export function previewCourseSection(text, number) {
  const marker = new RegExp("^:::lesson[ \\t]+" + number + "[ \\t]*\\r?\\n", "m");
  const start = marker.exec(text);
  if (!start) return "";
  const page = text.slice(start.index + start[0].length).split(/^:::end[ \t]*\r?$/m, 1)[0];
  return latestLessonAttempt(page, number).split(/^[ \t]*:::/m)[0]
    .replace(/\n[ \t]*:{1,3}[^\n]*$/, "").trim().slice(0, 20_000);
}
