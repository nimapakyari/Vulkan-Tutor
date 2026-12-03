import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Minus, Plus } from "lucide-react";
import { defaultQuizOptions, maxQuizQuestions, quizDifficulties, quizFormats, type QuizOptions } from "../../../shared/contracts/course";
import { json, post } from "../../app/apiClient";
import type { Activity, Attempt, CoachingRequest, CoachingResult, Lesson } from "../../types";
import { Dialog } from "../../ui/Dialog";
import { ActivityLoading } from "./ActivityLoading";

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
    formats: { mixed: "Mixed formats", choice: "Single choice", fill: "Short answer", multiple: "Multiple answers",
      order: "Put in order", match: "Match pairs", numeric: "Numeric answer", explain: "Explain your reasoning" },
  };

export function CourseQuiz({ courseId, lessonCount, chapter, language, open, onClose, record, coach, speak, motion }: {
  courseId: string; lessonCount: number; language: "en"; open: boolean; onClose: () => void;
  chapter?: { title: string; lessonNumbers: number[] };
  record: (lesson: EvidenceTarget, index: number, attempt: Attempt) => Promise<void>;
  coach: (lesson: EvidenceTarget, index: number, request: CoachingRequest, signal?: AbortSignal) => Promise<CoachingResult>;
  speak: (text: string) => void;
  motion: boolean;
}) {
  const client = useQueryClient();
  const [selection, setSelection] = useState<number[] | null>(null);
  const [optionsChoice, setOptionsChoice] = useState<QuizOptions | null>(null);
  const [showResult, setShowResult] = useState(true);
  const request = useRef<AbortController>(null);
  const key = ["course-quiz", courseId];
  const path = "/api/course/" + encodeURIComponent(courseId) + "/quiz";
  const latest = useQuery({
    queryKey: key, enabled: open && !chapter, staleTime: 30_000,
    queryFn: ({ signal }) => json<QuizRecord>(path, { signal }),
  });
  const allLessons = Array.from({ length: lessonCount }, (_, index) => index + 1);
  const availableLessons = chapter?.lessonNumbers ?? allLessons;
  const lessonNumbers = selection ? selection.filter(number => availableLessons.includes(number)) : availableLessons;
  const scoped = Boolean(chapter || selection);
  const selectionKey = lessonNumbers.join(",");
  const selectionQuery = useQuery({
    queryKey: [...key, selectionKey], enabled: open && scoped && lessonNumbers.length > 0, staleTime: 30_000,
    queryFn: ({ signal }) => json<QuizRecord>(path + "?" + new URLSearchParams({ lessonNumbers: selectionKey }), { signal }),
  });
  const query = scoped ? selectionQuery : latest;
  const quiz = query.data?.quiz;
  const previousOptions = quiz ?? (!chapter ? latest.data?.quiz : undefined);
  const options = optionsChoice ?? {
    questionCount: previousOptions?.questionCount ?? defaultQuizOptions.questionCount,
    difficulty: previousOptions?.difficulty ?? defaultQuizOptions.difficulty,
    format: previousOptions?.format ?? defaultQuizOptions.format,
    instruction: previousOptions?.instruction ?? "",
  };
  const validCount = Number.isInteger(options.questionCount) && options.questionCount >= 1 && options.questionCount <= maxQuizQuestions;
  const quizLessons = quiz?.lessonNumbers ?? availableLessons;
  const scopeLabel = quizLessons.length === 1 ? labels.one + " " + quizLessons[0].toLocaleString(language) :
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
      const committedSelection = result.quiz?.lessonNumbers ?? input.lessonNumbers;
      client.setQueryData([...key, committedSelection.join(",")], result);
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

  return <Dialog title={chapter ? "Chapter practice" : labels.title} lang={language} className={showingQuiz ? "quiz-dialog quiz-dialog--active" : "quiz-dialog"} open={open} onClose={dismiss} footer={showingQuiz ? null : actions}>
    {open && (showingQuiz && quiz && evidence ? <div className="course-quiz quiz-session">
    <div className="quiz-session-toolbar">
        <span>{chapter?.title ?? scopeLabel}</span>
        <button type="button" className="subtle-button" onClick={() => { setSelection(quizLessons); setShowResult(false); }}>{labels.setup}</button>
      </div>
      <Suspense fallback={<ActivityLoading label={labels.open + "…"} />}>
        <Sandbox key={quiz.activity.id} activity={quiz.activity} activityId={courseId + "/quiz/" + quiz.activity.id} motion={motion} fillViewport
          onAnswer={(attempt) => void record(evidence, 0, attempt)} onCoach={(input, signal) => coach(evidence, 0, input, signal)}
          onSpeak={speak} onRepair={() => generate(true)} />
      </Suspense>
    </div> : <div className="course-quiz quiz-config">
      <fieldset className="quiz-lesson-range" disabled={build.isPending || (lessonNumbers.length > 0 && query.isPending)}>
        <legend>{chapter?.title ?? labels.scope}</legend>
        <div className="quiz-lesson-picks">
          {availableLessons.map(number => <button type="button" key={number}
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
        <label className="quiz-format-field">
          <span>{labels.format}</span>
          <select value={options.format} disabled={build.isPending} onChange={(event) =>
            setOptionsChoice({ ...options, format: event.currentTarget.value as QuizOptions["format"] })}>
            {quizFormats.map(format => <option key={format} value={format}>{labels.formats[format]}</option>)}
          </select>
        </label>
      </div>
      <label className="prompt-field"><span>{labels.note}</span><textarea rows={2} dir="auto" maxLength={600} value={options.instruction ?? ""}
        disabled={build.isPending} placeholder={labels.placeholder} onChange={(event) => setOptionsChoice({ ...options, instruction: event.currentTarget.value })} /></label>
      {query.isError && !quiz && <p className="error-text" role="alert">{query.error.message}</p>}
      {build.isError && <p className="error-text" role="alert">{build.error.message}</p>}
      {build.isPending && <ActivityLoading label={labels.writing + "…"} compact />}
    </div>)}
  </Dialog>;
}
