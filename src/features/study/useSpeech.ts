import { apiRequest } from "../../app/apiClient";
import { offlinePreview } from "../../app/offlinePreview";
import { useRef, useState } from "react";
import { useVoiceSettings } from "./voiceSettings";

export function useSpeech(localVoice: boolean, muted = false) {
  const provider = useVoiceSettings().data?.playback.provider ?? "automatic";
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const audio = useRef<{ element: HTMLAudioElement; url: string } | null>(null);

  function discardAudio() {
    if (!audio.current) return;
    audio.current.element.pause();
    URL.revokeObjectURL(audio.current.url);
    audio.current = null;
  }

  function stop() {
    controller.current?.abort();
    controller.current = null;
    discardAudio();
    window.speechSynthesis?.cancel();
  }

  function browserSpeak(text: string, language: string, signal: AbortSignal) {
    if (!window.speechSynthesis) throw new Error("Speech unavailable");
    const voices = window.speechSynthesis.getVoices();
    const base = language.split("-")[0];
    const candidates = voices.filter((voice) => voice.lang.split("-")[0] === base && (!offlinePreview || voice.localService));
    if (offlinePreview && !candidates.length) throw new Error("Offline speech unavailable");
    const preferred = base === "en" && candidates.find((voice) => /samantha|ava|allison|jenny|zira|aria|google us english/i.test(voice.name));
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    utterance.rate = 0.9;
    utterance.voice = preferred || candidates.find((voice) => voice.lang === language) || candidates[0] || null;
    utterance.onerror = () => {
      if (signal.aborted) return;
      setError("Audio couldn’t play. Try again.");
    };
    window.speechSynthesis.speak(utterance);
  }

  async function speak(text: string, language = "en-US") {
    if (muted || !text.trim()) return;
    stop();
    setError("");
    const playback = new AbortController();
    controller.current = playback;
    try {
      if (provider === "browser" || (provider === "automatic" && (!localVoice || language.split("-")[0] !== "en"))) return browserSpeak(text, language, playback.signal);
      const response = await apiRequest("/api/speak", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language }), signal: playback.signal,
      });
      if (!response.ok) {
        const detail = await response.json().catch(() => null);
        throw new Error(detail?.error || "The selected voice could not play.");
      }
      const blob = await response.blob();
      if (playback.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const element = new Audio(url);
      audio.current = { element, url };
      element.onended = stop;
      await element.play();
    } catch (reason) {
      if (playback.signal.aborted) return;
      discardAudio();
      if (provider === "http") {
        setError(reason instanceof Error ? reason.message : "The selected voice could not play.");
        return;
      }
      try { browserSpeak(text, language, playback.signal); }
      catch { setError("Audio couldn’t play. Try again."); }
    }
  }

  return { error, stop, speak, clearError: () => setError("") };
}
