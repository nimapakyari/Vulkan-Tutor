import { useEffect, useRef, useState } from "react";
import { json } from "../../app/apiClient";

export function transcribeRecording(audio: Blob, language: string, signal: AbortSignal) {
  return json<{ text: string }>("/api/voice/transcribe?language=" + encodeURIComponent(language), {
    method: "POST", body: audio, signal,
  });
}

export function useVoiceCapture(enabled = true) {
  const starting = useRef(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const lifecycle = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<"idle" | "requesting" | "recording">("idle");
  const [error, setError] = useState("");
  useEffect(() => {
    const current = new AbortController();
    lifecycle.current = enabled ? current : null;
    setStatus("idle");
    setError("");
    return () => {
      current.abort();
      const active = recorder.current;
      if (active?.state === "recording") active.stop();
      active?.stream.getTracks().forEach(track => track.stop());
      recorder.current = null;
    };
  }, [enabled]);

  async function record(onComplete: (audio: Blob) => void) {
    const signal = lifecycle.current?.signal;
    if (!signal || signal.aborted || status !== "idle" || starting.current) return;
    starting.current = true;
    setStatus("requesting");
    setError("");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (signal.aborted) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const active = new MediaRecorder(stream);
      recorder.current = active;
      const chunks: Blob[] = [];
      const finish = () => { if (active.state === "recording") active.stop(); };
      const maximum = window.setTimeout(finish, 60_000);
      active.ondataavailable = event => chunks.push(event.data);
      active.onstop = () => {
        window.clearTimeout(maximum);
        active.stream.getTracks().forEach(track => track.stop());
        if (recorder.current === active) recorder.current = null;
        if (signal.aborted) return;
        setStatus("idle");
        const audio = new Blob(chunks, { type: active.mimeType });
        if (audio.size) onComplete(audio);
        else setError("No audio was recorded. Try again or type your answer.");
      };
      active.onerror = () => {
        if (!signal.aborted) setError("Recording stopped. Try again or type your answer.");
      };
      try { active.start(); }
      catch (reason) { window.clearTimeout(maximum); throw reason; }
      setStatus("recording");
    } catch {
      stream?.getTracks().forEach(track => track.stop());
      if (!signal.aborted) {
        setError("Microphone unavailable. You can type instead.");
        setStatus("idle");
      }
    } finally { starting.current = false; }
  }

  return { status, error, record, stop: () => { if (recorder.current?.state === "recording") recorder.current.stop(); } };
}
