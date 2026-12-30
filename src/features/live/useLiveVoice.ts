import { useQuery } from "@tanstack/react-query";
import { useCallback, useContext, useLayoutEffect, useRef, useState } from "react";
import { isLoopbackVoiceHost } from "../../../shared/contracts/voice";
import { json } from "../../app/apiClient";
import { offlinePreview } from "../../app/offlinePreview";
import { OutputMuted } from "../../ui/WorkspaceSound";
import { createCapture } from "./liveCapture";
import { createSpeaker, type SpeechClip, type VoiceCapabilities } from "./liveSpeech";

type VoiceOptions = {
  onSpeechStart: (wasSpeaking: boolean) => void;
  onTranscript: (text: string) => void;
  languagePractice: boolean;
  active: boolean;
};

type InputState = "off" | "requesting" | "listening" | "capturing" | "transcribing";

export function useLiveVoice(options: VoiceOptions) {
  const { active } = options;
  const muted = useContext(OutputMuted);
  const local = !offlinePreview && typeof window !== "undefined" && isLoopbackVoiceHost(window.location.hostname)
    && typeof AudioContext === "function";
  const { data: services } = useQuery({
    queryKey: ["voice-settings", "live"],
    queryFn: ({signal}) => json<VoiceCapabilities>("/api/voice/live", { signal, redirect: "error" }),
    enabled: active && local, networkMode: "always", retry: false,
  });
  const canListen = Boolean(active && local && services?.canListen && typeof AudioWorkletNode === "function"
    && navigator.mediaDevices?.getUserMedia);
  const canSpeak = Boolean(active && local && services?.canSpeak && !muted);
  const events = useRef(options);
  useLayoutEffect(() => { events.current = options; });
  const audio = useRef<AudioContext | null>(null);
  const mic = useRef<ReturnType<typeof createCapture> | null>(null);
  const clips = useRef(new Map<string, SpeechClip>());
  const speaker = useRef<ReturnType<typeof createSpeaker> | null>(null);
  const [input, setInput] = useState<InputState>("off");
  const [speaking, setSpeaking] = useState(false);
  const [waitingForSpeech, setWaitingForSpeech] = useState(false);
  const playbackLevel = useCallback(() => speaker.current?.level() ?? 0, []);
  const inputLevel = useCallback(() => mic.current?.level ?? 0, []);
  const [error, setError] = useState<string>();

  const interrupt = useCallback(() => {
    speaker.current?.stop();
    speaker.current = null;
  }, []);

  const muteMic = useCallback(() => {
    mic.current?.stop();
    mic.current = null;
    setInput("off");
  }, []);

  const stop = useCallback(() => {
    muteMic();
    interrupt();
    clips.current.clear();
    const context = audio.current;
    audio.current = null;
    if (context && context.state !== "closed") void context.close().catch(() => undefined);
    setError(undefined);
  }, [muteMic, interrupt]);

  useLayoutEffect(() => {
    if (!active) return;
    const hide = () => { if (document.hidden) stop(); };
    window.addEventListener("pagehide", stop);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("pagehide", stop);
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, [active, stop]);
  useLayoutEffect(() => { if (!canSpeak) interrupt(); }, [canSpeak, interrupt]);
  // A preloaded phrase may have been rendered with the old speaker.
  useLayoutEffect(() => { interrupt(); clips.current.clear(); }, [services?.playbackVoice, services?.playbackSpeed, interrupt]);
  useLayoutEffect(() => { if (!canListen) muteMic(); }, [canListen, muteMic]);

  // Called directly from a click for browsers that require audio activation.
  const prepare = useCallback(() => {
    if (!active || !local || document.hidden) return;
    try {
      const current = audio.current ??= new AudioContext({ latencyHint: "interactive" });
      if (current.state !== "running") void current.resume().catch(() => {
        if (audio.current !== current) return;
        stop();
        setError("Audio paused. Start voice again or continue with text.");
      });
      return current;
    } catch { setError("Audio is unavailable. You can continue with text."); }
  }, [active, local, stop]);

  const toggleMic = useCallback(() => {
    if (mic.current) return muteMic();
    if (!canListen) return;
    const context = prepare();
    if (!context) return;
    setError(undefined);
    setInput("requesting");
    mic.current = createCapture(context, {
      speaking: () => Boolean(speaker.current?.playing),
      languagePractice: () => events.current.languagePractice,
      onReady: () => setInput("listening"),
      onSpeechStart() {
        const wasSpeaking = Boolean(speaker.current?.playing);
        interrupt();
        setInput("capturing");
        setError(undefined);
        events.current.onSpeechStart(wasSpeaking);
      },
      onProcessing: pending => setInput(pending ? "transcribing" : "listening"),
      onTranscript(text) {
        if (text) events.current.onTranscript(text);
        else setError("I couldn’t hear that. Try again or type instead.");
      },
      onError(message) {
        muteMic();
        setError(message);
      },
    });
    void mic.current.start();
  }, [canListen, prepare, muteMic, interrupt]);

  const speak = useCallback((text: string) => {
    if (!canSpeak || !services || mic.current?.active || !text.trim()) return;
    const context = prepare();
    if (!context) return;
    speaker.current ??= createSpeaker(context, services, setSpeaking, () => {
      speaker.current = null;
      setError("Local playback stopped. Check your voice settings or follow the text.");
    }, clips.current, setWaitingForSpeech);
    speaker.current.speak(text);
  }, [canSpeak, services, prepare]);

  const finishTurn = useCallback(() => mic.current?.finish(), []);
  return {
    listening: input !== "off" && input !== "requesting", requesting: input === "requesting",
    capturing: input === "capturing", transcribing: input === "transcribing",
    speaking, waitingForSpeech, playbackLevel, inputLevel, canSpeak, canListen, error, toggleMic, stop, interrupt, speak, prepare, finishTurn,
  };
}
