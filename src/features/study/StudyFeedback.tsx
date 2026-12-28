import { NarrationButton, NarrationLanguage, readNarration } from "./Narration";
import { offlinePreview, releaseDownloads } from "../../app/offlinePreview";
import { lazy, Suspense } from "react";
import { Bookmark } from "lucide-react";
import { LoaderGrid } from "../../ui/LoaderGrid";
import { BidiText } from "./BidiText";
import { readingDirection } from "./bidi";
import type { Lesson } from "../../types";
const tutorReferences = offlinePreview ? [releaseDownloads] : undefined;
const LessonMarkdown = lazy(() => import("./Markdown").then(({ LessonMarkdown }) => ({ default: LessonMarkdown })));

export function LessonSkeleton() {
  return <div className="lesson-skeleton" aria-hidden="true">
    <span className="skeleton skeleton-heading" />
    <div className="skeleton-paragraph">
      <span className="skeleton" /><span className="skeleton" /><span className="skeleton short" />
    </div>
    <span className="skeleton skeleton-example" />
  </div>;
}

export function LessonQuestions({ lesson, language, pending, preview, anchor }: {
  lesson: Lesson; language: "en" | "fa";
  pending: string; preview: string; anchor: React.RefObject<HTMLDivElement | null>;
}) {
  const { questions } = lesson;
  const t = (en: string, fa: string) => language === "fa" ? fa : en;

  if (!questions.length && !pending) return null;
  return <section className="lesson-questions" aria-labelledby="lesson-questions-title">
    <h2 id="lesson-questions-title" lang={language} dir={language === "fa" ? "rtl" : "ltr"}>{t("Lesson questions", "سؤال‌های درس")}</h2>
    {questions.map((turn, index) => {
      const { id, question, answer } = turn;
      const direction = readingDirection(answer);
      return <div className="lesson-exchange" key={id}>
        {turn.sourceTitle && turn.sourceLessonId !== questions[index - 1]?.sourceLessonId &&
          <small className="chat-source" dir="auto">{turn.sourceTitle}</small>}
        {turn.exercise && <details className="tutor-exercise"><summary>{t("Exercise", "تمرین")}</summary><p dir="auto">{turn.exercise}</p></details>}
        {turn.savedHeading && <p className="tutor-saved-turn" dir="auto"><Bookmark size={14} aria-hidden="true" />Saved · {turn.savedHeading}</p>}
        <p className="learner-question" dir={readingDirection(question)}><BidiText text={question} /></p>
        <Suspense fallback={null}>
          <div className="lesson-copy tutor-answer" aria-label={t("Tutor answer", "پاسخ ولکان")} dir={direction}>
            <NarrationLanguage value={direction === "rtl" ? "fa-IR" : "en-US"}>
              <div className="lesson-narration-header"><NarrationButton label={direction === "rtl" ? "خواندن پاسخ" : "Read reply aloud"}
                content={button => readNarration(button.closest(".tutor-answer"))} /></div>
              <LessonMarkdown body={answer} direction={direction} references={tutorReferences} />
            </NarrationLanguage>
          </div>
        </Suspense>
      </div>;
    })}
    {pending && <div className="lesson-exchange">
      <p className="learner-question" dir={readingDirection(pending)}><BidiText text={pending} /></p>
      {preview ? <div className="lesson-copy tutor-answer streaming-answer" dir={readingDirection(preview)} aria-busy="true">
        <Suspense fallback={null}><LessonMarkdown body={preview} direction={readingDirection(preview)} /></Suspense>
      </div> : <p className="lesson-question-status tutor-thinking" lang={language} dir={language === "fa" ? "rtl" : "ltr"} role="status">
        <LoaderGrid />{t("Preparing a reply…", "در حال آماده‌کردن پاسخ…")}
      </p>}
    </div>}
    <div ref={anchor} />
  </section>;
}
