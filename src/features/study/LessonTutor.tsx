import { useEffect, useRef } from "react";
import { ArrowUp, Bookmark, X } from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import { Dialog } from "../../ui/Dialog";
import type { Lesson } from "../../types";
import { BidiText } from "./BidiText";
import { LessonQuestions } from "./StudyFeedback";
import type { useLessonConversation } from "./useLessonConversation";

type Props = {
  lesson: Lesson;
  courseName: string;
  lessonNumber: number;
  open: boolean;
  loading: boolean;
  conversation: ReturnType<typeof useLessonConversation>["conversation"];
  onClose: () => void;
  onAfterClose?: () => void;
  onChange: (draft: string) => void;
  onSend: () => void;
  onRemoveSavedMaterial: () => void;
  onNext?: () => void;
};

export function LessonTutor({ lesson, courseName, lessonNumber, open, loading, conversation, onClose, onAfterClose, onChange, onSend, onRemoveSavedMaterial, onNext }: Props) {
  const { draft, pending, preview, error, savedMaterial } = conversation;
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
  return <Dialog desktopPanel title={<span className="tutor-heading">
    <span>Ask Vulcan</span>
    <small className="tutor-course" title={courseName} dir="auto"><BidiText text={courseName} /></small>
    <small title={lesson.title}><span className="tutor-context-number">Lesson {lessonNumber}</span> · <BidiText text={lesson.title} /></small>
  </span>} className="tutor-panel" open={open} onClose={onClose} onAfterClose={onAfterClose} footer={<>
    {error && <p className="composer-error" role="alert">{error}</p>}
    {savedMaterial && <div className="tutor-saved-context">
      <Bookmark size={15} aria-hidden="true" />
      <span dir="auto" title={savedMaterial.heading}>Saved · {savedMaterial.heading}</span>
      <button type="button" className="icon-button" aria-label="Remove saved context" title="Remove saved context" onClick={() => {
        onRemoveSavedMaterial();
        composer.current?.focus({ preventScroll: true });
      }}><X size={15} aria-hidden="true" /></button>
    </div>}
    <form className="composer tutor-composer" onSubmit={event => { event.preventDefault(); onSend(); }}>
      <div className="tutor-composer-viewport" ref={composerViewport}>
        <TextareaAutosize ref={composer} data-initial-focus minRows={1} maxRows={5} dir="auto"
          aria-label="Ask about this lesson" placeholder="Ask about this lesson…" maxLength={3500} value={draft}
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
      <button className="send-button" data-control="primary" type="submit" aria-label="Send lesson question" disabled={loading || !!pending || !draft.trim()}>
        <ArrowUp size={20} />
      </button>
    </form>
  </>}>
    <span className="tutor-aura" data-working={pending ? true : undefined} aria-hidden="true" />
    {empty && !draft && <div className="tutor-start">
      <div className="tutor-starters" role="group" aria-label="Suggested questions">
        {["Can you show me another example?", "Where should I start?", "Can you give me a short practice question?"].map(question =>
          <button type="button" key={question} onClick={() => startDraft(question)}>{question}</button>)}
      </div>
    </div>}
    <LessonQuestions lesson={lesson} language="en" pending={pending} preview={preview} anchor={anchor} />
  </Dialog>;
}
