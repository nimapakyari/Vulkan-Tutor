import { useRef, useState } from "react";
import { post, streamEvents } from "../../app/apiClient";
import type { Lesson, Memory, QuestionEvent } from "../../types";

const emptyConversation = { draft: "", pending: "", preview: "", error: "" };
type Conversation = typeof emptyConversation;

export function useLessonConversation(lessonId: string, updateLesson: (lesson: Lesson, update: (current: Lesson) => Lesson) => void, applyMemory: (courseId: string, memory: Memory) => void) {
  const [conversations, setConversations] = useState<Record<string, Conversation>>({});
  const answering = useRef(new Set<string>());
  function patchConversation(id: string, change: Partial<Conversation> | ((current: Conversation) => Partial<Conversation>)) {
    setConversations((previous) => {
      const current = previous[id] ?? emptyConversation;
      return { ...previous, [id]: { ...current, ...(typeof change === "function" ? change(current) : change) } };
    });
  }

  async function askAbout(lesson: Lesson, text: string) {
    const question = text.trim();
    if (!question || answering.current.has(lesson.id)) return;
    answering.current.add(lesson.id);
    patchConversation(lesson.id, { draft: "", pending: question, preview: "", error: "" });
    try {
      const request = post({ lessonId: lesson.id, question });
      const response = await fetch("/api/lesson-question", { ...request,
        headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" } });
      let turn;
      for await (const event of streamEvents<QuestionEvent>(response)) {
        if (event.type === "text") patchConversation(lesson.id, { preview: event.answer });
        else if (event.type === "done") {
          turn = event.turn;
          if (event.memory) applyMemory(lesson.courseId, event.memory);
        }
        else throw new Error(event.message);
      }
      if (!turn) throw new Error("The answer was interrupted. Try asking again.");
      const answer = turn;
      updateLesson(lesson, (current) => ({
        ...current, questions: [...current.questions.filter((item) => item.id !== answer.id), answer],
      }));
      patchConversation(lesson.id, { pending: "", preview: "" });
    } catch (error) {
      patchConversation(lesson.id, (current) => ({
        draft: current.draft || question, pending: "", preview: "", error: (error as Error).message,
      }));
    } finally {
      answering.current.delete(lesson.id);
    }
  }

  return {
    askAbout, conversation: conversations[lessonId] ?? emptyConversation,
    updateQuestion: (draft: string) => { if (lessonId) patchConversation(lessonId, { draft, error: "" }); },
  };
}
