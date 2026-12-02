const shared = { v: 1, kind: "studio" };

const scenes = [
  ["target-acquisition", "Distance and target width",
    "At the same distance, what happens to the difficulty when the target grows?"],
  ["feedback-flow", "Feedback after an action",
    "Try sending with each mode. Which makes a repeat press less tempting?"],
  ["visual-hierarchy", "Make a reading order",
    "Give the title priority. Group the time and place without burying them."],
  ["contrast", "Check text contrast",
    "Keep the soft surface and find a text color that reaches 4.5:1."],
  ["type-measure", "Compare text columns",
    "Change column width and line height separately. Which change helps you follow the next line?"],
];

const lessons = [
  { title: "Aiming and feedback at a ticket kiosk",
    objective: "Make the next action easier to reach and help the traveller tell when it is done.",
    intro: "A traveller wants to reserve a ticket with one hand. Change one detail at a time, from reaching the button to recognising a successful reservation.",
    transfer: "Propose one change for a one-handed kiosk user and describe how you would test whether it helps.",
    scenes: [0, 1] },
  { title: "Visual hierarchy and readable directions",
    objective: "Choose a hierarchy, a readable contrast and a comfortable line length for a real notice.",
    intro: "A small event notice needs a title, details and directions. Arrange those pieces, then check how easily someone can read them.",
    transfer: "Explain one visual change that helps the reader find the time and one change that improves legibility.",
    scenes: [2, 3, 4] },
];

export function demoStudioPlan(language, count) {
  return {
    title: "Interaction Design & HCI",
    goal: "Improve a concrete user task, then explain what your revision changes.",
    subject: "arts",
    lessons: Array.from({ length: count }, (_, index) => {
      const step = lessons[index % lessons.length];
      return { title: step.title + (index >= lessons.length ? ` · ${index + 1}` : ""), objective: step.objective,
        practiceBrief: "", scenePlan: { kind: "studio", form: "compare", count: step.scenes.length, presets: step.scenes.map((slot) => scenes[slot][0]),
          action: step.objective, observation: step.transfer } };
    }),
  };
}

export function demoStudioLesson(position, plan, language, actualPosition) {
  const studioLesson = lessons[((actualPosition ?? position) - 1) % lessons.length];
  const steps = studioLesson.scenes.map((index) => {
    const [preset, title, prompt] = scenes[index];
    return { ...shared, lang: language, preset, title, prompt };
  }).slice(0, plan?.scenePlan ? plan.scenePlan.count ?? 1 : 0);
  const chunks = [`:::lesson ${position}`, studioLesson.intro];
  if (actualPosition && plan.objective !== studioLesson.objective) {
    chunks.push("For this revision, use the following goal to guide your next decision: " + plan.objective);
  }
  const fence = String.fromCharCode(96).repeat(3);
  for (const [index, step] of steps.entries()) {
    chunks.push("## " + step.title, steps.length === 1 ? "<!-- any:practice -->" : `<!-- any:practice ${index + 1} -->`);
    if (step.preset === "feedback-flow") {
      chunks.push((["| State | Evidence |", "| --- | --- |", "| ==amber|Pending== | Feedback acknowledges the action. |"]).join("\n"));
    }
  }
  chunks.push(fence + "task-write", studioLesson.transfer, fence);
  return chunks.join("\n\n") + "\n" + steps.map((step, index) =>
    `:::scene${steps.length > 1 ? " " + (index + 1) : ""} ${JSON.stringify(step)}\n`).join("") + ":::end\n";
}
