type Input = { question: string; answer: string; expected: string | string[]; mode?: "exact" | "words"; hint?: string; misconception?: string };
type Grade = { question: string; answer: string; expected: string; correct: boolean; misconception?: string };

// Runs inside the isolated lesson frame, with no server round-trip for fixed answers.
export function checkPractice(input: Input, report: (grade: Grade) => void) {
  const answer = typeof input?.answer === "string" ? input.answer.trim() : "";
  if (!answer) return { status: "empty", correct: false, feedback: "Enter a prediction before checking." };
  const accepted = Array.isArray(input.expected) ? input.expected : [input.expected];
  const expected = accepted.filter((item) => typeof item === "string" && item.trim());
  if (!expected.length || typeof input.question !== "string" || !input.question.trim()) {
    return { status: "error", correct: false, feedback: "This answer key is unavailable. Try rebuilding the practice." };
  }
  const numeric = (text: string) => text.replace(/−/g, "-");
  const normalize = (text: string) => {
    const value = text.trim().replace(/\r\n/g, "\n");
    if (input.mode === "words") return value.toLowerCase().replace(/\s+/g, " ");
    const number = numeric(value);
    return /^[+-]?\d+(?:\.\d+)?$/.test(number) ? number : value;
  };
  const correct = expected.some((item) => normalize(item) === normalize(answer));
  report({ question: input.question.slice(0, 500), answer: answer.slice(0, 500), expected: expected.join(" or ").slice(0, 500), correct,
    misconception: !correct && typeof input.misconception === "string" ? input.misconception.slice(0, 100) : undefined });
  return {
    status: correct ? "correct" : "incorrect", correct,
    feedback: correct ? "Correct." : typeof input.hint === "string" && input.hint.trim()
      ? input.hint.slice(0, 500) : "That prediction doesn’t match. Try tracing the steps and check again.",
  };
}
