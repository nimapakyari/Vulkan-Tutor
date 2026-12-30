import { LoaderCircle, Mic, Square, X } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { insertDictation } from "../../../shared/practice/frameDictation";
import { offlinePreview } from "../../app/offlinePreview";
import { transcribeRecording } from "./useVoiceCapture";
import { useVoiceSettings } from "./voiceSettings";
import "./dictation.css";

type Status = "idle" | "requesting" | "recording" | "transcribing";
type Options = {
  onTranscript: (text: string) => void;
  onStart?: () => void;
  onBusyChange?: (busy: boolean) => void;
  language?: string;
  disabled?: boolean;
};
type Session = { controller: AbortController; finish?: () => void };

// Only one writing field can own the microphone or a pending transcript.
let cancelCurrent: (() => void) | undefined;

export function useDictationAvailable() {
  const { data } = useVoiceSettings();
  return !offlinePreview && data?.transcription.provider === "http" &&
    typeof MediaRecorder !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";
}

export function useDictation(options: Options) {
  const available = useDictationAvailable();
  const enabled = available && !options.disabled;
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const latest = useRef(options);
  const session = useRef<Session | null>(null);
  useLayoutEffect(() => { latest.current = options; });

  const cancel = useCallback(() => {
    const current = session.current;
    if (!current) return;
    session.current = null;
    cancelCurrent = undefined;
    current.controller.abort();
    setStatus("idle");
    latest.current.onBusyChange?.(false);
  }, []);
  const stop = useCallback(() => session.current?.finish?.(), []);
  useLayoutEffect(() => {
    if (!enabled) setError("");
    return cancel;
  }, [enabled, cancel]);

  async function start() {
    if (!enabled || session.current || document.hidden) return;
    cancelCurrent?.();
    const current: Session = { controller: new AbortController() };
    const { signal } = current.controller;
    const language = options.language || "en-US";
    session.current = current;
    cancelCurrent = cancel;
    setError("");
    setStatus("requesting");
    window.addEventListener("pagehide", cancel, { signal });
    document.addEventListener("visibilitychange", () => { if (document.hidden) cancel(); }, { signal });
    window.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      cancel();
    }, { capture: true, signal });

    function fail(message: string) {
      if (signal.aborted) return;
      cancel();
      setError(message);
    }

    try {
      options.onStart?.();
      options.onBusyChange?.(true);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const release = () => stream.getTracks().forEach(track => track.stop());
      if (signal.aborted) return release();
      signal.addEventListener("abort", release, { once: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      // Unlike a voice note, dictation must not upload on an unsolicited
      // recorder stop (device lost, dialog dismissed, or permission revoked).
      let accepted = false;
      const limit = window.setTimeout(() => fail("Recording timed out. Try a shorter message."), 180_000);
      signal.addEventListener("abort", () => {
        window.clearTimeout(limit);
        if (recorder.state === "recording") recorder.stop();
      }, { once: true });
      recorder.ondataavailable = event => { if (!signal.aborted) chunks.push(event.data); };
      recorder.onerror = () => fail("Recording stopped. Try again or type instead.");
      recorder.onstop = async () => {
        release();
        if (signal.aborted) return;
        if (!accepted) return fail("Recording stopped before you finished. Try again.");
        const audio = new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type });
        if (!audio.size) return fail("No audio was recorded. Try again.");
        try {
          const result = await transcribeRecording(audio, language, signal);
          if (signal.aborted) return;
          const text = result.text.replace(/\[(?:blank_audio|silence|music|noise)\]/gi, "").trim();
          if (!text) return fail("No speech detected. Try again.");
          latest.current.onTranscript(text);
          cancel();
        } catch { fail("Dictation failed. Check your transcription service or try again."); }
      };
      recorder.start();
      setStatus("recording");
      current.finish = () => {
        if (signal.aborted || recorder.state !== "recording" || accepted) return;
        accepted = true;
        window.clearTimeout(limit);
        setStatus("transcribing");
        recorder.stop();
        release();
      };
    } catch { fail("Microphone unavailable. Check permissions or type instead."); }
  }

  return { available, status, busy: status !== "idle", error, start, stop, cancel };
}

type Field = HTMLTextAreaElement | HTMLInputElement;
type Target = RefObject<Field | null> | string | (() => Field | null);
type Props = Omit<Options, "onTranscript"> & { label?: string; className?: string } & (
  { target: Target; onChange?: (value: string) => void; onTranscript?: never } |
  { target?: never; onChange?: never; onTranscript: (text: string) => void }
);

function fieldFor(target?: Target) {
  if (!target) return null;
  const field = typeof target === "string" ? document.getElementById(target) :
    typeof target === "function" ? target() : target.current;
  return field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement ? field : null;
}

export { insertDictation };

export function DictationButton(props: Props) {
  const { label = "Dictate text", className = "", disabled } = props;
  const original = useRef<{ field: Field; value: string } | null>(null);
  const [notice, setNotice] = useState("");
  const { available, status, error, start, stop, cancel } = useDictation({
    ...props,
    onStart() {
      setNotice("");
      const field = fieldFor(props.target);
      original.current = field && { field, value: field.value };
      props.onStart?.();
    },
    onTranscript(text) {
      if (props.onTranscript) return props.onTranscript(text);
      const field = fieldFor(props.target);
      if (!field?.isConnected || original.current?.field !== field || field.disabled || field.readOnly) return;
      const start = field.selectionStart ?? field.value.length;
      // Preserve edits made during recognition, including a new selection.
      const end = field.value === original.current.value ? field.selectionEnd ?? start : start;
      const result = insertDictation(field.value, text, start, end);
      if (field.maxLength >= 0 && result.value.length > field.maxLength) {
        setNotice("That text won’t fit. Try a shorter phrase.");
        return;
      }
      if (props.onChange) props.onChange(result.value);
      else {
        field.setRangeText(result.insert, start, end, "end");
        field.dispatchEvent(new Event("input", { bubbles: true }));
      }
      const focus = document.activeElement;
      requestAnimationFrame(() => {
        if (!field.isConnected || field.value !== result.value) return;
        if (document.activeElement === focus && (focus === document.body || focus?.closest(".dictation-control"))) {
          field.focus({ preventScroll: true });
        }
        field.setSelectionRange(result.caret, result.caret);
      });
    },
  });
  if (!available) return null;
  const recording = status === "recording";
  const waiting = status === "transcribing" || status === "requesting";
  const action = recording ? "Finish dictation" : waiting ? "Cancel dictation" : label;
  const message = error || notice;
  return <span className={"dictation-control " + className} data-status={status}>
    <button type="button" className="dictation-button" title={action} aria-label={action}
      disabled={disabled} onClick={recording ? stop : waiting ? cancel : () => void start()}>
      {recording ? <Square size={13} fill="currentColor" aria-hidden="true" /> :
        waiting ? <LoaderCircle size={16} aria-hidden="true"/> : <Mic size={16} aria-hidden="true"/>}
    </button>
    {recording && <button type="button" className="dictation-button dictation-cancel" aria-label="Cancel dictation"
      title="Cancel dictation" aria-keyshortcuts="Escape" onClick={cancel}><X size={15} aria-hidden="true" /></button>}
    {status !== "idle" && <span className="screen-reader-only" role="status">{recording ? "Recording" :
      status === "requesting" ? "Requesting microphone access" : "Transcribing"}</span>}
    {message && <span className="dictation-error" role="alert">{message}</span>}
  </span>;
}
