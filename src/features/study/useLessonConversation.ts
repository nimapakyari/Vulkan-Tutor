import { useRef, useState } from "react";
import { apiRequest, post, streamEvents } from "../../app/apiClient";
import type { Lesson, LessonQuestion, Memory, QuestionEvent } from "../../types";

type SavedMaterial = { id: string; heading: string };
const savedStarter = "Help me review this.";
type Conversation = { draft: string; pending: string; preview: string; error: string; savedMaterial?: SavedMaterial };
const emptyConversation: Conversation = { draft: "", pending: "", preview: "", error: "" };

export function useLessonConversation(courseId: string, addTurn: (lesson: Lesson, turn: LessonQuestion) => void, applyMemory: (courseId: string, memory: Memory) => void) {
  const [conversations, setConversations] = useState<Record<string, Conversation>>({});
  const answering = useRef(new Set<string>());
  function patchConversation(id: string, change: Partial<Conversation> | ((current: Conversation) => Partial<Conversation>)) {
    setConversations((previous) => {
      const current = previous[id] ?? emptyConversation;
      return { ...previous, [id]: { ...current, ...(typeof change === "function" ? change(current) : change) } };
    });
  }

  async function review<T>(id: string, submission: string, run: () => Promise<T>): Promise<T> {
    if (answering.current.has(id)) throw new Error("Wait for the tutor’s current reply.");
    answering.current.add(id);
    patchConversation(id, { pending: submission, preview: "", error: "" });
    try {
      return await run();
    } catch (reason) {
      patchConversation(id, { error: (reason as Error).message });
      throw reason;
    } finally {
      answering.current.delete(id);
      patchConversation(id, { pending: "", preview: "" });
    }
  }

  async function askAbout(lesson: Lesson, text: string) {
    const question = text.trim();
    if (!question || answering.current.has(lesson.courseId)) return;
    answering.current.add(lesson.courseId);
    patchConversation(lesson.courseId, { draft: "", pending: question, preview: "", error: "" });
    try {
      const request = post({ lessonId: lesson.id, question, savedItemId: conversations[lesson.courseId]?.savedMaterial?.id });
      const response = await apiRequest("/api/lesson-question", { ...request,
        headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" } });
      let turn;
      for await (const event of streamEvents<QuestionEvent>(response)) {
        if (event.type === "text") patchConversation(lesson.courseId, { preview: event.answer });
        else if (event.type === "done") {
          turn = event.turn;
          if (event.memory) applyMemory(lesson.courseId, event.memory);
        }
        else throw new Error(event.message);
      }
      if (!turn) throw new Error("The answer was interrupted. Try asking again.");
      addTurn(lesson, turn);
      patchConversation(lesson.courseId, { pending: "", preview: "" });
    } catch (error) {
      patchConversation(lesson.courseId, (current) => ({
        draft: current.draft || question, pending: "", preview: "", error: (error as Error).message,
      }));
    } finally {
      answering.current.delete(lesson.courseId);
    }
  }

  return {
    review, askAbout, conversation: conversations[courseId] ?? emptyConversation,
    updateQuestion: (draft: string, id = courseId) => { if (id) patchConversation(id, { draft, error: "" }); },
    attachSavedMaterial: (id: string, savedMaterial: SavedMaterial) =>
      patchConversation(id, (current) => ({ savedMaterial, draft: current.draft.trim() ? current.draft : savedStarter, error: "" })),
    removeSavedMaterial: (id: string) => patchConversation(id, (current) => ({
      savedMaterial: undefined, draft: current.draft === savedStarter ? "" : current.draft, error: "",
    })),
  };
}
