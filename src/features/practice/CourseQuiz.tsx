import { DictatedField } from "../study/DictatedField";
import { lazy, Suspense, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Minus, Plus } from "lucide-react";
import { defaultQuizOptions, maxQuizQuestions, quizDifficulties, quizFormats, type QuizOptions } from "../../../shared/contracts/course";
import { englishQuizCount, englishQuizSkills, fullReadingPractice, type EnglishQuizSession, type EnglishQuizSettings } from "../../../shared/contracts/courseQuiz";
import { json, post } from "../../app/apiClient";
import { workspaceStorage } from "../../app/workspaceStorage";
import type { Activity, Attempt, CoachingRequest, CoachingResult, Lesson } from "../../types";
import { Dialog } from "../../ui/Dialog";
import { ActivityLoading } from "./ActivityLoading";
import type { EnglishStudyPurpose } from "../../../shared/subjectModules/english/study";
import { englishStudyKey, useEnglishQuizDraft } from "../english/useEnglishStudy";
import { profileStudyLanguage, studyLanguageName } from "../../../shared/subjectModules/studyLanguage";

const Sandbox = lazy(() => import("./Sandbox").then(({ Sandbox }) => ({ default: Sandbox })));
type QuizSelection = { lessonNumbers: number[] };
type QuizSettings = QuizOptions & { english?: EnglishQuizSettings };
type QuizRecord = { quiz: ({ lessonId: string; activity: Activity & { quizSession?: EnglishQuizSession; reviewLessons?:(number|null)[] } } & Partial<QuizSelection & QuizSettings>) | null };
type EnglishModule = { id: "english"; track: EnglishQuizSession["track"]; targetLanguage?: string; skills?: ("reading" | "writing" | "speaking" | "listening")[] };
type QuizScore = { correct: number; total: number };
type Baseline = QuizScore & { activityId: string };
const fullReadingCount = fullReadingPractice.questions.reduce((total, items) => total + items, 0);
const skillNames = { mixed: "Mixed skills", reading: "Reading", writing: "Writing", speaking: "Typed speaking" };
type EvidenceTarget = Pick<Lesson, "id" | "courseId" | "activities">;
const englishLabels = {
    title: "Course quiz", scope: "Lessons covered", one: "Lesson",
    count: "Questions", custom: "Exact question count", difficulty: "Difficulty", format: "Answer format", note: "Optional instructions",
    placeholder: "For example, include polite requests and common mistakes.", open: "Opening course quiz", writing: "Writing your quiz",
    setup: "Quiz setup", resume: "Resume quiz", newQuiz: "New quiz", build: "Build quiz", busy: "Building quiz…",
    levels: { review: "Review", standard: "Apply", challenge: "Challenge", progressive: "Progressive" },
    formats: { mixed: "Mixed formats", choice: "Single choice", fill: "Short answer", multiple: "Multiple answers",
      order: "Put in order", match: "Match pairs", numeric: "Numeric answer", explain: "Explain your reasoning" },
  };
const persianLabels = {
  title: "آزمون دوره", scope: "درس‌های آزمون", one: "درس",
  count: "تعداد سؤال", custom: "تعداد دقیق سؤال‌ها", difficulty: "سطح دشواری", format: "نوع پاسخ", note: "درخواست اختیاری",
  placeholder: "مثلاً روی خطاهای رایج تمرکز کن.", open: "در حال باز کردن آزمون", writing: "در حال نوشتن آزمون",
  setup: "تنظیم آزمون", resume: "ادامهٔ آزمون", newQuiz: "آزمون تازه", build: "ساخت آزمون", busy: "در حال ساخت آزمون…",
  levels: { review: "مرور", standard: "کاربردی", challenge: "چالشی", progressive: "تدریجی" },
  formats: { mixed: "ترکیبی", choice: "تک‌گزینه‌ای", fill: "پاسخ کوتاه", multiple: "چند پاسخ", order: "مرتب‌سازی",
    match: "جفت‌کردن", numeric: "پاسخ عددی", explain: "توضیح استدلال" },
};

export function CourseQuiz({ courseId, lessonCount, chapter, lessons, plannedCount, onReviewLesson, subjectModule, language, open, onClose, record, coach, speak, motion, durable = false, programming }: {
  courseId: string; lessonCount: number; language: "en" | "fa"; open: boolean; onClose: () => void; programming?: boolean;
  lessons?:Pick<Lesson,"id"|"title"|"chapter"|"objective">[]; plannedCount?:number; onReviewLesson?:(id:string)=>void;
  chapter?: { title: string; lessonNumbers: number[]; kind?: "lesson"; purpose?: EnglishStudyPurpose };
  subjectModule?: EnglishModule;
  record: (lesson: EvidenceTarget, index: number, attempt: Attempt) => Promise<void>;
  coach: (lesson: EvidenceTarget, index: number, request: CoachingRequest, signal?: AbortSignal) => Promise<CoachingResult>;
  speak: (text: string) => void;
  motion: boolean;
  durable?: boolean;
}) {
  const client = useQueryClient();
  const labels = language === "fa" ? persianLabels : englishLabels;
  const t = (en: string, fa: string) => language === "fa" ? fa : en;
  const [selection, setSelection] = useState<number[] | null>(null);
  const [optionsChoice, setOptionsChoice] = useState<QuizSettings | null>(null);
  const [score, setScore] = useState<{ activityId: string; value: QuizScore } | null>(null);
  const [missed,setMissed] = useState<{activity:string; lessons:number[]}>();
  const [showResult, setShowResult] = useState(true);
  const countHintId = useId();
  const request = useRef<AbortController>(null);
  const focusMode = useRef<"quiz" | "setup" | null>(null);
  const panelTitle = useRef<HTMLDivElement>(null);
  const reported = useRef(new Set<string>());
  const [purpose, setPurpose] = useState(chapter?.purpose);
  const key = purpose ? ["course-quiz", courseId, purpose] : ["course-quiz", courseId];
  const path = "/api/course/" + encodeURIComponent(courseId) + "/quiz";
  const latest = useQuery({
    queryKey: key, enabled: open && !chapter, staleTime: 30_000,
    queryFn: ({ signal }) => json<QuizRecord>(path, { signal }),
  });
  const allLessons = Array.from({ length: lessonCount }, (_, index) => index + 1);
  const groups = new Map<string,{title:string;numbers:number[]}>();
  lessons?.forEach((lesson,i)=>{
    if (!lesson.chapter) return;
    const group=groups.get(lesson.chapter.id) ?? {title:lesson.chapter.title,numbers:[]};
    group.numbers.push(i+1);groups.set(lesson.chapter.id,group);
  });
  const availableLessons = chapter?.lessonNumbers ?? allLessons;
  const selected = selection && new Set(selection);
  const lessonNumbers = selected ? availableLessons.filter(number => selected.has(number)) : availableLessons;
  const scoped = Boolean(chapter || selection);
  const selectionKey = lessonNumbers.join(",");
  const selectionQuery = useQuery({
    queryKey: [...key, selectionKey], enabled: open && scoped && lessonNumbers.length > 0, staleTime: 30_000,
    queryFn: ({ signal }) => json<QuizRecord>(path + "?" + new URLSearchParams({ lessonNumbers: selectionKey, ...(purpose && { studyPurpose: purpose }) }), { signal }),
  });
  const query = scoped ? selectionQuery : latest;
  const checkingSavedQuiz = lessonNumbers.length > 0 && !query.data && query.isPending;
  const failedSavedQuiz = lessonNumbers.length > 0 && !query.data && query.isError;
  const quiz = query.data?.quiz;
  const previousOptions = quiz ?? (!chapter ? latest.data?.quiz : undefined);
  const activated = subjectModule?.id === "english";
  const skills = englishQuizSkills.filter(skill => skill === "mixed" ? subjectModule?.track === "general" && !subjectModule.skills?.length :
    !subjectModule?.skills?.length || subjectModule.skills.includes(skill));
  const lessonOnlyPractice = activated && !skills.length;
  const from = activated ? englishQuizCount.min : 1;
  const through = activated ? englishQuizCount.max : maxQuizQuestions;
  const priorSession = previousOptions?.activity.quizSession;
  const allowFullReading = activated && subjectModule.track === "ielts-academic" && !chapter && skills.includes("reading");
  const allowFullWriting = durable && activated && subjectModule.track === "ielts-academic" && skills.includes("writing");
  const initialEnglish = activated ? {
    skill: priorSession && skills.includes(priorSession.skill) ? priorSession.skill : skills[0] ?? "reading", mode: priorSession?.mode ?? "guided",
    ...(allowFullReading && priorSession?.fullReading && { fullReading: true as const }),
    ...(allowFullWriting && priorSession?.fullWriting && { fullWriting: true as const }),
  } satisfies EnglishQuizSettings : undefined;
  const options = optionsChoice ?? {
    questionCount: initialEnglish?.fullReading ? fullReadingCount : initialEnglish?.fullWriting ? 2 :
      Math.max(from, Math.min(through, previousOptions?.questionCount ?? (purpose === "practice" ? 10 : defaultQuizOptions.questionCount))),
    difficulty: previousOptions?.difficulty ?? defaultQuizOptions.difficulty,
    format: activated && previousOptions?.format === "numeric" ? "mixed" : previousOptions?.format ?? defaultQuizOptions.format,
    instruction: previousOptions?.instruction ?? "",
    english: initialEnglish,
  } satisfies QuizSettings;
  const validCount = options.english?.fullReading ? options.questionCount === fullReadingCount : options.english?.fullWriting ? options.questionCount === 2 :
    Number.isInteger(options.questionCount) && options.questionCount >= from && options.questionCount <= through;
  const quizLessons = quiz?.lessonNumbers ?? availableLessons;
  const scopeLabel = quizLessons.length === 1 ? labels.one + " " + quizLessons[0].toLocaleString(language) :
    quizLessons.length === lessonCount ? t("All lessons", "همهٔ درس‌ها") : t(quizLessons.length + " selected lessons", quizLessons.length + " درس انتخاب شده");
  const evidence = quiz && { id: quiz.lessonId, courseId, activities: [quiz.activity] };
  const session = quiz?.activity.quizSession;
  const sameSession = options.english ? session?.track === subjectModule?.track && session?.skill === options.english.skill &&
    session?.mode === options.english.mode && session.fullReading === options.english.fullReading && session.fullWriting === options.english.fullWriting : !session;
  const matching = quiz && sameSession && (!optionsChoice || (quiz.questionCount === options.questionCount && quiz.difficulty === options.difficulty &&
    (quiz.format ?? defaultQuizOptions.format) === options.format && (quiz.instruction || "") === (options.instruction?.trim() || "")));
  const baselineKey = quiz && session && "any-quiz-baseline/" + JSON.stringify([
    courseId, quizLessons, session.track, session.skill, session.mode, session.fullReading, options.questionCount, options.format, options.difficulty, options.instruction?.trim() || "",
    ...(purpose ? [purpose] : []), ...(session.fullWriting ? ["full-writing"] : []),
  ]);
  const baseline = baselineKey ? readBaseline(baselineKey) : undefined;
  const previousScore = baseline && quiz?.activity.id !== baseline.activityId ? baseline : undefined;
  const currentScore = score && score.activityId === quiz?.activity.id ? score.value : undefined;
  const build = useMutation({
    mutationFn: async (input: QuizSelection & QuizSettings & { replace: boolean }) => {
      const controller = new AbortController();
      request.current = controller;
      try { return await json<QuizRecord>(path, post({ ...input, ...(purpose && { studyPurpose: purpose }) }, controller.signal)); }
      finally { if (request.current === controller) request.current = null; }
    },
    onSuccess: (result, input) => {
      client.setQueryData(key, result);
      const committedSelection = result.quiz?.lessonNumbers ?? input.lessonNumbers;
      client.setQueryData([...key, committedSelection.join(",")], result);
      setScore(null);
      focusMode.current = "quiz";
      setShowResult(true);
    },
  });

  useEffect(() => () => request.current?.abort(), []);
  function dismiss() {
    request.current?.abort();
    focusMode.current = null;
    build.reset();
    setSelection(null);
    setOptionsChoice(null);
    setScore(null);
    setPurpose(chapter?.purpose);
    setShowResult(true);
    onClose();
  }

  function chooseLessons(numbers: number[]) {
    build.reset();
    setSelection(numbers);
  }

  function generate(replace: boolean) {
    if (request.current || !query.data || !validCount || !lessonNumbers.length) return;
    setShowResult(false);
    build.mutate({ lessonNumbers, ...options, format: options.english && options.english.skill !== "mixed" ? "mixed" : options.format, replace });
  }

  function saveScore(state: unknown) {
    if (quiz?.activity.id && state && typeof state==="object" && "entries" in state && Array.isArray(state.entries)) {
      const review = quiz.activity.reviewLessons;
      const lessons = [...new Set<number>(state.entries.flatMap((entry,index)=>entry?.correct===false && review?.[index] ? [review[index]!] : []))];
      setMissed({activity:quiz.activity.id,lessons});
    }
    if (!quiz?.activity.id || !baselineKey) return;
    const summary = state && typeof state === "object" && "summary" in state ? state.summary : undefined;
    const result = quizScore(summary);
    const attempted = summary && typeof summary === "object" && "attempted" in summary && typeof summary.attempted === "number" &&
      Number.isInteger(summary.attempted) ? summary.attempted : undefined;
    if (purpose && attempted && !reported.current.has(quiz.activity.id)) {
      const { id } = quiz.activity;
      const entries = state && typeof state === "object" && "entries" in state && Array.isArray(state.entries) ? state.entries : [];
      const answers = session?.mode === "timed" && session.skill === "reading" ? entries.slice(0, 40).flatMap((entry, question) =>
        typeof entry?.answer === "string" && entry.answer.trim() ? [{ question, answer: entry.answer.trim().slice(0, 500) }] : []) : undefined;
      reported.current.add(id);
      void json(`/api/course/${encodeURIComponent(courseId)}/english-study`, post({ kind: "quiz", lessonId: quiz.lessonId,
        sessionId: id, questions: attempted, purpose, answers })).then(() => {
        void client.invalidateQueries({ queryKey: englishStudyKey(courseId).slice(0, 2) });
      }, () => reported.current.delete(id));
    }
    if (!result) { setScore(null); return; }
    setScore({ activityId: quiz.activity.id, value: result });
    try {
      if (!readBaseline(baselineKey)) workspaceStorage.setItem(baselineKey, JSON.stringify({ ...result, activityId: quiz.activity.id }));
    } catch { /* The session remains available without local comparison storage. */ }
  }

  const showingQuiz = Boolean(showResult && matching && quiz && evidence);
  const draft = useEnglishQuizDraft(durable && open && showingQuiz ? courseId : undefined, quiz?.lessonId, quiz?.activity.id);
  useLayoutEffect(() => {
    if (!open || focusMode.current !== (showingQuiz ? "quiz" : "setup")) return;
    focusMode.current = null;
    const body = panelTitle.current?.closest(".dialog-body");
    if (body) body.scrollTop = 0;
    panelTitle.current?.focus({ preventScroll: true });
  }, [open, showingQuiz]);
  const activeDialog = showingQuiz ? " quiz-dialog--active" : "";
  const actions = <div className="quiz-actions">
    {matching && <button type="button" className="secondary-button" disabled={build.isPending} onClick={() => { focusMode.current = "quiz"; setShowResult(true); }}>{labels.resume}</button>}
    <button type="button" className="primary-button" disabled={build.isPending || !lessonNumbers.length || !query.data || !validCount}
      onClick={() => generate(Boolean(quiz))}>
      {build.isPending ? labels.busy : matching ? activated && baseline ? "Build a fresh retest" : labels.newQuiz :
        activated && quiz ? "Replace saved quiz" : labels.build}<ArrowRight size={16} aria-hidden="true" />
    </button>
  </div>;

  const title = chapter?.kind === "lesson" ? (purpose === "quiz" ? "Lesson quiz" : "Lesson practice") :
    chapter ? (programming ? t("Chapter assessment", "ارزیابی فصل") : purpose === "quiz" ? "Chapter quiz" : "Chapter practice") :
    activated ? subjectModule?.track === "ielts-academic" ? "IELTS practice" :
      studyLanguageName(profileStudyLanguage(subjectModule)) + " practice" : labels.title;

  return <Dialog title={title} lang={language} className={"quiz-dialog" + activeDialog + (activated ? " quiz-dialog--english" : "")}
    open={open} onClose={dismiss} footer={showingQuiz || lessonOnlyPractice ? null : actions}>
    {open && (lessonOnlyPractice ? <p className="dialog-empty">Use the audio exercises inside this course to practise Listening.</p> :
      showingQuiz && quiz && evidence ? <div className="course-quiz quiz-session ui-panel-arrive" key="quiz">
    <div className="quiz-session-toolbar" ref={panelTitle} tabIndex={-1}>
        <span>{chapter?.title ?? scopeLabel}</span>
        <button type="button" className="subtle-button" onClick={() => { focusMode.current = "setup"; setSelection(quizLessons); setShowResult(false); }}>{labels.setup}</button>
      </div>
      {session && <p className="quiz-assessment-note">{session.fullReading ? "Full Academic Reading · 40 questions · 60 minutes" :
        session.fullWriting ? "Full Academic Writing · 2 tasks · 60 minutes" :
        `${skillNames[session.skill]} · ${session.mode === "timed" ? "Timed section practice" : "Guided practice"}`}
        {session.skill === "speaking" && " · Feedback on your written rehearsal"}</p>}
      {onReviewLesson && lessons && missed?.activity===quiz.activity.id && missed?.lessons.map(n=>quizLessons.includes(n) && lessons[n-1] && <button key={n} type="button" className="subtle-button" onClick={()=>{dismiss();onReviewLesson(lessons[n-1].id);}}>{t("Review a missed skill","مرور مهارت نیازمند تمرین")} · {lessons[n-1].objective || lessons[n-1].title}</button>)}
      {onReviewLesson && lessons && <details className="quiz-scope"><summary>{t("Review covered skills","مرور مهارت‌های آزمون")}</summary>
        {quizLessons.map(n=>lessons[n-1] && <button type="button" className="subtle-button" key={n} onClick={()=>{dismiss();onReviewLesson(lessons[n-1].id);}}>
          {lessons[n-1].title} · {lessons[n-1].objective}</button>)}</details>}
      {previousScore && currentScore && previousScore.total === currentScore.total && <dl className="quiz-comparison">
        <div><dt>First set</dt><dd>{previousScore.correct} / {previousScore.total}</dd></div>
        <div><dt>Fresh set</dt><dd>{currentScore.correct} / {currentScore.total}</dd></div>
      </dl>}
      {draft.restoring ? <ActivityLoading label="Restoring this practice…" /> : <Suspense fallback={<ActivityLoading label={labels.open + "…"} />}>
        <Sandbox key={quiz.activity.id} activity={quiz.activity} activityId={courseId + "/quiz/" + quiz.activity.id} motion={motion} fillViewport
          languageTheme={activated}
          initialState={draft.saved?.draft} initialStateUpdatedAt={draft.saved?.updatedAt} onStateChange={draft.save}
          onAnswer={(attempt) => void record(evidence, 0, attempt)} onCoach={(input, signal) => coach(evidence, 0, input, signal)}
          onSpeak={speak} teachingLanguage={language} onState={saveScore} onRepair={() => generate(true)} />
      </Suspense>}
    </div> : <div className="course-quiz quiz-config ui-panel-arrive" key="setup" ref={panelTitle} tabIndex={-1}>
      {chapter?.purpose && chapter.kind !== "lesson" && <fieldset className="quiz-option" disabled={build.isPending}>
        <legend>{t("Chapter assignment", "تمرین فصل")}</legend>
        <div className="quiz-segments">
          {(["practice", "quiz"] as const).map(value => <label key={value}>
            <input className="screen-reader-only" type="radio" name="chapter-purpose" checked={purpose === value}
              onChange={() => {
                build.reset();
                setScore(null);
                setShowResult(false);
                setPurpose(value);
              }} />
            <span>{value === "practice" ? t("Practice", "تمرین") : t("Quiz", "آزمون")}</span>
          </label>)}
        </div>
      </fieldset>}
      <fieldset className="quiz-lesson-range" disabled={build.isPending}>
        <legend>{chapter?.title ?? labels.scope}</legend>
        {(plannedCount ?? 0)>lessonCount && <p>{t("This quiz covers ready lessons only. Planned lessons become available after publication.","این آزمون فقط درس‌های آماده را پوشش می‌دهد.")}</p>}
        {!chapter && groups.size>0 && <div className="quiz-scope-actions">
          <button type="button" className="subtle-button" onClick={()=>chooseLessons(allLessons)}>{t("All ready lessons","همهٔ درس‌های آماده")}</button>
          {[...groups].map(([id,{title,numbers}])=>{
            const pressed=numbers.every(n=>lessonNumbers.includes(n));
            return <button type="button" className="subtle-button" key={id} aria-pressed={pressed}
              onClick={()=>chooseLessons(pressed ? lessonNumbers.filter(n=>!numbers.includes(n)) : [...new Set([...lessonNumbers,...numbers])])}>{title}</button>;
          })}</div>}
        <LessonPicker titles={lessons?.map(l=>l.title)} available={availableLessons} chosen={lessonNumbers} onChange={chooseLessons} language={language} />
      {!lessonNumbers.length && <small role="status">{t("Select at least one lesson.", "دست‌کم یک درس را انتخاب کن.")}</small>}
      </fieldset>
      {options.english && <EnglishQuizSetup settings={options.english} skills={skills} disabled={build.isPending} allowFullReading={allowFullReading} allowFullWriting={allowFullWriting}
        onChange={english => {
          const count = english.fullReading ? fullReadingCount : english.fullWriting ? 2 :
            options.english?.fullReading || options.english?.fullWriting ? defaultQuizOptions.questionCount : options.questionCount;
          setOptionsChoice({ ...options, english, format: "mixed", questionCount: count });
          setShowResult(false);
        }} />}
      <div className="quiz-fields">
        {!options.english?.fullReading && !options.english?.fullWriting && <div className="quiz-question-field">
          <div className="quiz-question-count"><strong>{labels.count}</strong><div className="quiz-stepper">
          <button type="button" aria-label={t("One fewer question", "یک سؤال کمتر")} disabled={build.isPending || !validCount || options.questionCount <= from}
            onClick={() => setOptionsChoice({ ...options, questionCount: options.questionCount - 1 })}><Minus size={15} /></button>
          <input type="number" aria-label={labels.custom} min={from} max={through} step={1} disabled={build.isPending}
            value={Number.isFinite(options.questionCount) ? options.questionCount : ""} aria-invalid={!validCount}
            aria-describedby={validCount ? undefined : countHintId}
            onChange={(event) => setOptionsChoice({ ...options, questionCount: event.currentTarget.valueAsNumber })} />
          <button type="button" aria-label={t("One more question", "یک سؤال بیشتر")} disabled={build.isPending || !validCount || options.questionCount >= through}
            onClick={() => setOptionsChoice({ ...options, questionCount: options.questionCount + 1 })}><Plus size={15} /></button>
          </div></div>
          {!validCount && <small id={countHintId} className="quiz-validation">
            {t(`Enter a whole number from ${from} to ${through}.`, `یک عدد صحیح بین ${from} و ${through} وارد کن.`)}
          </small>}
        </div>}
        <fieldset className="quiz-option" disabled={build.isPending}>
          <legend>{labels.difficulty}</legend><div className="quiz-segments">
          {quizDifficulties.map((difficulty) => <label key={difficulty}>
            <input className="screen-reader-only" type="radio" name="quiz-difficulty" checked={options.difficulty === difficulty}
              onChange={() => setOptionsChoice({ ...options, difficulty })} /><span>{labels.levels[difficulty]}</span>
          </label>)}
          </div>
        </fieldset>
        {(!options.english || options.english.skill === "mixed") && <label className="quiz-format-field">
          <span>{labels.format}</span>
          <select value={options.format} disabled={build.isPending} onChange={(event) =>
            setOptionsChoice({ ...options, format: event.currentTarget.value as QuizOptions["format"] })}>
            {quizFormats.filter(format => !activated || format !== "numeric").map(format => <option key={format} value={format}>{labels.formats[format]}</option>)}
          </select>
        </label>}
      </div>
      <DictatedField label="Dictate quiz instructions" disabled={build.isPending}>
        <label className="prompt-field"><span>{labels.note}</span><textarea rows={2} dir="auto" maxLength={600} value={options.instruction ?? ""}
          disabled={build.isPending} placeholder={programming ? t("For example, focus on edge cases and debugging.", "مثلاً روی حالت‌های مرزی و خطایابی تمرکز کن.") : activated ? labels.placeholder :
            t("For example, ask me to apply the main ideas to a new situation.", "مثلاً ایده‌های اصلی را در موقعیتی تازه از من بپرس.")} onChange={(event) => setOptionsChoice({ ...options, instruction: event.currentTarget.value })} /></label>
      </DictatedField>
      {activated && quiz && !build.isPending && <p className="quiz-assessment-note">A new set replaces the saved quiz for these lessons.</p>}
      {checkingSavedQuiz && <ActivityLoading label={labels.open + "…"} compact />}
      {failedSavedQuiz && <div className="dialog-recovery">
        <p className="error-text" role="alert">{query.error.message}</p>
        <button type="button" className="secondary-button" aria-disabled={query.isFetching || undefined}
          onClick={() => { if (!query.isFetching) void query.refetch(); }}>
          {query.isFetching ? t("Retrying…", "در حال تلاش دوباره…") : t("Try again", "تلاش دوباره")}
        </button>
      </div>}
      {build.isError && <p className="error-text" role="alert">{build.error.message}</p>}
      {build.isPending && <ActivityLoading label={labels.writing + "…"} compact />}
    </div>)}
  </Dialog>;
}

function LessonPicker({ available, titles, chosen, onChange, language }: {
  available: number[]; titles?:string[]; chosen: number[]; onChange: (lessons: number[]) => void; language: "en" | "fa";
}) {
  const [expandedOnce, setExpandedOnce] = useState(false);
  const compact = available.length > 16;
  const selected = new Set(chosen);
  const number = new Intl.NumberFormat(language);
  const fa = language === "fa";
  const lessons = (!compact || expandedOnce) && <div className="quiz-lesson-picks">
    {available.map(value => {
      const pressed = selected.has(value);
      const label = number.format(value);
      return <button type="button" key={value} title={titles?.[value-1]} aria-label={(fa ? "درس " : "Lesson ") + label}
        aria-pressed={pressed} onClick={() => onChange(pressed ? chosen.filter(n => n !== value) : [...chosen, value])}>
        {label}
      </button>;
    })}
  </div>;
  if (!compact) return lessons;
  return <details className="quiz-scope" onToggle={event => { if (event.currentTarget.open) setExpandedOnce(true); }}>
    <summary>{fa ? "انتخاب درس‌ها" : "Select lessons"}
      <span>{number.format(chosen.length)} / {number.format(available.length)}</span>
    </summary>
    <div className="quiz-scope-actions">
      <button className="subtle-button" type="button" disabled={chosen.length === available.length}
        onClick={() => onChange(available)}>{fa ? "انتخاب همه" : "Select all"}</button>
      <button className="subtle-button" type="button" disabled={!chosen.length}
        onClick={() => onChange([])}>{fa ? "پاک کردن انتخاب" : "Clear selection"}</button>
    </div>
    {lessons}
  </details>;
}

function EnglishQuizSetup({ settings, skills, disabled, allowFullReading, allowFullWriting, onChange }: { settings: EnglishQuizSettings;
  skills: readonly EnglishQuizSettings["skill"][]; disabled: boolean; allowFullReading: boolean; allowFullWriting: boolean;
  onChange: (settings: EnglishQuizSettings) => void }) {
  return <div className="quiz-fields quiz-assessment-setup">
    <fieldset className="quiz-option" disabled={disabled}><legend>Skill</legend><div className="quiz-segments">
      {skills.map(skill => <label key={skill}>
        <input type="radio" name="quiz-skill" className="screen-reader-only" checked={settings.skill === skill}
          onChange={() => onChange({ skill, mode: settings.mode })} /><span>{skillNames[skill]}</span>
      </label>)}
    </div></fieldset>
    <fieldset className="quiz-option" disabled={disabled}><legend>Practice mode</legend><div className="quiz-segments">
      {(["guided", "timed"] as const).map(mode => <label key={mode}>
        <input type="radio" name="quiz-mode" className="screen-reader-only" checked={settings.mode === mode && !settings.fullReading && !settings.fullWriting}
          onChange={() => onChange({ skill: settings.skill, mode })} /><span>{mode === "guided" ? "Guided" : "Timed section"}</span>
      </label>)}
      {allowFullReading && settings.skill === "reading" && <label>
        <input type="radio" name="quiz-mode" className="screen-reader-only" checked={Boolean(settings.fullReading)}
          onChange={() => onChange({ skill: "reading", mode: "timed", fullReading: true })} /><span>Full Reading</span>
      </label>}
      {allowFullWriting && settings.skill === "writing" && <label>
        <input type="radio" name="quiz-mode" className="screen-reader-only" checked={Boolean(settings.fullWriting)}
          onChange={() => onChange({ skill: "writing", mode: "timed", fullWriting: true })} /><span>Full Writing</span>
      </label>}
    </div></fieldset>
    {settings.fullReading && <p className="quiz-assessment-note">Three passages · 40 questions · 60 minutes. Answers appear at the end.</p>}
    {settings.fullWriting && <p className="quiz-assessment-note">Task 1 and Task 2 share 60 minutes. Review begins after submission.</p>}
    {settings.skill === "speaking" && <p className="quiz-assessment-note">Type your rehearsal to get feedback on its content and language.</p>}
  </div>;
}

function quizScore(value: unknown): QuizScore | undefined {
  if (!value || typeof value !== "object" || !("correct" in value) || !("total" in value) ||
      typeof value.correct !== "number" || typeof value.total !== "number" || !Number.isInteger(value.correct) ||
      !Number.isInteger(value.total) || value.total <= 0 || value.correct < 0 || value.correct > value.total) return;
  return { correct: value.correct, total: value.total };
}

function readBaseline(key: string): Baseline | undefined {
  try {
    const raw = workspaceStorage.getItem(key);
    if (!raw) return;
    const value = JSON.parse(raw);
    const score = quizScore(value);
    if (score && typeof value.activityId === "string") return { ...score, activityId: value.activityId };
  } catch { /* A missing baseline does not affect quiz setup or results. */ }
}
