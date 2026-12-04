import { beginStream, readBody, sendJson } from "../../http/transport.mjs";
import { randomUUID } from "node:crypto";
import { buildLessonQuestionPrompt, readLessonAnswer } from "./tutorPrompts.mjs";
import { findLessonTask } from "../../../shared/practice/lessonTasks.ts";
import { hasLocalVoice, speech } from "../../voice.mjs";
import { englishNotebookAvailable } from "../saved/routes.mjs";
import { focusedEnglishStudy, subjectVocabulary } from "../subjects/index.mjs";

const content = (value, max) => typeof value === "string" && value.trim() && value.length <= max;

export async function learnerRoutes({ request, response, url, store, registry, conversations }) {
  const method = request.method;
  const pathname = url.pathname;
  if (method === "POST" && pathname === "/api/lesson-question") {
    const { lessonId, question, provider, exercise, savedItemId } = await readBody(request, 96_000);
    const lesson = typeof lessonId === "string" ? store.read(lessonId) : null;
    if (!lesson) return sendJson(response, 404, { error: "This lesson is unavailable." });
    if (!content(question, 3500)) return sendJson(response, 400, { error: "Enter a question under 3,500 characters." });
    if (exercise && (!content(exercise.prompt, 20_000) || typeof exercise.draft !== "string" || exercise.draft.length > 20_000 ||
        (exercise.intent != null && !["review", "ask"].includes(exercise.intent)))) {
      return sendJson(response, 400, { error: "This exercise or draft is too long." });
    }
    const review = exercise?.intent === "review";
    const exerciseContext = exercise && findLessonTask(lesson.body, lesson.title, exercise.prompt);
    const task = exerciseContext?.task;
    if (review && (!task || !exercise.draft.trim())) {
      return sendJson(response, 400, { error: "Enter an answer for this exercise first." });
    }
    if (savedItemId !== undefined && (!content(savedItemId, 200) || exercise)) {
      return sendJson(response, 400, { error: "Choose one saved item for this lesson question." });
    }
    const item = savedItemId ? store.saved.get(lesson.courseId, savedItemId) : undefined;
    if (savedItemId && item?.lessonId !== lesson.id) {
      return sendJson(response, 404, { error: "That saved item is unavailable. Remove it from the tutor to continue." });
    }
    const savedMaterial = item ? { heading: item.heading || item.lessonTitle, excerpt: item.excerpt, note: item.note } : undefined;
    if (review && (task.choice || task.answer !== undefined)) {
      return sendJson(response, 400, { error: "Use Check answer in the lesson for this exercise." });
    }
    const lane = review ? "coach" : "question";
    const runKey = lane + ":" + lesson.id;
    if (conversations.has(runKey) || [...conversations.values()].filter((turn) => turn.lane === lane).length >= 2) {
      return sendJson(response, 429, { error: "An answer is already in progress. Try again when it is ready." });
    }
    const abort = new AbortController();
    conversations.set(runKey, { courseId: lesson.courseId, abort, lane });
    const timeout = setTimeout(() => abort.abort(), 130_000);
    const disconnected = () => abort.abort();
    response.once("close", disconnected);
    const emit = request.headers.accept?.includes("application/x-ndjson") ? beginStream(response) : null;
    try {
      const recent = store.recentDiscussion(lesson.id);
      const topic = savedMaterial ? `${savedMaterial.heading} ${question}` : task?.prompt ?? question;
      const context = store.context(lesson.courseId, topic.slice(0, 1600), lesson.id);
      const englishProfile = context?.course?.subjectModule;
      if (englishProfile?.id === "programming") context.subjectVocabulary = subjectVocabulary(englishProfile, store, topic.slice(0, 1600));
      const englishHistory = focusedEnglishStudy(englishProfile) ? subjectVocabulary(englishProfile, store, topic.slice(0, 1600)).practice : undefined;
      const attempt = exercise ? {
        intent: review ? "review" : "ask", type: task?.kind, codeLanguage: task?.language, task: task?.prompt ?? exercise.prompt,
        approvedCases: task?.cases,
        lessonSection: exerciseContext?.context,
        draft: exercise.draft, printedOutput: String(exercise.output ?? "").slice(0, 4000),
        earlierFeedback: Array.isArray(exercise.history) ? exercise.history.slice(-3).map(turn => ({
          question: String(turn?.question ?? "").slice(0, 1000), answer: String(turn?.answer ?? "").slice(0, 2400),
        })) : [],
      } : null;
      const latest = store.builds.latest(lesson.courseId);
      const prompt = buildLessonQuestionPrompt(lesson, recent, question.trim(), context, store.courseOutline(lesson.courseId), attempt, savedMaterial, englishHistory);
      let lastUpdate = 0;
      const selection = registry.selectionFor(latest?.options, provider ?? latest?.provider);
      const raw = await registry.generate(selection, lane, prompt, (raw) => {
        if (emit && Date.now() - lastUpdate > 100 && raw.trim()) {
          lastUpdate = Date.now();
          emit({ type: "text", answer: readLessonAnswer(raw).answer.slice(0, 15_000) });
        }
      }, { signal: abort.signal });
      const { answer: reply, notes } = readLessonAnswer(raw);
      const answer = reply.slice(0, 15_000);
      if (!answer || abort.signal.aborted) throw new Error("No usable answer.");
      const learnerText = review ? exercise.draft : exercise?.draft.trim() ? [question.trim(), exercise.draft].join("\n\n") : question.trim();
      const turn = { id: randomUUID(), question: learnerText, answer, created: Date.now(),
        ...(savedMaterial ? { savedHeading: savedMaterial.heading } : {}),
        ...(exercise ? { exercise: task?.prompt ?? exercise.prompt } : {}) };
      const englishCourse = review && task?.kind === "write" ? store.course(lesson.courseId) : null;
      const previousWriting = englishNotebookAvailable(englishCourse) ? store.questions(lesson.id) : null;
      store.saveQuestion(lesson.id, turn, exercise ? [] : notes);
      if (previousWriting && !previousWriting.some(item => item.exercise === task.prompt)) {
        const given = [lesson.body, ...recent.map(item => item.answer)].join("\n");
        store.saved.english.recordWriting(englishCourse, lesson, turn.id, exercise.draft, given);
      }
      if (emit) emit({ type: "done", turn, memory: !exercise && notes.length ? store.memory(lesson.courseId) : undefined });
      else return sendJson(response, 200, { lessonId: lesson.id, turn });
    } catch (error) {
      console.error("[Vulkan] question:", error instanceof Error ? error.name : "Error");
      const message = "The tutor could not answer just now. Try your question again.";
      if (emit) emit({ type: "error", message });
      else if (!response.destroyed) return sendJson(response, 502, { error: message });
    } finally {
      clearTimeout(timeout);
      response.off("close", disconnected);
      conversations.delete(runKey);
      if (emit) response.end();
    }
    return true;
  }
  if (method === "POST" && pathname === "/api/speak") {
    const { text } = await readBody(request);
    if (!hasLocalVoice || !content(text, 1800)) return sendJson(response, 400, { error: "Unable to play this text." });
    const audio = await speech(text);
    response.writeHead(200, { "Content-Type": "audio/mp4", "Content-Length": audio.length, "Cache-Control": "no-store" });
    return response.end(audio);
  }
  return false;
}
