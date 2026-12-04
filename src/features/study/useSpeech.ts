import { apiRequest } from "../../app/apiClient";
import { offlinePreview } from "../../app/offlinePreview";
import { useCallback, useEffect, useRef, useState } from "react";
import { useVoiceSettings } from "./voiceSettings";
import { speechChunks, type SpokenText } from "./narrationText";

type Playback = { id?: string; phase: "loading" | "playing" | "error" };
const abortError = () => new DOMException("Playback stopped.", "AbortError");

function waitForSpeech(signal: AbortSignal, start: (done: () => void, fail: (error?: unknown) => void) => void) {
  return new Promise<void>((resolve, reject) => {
    const stop = () => finish(abortError());
    const finish = (error?: unknown) => {
      signal.removeEventListener("abort", stop);
      if (error) reject(error);
      else resolve();
    };
    if (signal.aborted) { stop(); return; }
    signal.addEventListener("abort", stop, { once: true });
    try { start(() => finish(), error => finish(error ?? new Error("Audio couldn’t play. Try again."))); }
    catch (error) { finish(error); }
  });
}

function browserSpeak({ text, language }: SpokenText, signal: AbortSignal, playing: () => void) {
  return waitForSpeech(signal, (done, fail) => {
    if (!window.speechSynthesis) { fail(new Error("Speech is unavailable in this browser.")); return; }
    const base = language.split("-")[0];
    const candidates = window.speechSynthesis.getVoices().filter(voice =>
      voice.lang.split("-")[0] === base && (!offlinePreview || voice.localService));
    if (offlinePreview && !candidates.length) { fail(new Error("A local browser voice is unavailable for this language.")); return; }
    const exact = candidates.filter(voice => voice.lang.toLowerCase() === language.toLowerCase());
    const preferred = base === "en" && exact.find(voice => /samantha|ava|allison|jenny|zira|aria|google us english/i.test(voice.name));
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    utterance.rate = 0.9;
    utterance.voice = preferred || exact[0] || candidates[0] || null;
    utterance.onstart = playing;
    utterance.onend = done;
    utterance.onerror = () => fail();
    window.speechSynthesis.speak(utterance);
  });
}

export function useSpeech(localVoice: boolean, muted = false) {
  const settings = useVoiceSettings();
  const [error, setError] = useState("");
  const [playback, setPlayback] = useState<Playback>();
  const controller = useRef<AbortController | null>(null);
  const owner = useRef<string>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const audioUrl = useRef<string>(null);

  const discardAudio = useCallback(() => {
    const element = audio.current;
    const url = audioUrl.current;
    if (!element || !url) return;
    element.onplaying = element.onended = element.onerror = null;
    element.pause();
    element.removeAttribute("src");
    URL.revokeObjectURL(url);
    audioUrl.current = null;
  }, []);

  const stop = useCallback((id?: string) => {
    if (id !== undefined && owner.current !== id) return;
    owner.current = null;
    controller.current?.abort();
    controller.current = null;
    discardAudio();
    window.speechSynthesis?.cancel();
    setPlayback(undefined);
  }, [discardAudio]);

  useEffect(() => () => stop(), [stop]);
  useEffect(() => { if (muted) stop(); }, [muted, stop]);

  async function serverSpeak(chunk: SpokenText, signal: AbortSignal, playing: () => void) {
    const response = await apiRequest("/api/speak", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(chunk), signal,
    });
    if (!response.ok) {
      const detail = await response.json().catch(() => null);
      throw new Error(detail?.error || "The selected voice could not play.");
    }
    const blob = await response.blob();
    signal.throwIfAborted();
    const url = URL.createObjectURL(blob);
    const element = audio.current ??= new Audio();
    audioUrl.current = url;
    try {
      await waitForSpeech(signal, (done, fail) => {
        element.onplaying = playing;
        element.onended = done;
        element.onerror = () => fail();
        element.src = url;
        void element.play().catch(fail);
      });
    } finally { if (audioUrl.current === url) discardAudio(); }
  }

  async function narrate(parts: SpokenText[], id?: string) {
    if (muted) return;
    const queue = speechChunks(parts);
    if (!queue.length) return;
    stop();
    setError("");
    const request = new AbortController();
    controller.current = request;
    owner.current = id ?? null;
    const { signal } = request;
    setPlayback({ id, phase: "loading" });
    const playing = () => {
      if (!signal.aborted) setPlayback(current => current?.phase === "playing" ? current : { id, phase: "playing" });
    };
    try {
      const currentSettings = settings.data ?? (await settings.refetch()).data;
      if (!currentSettings) throw new Error("Voice settings couldn’t load. Try again.");
      const provider = currentSettings.playback.provider;
      for (const chunk of queue) {
        signal.throwIfAborted();
        const browser = provider === "browser" || (provider === "automatic" && (!localVoice || !chunk.language.startsWith("en")));
        if (browser) await browserSpeak(chunk, signal, playing);
        else {
          try { await serverSpeak(chunk, signal, playing); }
          catch (reason) {
            if (provider === "http" || signal.aborted) throw reason;
            await browserSpeak(chunk, signal, playing);
          }
        }
      }
      if (controller.current === request) stop();
    } catch (reason) {
      if (signal.aborted || controller.current !== request) return;
      controller.current = null;
      setPlayback({ id, phase: "error" });
      setError(reason instanceof Error ? reason.message : "Audio couldn’t play. Try again.");
    }
  }

  return { error, stop, playback, muted, narrate, speak: (text: string, language = "en-US") => narrate([{ text, language }]),
    clearError: () => setError("") };
}
