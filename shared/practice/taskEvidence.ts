import { z } from "zod";
import { caseLimits, lessonTaskParts, runnableLessonLanguage, type LessonTask } from "./lessonTasks.ts";

// Only constrained answers and the outcome of built-in tests leave the practice
// panel. Never collect the editor buffer, custom tests, output or diagnostics.
export const taskResultSchema = z.strictObject({
  lessonId: z.string().min(1).max(200),
  taskId: z.string().min(1).max(32),
  result: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("choice"), index: z.number().int().min(0).max(3) }),
    z.strictObject({ kind: z.literal("number"), value: z.number().finite() }),
    z.strictObject({ kind: z.literal("tests"), passed: z.array(z.boolean()).min(caseLimits.min).max(caseLimits.max) }),
  ]),
});

export type TaskResult = z.infer<typeof taskResultSchema>["result"];
export type RecordTask = (taskId: string, result: TaskResult) => void;

// A content key survives moving a task between columns. Changing the test
// suite or answer invalidates in-flight results from the old exercise.
export function taskIdFor(task: LessonTask) {
  let value = 0;
  for (const char of JSON.stringify([task.kind, task.prompt, task.choice, task.answer, task.cases, task.language, task.starter])) {
    value = (Math.imul(value, 31) + char.charCodeAt(0)) | 0;
  }
  return "task-" + value.toString(36);
}

export function taskEvidence(body: string, taskId: string, result: TaskResult) {
  const task = lessonTaskParts(body).find(item => "kind" in item && taskIdFor(item) === taskId);
  if (!task || !("kind" in task)) return;
  const question = task.prompt.slice(0, 500);
  if (result.kind === "choice" && task.choice && task.choice.options[result.index]) {
    return { question, answer: task.choice.options[result.index], expected: task.choice.options[task.choice.answer],
      correct: task.choice.answer === result.index };
  }
  if (result.kind === "number" && task.answer !== undefined) {
    return { question, answer: String(result.value), expected: String(task.answer), correct: task.answer === result.value };
  }
  if (result.kind !== "tests" || !runnableLessonLanguage(task) || task.cases?.length !== result.passed.length) return;
  const missed = task.cases.filter((_, index) => !result.passed[index]);
  const total = task.cases.length;
  return {
    question, answer: `${total - missed.length}/${total} tests passed`, expected: `${total}/${total} tests passed`,
    correct: !missed.length, ...(missed.length && { misconception: ("Check: " + missed.map(item => item.name).join(", ")).slice(0, 100) }),
  };
}
