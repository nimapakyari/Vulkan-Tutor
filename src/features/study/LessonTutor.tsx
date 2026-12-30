import { useEffect, useRef, useState, type ReactNode } from "react";
import { AudioLines, ArrowUp, Bookmark, CircleHelp, Compass, Lightbulb, X } from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import { Dialog } from "../../ui/Dialog";
import type { Lesson } from "../../types";
import { LessonQuestions } from "./StudyFeedback";
import type { useLessonConversation } from "./useLessonConversation";
import { DictationButton } from "./Dictation";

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
  onLive?: () => void;
  onNext?: () => void;
  mobileActions?: ReactNode;
};

export function LessonTutor({ lesson, lessonNumber, open, loading, conversation, teachingLanguage = "en", onClose, onAfterClose, onChange, onSend, onRemoveSavedMaterial, onNext, mobileActions, onLive }: Props) {
  const { draft, pending, preview, error, savedMaterial } = conversation;
  const t = (en: string, fa: string) => teachingLanguage === "fa" ? fa : en;
  const [dictating, setDictating] = useState(false);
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
    {onLive && <button type="button" className="lv-course" disabled={Boolean(pending) || dictating} onClick={onLive}>
      <AudioLines size={16}/> Open live session</button>}
    <form className="composer tutor-composer" onSubmit={event => { event.preventDefault(); if (!dictating) onSend(); }}>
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
              if (!dictating) onSend();
            }
          }} />
      </div>
      <DictationButton key={lesson.id} target={composer} onChange={onChange} language={teachingLanguage}
        className="tutor-mic" label={t("Dictate question", "ضبط سؤال")} onBusyChange={setDictating}
        disabled={!open || loading || Boolean(pending)}/>
      <button className="send-button" data-control="primary" type="submit" aria-label={t("Send lesson question", "ارسال سؤال")} disabled={loading || dictating || !!pending || !draft.trim()}>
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
