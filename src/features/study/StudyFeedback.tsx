import { offlinePreview, sourceRepository } from "../../app/offlinePreview";
import { lazy, Suspense } from "react";
import { Bookmark } from "lucide-react";
import { LoaderGrid } from "../../ui/LoaderGrid";
import { BidiText } from "./BidiText";
import { readingDirection } from "./bidi";
import type { Lesson } from "../../types";
const tutorReferences = offlinePreview ? [sourceRepository] : undefined;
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

export function PracticeLoading({ phase }: { phase: string }) {
  return <div className="practice-loading" role="status">
    <span className="loading-orbit glass-surface"><LoaderGrid variant="orbit" /></span>
    <strong>{phase}</strong>
  </div>;
}

export function LessonQuestions({ lesson, language, pending, preview, anchor }: {
  lesson: Lesson; language: "en";
  pending: string; preview: string; anchor: React.RefObject<HTMLDivElement | null>;
}) {
  const { questions } = lesson;

  if (!questions.length && !pending) return null;
  return <section className="lesson-questions" aria-labelledby="lesson-questions-title">
    <h2 id="lesson-questions-title" lang={language} dir="ltr">Lesson questions</h2>
    {questions.map((turn) => {
      const { id, question, answer } = turn;
      const direction = readingDirection(answer);
      return <div className="lesson-exchange" key={id}>
        {turn.exercise && <details className="tutor-exercise"><summary>Exercise</summary><p dir="auto">{turn.exercise}</p></details>}
        {turn.savedHeading && <p className="tutor-saved-turn" dir="auto"><Bookmark size={14} aria-hidden="true" />Saved · {turn.savedHeading}</p>}
        <p className="learner-question" dir={readingDirection(question)}><BidiText text={question} /></p>
        <Suspense fallback={null}>
          <div className="lesson-copy tutor-answer" aria-label="Tutor answer" dir={direction}>
            <LessonMarkdown body={answer} direction={direction} references={tutorReferences} />
          </div>
        </Suspense>
      </div>;
    })}
    {pending && <div className="lesson-exchange">
      <p className="learner-question" dir={readingDirection(pending)}><BidiText text={pending} /></p>
      {preview ? <div className="lesson-copy tutor-answer streaming-answer" dir={readingDirection(preview)} aria-busy="true">
        <Suspense fallback={null}><LessonMarkdown body={preview} direction={readingDirection(preview)} /></Suspense>
      </div> : <p className="lesson-question-status tutor-thinking" lang={language} dir="ltr" role="status">
        <span className="tutor-thinking-light" aria-hidden="true" />Preparing a reply…
      </p>}
    </div>}
    <div ref={anchor} />
  </section>;
}
