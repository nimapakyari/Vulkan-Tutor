import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUp, Bookmark, CircleHelp, Compass, Lightbulb, Mic, Square, X } from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import { Dialog } from "../../ui/Dialog";
import type { Lesson } from "../../types";
import { LessonQuestions } from "./StudyFeedback";
import type { useLessonConversation } from "./useLessonConversation";
import { useVoiceSettings } from "./voiceSettings";
import { transcribeRecording, useVoiceCapture } from "./useVoiceCapture";

type Props = {
  lesson: Lesson;
  lessonNumber: number;
  teachingLanguage?: "en" | "fa";
  open: boolean;
  loading: boolean;
  conversation: ReturnType<typeof useLessonConversation>["conversation"];
  onClose: () => void;
  onAfterClose?: () => void;
  onChange: (draft: string) => void;
  onSend: () => void;
  onRemoveSavedMaterial: () => void;
  onNext?: () => void;
  mobileActions?: ReactNode;
};

export function LessonTutor({ lesson, lessonNumber, open, loading, conversation, teachingLanguage = "en", onClose, onAfterClose, onChange, onSend, onRemoveSavedMaterial, onNext, mobileActions }: Props) {
  const { draft, pending, preview, error, savedMaterial } = conversation;
  const t = (en: string, fa: string) => teachingLanguage === "fa" ? fa : en;
  const dictation = useVoiceSettings().data?.transcription.provider === "http";
  const capture = useVoiceCapture(open && dictation);
  const request = useRef<AbortController | null>(null);
  const lastDraft = useRef(draft);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  useLayoutEffect(() => { lastDraft.current = draft; }, [draft]);
  useEffect(() => {
    setTranscribing(false);
    setVoiceError("");
    return () => { request.current?.abort(); request.current = null; };
  }, [open, dictation, lesson.id]);
  const composer = useRef<HTMLTextAreaElement>(null);
  const composerViewport = useRef<HTMLDivElement>(null);
  const empty = !pending && !lesson.questions?.length;
  const anchor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) anchor.current?.scrollIntoView({ block: "nearest" });
  }, [open, pending, lesson.questions?.length]);
  function startDraft(text: string) {
    onChange(text);
    composer.current?.focus({ preventScroll: true });
  }
  function dictate() {
    if (capture.status === "recording") return capture.stop();
    setVoiceError("");
    void capture.record(async audio => {
      const controller = new AbortController();
      request.current = controller;
      setTranscribing(true);
      try {
        const { text } = await transcribeRecording(audio, teachingLanguage, controller.signal);
        if (controller.signal.aborted) return;
        if (!text) setVoiceError(t("No speech was detected. Record again or type your question.", "صدایی تشخیص داده نشد. دوباره ضبط کن یا سؤال را بنویس."));
        else startDraft([lastDraft.current.trimEnd(), text].filter(Boolean).join(" ").slice(0, 3500));
      } catch (reason) {
        if (!controller.signal.aborted) setVoiceError((reason as Error).message);
      } finally {
        if (request.current === controller) {
          request.current = null;
          setTranscribing(false);
        }
      }
    });
  }
  return <Dialog desktopPanel lang={teachingLanguage} title={t("Ask Vulkan", "از ولکان بپرس")}
    headerDetail={<p className="tutor-lesson-context" dir="auto">{t(`Lesson ${lessonNumber}`, `درس ${lessonNumber.toLocaleString("fa")}`)} · {lesson.title}</p>}
    headerActions={mobileActions && <div className="tutor-mobile-actions">{mobileActions}</div>}
    className="tutor-panel" open={open} onClose={onClose} onAfterClose={onAfterClose} footer={<>
    {error && <p className="composer-error" role="alert">{error}</p>}
    {savedMaterial && <div className="tutor-saved-context">
      <Bookmark size={15} aria-hidden="true" />
      <span dir="auto" title={savedMaterial.heading}>Saved · {savedMaterial.heading}</span>
      <button type="button" className="icon-button" aria-label={t("Remove saved context", "حذف یادداشت از سؤال")} title={t("Remove saved context", "حذف یادداشت از سؤال")} onClick={() => {
        onRemoveSavedMaterial();
        composer.current?.focus({ preventScroll: true });
      }}><X size={15} aria-hidden="true" /></button>
    </div>}
    {dictation && (voiceError || capture.error || transcribing) && <p className="tutor-voice-status" role="status">
      {voiceError || capture.error || t("Transcribing…", "در حال تبدیل گفتار به متن…")}
    </p>}
    <form className="composer tutor-composer" onSubmit={event => { event.preventDefault(); onSend(); }}>
      <div className="tutor-composer-viewport" ref={composerViewport}>
        <TextareaAutosize ref={composer} data-initial-focus minRows={1} maxRows={5} dir="auto"
          aria-label={t("Ask about this lesson", "دربارهٔ این درس بپرس")} placeholder={t("Ask about this lesson…", "دربارهٔ این درس بپرس…")} maxLength={3500} value={draft}
          onHeightChange={height => composerViewport.current?.style.setProperty("--draft-height", height + "px")}
          onChange={event => onChange(event.target.value)} onKeyDown={event => {
            if (event.altKey && event.key === "ArrowRight" && onNext && !loading) {
              event.preventDefault();
              onNext();
            } else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onSend();
            }
          }} />
      </div>
      {dictation && <button className="icon-button tutor-mic" type="button" onClick={dictate}
        disabled={capture.status === "requesting" || transcribing}
        aria-label={capture.status === "recording" ? t("Stop dictation", "توقف ضبط") : t("Dictate question", "ضبط سؤال")}
        title={capture.status === "recording" ? t("Stop dictation", "توقف ضبط") : t("Dictate question", "ضبط سؤال")} aria-pressed={capture.status === "recording"}>
        {capture.status === "recording" ? <Square size={16} aria-hidden="true" /> : <Mic size={17} aria-hidden="true" />}
      </button>}
      <button className="send-button" data-control="primary" type="submit" aria-label={t("Send lesson question", "ارسال سؤال")} disabled={loading || !!pending || !draft.trim()}>
        <ArrowUp size={20} />
      </button>
    </form>
  </>}>
    <span className="tutor-aura" data-working={Boolean(pending) || undefined} aria-hidden="true">
      <span className="tutor-aura-edge" />
      <span className="tutor-aura-halo" />
    </span>
    {empty && !draft && <div className="tutor-start">
      <div className="tutor-starters ui-panel-arrive" role="group" aria-label={t("Suggested questions", "سؤال‌های پیشنهادی")}>
        {[
          { icon: Lightbulb, question: t("Show me a worked example.", "یک مثال دیگر نشان می‌دهی؟") },
          { icon: Compass, question: t("Where should I start?", "از کجا شروع کنم؟") },
          { icon: CircleHelp, question: t("Quiz me with one question at a time.", "یک تمرین کوتاه می‌دهی؟") },
        ].map(({ icon: Icon, question }) => <button type="button" key={question} onClick={() => startDraft(question)}>
          <Icon size={17} aria-hidden="true" />{question}
        </button>)}
      </div>
    </div>}
    <LessonQuestions lesson={lesson} language={teachingLanguage} pending={pending} preview={preview} anchor={anchor} />
  </Dialog>;
}
