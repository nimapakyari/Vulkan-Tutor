import { ChevronDown, Play, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { json, post } from "../../app/apiClient";
import type { useWorkspace } from "../../app/useWorkspace";
import type { Lesson, LessonQuestion, QuestionPracticeResult } from "../../types";
import { LoaderGrid } from "../../ui/LoaderGrid";
import { BidiText } from "../study/BidiText";
import { ActivityFrame } from "./ActivityPanels";

type PracticeActions = Pick<ReturnType<typeof useWorkspace>, "record" | "coach">;
const label = { create: "Practise this idea", open: "Open follow-up practice", close: "Hide follow-up practice", reason: "Practice note",
    building: "Preparing a fresh example…", loading: "Opening follow-up practice…", cancel: "Cancel", retry: "Try again",
    error: "The follow-up couldn’t open. Try again when you’re ready." };

export function QuestionPractice({ lesson, turn, language, actions, onSpeak }: {
  lesson: Lesson; turn: LessonQuestion; language: "en"; actions: PracticeActions;
  onSpeak: (text: string, language?: string) => void;
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<"loading" | "building" | null>(null);
  const [result, setResult] = useState<QuestionPracticeResult | null>(null);
  const [failed, setFailed] = useState(false);
  const request = useRef<AbortController | null>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const path = `/api/lesson/${encodeURIComponent(lesson.id)}/questions/${encodeURIComponent(turn.id)}/practice`;
  const cached = result?.state ?? turn.practiceState;

  useEffect(() => () => request.current?.abort(), []);

  async function load(replace = false) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const readOnly = Boolean(cached && !replace);
    setOpen(true);
    setFailed(false);
    setPending(readOnly ? "loading" : "building");
    try {
      const { practice } = await json<{ practice: QuestionPracticeResult | null }>(path, readOnly ?
        { signal: controller.signal } : post({ replace }, controller.signal));
      if (controller.signal.aborted) return;
      if (!practice) throw new Error("This practice is unavailable.");
      setResult(practice);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (request.current === controller) { request.current = null; setPending(null); }
    }
  }

  function close() {
    request.current?.abort();
    request.current = null;
    setPending(null);
    setOpen(false);
    toggle.current?.focus({ preventScroll: true });
  }

  function togglePanel() {
    if (open) close();
    else if (result) setOpen(true);
    else void load();
  }

  const practiceLesson = result?.state === "ready" ? { ...lesson, activities: [result.activity] } : null;
  return <div className="question-practice" dir="ltr" lang={language}>
    <button className="question-practice-toggle" type="button" aria-expanded={open} aria-controls={panelId} onClick={togglePanel} ref={toggle}>
      {cached || open ? <ChevronDown size={16} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
      {open ? label.close : cached === "skipped" ? label.reason : cached ? label.open : label.create}
    </button>
    <div id={panelId} className="question-practice-body" hidden={!open}>
      {open && <>
        {pending && <div className="question-practice-status">
          <p role="status"><LoaderGrid />{label[pending]}</p>
          <button className="subtle-button" type="button" onClick={close}><X size={15} aria-hidden="true" />{label.cancel}</button>
        </div>}
        {failed && !pending && <div className="question-practice-status">
          <p role="alert">{label.error}</p><button className="subtle-button" type="button" onClick={() => void load(Boolean(result))}>{label.retry}</button>
        </div>}
        {!pending && result?.state === "skipped" && <p className="question-practice-note" dir="auto"><BidiText text={result.reason} /></p>}
        {practiceLesson && <div className="question-practice-exercise">
          <h3 dir="auto"><BidiText text={practiceLesson.activities[0].title} /></h3>
          <ActivityFrame lesson={practiceLesson} index={0} onSpeak={onSpeak}
            onAttempt={(attempt, index) => void actions.record(practiceLesson, index, attempt)}
            onCoach={(data, index, signal) => actions.coach(practiceLesson, index, data, signal)} onRepair={() => void load(true)} />
        </div>}
      </>}
    </div>
  </div>;
}
