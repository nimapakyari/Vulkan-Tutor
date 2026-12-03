import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Minus, Plus } from "lucide-react";
import { defaultQuizOptions, maxQuizQuestions, quizDifficulties, quizFormats, type QuizOptions } from "../../../shared/contracts/course";
import { json, post } from "../../app/apiClient";
import type { Activity, Attempt, CoachingRequest, CoachingResult, Lesson } from "../../types";
import { Dialog } from "../../ui/Dialog";
import { PracticeLoading } from "../study/StudyFeedback";

const Sandbox = lazy(() => import("./Sandbox").then(({ Sandbox }) => ({ default: Sandbox })));
type QuizSelection = { lessonNumbers: number[] };
type QuizRecord = { quiz: ({ lessonId: string; activity: Activity } & Partial<QuizSelection & QuizOptions>) | null };
type EvidenceTarget = Pick<Lesson, "id" | "courseId" | "activities">;
const labels = {
    title: "Course quiz", scope: "Lessons covered", one: "Lesson",
    count: "Questions", custom: "Exact question count", difficulty: "Difficulty", format: "Answer format", note: "Optional instructions",
    placeholder: "For example, include polite requests and common mistakes.", open: "Opening course quiz", writing: "Writing your quiz",
    setup: "Quiz setup", resume: "Resume quiz", newQuiz: "New quiz", build: "Build quiz", busy: "Building quiz…",
    levels: { review: "Review", standard: "Apply", challenge: "Challenge", progressive: "Progressive" },
    formats: { mixed: "Mixed", choice: "Four options", fill: "Fill in" },
  };

export function CourseQuiz({ courseId, lessonCount, language, open, onClose, record, coach, speak }: {
  courseId: string; lessonCount: number; language: "en"; open: boolean; onClose: () => void;
  record: (lesson: EvidenceTarget, index: number, attempt: Attempt) => Promise<void>;
  coach: (lesson: EvidenceTarget, index: number, request: CoachingRequest, signal?: AbortSignal) => Promise<CoachingResult>;
  speak: (text: string) => void;
}) {
  const client = useQueryClient();
  const [selection, setSelection] = useState<number[] | null>(null);
  const [optionsChoice, setOptionsChoice] = useState<QuizOptions | null>(null);
  const [showResult, setShowResult] = useState(true);
  const request = useRef<AbortController>(null);
  const key = ["course-quiz", courseId];
  const path = "/api/course/" + encodeURIComponent(courseId) + "/quiz";
  const latest = useQuery({
    queryKey: key, enabled: open, staleTime: 30_000,
    queryFn: ({ signal }) => json<QuizRecord>(path, { signal }),
  });
  const allLessons = Array.from({ length: lessonCount }, (_, index) => index + 1);
  const lessonNumbers = selection ? selection.filter(number => number <= lessonCount) : allLessons;
  const selectionKey = lessonNumbers.join(",");
  const selectionQuery = useQuery({
    queryKey: [...key, selectionKey], enabled: open && selection !== null && lessonNumbers.length > 0, staleTime: 30_000,
    queryFn: ({ signal }) => json<QuizRecord>(path + "?" + new URLSearchParams({ lessonNumbers: selectionKey }), { signal }),
  });
  const query = selection ? selectionQuery : latest;
  const quiz = query.data?.quiz;
  const previousOptions = quiz ?? latest.data?.quiz;
  const options = optionsChoice ?? {
    questionCount: previousOptions?.questionCount ?? defaultQuizOptions.questionCount,
    difficulty: previousOptions?.difficulty ?? defaultQuizOptions.difficulty,
    format: previousOptions?.format ?? defaultQuizOptions.format,
    instruction: previousOptions?.instruction ?? "",
  };
  const validCount = Number.isInteger(options.questionCount) && options.questionCount >= 1 && options.questionCount <= maxQuizQuestions;
  const quizLessons = quiz?.lessonNumbers ?? allLessons;
  const scopeLabel = quizLessons.length === 1 ? labels.one + " " + quizLessons[0] :
    quizLessons.length === lessonCount ? "All lessons" : quizLessons.length + " selected lessons";
  const evidence = quiz && { id: quiz.lessonId, courseId, activities: [quiz.activity] };
  const matching = quiz && (!optionsChoice || (quiz.questionCount === options.questionCount && quiz.difficulty === options.difficulty &&
    (quiz.format ?? defaultQuizOptions.format) === options.format && (quiz.instruction || "") === (options.instruction?.trim() || "")));
  const build = useMutation({
    mutationFn: async (input: QuizSelection & QuizOptions & { replace: boolean }) => {
      const controller = new AbortController();
      request.current = controller;
      try { return await json<QuizRecord>(path, post(input, controller.signal)); }
      finally { if (request.current === controller) request.current = null; }
    },
    onSuccess: (result, input) => {
      client.setQueryData(key, result);
      client.setQueryData([...key, input.lessonNumbers.join(",")], result);
      setShowResult(true);
    },
  });

  useEffect(() => () => request.current?.abort(), []);
  function dismiss() {
    request.current?.abort();
    build.reset();
    setSelection(null);
    setOptionsChoice(null);
    setShowResult(true);
    onClose();
  }

  function chooseLesson(number: number) {
    build.reset();
    setSelection(lessonNumbers.includes(number) ? lessonNumbers.filter(value => value !== number) :
      [...lessonNumbers, number].sort((a, b) => a - b));
  }

  function generate(replace: boolean) {
    if (!validCount || !lessonNumbers.length) return;
    setShowResult(false);
    build.mutate({ lessonNumbers, ...options, replace });
  }

  const showingQuiz = Boolean(showResult && matching && quiz && evidence);
  const actions = <div className="quiz-actions">
    {matching && <button type="button" className="secondary-button" disabled={build.isPending} onClick={() => setShowResult(true)}>{labels.resume}</button>}
    <button type="button" className="primary-button" disabled={build.isPending || !lessonNumbers.length || query.isPending || !validCount}
      onClick={() => generate(Boolean(matching))}>
      {build.isPending ? labels.busy : matching ? labels.newQuiz : labels.build}<ArrowRight size={16} aria-hidden="true" />
    </button>
  </div>;

  return <Dialog title={labels.title} lang={language} className="quiz-dialog" open={open} onClose={dismiss} footer={showingQuiz ? null : actions}>
    {open && (showingQuiz && quiz && evidence ? <div className="course-quiz quiz-session">
      <div className="quiz-session-toolbar">
        <span>{scopeLabel}</span>
        <button type="button" className="subtle-button" onClick={() => { setSelection(quizLessons); setShowResult(false); }}>{labels.setup}</button>
      </div>
      <Suspense fallback={<PracticeLoading phase={labels.open} />}>
        <Sandbox key={quiz.activity.id} activity={quiz.activity} activityId={courseId + "/quiz/" + quiz.activity.id}
          onAnswer={(attempt) => void record(evidence, 0, attempt)} onCoach={(input, signal) => coach(evidence, 0, input, signal)}
          onSpeak={speak} onRepair={() => generate(true)} />
      </Suspense>
    </div> : <div className="course-quiz quiz-config">
      <fieldset className="quiz-lesson-range" disabled={build.isPending || latest.isPending}>
        <legend>{labels.scope}</legend>
        <div className="quiz-lesson-picks">
          {allLessons.map(number => <button type="button" key={number}
            aria-label={labels.one + " " + number.toLocaleString(language)}
            aria-pressed={lessonNumbers.includes(number)} onClick={() => chooseLesson(number)}>
            {number.toLocaleString(language)}
          </button>)}
        </div>
        {!lessonNumbers.length && <small role="status">Select at least one lesson.</small>}
      </fieldset>
      <div className="quiz-fields">
        <div className="quiz-question-count"><strong>{labels.count}</strong><div className="quiz-stepper">
          <button type="button" aria-label="One fewer question" disabled={build.isPending || !validCount || options.questionCount <= 1}
            onClick={() => setOptionsChoice({ ...options, questionCount: options.questionCount - 1 })}><Minus size={15} /></button>
          <input type="number" aria-label={labels.custom} min={1} max={maxQuizQuestions} step={1} disabled={build.isPending}
            value={Number.isFinite(options.questionCount) ? options.questionCount : ""} aria-invalid={!validCount}
            onChange={(event) => setOptionsChoice({ ...options, questionCount: event.currentTarget.valueAsNumber })} />
          <button type="button" aria-label="One more question" disabled={build.isPending || !validCount || options.questionCount >= maxQuizQuestions}
            onClick={() => setOptionsChoice({ ...options, questionCount: options.questionCount + 1 })}><Plus size={15} /></button>
        </div></div>
        <fieldset className="quiz-option" disabled={build.isPending}>
          <legend>{labels.difficulty}</legend><div className="quiz-segments">
          {quizDifficulties.map((difficulty) => <label key={difficulty}>
            <input className="screen-reader-only" type="radio" name="quiz-difficulty" checked={options.difficulty === difficulty}
              onChange={() => setOptionsChoice({ ...options, difficulty })} /><span>{labels.levels[difficulty]}</span>
          </label>)}
          </div>
        </fieldset>
        <fieldset className="quiz-option" disabled={build.isPending}>
          <legend>{labels.format}</legend><div className="quiz-segments">
          {quizFormats.map((format) => <label key={format}>
            <input className="screen-reader-only" type="radio" name="quiz-format" checked={options.format === format}
              onChange={() => setOptionsChoice({ ...options, format })} /><span>{labels.formats[format]}</span>
          </label>)}
          </div>
        </fieldset>
      </div>
      <label className="prompt-field"><span>{labels.note}</span><textarea rows={2} dir="auto" maxLength={600} value={options.instruction ?? ""}
        disabled={build.isPending} placeholder={labels.placeholder} onChange={(event) => setOptionsChoice({ ...options, instruction: event.currentTarget.value })} /></label>
      {query.isError && !quiz && <p className="error-text" role="alert">{query.error.message}</p>}
      {build.isError && <p className="error-text" role="alert">{build.error.message}</p>}
      {build.isPending && <p role="status" className="quiz-progress-status">{labels.writing}</p>}
    </div>)}
  </Dialog>;
}
