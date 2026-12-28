// Common to initial plans, later chapter expansion and revisions. Delivery is a
// teaching choice, independent of phase: a worked example can stand on its own.
export function learningPath(profile) {
  const language = profile?.id === "english";
  return `Plan backwards from one observable result. Check the starting level in the request. A beginner aiming at advanced work still starts at the beginning. Break each prerequisite into a small step with one new decision, usually 3–7 minutes. Make adjacent steps depend on each other. Drop repeated explanations and vocabulary-only detours.
Choose the learner action before naming a tool. Ask what the learner can change and what observable difference would show understanding. If a learner could pass by copying the example, matching one keyword or repeating the same response, change the evidence. A second activity must test a new decision. Keep all required inputs visible where they are used.
For each skill, show a solution, then leave one part for the learner to change, then take away the support on a fresh example. Later, reuse that skill in another context. In a short lesson combine these moves when appropriate. Close each chapter with something the learner can now do and a way to tell it worked. The final result should meet the original goal, including limitations and tests.
Test the path against the learner's actual next task. Include an early small attempt and a later parallel task at comparable difficulty. Name one likely error and how to recover. Return to earlier decisions with changed inputs after intervening work. A correct choice only demonstrates recognition. When the goal is independent work, remove the model and ask for a fresh performance.
${language ? "Use the same real conversation or text while introducing one new form. Move from seeing it in context to producing it with less help. Keep required language practice." :
`In detailed plans set learning.delivery before choosing tools. Identify where the learner first needs to see a complete solution. Prefer "explain" there and at conceptual bridges. Omit scenePlan, practiceBrief and runnableExercise there. Its transfer describes a later use. Reserve "practice" for a new decision with observable feedback, an edit, a useful exploration or real project work. If copying a supplied value, doing unrelated arithmetic or repeating the explanation would suffice, use "explain" instead.
Aim for roughly 80% active practice across a substantial course. A typical chapter of 8–10 lessons might have two worked explanations surrounded by practice. This is a guide, never a quota. In a short course choose freely by usefulness. Follow explicit requests first.`}`;
}

export function lessonSequence(profile, from, through, total) {
  const opening = from === 1
    ? "First orient the learner. In plain words say what they will be able to do, why it matters and how the first step helps. Give a recognizable example before any technical label. Explain how to read it."
    : "Start from the preceding result or an actual difficulty. State what the next step makes possible. Reuse the same data while introducing a new operation.";
  const ending = through === total
    ? "In the final lesson close the original task. Show how to verify the outcome independently, how to interpret a failure and what remains outside the scope. No teaser for a nonexistent next lesson."
    : "End on a concrete result. When useful, let its limitation motivate the next step.";
  return [opening, profile?.id === "english"
    ? "Use natural turns at the learner’s level. Model a line before asking for a new one. Correct one high-value issue at a time."
    : `Use short sentences and everyday verbs. Keep the reasoning that explains why the result follows. Show the decisive intermediate step, especially for numbers or code. One main action is enough. Name the first thing to inspect when the result is wrong. Don't narrate obvious controls.
A lesson marked delivery "explain" shows the whole example and its result. Describe what happens without asking the reader to do anything, even in prose. No task fences, scene or practice markers. Give its transfer case to a later lesson. For "practice", make the decision and evidence visible together and give a useful check. Respect explicit tasks and approved scenes.`,
    ending].join("\n");
}

export function explanationOnly(lesson) {
  return lesson.learning?.delivery === "explain" && !lesson.scenePlan && !lesson.practiceBrief && !lesson.learning.runnableExercise;
}
