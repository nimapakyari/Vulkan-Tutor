export function readingPractice(lesson: { title: string; objective?: string }) {
  const goal = lesson.objective || lesson.title;

  const objective = JSON.stringify(goal).replaceAll("<", "\\u003c");
  const copy = {
    title: "Explain the idea",
    label: "How would you explain this to a friend? Try an example of your own.",
    review: "Review your explanation",
    written: "Compare with the lesson. Could your friend tell when the idea applies and why your example works?",
    blank: "Try writing a few words first. You can start with your example.",
  };
  return {
    title: copy.title,
    skill: "retrieval-practice",
    validation: { state: "fallback", keyCheck: "ungraded" } as const,
    html: `<main data-any-activity-root lang="en" dir="ltr">
<p id="objective" dir="auto"></p>
<label for="explanation">${copy.label}</label>
<textarea id="explanation" dir="auto" rows="4" style="display:block;width:100%;margin:.6em 0"></textarea>
<button id="review" type="button" data-any-primary>${copy.review}</button>
<p id="response" role="status"></p>
<script>
const objective = document.getElementById("objective");
objective.textContent = ${objective};
const field = document.getElementById("explanation");
const response = document.getElementById("response");
field.value = typeof window.any.initialState === "string" ? window.any.initialState : "";
field.addEventListener("input", () => window.any.saveState(field.value));
document.getElementById("review").addEventListener("click", () => {
  response.textContent = field.value.trim()
    ? ${JSON.stringify(copy.written)}
    : ${JSON.stringify(copy.blank)};
});
</script></main>`,
  };
}
