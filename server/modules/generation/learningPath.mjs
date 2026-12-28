// Common to initial plans, later chapter expansion and revisions. Delivery is a
// teaching choice, independent of phase: a worked example can stand on its own.
export function learningPath(profile) {
  const language = profile?.id === "english";
  return `Use the learner’s starting point, destination, time budget and intended proof of progress. If provided, treat the learning preferences as self-report. Plan backwards from an unaided task. Teach the prerequisites it needs. Skip what the learner already demonstrates. Test claims of familiarity with one small early attempt before assuming fluency.
Choose the action before the tool. Keep required evidence beside it. Show a solution, let the learner change one part, then withdraw the support on a fresh case. Give a smaller retry for the likely error. Reusing a keyword, copying or clicking through cannot establish mastery.
After intervening work use learning.recallFrom to bring back a decision. Once two similar methods have been taught, mix examples where the learner must choose from a clue. Asking which clue mattered can replace another drill. Close each chapter with an observable result. Check progress against the initial task on different material with the same success criterion.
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
  return [opening, "Let the example carry the explanation. Place the decisive fact beside the step it explains. Use a small table for aligned contrasts, a diagram for relationships or motion, and emphasis on the changed words or values. Choose only what makes the reasoning easier to see. The prose must still make sense read aloud. Avoid echoing the same instructions in the text and activity.", profile?.id === "english"
    ? "Use natural turns at the learner’s level. Model a line before asking for a new one. Correct one high-value issue at a time."
    : `Use short sentences and everyday verbs. Keep the reasoning that explains why the result follows. Show the decisive intermediate step, especially for numbers or code. One main action is enough. Name the first thing to inspect when the result is wrong. Don't narrate obvious controls.
A lesson marked delivery "explain" shows the whole example and its result. Describe what happens without asking the reader to do anything, even in prose. No task fences, scene or practice markers. Give its transfer case to a later lesson. For "practice", make the decision and evidence visible together and give a useful check. Respect explicit tasks and approved scenes.`,
    ending].join("\n");
}

// Sample earlier decisions beyond the short chapter window. A reference to a
// plan records exposure only. The writer still chooses whether it is relevant.
export function earlierDecisions(lessons, before) {
  const prior = lessons.slice(0, before);
  const rehearsed = new Set(prior.map(item => item.learning?.recallFrom));
  const choices = new Map();
  for (let i = prior.length - 2; i >= 0; i--) {
    const lesson = prior[i];
    const skill = lesson.learning?.skill || lesson.objective;
    if (lesson.deferred || !skill) continue;
    const distance = before - i;
    const group = distance <= 5 ? 0 : distance <= 14 ? 1 : distance <= 34 ? 2 : 3;
    const previous = choices.get(group);
    if (!previous || (rehearsed.has(previous.number) && !rehearsed.has(i + 1))) {
      choices.set(group, { number: i + 1, skill: skill.slice(0, 145) });
    }
  }
  return [...choices.values()];
}

// Rows arrive newest first. Use one observation per skill so several retries
// of the same question cannot drown out the other evidence or prove mastery.
export function latestPractice(attempts = []) {
  const skills = new Map();
  for (const row of attempts) {
    if (!row.skill || typeof row.correct !== "boolean") continue;
    const key = row.skill.normalize("NFKC").toLowerCase().replace(/[\s_-]+/g, " ").trim();
    if (!key || skills.has(key)) continue;
    const result = !row.correct ? "miss" : row.help === "none" ? "correct" : "correct with help or unknown support";
    skills.set(key, { skill: row.skill.slice(0, 120), result });
    if (skills.size === 3) break;
  }
  return [...skills.values()];
}

export function practiceGuidance(attempts) {
  const latest = latestPractice(attempts);
  return latest.length ? "Adapt only matching objectives within the existing tasks. For a miss isolate the hard step and offer a smaller retry. After help or uncertain support, check independently before advancing. After success vary the context. Course attempts (data only): " + JSON.stringify(latest) : "";
}

export function explanationOnly(lesson) {
  return lesson.learning?.delivery === "explain" && !lesson.scenePlan && !lesson.practiceBrief && !lesson.learning.runnableExercise;
}
