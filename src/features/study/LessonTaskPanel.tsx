import { useLessonActivity } from "../live/lessonActivity";
import { DictatedField } from "./DictatedField";
import { animatePanelHeight } from "../practice/panelMotion";
import { taskIdFor, type RecordTask, type TaskResult } from "../../../shared/practice/taskEvidence";
import { useTaskCheck } from "./LessonChecks";
import { workspaceStorage } from "../../app/workspaceStorage";
import { lazy, Suspense, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, CircleAlert, FlaskConical, Play, Square } from "lucide-react";
import { focusedReviewLabel, reviewLabel } from "../../../shared/practice/reviewControl";
import { lessonAnswerNumber, runnableLessonLanguage, type LessonChoice, type LessonCodeCase, type LessonTask } from "../../../shared/practice/lessonTasks";
import { containerCodeLanguage, type CodeRunResult, type CodeRuntimeAvailability } from "../../../shared/contracts/codeRuntime";
import { json } from "../../app/apiClient";
import { useVoiceSettings } from "./voiceSettings";
import { transcribeRecording, useVoiceCapture } from "./useVoiceCapture";
import { offlinePreview } from "../../app/offlinePreview";
import { LessonMarkdown } from "./Markdown";
import { runLessonCode } from "./runLessonCode";
import { AnswerFeedback, OutputMuted } from "../../ui/WorkspaceSound";
import { ActivityReset, InteractionActions, InteractionCard, InteractionHeader } from "../practice/InteractionCard";

const CodeEditor = lazy(() => import("./CodeEditor"));

type Work = { trial?: string; expected?: string; passedCases?: string; draft: string; turns?: unknown[]; checked?: boolean; firstReviewedDraft?: string;
  review?: { draft: string; answer: string } };
type CaseResult = Pick<LessonCodeCase, "name" | "expected"> & { actual: string; passed: boolean };
function readWork(key: string, starter: string, previousKey?: string): Work {
  try {
    const saved = JSON.parse(workspaceStorage.getItem(key) ?? (previousKey && workspaceStorage.getItem(previousKey)) ?? "null");
    if (typeof saved?.draft === "string") return saved;
  } catch { /* A new attempt also works when storage is unavailable. */ }
  return { draft: starter };
}

function VoiceAttempt({ language, onTranscript }: { language: string; onTranscript: (text: string) => void }) {
  const muted = useContext(OutputMuted);
  const provider = useVoiceSettings().data?.transcription;
  const capture = useVoiceCapture();
  const request = useRef<AbortController | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [clip, setClip] = useState<{ audio: Blob; url: string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);

  function toggle() {
    if (capture.status === "recording") return capture.stop();
    setError("");
    void capture.record(audio => {
      setClip({ audio, url: URL.createObjectURL(audio) });
      setTranscript("");
    });
  }
  async function transcribe() {
    if (!clip?.audio.size || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setTranscribing(true);
    try {
      const result = await transcribeRecording(clip.audio, language, controller.signal);
      if (controller.signal.aborted) return;
      setTranscript(result.text);
      if (!result.text) setError("No speech was detected. Record again or type your answer.");
    } catch (reason) {
      if (!controller.signal.aborted) setError((reason as Error).message);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setTranscribing(false);
    }
  }
  return <div className="task-record"><button type="button" disabled={capture.status === "requesting" || transcribing} onClick={toggle}>
    {capture.status === "recording" ? "Stop recording" : "Record my answer"}</button>
    {clip && capture.status === "idle" && <audio controls muted={muted} src={clip.url} aria-label="Your recording"
      onVolumeChange={(event) => { if (muted && !event.currentTarget.muted) event.currentTarget.muted = true; }} />}
    {provider?.provider === "http" && clip && capture.status === "idle" && <button type="button" disabled={transcribing} onClick={() => void transcribe()}>
      {transcribing ? "Transcribing…" : "Transcribe recording"}</button>}
    {transcript && <div className="task-transcript"><p dir="auto">{transcript}</p>
      <button type="button" onClick={() => { onTranscript(transcript); setTranscript(""); }}>Use transcript</button></div>}
    {(error || capture.error) && <span role="alert">{error || capture.error}</span>}</div>;
}

function LessonChoiceForm({ choice, promptId, feedbackId, work, onSelect, onCheck }: {
  choice: LessonChoice; promptId: string; feedbackId: string; work: Work;
  onSelect: (option: string) => void; onCheck: (index: number) => void;
}) {
  const verdict = useRef<HTMLDivElement>(null);
  const answerFeedback = useContext(AnswerFeedback);
  const focusVerdict = useRef(false);
  const compact = choice.options.every(option => option.length <= 8 && !/\s/u.test(option));
  const selected = choice.options.includes(work.draft) ? work.draft : "";
  const checked = Boolean(selected && work.checked);
  const isAnswer = selected === choice.options[choice.answer];
  const correct = checked && isAnswer;
  useLayoutEffect(() => {
    if (correct && focusVerdict.current) {
      focusVerdict.current = false;
      verdict.current?.focus({ preventScroll: true });
    }
  }, [correct]);
  return <form className="lesson-choice-task" onSubmit={event => {
    event.preventDefault();
    if (!selected || correct) return;
    answerFeedback(isAnswer, (event.nativeEvent as SubmitEvent).submitter as HTMLElement | undefined);
    focusVerdict.current = isAnswer && event.currentTarget.contains(event.currentTarget.ownerDocument.activeElement);
    onCheck(choice.options.indexOf(selected));
  }}>
    <fieldset className="lesson-choice-options" data-compact={compact || undefined} aria-labelledby={promptId} aria-describedby={feedbackId} disabled={correct}>
      {choice.options.map(option => <label key={option} data-selected={option === selected || undefined}>
        <input type="radio" name={promptId} checked={option === selected} onChange={() => onSelect(option)} />
        <span dir="auto">{option}</span>
      </label>)}
    </fieldset>
    {!correct && <InteractionActions><button type="submit" className="task-primary" disabled={!selected}>Check answer</button></InteractionActions>}
    <div ref={verdict} id={feedbackId} className="task-verdict" data-correct={correct} role="status" tabIndex={-1}>
      {checked && (correct ? <><Check size={17} aria-hidden="true" /><div>
        <strong>Correct</strong><span className="lesson-choice-reason" dir="auto">{choice.reason}</span>
      </div></> : <><CircleAlert size={16} aria-hidden="true" /> Try another answer.</>)}
    </div>
  </form>;
}

export function LessonTaskPanel({ task, compactReading = false, lessonId, slot, previousSlot, onTaskResult, onReview, inlineFeedback = false, teachingLanguage = "en", studyLanguage }: {
  onTaskResult?: RecordTask;
  onReview?: (prompt: string, draft: string, output: string) => Promise<string | void>;
  task: LessonTask; compactReading?: boolean; lessonId: string; slot: string; previousSlot?: string; inlineFeedback?: boolean; teachingLanguage?: "en" | "fa"; studyLanguage?: string;
}) {
  const key = "lesson-work/" + lessonId + "/" + slot;
  const answerFeedback = useContext(AnswerFeedback);
  const promptId = useId();
  const feedbackId = useId();
  const sourceId = useId();
  const patternId = useId();
  const panel = useRef<HTMLElement>(null);
  const lastResult = useRef<string | undefined>(undefined);
  const trial = useRef<HTMLDetailsElement>(null);
  const numberInput = useRef<HTMLInputElement>(null);
  const [work, setWork] = useState(() => readWork(key, task.starter, previousSlot && "lesson-work/" + lessonId + "/" + previousSlot));
  const [recordingRun, setRecordingRun] = useState(0);
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [trialResult, setTrialResult] = useState<CaseResult>();
  const [running, setRunning] = useState<"code" | "cases" | "trial" | null>(null);
  const [output, setOutput] = useState("");
  const [table, setTable] = useState<CodeRunResult["table"]>();
  const [resultView, setResultView] = useState<"output" | "cases">("output");
  const [caseResults, setCaseResults] = useState<CaseResult[]>([]);
  const [inspectPassing, setInspectPassing] = useState(false);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState(false);
  // Measure only React result changes, leaving typing and native details alone.
  const height = useRef<number>(0);
  const animation = useRef<Animation | undefined>(undefined);
  useLayoutEffect(() => {
    const card = panel.current;
    if (!card) return;
    const previous = height.current;
    const start = animation.current?.playState === "running" ? card.getBoundingClientRect().height : previous;
    animation.current?.cancel();
    height.current = card.getBoundingClientRect().height;
    if (start) animation.current = animatePanelHeight(card, start, height.current);
    const observer = new ResizeObserver(() => {
      if (animation.current?.playState !== "running") height.current = card.getBoundingClientRect().height;
    });
    observer.observe(card);
    return () => observer.disconnect();
  }, [work.checked, output, caseResults, inspectPassing, resultView, error, trialResult, work.review]);
  const execution = useRef<AbortController | null>(null);
  useEffect(() => () => { execution.current?.abort(); }, []);
  useEffect(() => {
    try { workspaceStorage.setItem(key, JSON.stringify(work)); setStorageError(false); } catch { setStorageError(true); }
  }, [key, work]);
  const runtime = runnableLessonLanguage(task);
  const compiler = containerCodeLanguage(runtime);
  const code = Boolean(runtime) || task.kind === "code";
  const persianCode = teachingLanguage === "fa" && code;
  const t = (en: string, fa: string) => persianCode ? fa : en;
  const capabilities = useQuery({ queryKey: ["code-runtimes"],
    queryFn: ({ signal }) => json<CodeRuntimeAvailability>("/api/code-runtimes", { signal }),
    enabled: Boolean(compiler) && !offlinePreview, staleTime: 10_000, retry: false });
  const capability = compiler && capabilities.data?.runtimes[compiler];
  const canRun = Boolean(runtime && (!compiler || capability?.available));
  const unavailable = compiler && !canRun ? offlinePreview ? t("Compiled code is available in the connected app.", "اجرای کامپایلر در برنامهٔ متصل در دسترس است.") :
    (!persianCode && capability?.reason) || (capabilities.isFetching ? t("Checking the local compiler…", "در حال بررسی کامپایلر محلی…") :
      t("The local compiler is unavailable.", "کامپایلر محلی در دسترس نیست.")) : undefined;
  const codeLanguage = task.kind === "code" ? task.language ?? "" : task.kind;
  const speaking = task.kind === "speak";
  const rewrite = task.rewrite;
  const firstVersion = typeof work.firstReviewedDraft === "string" && work.firstReviewedDraft !== work.draft && work.firstReviewedDraft;
  const numeric = task.answer !== undefined;
  const enteredNumber = lessonAnswerNumber(work.draft);
  const correct = numeric && work.checked === true && enteredNumber === task.answer;
  const taskId = "task-" + promptId;
  const updateTeacher = useLessonActivity(taskId,task.prompt);
  const casesKey = task.cases && JSON.stringify(task.cases);
  useTaskCheck(taskId, Boolean(task.choice || numeric || canRun && task.cases), Boolean(correct ||
    (task.choice && work.checked && work.draft === task.choice.options[task.choice.answer]) ||
    (casesKey && work.passedCases === casesKey)));
  const showReview = Boolean(onReview && !numeric && !task.choice && (!task.cases || compiler && !canRun));
  const reviewed = work.review?.draft === work.draft && work.review.answer;
  function report(result: TaskResult) {
    updateTeacher?.(result.kind === "tests" ? "Passed " + result.passed.filter(Boolean).length + " of " + result.passed.length + " checks"
      : result.kind === "choice" ? "Chose option " + (result.index + 1) : "Entered " + result.value);
    if (!onTaskResult) return;
    const id = taskIdFor(task);
    const key = id + JSON.stringify(result);
    if (lastResult.current === key) return;
    lastResult.current = key;
    onTaskResult(id, result);
  }

  function adaptCase(index: number) {
    const check = task.cases?.[index];
    if (!check || !trial.current) return;
    setTrialResult(undefined);
    setWork(previous => ({ ...previous, trial: check.check, expected: check.expected }));
    trial.current.open = true;
    const input = trial.current.querySelector("input");
    input?.focus();
    input?.select();
  }

  function executionMessage(result: CodeRunResult) {
    const titles = {
      "compile-error": t("The compiler found an error.", "کامپایلر خطا پیدا کرد."),
      "runtime-error": t("The program exited with an error.", "برنامه با خطا متوقف شد."),
      timeout: t("Time limit reached. Try a smaller input.", "مهلت اجرا تمام شد. ورودی کوچک‌تری امتحان کن."),
      "output-limit": t("Output limit reached. Print fewer values.", "خروجی بیش از حد طولانی است. مقدارهای کمتری چاپ کن."),
    };
    if (result.status === "ok") return "";
    return [titles[result.status], result.stderr.trim() || result.stdout.trim()].filter(Boolean).join("\n");
  }
  async function review() {
    if (!onReview || busy) return;
    setBusy(true);
    setError("");
    try {
      const results = output || caseResults.map(({ name, expected, actual }) =>
        name + " · expected " + expected + " · got " + actual).join("\n");
      const answer = await onReview(task.prompt, work.draft, results);
      if (rewrite || answer) setWork(previous => ({ ...previous,
        ...(rewrite && { firstReviewedDraft: previous.firstReviewedDraft ?? work.draft }),
        ...(answer && { review: { draft: work.draft, answer } }),
      }));
    } catch (reason) { setError((reason as Error).message); }
    finally { setBusy(false); }
  }
  async function run(mode: "code" | "cases" | "trial", trigger?: HTMLElement) {
    if (!runtime || !canRun || execution.current) return;
    const controller = new AbortController();
    execution.current = controller;
    setRunning(mode);
    if (mode !== "trial") setResultView(mode === "cases" ? "cases" : "output");
    if (mode === "cases") {
      setCaseResults([]);
      setInspectPassing(false);
      setWork(previous => ({ ...previous, passedCases: undefined }));
    }
    else if (mode === "trial") setTrialResult(undefined);
    else setOutput("");
    setError("");
    try {
      if (mode === "trial") {
        const result = await runLessonCode(runtime, work.draft, controller.signal, work.trial);
        if (controller.signal.aborted) return;
        const expected = work.expected?.trim() ?? "";
        const actual = runtime === "sql" ? result.stdout.trim() : result.stdout.trim().split(/\r?\n/).at(-1)?.trim() ?? "";
        const passed = result.status === "ok" && actual === expected;
        updateTeacher?.(passed ? "Custom check passed" : "Custom check failed");
        setTrialResult({ name: "trial", expected, actual: executionMessage(result) || actual, passed });
        answerFeedback(passed, trigger);
      } else if (mode === "cases" && task.cases) {
        const results: CaseResult[] = [];
        for (const { name, check, expected } of task.cases) {
          const result = await runLessonCode(runtime, work.draft, controller.signal, check);
          if (controller.signal.aborted) return;
          const actual = runtime === "sql" ? result.stdout.trim().slice(0, 220) : result.stdout.trim().split(/\r?\n/).at(-1)?.trim().slice(0, 220) || "";
          const passed = result.status === "ok" && actual === expected;
          results.push({ name, expected, actual: executionMessage(result).slice(0, 220) || actual, passed });
          setCaseResults([...results]);
        }
        if (!controller.signal.aborted) {
          report({ kind: "tests", passed: results.map(item => item.passed) });
          setWork(current => ({ ...current, passedCases: results.every(item => item.passed) ? casesKey : undefined }));
          if (results.length) answerFeedback(results.every(({ passed }) => passed), trigger);
        }
      } else {
        const result = await runLessonCode(runtime, work.draft, controller.signal);
        if (!controller.signal.aborted) {
          updateTeacher?.("Ran " + runtime + " code · " + result.status);
          setTable(result.table);
          if (result.status === "ok") setOutput([result.stdout.trimEnd(), result.stderr.trimEnd()].filter(Boolean).join("\n") ||
            t("Finished without printed output.", "برنامه بدون چاپ خروجی تمام شد."));
          else setError(executionMessage(result));
        }
      }
    } catch (reason) { if (!controller.signal.aborted) setError((reason as Error).message); }
    finally { if (execution.current === controller) { execution.current = null; setRunning(null); } }
  }
  const label = code ? t("Your code", "کد تو") : speaking ? ("Your transcript for feedback") :
    rewrite ? "Your revision" : "Your answer";
  function changeDraft(draft: string, restart = false) {
    updateTeacher?.(restart || !draft.trim() ? null : code ? "Editing code" : "Editing a response");
    lastResult.current = undefined;
    setWork(previous => restart ? { draft } : { ...previous, draft, passedCases: undefined, checked: false });
    execution.current?.abort();
    execution.current = null;
    setRunning(null);
    setTrialResult(undefined);
    setOutput("");
    setCaseResults(previous => previous.length ? [] : previous);
    setError("");
  }
  const textarea = <DictatedField label="Dictate answer" language={studyLanguage} disabled={busy} hide={code || speaking}>
    <label><span className={rewrite || inlineFeedback ? "lesson-rewrite-label" : "scene-accessible-heading"}>{label}</span><textarea
      aria-describedby={rewrite ? `${promptId} ${sourceId}${rewrite.pattern ? ` ${patternId}` : ""}` : undefined}
      dir={code ? "ltr" : "auto"} rows={code ? 5 : 2} maxLength={20000} value={work.draft}
      spellCheck={!code} onChange={(event) => changeDraft(event.target.value)} /></label>
  </DictatedField>;
  const runnable = canRun && work.draft.trim() && !running;
  const runLabel = t("Run code", "اجرای کد");
  const codeActions = runtime && <>
    {task.cases && <button type="button" className="code-run-secondary" disabled={!runnable}
      aria-label={runLabel} title={runLabel} onClick={() => void run("code")}>
      <Play size={16} aria-hidden="true" /> {t("Run", "اجرا")}
    </button>}
    {running ? <button type="button" className="code-run-stop" onClick={() => execution.current?.abort()}>
      <Square size={13} aria-hidden="true" /> {t("Stop", "توقف")}
    </button> : <button type="button" className="code-run-primary" disabled={!runnable}
      aria-keyshortcuts="Control+Enter Meta+Enter" onClick={event => void run(task.cases ? "cases" : "code", event.currentTarget)}>
      {task.cases ? <FlaskConical size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
      {task.cases ? t("Run test cases", "اجرای آزمون‌ها") : runLabel}
    </button>}
  </>;
  const reviewControls = (unavailable || showReview && !reviewed) && <InteractionActions>
      {unavailable && !offlinePreview && !capabilities.isFetching && <button type="button" onClick={() => void capabilities.refetch()}>{t("Check again", "بررسی دوباره")}</button>}
      {showReview && !reviewed && <button type="button" data-ai-review className={inlineFeedback && work.draft.trim() ? "task-primary" : undefined}
        disabled={!work.draft.trim() || busy}
        onClick={() => void review()}>{busy ? t("Reviewing…", "در حال بررسی…") : inlineFeedback ? focusedReviewLabel : t(reviewLabel, "بازخورد روی کد")}</button>}
    </InteractionActions>;
  if (compactReading) return <div className="lesson-reading-action" id={taskId}>
    <div id={promptId}><LessonMarkdown body={task.prompt} direction={teachingLanguage === "fa" ? "rtl" : "ltr"} /></div>
    <details>
      <summary>{teachingLanguage === "fa" ? "پاسخ من" : "Your response"}</summary>
      {textarea}
      {reviewControls}
      {error && <p role="alert">{error}</p>}
      {storageError && <p role="status">Your browser could not save this draft.</p>}
    </details>
  </div>;
  const showHeader = inlineFeedback || !(task.choice || numeric);
  const reset = <ActivityReset persian={teachingLanguage === "fa"} disabled={busy || (!speaking && work.draft === task.starter && !work.checked && !work.review && !error)}
    onReset={() => {
      changeDraft(task.starter, true);
      if (speaking) setRecordingRun(run => run + 1);
      (numberInput.current ?? panel.current)?.focus({ preventScroll: true });
    }} />;
  const passed = caseResults.filter(item => item.passed).length;
  const testCount = task.cases?.length ?? 0;
  const firstMiss = caseResults.findIndex(item => !item.passed);
  const allPassed = testCount > 0 && passed === testCount;
  const showResults = firstMiss >= 0 || (allPassed ? inspectPassing : running !== "cases");
  const canAdapt = runtime === "javascript" || runtime === "python" || runtime === "sql";
  const title = numeric ? "Calculate the answer" : code ? t("Code practice", "تمرین کدنویسی") : speaking ? "Speaking practice" : rewrite ? "Rewrite" :
    task.choice ? "Check your understanding" : inlineFeedback ? "Writing practice" : "Practice";
  return <InteractionCard ref={panel} variant={inlineFeedback ? "language" : "general"} className="lesson-task" id={taskId} tabIndex={-1} dir={persianCode ? "rtl" : "ltr"}
    lang={persianCode ? "fa" : undefined} data-task-kind={task.kind} data-recall={Boolean(task.choice || numeric) || undefined}>
    {showHeader && <InteractionHeader title={title} action={code ? <div ref={setToolbar} /> : reset}
      status={reviewed ? <span className="english-activity-status" data-status="complete">Reviewed</span> : undefined} />}
    <div className="lesson-task-question">
      <div className="lesson-task-prompt" id={promptId}><LessonMarkdown body={task.prompt} direction={persianCode ? "rtl" : "ltr"} /></div>
      {!showHeader && reset}
    </div>
    {rewrite && <div className="lesson-rewrite-source">
      <blockquote id={sourceId} lang="en" dir="auto">{rewrite.source}</blockquote>
      {rewrite.pattern && <p id={patternId}><span>Pattern</span> <bdi lang="en">{rewrite.pattern}</bdi></p>}
    </div>}
    {speaking && <VoiceAttempt key={recordingRun} language={studyLanguage ?? teachingLanguage} onTranscript={transcript => changeDraft(
      [work.draft.trimEnd(), transcript].filter(Boolean).join("\n").slice(0, 20_000))} />}
    {task.choice ? <LessonChoiceForm choice={task.choice} promptId={promptId} feedbackId={feedbackId}
      work={work} onSelect={changeDraft} onCheck={index => {
        report({ kind: "choice", index });
        setWork(previous => ({ ...previous, checked: true }));
      }} />
    : numeric ? <form className="lesson-number-task" onSubmit={event => {
      event.preventDefault();
      if (!work.draft.trim() || correct) return;
      const { currentTarget } = event;
      if (enteredNumber !== undefined) {
        answerFeedback(enteredNumber === task.answer, (event.nativeEvent as SubmitEvent).submitter as HTMLElement | undefined);
        report({ kind: "number", value: enteredNumber });
      }
      if (enteredNumber === task.answer && currentTarget.contains(currentTarget.ownerDocument.activeElement)) {
        numberInput.current?.focus({ preventScroll: true });
      }
      setWork(previous => ({ ...previous, checked: true }));
    }}>
      <div className="lesson-number-entry">
        <input ref={numberInput} aria-label="Your answer" aria-describedby={`${promptId} ${feedbackId}`} aria-invalid={Boolean(work.checked && !correct)}
          inputMode="decimal" autoComplete="off" dir="ltr" value={work.draft} readOnly={correct} maxLength={40}
          onChange={event => changeDraft(event.target.value)} />
      </div>
      {!correct && <InteractionActions><button type="submit" className="task-primary" disabled={!work.draft.trim()}>Check answer</button></InteractionActions>}
      <div id={feedbackId} className="task-verdict" data-correct={correct} role="status">
        {work.checked && (correct ? <><Check size={17} aria-hidden="true" /> Correct</> :
          <><CircleAlert size={16} aria-hidden="true" /> {enteredNumber === undefined ? "Enter a number." : "Check your calculation and try again."}</>)}
      </div>
    </form> : code ? <Suspense fallback={textarea}><CodeEditor toolbar={toolbar} label={label} language={codeLanguage} value={work.draft} starter={task.starter} onChange={changeDraft}
      onExecute={runnable ? () => void run(task.cases ? "cases" : "code") : undefined}
      actions={codeActions} locale={teachingLanguage} /></Suspense> : textarea}
    {rewrite && firstVersion && <details className="lesson-rewrite-history">
      <summary>First reviewed version</summary><p dir="auto">{firstVersion}</p>
    </details>}
    {reviewControls}
    {unavailable && <p role="status">{unavailable}</p>}
    {reviewed && <div className="lesson-task-review" role="status"><LessonMarkdown body={reviewed} direction="ltr" /></div>}
    {output && caseResults.length > 0 && <div className="code-result-controls" role="group" aria-label={t("Execution result", "نتیجهٔ اجرا")}>
      <button type="button" aria-pressed={resultView === "output"} onClick={() => setResultView("output")}>{t("Console", "کنسول")}</button>
      <button type="button" aria-pressed={resultView === "cases"} onClick={() => setResultView("cases")}>{t("Test cases", "آزمون‌ها")}</button>
    </div>}
    {output && <div className="task-output code-result-panel" role="status" hidden={resultView !== "output" && (caseResults.length > 0 || running === "cases")}>
      <span>{t("Output", "خروجی")}</span>
      {table ? <div className="query-result" dir="ltr" tabIndex={0} role="region" aria-label={t("Query results", "نتیجهٔ پرس‌وجو")}>
        <table><thead><tr>{table.columns.map((name, i) => <th key={i} scope="col">{name}</th>)}</tr></thead>
          <tbody>{table.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j} dir="auto">{cell}</td>)}</tr>)}</tbody>
        </table>{!table.rows.length && <p>{t("No matching rows", "هیچ ردیفی پیدا نشد")}</p>}
      </div> : <pre dir="auto">{output}</pre>}</div>}
    {(running === "cases" || caseResults.length > 0) && <div className="task-output task-case-results code-result-panel" role="status"
      hidden={resultView !== "cases" && Boolean(output)}>
      <div className="case-summary"><strong>
        {caseResults.length === testCount
          ? t(`${passed} of ${testCount} cases passed`, `${passed} آزمون از ${testCount} موفق بود`)
          : running === "cases" ? t(`Testing ${caseResults.length + 1} of ${testCount}…`, `آزمون ${caseResults.length + 1} از ${testCount}…`)
          : t("Tests stopped", "آزمون‌ها متوقف شدند")}
      </strong>
        <div className="case-progress">
          {task.cases?.map(({ name }, index) =>
            <i key={name} aria-hidden="true" data-state={caseResults[index]?.passed ? "pass" : caseResults[index] ? "miss" : "waiting"} />)}
          {allPassed && <button type="button" aria-expanded={inspectPassing} onClick={() => setInspectPassing(value => !value)}
            aria-label={t("Test details", "جزئیات آزمون‌ها")} title={t("Test details", "جزئیات آزمون‌ها")}>
            <ChevronDown size={16} aria-hidden="true" />
          </button>}
        </div>
      </div>
      {showResults && <ul>{caseResults.map(({ name, actual, expected, passed }, index) => <li key={name}>
        <bdi>{name}</bdi><span data-passed={passed}>{passed ? t("Passed", "موفق") : t("Needs work", "نیاز به بررسی")}</span>
        {!passed && <>
          <code className="case-input" dir="ltr">{task.cases?.[index].check}</code>
          <span className="task-case-values">{t("Expected", "مقدار مورد انتظار")} <code dir="auto">{expected}</code>
            {t("Got", "مقدار به‌دست‌آمده")} <code dir="auto">{actual || t("No output", "بدون خروجی")}</code>
          </span>
          {index === firstMiss && canAdapt && !running && !work.trial && !work.expected && <button type="button" className="case-adapt"
            onClick={() => adaptCase(index)}>{t("Use in my test", "آزمایش با این ورودی")}</button>}
        </>}
      </li>)}</ul>}
    </div>}
    {error && (compiler ? <div className="task-output" role="alert"><pre dir="ltr">{error}</pre></div> : <p role="alert">{error}</p>)}
    {task.cases && canAdapt && <details ref={trial} className="code-trial">
      <summary>{t("Try your own test", "آزمون دلخواه")}</summary>
      <DictatedField label="Dictate test" disabled={Boolean(running)}><label>{runtime === "sql" ? t("Query to run after your SQL", "پرس‌وجوی بعد از کد شما") : t("Print a test result", "نتیجهٔ آزمون را چاپ کن")}
        <input dir="ltr" spellCheck={false} autoComplete="off" maxLength={240} disabled={Boolean(running)}
          placeholder={task.cases[0].check} value={work.trial ?? ""} onChange={event => {
            setTrialResult(undefined); setWork({ ...work, trial: event.target.value });
          }} />
      </label></DictatedField>
      <DictatedField label="Dictate expected output" disabled={Boolean(running)}><label>{runtime === "sql" ? t("Expected row", "ردیف مورد انتظار") : t("Expected last line", "آخرین خط مورد انتظار")}
        <input dir="ltr" maxLength={160} disabled={Boolean(running)} value={work.expected ?? ""} onChange={event => {
          setTrialResult(undefined); setWork({ ...work, expected: event.target.value });
        }} />
      </label></DictatedField>
      <button type="button" disabled={!runnable || !work.trial?.trim() || !work.expected?.trim()}
        onClick={event => void run("trial", event.currentTarget)}>{t("Run my test", "اجرای آزمون من")}</button>
      <div role="status">{trialResult && <span>{trialResult.passed ? t("Passed", "موفق") : t("Got", "خروجی")} <code dir="auto">{trialResult.actual || t("No output", "بدون خروجی")}</code></span>}</div>
    </details>}
    {storageError && <p role="status">Your browser could not save this draft.</p>}
  </InteractionCard>;
}
