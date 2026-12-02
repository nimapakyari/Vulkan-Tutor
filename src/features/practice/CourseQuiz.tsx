import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Minus, Plus } from "lucide-react";
import { defaultQuizOptions, maxQuizQuestions, quizDifficulties, quizFormats, type QuizOptions } from "../../../shared/contracts/course";
import { json, post } from "../../app/apiClient";
import type { Activity, Attempt, CoachingRequest, CoachingResult, Lesson } from "../../types";
import { Dialog } from "../../ui/Dialog";
import { PracticeLoading } from "../study/StudyFeedback";

const Sandbox = lazy(() => import("./Sandbox").then(({ Sandbox }) => ({ default: Sandbox })));
type QuizRange = { startLesson: number; endLesson: number };
type QuizRecord = { quiz: ({ lessonId: string; activity: Activity } & Partial<QuizRange & QuizOptions>) | null };
type EvidenceTarget = Pick<Lesson, "id" | "courseId" | "activities">;
const labels = {
    title: "Course quiz", scope: "Lessons covered", all: "All lessons", one: "Lesson", many: "Lessons",
    extend: "Pick another lesson to extend the range.",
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
  const [rangeChoice, setRangeChoice] = useState<QuizRange | null>(null);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [optionsChoice, setOptionsChoice] = useState<QuizOptions | null>(null);
  const [showResult, setShowResult] = useState(true);
  const request = useRef<AbortController>(null);
  const key = ["course-quiz", courseId];
  const path = "/api/course/" + encodeURIComponent(courseId) + "/quiz";
  const latest = useQuery({
    queryKey: key, enabled: open, staleTime: 30_000,
    queryFn: ({ signal }) => json<QuizRecord>(path, { signal }),
  });
  const startLesson = rangeChoice?.startLesson ?? latest.data?.quiz?.startLesson ?? 1;
  const endLesson = rangeChoice?.endLesson ?? latest.data?.quiz?.endLesson ?? lessonCount;
  const range = { startLesson, endLesson };
  const rangeKey = [...key, startLesson, endLesson];
  const selectedQuiz = useQuery({
    queryKey: rangeKey, enabled: open && Boolean(rangeChoice), staleTime: 30_000,
    queryFn: ({ signal }) => json<QuizRecord>(path + "?" + new URLSearchParams({
      startLesson: String(startLesson), endLesson: String(endLesson),
    }), { signal }),
  });
  const query = rangeChoice ? selectedQuiz : latest;
  const quiz = query.data?.quiz;
  const previousOptions = quiz ?? latest.data?.quiz;
  const options = optionsChoice ?? {
    questionCount: previousOptions?.questionCount ?? defaultQuizOptions.questionCount,
    difficulty: previousOptions?.difficulty ?? defaultQuizOptions.difficulty,
    format: previousOptions?.format ?? defaultQuizOptions.format,
    instruction: previousOptions?.instruction ?? "",
  };
  const validCount = Number.isInteger(options.questionCount) && options.questionCount >= 1 && options.questionCount <= maxQuizQuestions;
  const rangeLabel = startLesson === endLesson ? `${labels.one} ${startLesson.toLocaleString(language)}` :
    `${labels.many} ${startLesson.toLocaleString(language)}–${endLesson.toLocaleString(language)}`;
  const evidence = quiz && { id: quiz.lessonId, courseId, activities: [quiz.activity] };
  const matching = quiz && (!optionsChoice || (quiz.questionCount === options.questionCount && quiz.difficulty === options.difficulty &&
    (quiz.format ?? defaultQuizOptions.format) === options.format && (quiz.instruction || "") === (options.instruction?.trim() || "")));
  const build = useMutation({
    mutationFn: async (input: QuizRange & QuizOptions & { replace: boolean }) => {
      const controller = new AbortController();
      request.current = controller;
      try { return await json<QuizRecord>(path, post(input, controller.signal)); }
      finally { if (request.current === controller) request.current = null; }
    },
    onSuccess: (result, input) => {
      client.setQueryData(key, result);
      client.setQueryData([...key, input.startLesson, input.endLesson], result);
      setShowResult(true);
    },
  });

  useEffect(() => () => request.current?.abort(), []);
  function dismiss() {
    request.current?.abort();
    build.reset();
    onClose();
  }

  function chooseLesson(number: number) {
    build.reset();
    if (anchor === null) {
      setAnchor(number);
      setRangeChoice({ startLesson: number, endLesson: number });
    } else {
      setRangeChoice({ startLesson: Math.min(anchor, number), endLesson: Math.max(anchor, number) });
      setAnchor(null);
    }
  }

  function generate(replace: boolean) {
    if (!validCount) return;
    setShowResult(false);
    build.mutate({ ...range, ...options, replace });
  }

  const showingQuiz = Boolean(showResult && matching && quiz && evidence);
  const actions = <div className="quiz-actions">
    {matching && <button type="button" className="secondary-button" disabled={build.isPending} onClick={() => setShowResult(true)}>{labels.resume}</button>}
    <button type="button" className="primary-button" disabled={build.isPending || !lessonCount || query.isPending || !validCount}
      onClick={() => generate(Boolean(matching))}>
      {build.isPending ? labels.busy : matching ? labels.newQuiz : labels.build}<ArrowRight size={16} aria-hidden="true" />
    </button>
  </div>;

  return <Dialog title={labels.title} lang={language} className="quiz-dialog" open={open} onClose={dismiss} footer={showingQuiz ? null : actions}>
    {open && (showingQuiz && quiz && evidence ? <div className="course-quiz quiz-session">
      <div className="quiz-session-toolbar">
        <span>{rangeLabel}</span>
        <button type="button" className="subtle-button" onClick={() => setShowResult(false)}>{labels.setup}</button>
      </div>
      <Suspense fallback={<PracticeLoading phase={labels.open} />}>
        <Sandbox key={quiz.activity.id} activity={quiz.activity} activityId={courseId + "/quiz/" + quiz.activity.id}
          onAnswer={(attempt) => void record(evidence, 0, attempt)} onCoach={(input, signal) => coach(evidence, 0, input, signal)}
          onSpeak={speak} onRepair={() => generate(true)} />
      </Suspense>
    </div> : <div className="course-quiz quiz-config">
      <fieldset className="quiz-lesson-range" disabled={build.isPending || latest.isPending}>
        <legend>{labels.scope}</legend>
        <div className="quiz-range-caption">
          <span aria-live="polite">{rangeLabel}</span>
          {lessonCount > 1 && <button type="button" className="text-button" onClick={() => {
            setAnchor(null);
            setRangeChoice({ startLesson: 1, endLesson: lessonCount });
          }}>{labels.all}</button>}
        </div>
        {lessonCount > 1 && <div className="quiz-lesson-picks">
          {Array.from({ length: lessonCount }, (_, index) => {
            const number = index + 1;
            return <button type="button" key={number} aria-label={labels.one + " " + number.toLocaleString(language)}
              aria-pressed={number >= startLesson && number <= endLesson} onClick={() => chooseLesson(number)}>
              {number.toLocaleString(language)}
            </button>;
          })}
        </div>}
        {anchor !== null && lessonCount > 1 && <small role="status">{labels.extend}</small>}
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
