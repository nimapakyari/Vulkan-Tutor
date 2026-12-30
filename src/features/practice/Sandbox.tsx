import { animatePanelHeight } from "./panelMotion";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";
import { workspaceStorage } from "../../app/workspaceStorage";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { QueryClientContext } from "@tanstack/react-query";
import latinFont from "@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2?inline";
import headingFont from "@fontsource-variable/rethink-sans/files/rethink-sans-latin-wght-normal.woff2?inline";
import { installActivityContrast } from "./activityContrast";
import { adaptActivityTheme } from "./activityTheme";
import { answerMessageSchema, coachMessageSchema } from "../../../shared/contracts/study";
import { englishActivityOutcome, supportsEnglishActivityCompletion, type EnglishActivityOutcome } from "../../../shared/subjectModules/english/study";
import { getLessonMedia, lessonMediaByteLimit } from "../../../shared/contracts/lessonMedia";
import { readingPractice } from "../../../shared/practice/fallback";
import { practiceDocument } from "../../../shared/practice/frame";
import { describeLearnerAction } from "../../../shared/practice/frameLearnerAction";
import { loadActivityLibraries } from "./loadActivityLibraries";
import { ActivityLoading } from "./ActivityLoading";
import { InteractionActionIcon, InteractionActions } from "./InteractionCard";
import "./activityMotion.css";
import { darkMode, useDarkMode } from "../../ui/WorkspaceTheme";
import palette from "../../theme.css?raw";
import type { Activity, Attempt, CoachingRequest, CoachingResult } from "../../types";
import { OutputMuted } from "../../ui/WorkspaceSound";
import { NarrationPlayer } from "../study/Narration";
import { DictationButton, useDictationAvailable } from "../study/Dictation";

const maxStateLength = 16_000;

function parseState(key: string) {
  try {
    const saved = workspaceStorage.getItem(key);
    return saved && saved.length <= maxStateLength ? JSON.parse(saved) : null;
  } catch { return null; }
}

export type HeaderHint = { expanded?: boolean; activate: () => void };
export type ActivityRepairStatus = { pending: boolean; error?: string };

type SandboxProps = {
  activity: Activity; activityId: string; learningGoal?: string; onAnswer: (attempt: Attempt) => void;
  onSpeak: (text: string, language?: string) => void; onCoach: (request: CoachingRequest, signal?: AbortSignal) => Promise<CoachingResult>; embedded?: boolean;
  onHint?: (hint?: HeaderHint) => void;
  dictationSlot?: HTMLElement | null;
  onRepair?: (error: string) => void;
  repairStatus?: ActivityRepairStatus;
  onState?: (state: unknown) => void;
  onStateChange?: (state: unknown) => void;
  onComplete?: (outcome: EnglishActivityOutcome) => void;
  onLocalVerdict?: (correct: boolean) => void;
  onLocalReset?: () => void;
  onLearnerAction?: (action: string | null) => void;
  initialState?: unknown;
  initialStateUpdatedAt?: number;
  inlineReview?: boolean;
  languageTheme?: boolean;
  timedLanguagePractice?: boolean;
  motion?: boolean;
  fillViewport?: boolean;
  sequenceSolved?: boolean;
  restarting?: boolean;
  teachingLanguage?: TeachingLanguage;
};

// Standalone galleries render practice without a connected app or voice settings.
export function Sandbox(props: SandboxProps) {
  const connected = useContext(QueryClientContext);
  return connected ? <ConnectedSandbox {...props} /> : <PracticeFrame {...props} />;
}

function ConnectedSandbox(props: SandboxProps) {
  const dictationAvailable = useDictationAvailable();
  return <PracticeFrame {...props} dictationAvailable={dictationAvailable} />;
}

function PracticeFrame({ onHint, dictationSlot, dictationAvailable = false, activity, activityId, learningGoal, onAnswer, onSpeak, onCoach, onRepair, onState, onStateChange,
  onComplete, onLocalVerdict, onLocalReset, onLearnerAction, initialState, initialStateUpdatedAt, inlineReview = false, languageTheme, timedLanguagePractice, repairStatus, embedded = false,
  sequenceSolved = false, restarting = false, motion = true, teachingLanguage = "en", fillViewport = false }: SandboxProps & { dictationAvailable?: boolean }) {
  const persian = teachingLanguage === "fa";
  const ref = useRef<HTMLIFrameElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const focusAfterRetry = useRef(false);
  const [restoredState] = useState(() => ({ value: initialState, updatedAt: initialStateUpdatedAt ?? 0 }));
  const muted = useContext(OutputMuted);
  const narration = useContext(NarrationPlayer);
  const speechEnabled = narration?.narrationEnabled ?? true;
  const mutedRef = useRef(muted);
  const framePort = useRef<MessagePort | null>(null);
  const canDictate = dictationAvailable && !sequenceSolved && !repairStatus?.pending;
  const dictationEnabled = useRef(canDictate);
  const [field, setField] = useState<{ port: MessagePort; target: number; token?: string }>();
  const [tooLong, setTooLong] = useState(false);
  useLayoutEffect(() => {
    dictationEnabled.current = canDictate;
    framePort.current?.postMessage({kind:"dictation-enabled", enabled:canDictate});
  }, [canDictate]);
  const dark = useDarkMode();
  useLayoutEffect(() => { framePort.current?.postMessage({ kind: "theme", dark }); }, [dark]);
  const solvedRef = useRef(sequenceSolved);
  useLayoutEffect(() => {
    solvedRef.current = sequenceSolved;
    framePort.current?.postMessage({ kind: "sequence", solved: sequenceSolved });
  }, [sequenceSolved]);
  useLayoutEffect(() => {
    mutedRef.current = muted;
    framePort.current?.postMessage({ kind: "audio", muted });
  }, [muted]);
  const [error, setError] = useState("");
  const [checkNotice, setCheckNotice] = useState("");
  const [measuredHtml, setMeasuredHtml] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [retryingTools, setRetryingTools] = useState(false);
  const libraryKey = (activity.libraries ?? []).join(",");
  const [assets, setAssets] = useState<{ key: string; sources: string[]; error?: string } | null>(null);
  const activeAssets = libraryKey ? (assets?.key === libraryKey ? assets : null) : null;
  const waitingForTools = Boolean(libraryKey && !activeAssets);
  const fallback = Boolean(learningGoal && activity.validation?.state !== "fallback" && (activeAssets?.error || error));
  const nativeScene = Boolean(activity.scene);
  const media = activity.recipe?.kind === "media" ? getLessonMedia(activity.mediaAsset) : undefined;
  const builtInScene = !fallback && (activity.recipe?.version === 1 || nativeScene);
  const tracksCompletion = !fallback && supportsEnglishActivityCompletion(activity);
  const hostExampleCount = embedded && activity.recipe?.kind === "language-lab" && (activity.recipe.bookmarks?.length ?? 0) > 1;
  const writingFeedback = embedded && builtInScene && ["writing", "language-lab", "tense-timeline", "voice-shift"].includes(activity.recipe?.kind ?? "");
  const storageKey = "any-activity/" + activityId + (fallback ? "/reading" : "");
  const hostHint = Boolean(embedded && onHint && builtInScene);
  const trackLearnerActions = Boolean(onLearnerAction);
  const frameDocument = useMemo(() => {
    if (!fallback && (waitingForTools || activeAssets?.error)) return null;
    const source = fallback ? readingPractice({ title: activity.title, objective: learningGoal }).html : activity.html;
    const token = crypto.randomUUID();
    const local = parseState(storageKey);
    const localTime = Number(workspaceStorage.getItem(storageKey + "/updated")) || 0;
    const initial = !fallback && restoredState.value != null && (local === null || restoredState.updatedAt >= localTime) ? restoredState.value : local;
    const html = practiceDocument(source, token, initial, fallback ? [] : activeAssets?.sources ?? [], {
      dark: darkMode(), palette, latinFont, headingFont, embedded, writingFeedback, inlineReview: inlineReview || writingFeedback, languageTheme: languageTheme ?? inlineReview, timedLanguagePractice, hostExampleCount, audioMuted: true, speechEnabled, motion,
      hostReset: embedded, hostHint, restarting, trackCompletion: tracksCompletion, trackLearnerActions,
      recipeTitle: embedded && !fallback && activity.recipe?.version === 1 ? activity.title : undefined,
      adaptStepChoices: !builtInScene || activity.recipe?.kind === "chart",
      enhancements: builtInScene ? [] : [adaptActivityTheme.toString(), installActivityContrast.toString()],
    });
    return { html, token, initial };
  }, [activity.html, activity.title, activity.recipe?.kind, learningGoal, storageKey, fallback, builtInScene, waitingForTools, activeAssets,
    hostHint, embedded, restarting, writingFeedback, inlineReview, languageTheme, timedLanguagePractice, hostExampleCount, speechEnabled, motion, restoredState, tracksCompletion, trackLearnerActions]);
  const html = frameDocument?.html ?? null;
  const token = frameDocument?.token;
  const ready = html !== null && measuredHtml === html;
  // A freshly replaced sandbox can still route hits to the old surface during
  // its entrance. Expose controls after the visible frame has settled.
  useLayoutEffect(() => {
    const frame = ref.current;
    if (!restarting || !ready || !frame) return;
    let cancelled = false;
    const paint = requestAnimationFrame(async () => {
      const entrance = frame.getAnimations().filter(animation =>
        animation instanceof CSSAnimation && animation.animationName === "activity-ready");
      await Promise.allSettled(entrance.map(animation => animation.finished));
      if (!cancelled) framePort.current?.postMessage({ kind: "mounted" });
    });
    return () => { cancelled = true; cancelAnimationFrame(paint); };
  }, [restarting, ready, token]);
  useEffect(() => {
    if (!libraryKey) return;
    let current = true;
    loadActivityLibraries(libraryKey).then(
      (sources) => { if (current) setAssets({ key: libraryKey, sources }); },
      () => {
        if (current) setAssets(previous => previous?.key === libraryKey && previous.error ? previous :
          { key: libraryKey, sources: [], error: "Unable to load the tools for this activity." });
      },
    ).finally(() => { if (current) setRetryingTools(false); });
    return () => { current = false; };
  }, [libraryKey, retry]);
  useLayoutEffect(() => {
    if (!focusAfterRetry.current || !ready || fallback) return;
    focusAfterRetry.current = false;
    if (document.activeElement === document.body) mount.current?.focus({ preventScroll: true });
  }, [ready, fallback]);
  const handlers = useRef({ onHint, onAnswer, onSpeak, onCoach, onState, onStateChange, onComplete, onLocalVerdict, onLocalReset, onLearnerAction });
  useLayoutEffect(() => { handlers.current = { onHint, onAnswer, onSpeak, onCoach, onState, onStateChange, onComplete, onLocalVerdict, onLocalReset, onLearnerAction }; },
    [onHint, onAnswer, onSpeak, onCoach, onState, onStateChange, onComplete, onLocalVerdict, onLocalReset, onLearnerAction]);

  useLayoutEffect(() => {
    const activityFrame = ref.current;
    if (!activityFrame || html === null) return;
    handlers.current.onState?.(frameDocument?.initial);
    let lastAnswer = 0;
    let answerBurst = 0;
    let lastSpeak = 0;
    let lastDownload = 0;
    let reviewRequest: AbortController | undefined;
    let mediaRequest: AbortController | undefined;
    let measured = false;
    let port: MessagePort | undefined;
    let learnerAction: string | null = null;
    let lastSummary: string | null = null;
    function summarize(outcome?: EnglishActivityOutcome) {
      const summary = learnerAction && outcome ? learnerAction + " · " + outcome : learnerAction;
      if (summary === lastSummary) return;
      lastSummary = summary;
      handlers.current.onLearnerAction?.(summary);
    }
    let releaseHeightHold: (() => void) | undefined;
    const mountedFrame = activityFrame;
    let measurementTimer: number | undefined;
    const boundary = fillViewport ? mountedFrame.closest<HTMLElement>(".dialog-body") : undefined;
    const narrow = boundary && matchMedia("(max-width: 640px)");
    let minimum: number | undefined;
    function updateMinimum() {
      if (!port || !boundary) return;
      const top = mountedFrame.getBoundingClientRect().top - boundary.getBoundingClientRect().top + boundary.scrollTop;
      const next = narrow?.matches ? Math.max(0, Math.floor(boundary.clientHeight - top - parseFloat(getComputedStyle(boundary).paddingBottom))) : 0;
      if (next === minimum) return;
      minimum = next;
      port.postMessage({ kind: "minimum-height", pixels: next });
    }
    const sizeObserver = boundary && new ResizeObserver(updateMinimum);
    if (boundary) sizeObserver?.observe(boundary);
    narrow?.addEventListener("change", updateMinimum);
    function reply(id: number, data: { result?: CoachingResult; error?: string }) {
      port?.postMessage({ id, ...data });
    }

    async function sendLessonMedia(id: number) {
      if (!media || mediaRequest) return reply(id, { error: "This clip couldn’t load." });
      const request = new AbortController();
      mediaRequest = request;
      try {
        const signal = AbortSignal.any([request.signal, AbortSignal.timeout(8000)]);
        const response = await fetch(`/lesson-media/${media.file}`, { signal, redirect: "error" });
        if (!response.ok || response.headers.get("content-type")?.split(";")[0] !== media.mime ||
          Number(response.headers.get("content-length")) > lessonMediaByteLimit) throw new Error("Media failed verification.");
        const bytes = await response.arrayBuffer();
        if (!bytes.byteLength || bytes.byteLength > lessonMediaByteLimit) throw new Error("Invalid media size.");
        port?.postMessage({ id, result: { bytes, mime: media.mime } }, [bytes]);
      } catch {
        reply(id, { error: "This clip couldn’t load." });
      } finally {
        mediaRequest = undefined;
      }
    }

    let resizeAnimation: Animation | undefined;
    let lastResize = 0;
    function resizeFrame(frame: HTMLIFrameElement, pixels: number, interacted: boolean) {
      const height = Math.max(80, Math.min(embedded ? 60_000 : 2400, Math.ceil(pixels)));
      if (frame.style.height === height + "px") return;
      const mount = frame.parentElement;
      const pane = embedded && mount?.closest<HTMLElement>(".lesson-pane");
      const previousHeight = parseFloat(frame.style.height);
      let readingPosition: number | undefined;
      if (pane && Number.isFinite(previousHeight) && frame.style.visibility !== "hidden") {
        const viewport = pane.getBoundingClientRect();
        const activity = frame.getBoundingClientRect();
        if (activity.top < viewport.bottom && activity.bottom > viewport.top) readingPosition = pane.scrollTop;
      }
      if (mount && pane && height < previousHeight &&
          (readingPosition !== undefined || interacted || document.activeElement === frame)) {
        // Only keep space that would otherwise clamp the reader's scroll position.
        const spare = Math.max(0, pane.scrollHeight - pane.clientHeight - pane.scrollTop);
        const held = Math.ceil(Math.max(previousHeight, parseFloat(mount.style.minBlockSize) || 0) - spare);
        if (held > height) {
          mount.style.minBlockSize = held + "px";
          if (!releaseHeightHold) {
            const releaseIfPossible = () => {
              const reserve = parseFloat(mount.style.minBlockSize) - parseFloat(frame.style.height);
              if (reserve <= 0 || pane.scrollHeight - pane.clientHeight - pane.scrollTop >= reserve) releaseHeightHold?.();
            };
            const observer = new ResizeObserver(releaseIfPossible);
            observer.observe(pane);
            pane.addEventListener("scroll", releaseIfPossible, { passive: true });
            releaseHeightHold = () => {
              observer.disconnect();
              pane.removeEventListener("scroll", releaseIfPossible);
              mount.style.removeProperty("min-block-size");
              releaseHeightHold = undefined;
            };
          }
        }
      }
      // Discrete changes need easing. A stream of measurements from an already
      // animated disclosure should follow the inner animation without lag.
      const now = performance.now();
      if (mount && motion && interacted && Number.isFinite(previousHeight) && frame.style.visibility !== "hidden") {
        const start = mount.getBoundingClientRect().height;
        resizeAnimation?.cancel();
        if (now - lastResize > 70 && Math.abs(height - previousHeight) > 8) {
          resizeAnimation = animatePanelHeight(mount, start, height);
        }
      }
      lastResize = now;
      frame.style.height = height + "px";
      if (mount && height >= parseFloat(mount.style.minBlockSize)) releaseHeightHold?.();
      // A browser may anchor to text below the exercise as the feedback grows.
      if (pane && readingPosition !== undefined && pane.scrollTop !== readingPosition) pane.scrollTop = readingPosition;
    }

    function receive({ data: message }: MessageEvent) {
      const frame = ref.current;
      if (!frame || !message || !port || port !== framePort.current) return;
      if (message.kind === "height" && Number.isFinite(message.data?.pixels) && message.data.pixels > 0) {
        resizeFrame(frame, message.data.pixels, message.data.interacted === true);
        if (!measured) {
          measured = true;
          window.clearTimeout(measurementTimer);
          setMeasuredHtml(html);
        }
      } else if (message.kind === "learner-action") {
        const action = message.data === null ? null : describeLearnerAction(message.data, learnerAction);
        if (action === undefined) return;
        learnerAction = action;
        summarize();
      } else if (message.kind === "dictation-target" && port && Number.isSafeInteger(message.data)) {
        setField(message.data > 0 || message.data === -1 ? {port, token, target:message.data} : undefined);
        setTooLong(false);
      } else if (message.kind === "dictation-overflow") {
        setTooLong(true);
      } else if (message.kind === "hint-state" && builtInScene && embedded) {
        handlers.current.onHint?.(message.data ? {
          expanded: typeof message.data.expanded === "boolean" ? message.data.expanded : undefined,
          activate: () => port?.postMessage({ kind: "hint" }),
        } : undefined);
      } else if (message.kind === "speak" && Date.now() - lastSpeak > 500) {
        const text = typeof message.data === "string" ? message.data : message.data?.text;
        const language = typeof message.data?.language === "string" && /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/.test(message.data.language)
          ? message.data.language : undefined;
        if (typeof text !== "string" || text.length > 1800) return;
        lastSpeak = Date.now();
        handlers.current.onSpeak(text, language);
      } else if (message.kind === "answer") {
        const now = Date.now();
        if (now - lastAnswer > 300) {
          lastAnswer = now;
          answerBurst = 0;
        }
        if (answerBurst >= (tracksCompletion ? 16 : 1)) return;
        const attempt = answerMessageSchema.safeParse(message.data);
        if (attempt.success) {
          answerBurst += 1;
          summarize(attempt.data.correct ? "correct" : "incorrect");
          handlers.current.onAnswer(attempt.data);
        }
      } else if (message.kind === "activity-reset") {
        learnerAction = null;
        summarize();
        if (builtInScene && !tracksCompletion) handlers.current.onLocalReset?.();
      } else if (message.kind === "local-verdict" && builtInScene && !tracksCompletion && typeof message.data === "boolean") {
        summarize(message.data ? "correct" : "incorrect");
        handlers.current.onLocalVerdict?.(message.data);
      } else if (message.kind === "complete") {
        const outcome = englishActivityOutcome.safeParse(message.data?.outcome);
        if (outcome.success && tracksCompletion) {
          summarize(outcome.data);
          handlers.current.onComplete?.(outcome.data);
        }
      } else if (message.kind === "coach") {
        const { id, data } = message.data ?? {};
        if (!Number.isInteger(id)) return;
        if (nativeScene) return reply(id, { error: "Check the exercise in the scene." });
        const coaching = coachMessageSchema.safeParse(data);
        if (!coaching.success) return reply(id, { error: "Enter an answer before asking for feedback." });
        if (reviewRequest) return reply(id, { error: "Feedback is already in progress." });
        reviewRequest = new AbortController();
        void handlers.current.onCoach(coaching.data, reviewRequest.signal).then((result) => reply(id, { result }),
          (error: Error) => reply(id, { error: error.message })).finally(() => { reviewRequest = undefined; });
      } else if (message.kind === "lesson-media" && Number.isInteger(message.data?.id)) {
        void sendLessonMedia(message.data.id);
      } else if (message.kind === "download" && Date.now() - lastDownload > 750) {
        const { filename, text } = message.data ?? {};
        if (typeof filename !== "string" || !/^[a-zA-Z0-9 _.-]{1,70}\.(txt|md|csv|json)$/i.test(filename) ||
            typeof text !== "string" || !text.trim() || text.length > 64_000) return;
        lastDownload = Date.now();
        const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else if (message.kind === "save") {
        try {
          const saved = JSON.stringify(message.data);
          if (!saved || saved.length > maxStateLength) return;
          handlers.current.onState?.(message.data);
          workspaceStorage.setItem(storageKey, saved);
          if (handlers.current.onStateChange) workspaceStorage.setItem(storageKey + "/updated", String(Date.now()));
          if (!fallback) handlers.current.onStateChange?.(message.data);
        } catch { /* A malformed progress update does not affect practice. */ }
      } else if (message.kind === "error" && typeof message.data === "string") {
        setError(message.data.slice(0, 280));
      } else if (message.kind === "check-notice" && typeof message.data === "string") {
        setCheckNotice(message.data.slice(0, 130));
      }
    }
    function syncTone() {
      port?.postMessage({kind:"reader", tone:document.documentElement.dataset.readingTone});
    }
    const paletteObserver = new MutationObserver(syncTone);
    paletteObserver.observe(document.documentElement, {attributes:true, attributeFilter:["data-reading-tone"]});
    function connect(event: MessageEvent) {
      if (port || !event.ports[0] || event.source !== ref.current?.contentWindow ||
          event.origin !== "null" || event.data?.app !== "any-practice" || event.data.token !== token) return;
      port = event.ports[0];
      port.onmessage = receive;
      syncTone();
      framePort.current = port;
      if (dictationEnabled.current) port.postMessage({kind:"dictation-enabled", enabled:true});
      port.postMessage({ kind: "theme", dark: darkMode() });
      port.postMessage({ kind: "audio", muted: mutedRef.current });
      port.postMessage({ kind: "sequence", solved: solvedRef.current });
      updateMinimum();
      requestInitialHeight();
    }
    function requestHeight() {
      port?.postMessage({ kind: "measure" });
    }
    // A lazy sibling can temporarily leave the frame with zero width. Browsers
    // may throttle its ResizeObserver while it's hidden waiting for a height.
    function requestInitialHeight(delay = 64) {
      if (measured || !port) return;
      requestHeight();
      if (delay <= 1024) measurementTimer = window.setTimeout(() => requestInitialHeight(delay * 2), delay);
    }
    window.addEventListener("message", connect);
    activityFrame.addEventListener("load", requestHeight);
    // The child transfers its port as soon as its document starts parsing.
    activityFrame.srcdoc = html;
    return () => {
      window.removeEventListener("message", connect);
      activityFrame.removeEventListener("load", requestHeight);
      resizeAnimation?.cancel();
      window.clearTimeout(measurementTimer);
      paletteObserver.disconnect();
      sizeObserver?.disconnect();
      narrow?.removeEventListener("change", updateMinimum);
      releaseHeightHold?.();
      reviewRequest?.abort();
      mediaRequest?.abort();
      handlers.current.onHint?.();
      learnerAction = null;
      summarize();
      port?.close();
      if (framePort.current === port) framePort.current = null;
      port = undefined;
    };
  }, [embedded, fillViewport, html, media, nativeScene, storageKey, token, builtInScene, tracksCompletion, motion]);

  function retryTools() {
    if (retryingTools) return;
    focusAfterRetry.current = true;
    setRetryingTools(true);
    setRetry((value) => value + 1);
  }

  function repairButton(reason: string) {
    if (!onRepair) return null;
    return <button className="secondary-button" type="button" data-activity-action="retry" aria-disabled={repairStatus?.pending}
      onClick={() => { if (!repairStatus?.pending) onRepair(reason); }}><InteractionActionIcon name="retry" />{persian ? "ساخت دوبارهٔ تمرین" : "Rebuild activity"}</button>;
  }

  const retryButton = <button className="secondary-button" type="button" data-activity-action="retry"
    aria-disabled={retryingTools || undefined} onClick={retryTools}>
    <InteractionActionIcon name="retry" />{retryingTools ? (persian ? "در حال تلاش دوباره…" : "Trying again…") :
      (persian ? "بارگیری دوبارهٔ ابزارها" : "Retry tools")}</button>;

  if (activeAssets?.error && !fallback) return <div className="artifact-error">
    <span role="alert">{activeAssets.error}</span>
    <InteractionActions>{retryButton}</InteractionActions>
  </div>;

  // Only a host button starts capture. Frame messages can report a target, never
  // request microphone access. Remount to cancel audio if the target changes.
  const mic = canDictate && ready && field && field.token === token &&
    <DictationButton key={token + "/" + field.target} disabled={field.target < 0}
      label={field.target < 0 ? "Choose a field to dictate" : "Dictate answer"}
      onStart={() => {
        setTooLong(false);
        narration?.stop();
        field.port.postMessage({kind:"dictation-start", target:field.target});
      }}
      onTranscript={text => {
        if (field.port !== framePort.current) return;
        const focus = document.activeElement === document.body || Boolean(document.activeElement?.closest(".dictation-control"));
        field.port.postMessage({kind:"dictation-text", target:field.target, text, focus});
      }} />;
  return <>
    {repairStatus?.pending && <ActivityLoading label={persian ? "در حال ساخت دوبارهٔ تمرین…" : "Rebuilding this activity…"} compact />}
    {fallback && !repairStatus?.pending && <div className="artifact-error">
      <span role="status">{repairStatus?.error || (persian ? "برای ادامه از تمرین خواندنی استفاده کن." : "Use this reading practice to keep going.")}</span>
      {(activeAssets?.error || onRepair) && <InteractionActions>{activeAssets?.error ? retryButton : repairButton(error)}</InteractionActions>}
    </div>}
    {mic && (dictationSlot ? createPortal(mic, dictationSlot) :
      <div className="activity-dictation-slot">{mic}</div>)}
    {mic && tooLong && <div role="alert" className="artifact-error">That text won’t fit. Try a shorter phrase.</div>}
    <div className="activity-view">
      {!ready && !repairStatus?.pending && <ActivityLoading label={persian ? (waitingForTools ? "در حال بارگیری ابزارها…" : "در حال باز کردن تمرین…") :
        (waitingForTools ? "Loading activity tools…" : "Opening activity…")} />}
      <div className="activity-mount" ref={mount} tabIndex={-1} aria-busy={!ready} data-activity-ready={ready && motion ? "" : undefined}>
        {html && <iframe key={token} ref={ref} className="activity-frame" sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer"
          aria-hidden={!ready} style={{ visibility: ready ? undefined : "hidden" }}
          title={fallback ? (persian ? "توضیح مفهوم" : "Explain the idea") : activity.title} />}
      </div>
    </div>
    {!fallback && !repairStatus?.pending && (error || checkNotice || repairStatus?.error) && <div className="artifact-error">
      <span role="status">{repairStatus?.error || (error ? (persian ? "بخشی از تمرین اجرا نشد." : "Part of this activity couldn’t run.") : checkNotice)}</span>
      {onRepair && (error || checkNotice.startsWith("No feedback")) &&
        <InteractionActions>{repairButton(error || checkNotice)}</InteractionActions>}
    </div>}
  </>;
}
