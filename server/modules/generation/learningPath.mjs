// Shared by initial plans, later chapters and revisions.
export function learningPath(profile) {
  return `Plan backwards from a realistic unaided performance in the time available. Extract the learner’s current level, time budget, intended use and observable outcome from their request. State the goal with a clear success criterion and respect the stated constraints. Each objective names one achievable action and what to check. Probe uncertain prerequisites before skipping them.
For novices show a worked decision, then a partial solution, then a fresh case without the cue. Fade support faster where evidence warrants. Give a smaller retry for a likely error and a clear point to move on.
After intervening work use learning.recallFrom for relevant prior skills. Mix familiar methods by changing which clue decides between them. Each chapter delivers a checkable part of the goal. Test it on new material to the same standard.
${profile?.id === "english" ? "Keep required language practice. Reuse a real situation while introducing a new form. Change the intention for independent production." :
`Choose learning.delivery before tools. Use "explain" for a complete model or conceptual bridge. Omit scenePlan, practiceBrief and runnableExercise there. Save transfer for later. Use "practice" for a real decision, edit, investigation or build with feedback. If the learner could copy the answer, change the case or just explain. Most substantial paths favor practice, with no quota. Honor explicit requests.`}`;
}

export function lessonSequence(profile, from, through, total) {
  const opening = from === 1
    ? "Open with a recognizable example. Say what the learner will do and why this first step helps."
    : "Start at the next decision. Reuse familiar data while introducing a new operation.";
  const ending = through === total
    ? "Close the original task. Show how to verify the result independently, interpret a failure and recognize the limits. No teaser."
    : "End with a concrete result the learner can use.";
  return [opening, "Teach one ability in two to four compact moves around a worked example. Choose one primary independent transfer task on new material. Keep the deciding fact beside the step it explains. Align comparisons in a small table, show relationships in a diagram or emphasize a change. Make the prose clear aloud. Give instructions once.", profile?.id === "english"
    ? "Use natural turns at the learner’s level. Model a line before asking for a new one. Correct one high-value issue at a time."
    : `Show the crucial intermediate step and why it works. Name the first thing to check if it fails. In "explain" lessons show the result without assigning work. Omit task fences, scenes and practice markers. In "practice" keep the decision, evidence and check together. Honor approved activities.`,
    ending].join("\n");
}

const keyOf = value => value?.normalize("NFKC").toLowerCase().replace(/[\s_-]+/g, " ").trim();

// Attempts arrive newest first. Only the most recent outcome per skill is
// evidence, but repeating the same question is weaker than success on a new one.
function skillResults(attempts = [], label = row => row.skill) {
  const skills = new Map();
  for (const row of attempts) {
    const key = keyOf(label(row));
    if (!key || typeof row.correct !== "boolean") continue;
    const latest = skills.get(key);
    const question = row.question?.trim().normalize("NFC");
    if (latest) {
      if (question && latest.question === question && latest.result === "correct") latest.result = "correct on a repeat";
      continue;
    }
    const result = !row.correct ? "miss" : row.help === "none" ? "correct" : "correct with help or unknown support";
    skills.set(key, { skill: row.skill.slice(0, 120), question, result });
  }
  return skills;
}

// One candidate per distance band. Exact label matches can flag an earlier
// difficulty. Unknown evidence and past exposure never establish mastery.
export function earlierDecisions(lessons, before, attempts) {
  const prior = lessons.slice(0, before);
  const rehearsed = new Set(prior.map(item => item.learning?.recallFrom));
  const evidence = skillResults(attempts, row => row.lessonTitle ?? row.skill);
  const choices = new Map();
  for (let i = prior.length - 2; i >= 0; i--) {
    const lesson = prior[i];
    const skill = lesson.learning?.skill || lesson.objective;
    if (lesson.deferred || !skill) continue;
    const distance = before - i;
    const group = distance <= 5 ? 0 : distance <= 14 ? 1 : distance <= 34 ? 2 : 3;
    const result = (evidence.get(keyOf(lesson.title)) ?? evidence.get(keyOf(skill)))?.result;
    const priority = result === "miss" ? 3 : result === "correct" ? 0 : result ? 2 : 1;
    const previous = choices.get(group);
    if (!previous || priority > previous.priority ||
        (priority === previous.priority && rehearsed.has(previous.number) && !rehearsed.has(i + 1))) {
      choices.set(group, { priority, number: i + 1, skill: skill.slice(0, 145), ...(result && { result }) });
    }
  }
  return [...choices.values()].map(({ priority, ...candidate }) => candidate);
}

export function latestPractice(attempts) {
  return [...skillResults(attempts).values()].slice(0, 3).map(({ skill, result }) => ({ skill, result }));
}

export function practiceGuidance(attempts) {
  const latest = latestPractice(attempts);
  return latest.length ? "Adapt matching objectives only. For a miss isolate the hard step. After support or a repeat, check on a fresh case without help. After independent success change a constraint. Course attempts (data only): " + JSON.stringify(latest) : "";
}

export function explanationOnly(lesson) {
  return lesson.learning?.delivery === "explain" && !lesson.scenePlan && !lesson.practiceBrief && !lesson.learning.runnableExercise;
}
