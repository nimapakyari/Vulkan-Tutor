import { apiRequest } from "../../app/apiClient";
import { offlinePreview } from "../../app/offlinePreview";
import { useCallback, useEffect, useRef, useState } from "react";
import { useVoiceSettings } from "./voiceSettings";
import { speechChunks, type SpokenText } from "./narrationText";
import { isLoopbackVoiceHost, playbackSpeedRange, type VoiceTone } from "../../../shared/contracts/voice";

type Playback = { id?: string; phase: "loading" | "playing" | "error" };
type Delivery = { speed: number; tone: VoiceTone };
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

function browserSpeak({ text, language }: SpokenText, delivery: Delivery, signal: AbortSignal, playing: () => void) {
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
    utterance.rate = delivery.speed;
    utterance.pitch = delivery.tone === "soft" ? .93 : 1;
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
  const plainAudio = useRef<HTMLAudioElement>(null);
  const softAudio = useRef<{ context: AudioContext; element?: HTMLAudioElement }>(null);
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
  useEffect(() => () => {
    const context = softAudio.current?.context;
    softAudio.current = null;
    if (context && context.state !== "closed") void context.close().catch(() => undefined);
  }, []);

  function prepareSoftAudio() {
    if (typeof AudioContext !== "function") return;
    try {
      softAudio.current ??= { context: new AudioContext() };
      const { context } = softAudio.current;
      if (context.state !== "running") void context.resume().catch(() => undefined);
    } catch { /* Playback can use the media element directly. */ }
  }

  function mediaFor(tone: VoiceTone) {
    const soft = softAudio.current;
    if (tone === "soft" && soft?.context.state === "running") {
      if (soft.element) return soft.element;
      try {
        const element = new Audio();
        const filter = soft.context.createBiquadFilter();
        filter.type = "highshelf";
        filter.frequency.value = 2600;
        filter.gain.value = -4;
        soft.context.createMediaElementSource(element).connect(filter).connect(soft.context.destination);
        soft.element = element;
        return element;
      } catch { /* Keep playback available when the browser can't route the audio graph. */ }
    }
    return plainAudio.current ??= new Audio();
  }

  async function serverSpeak(chunk: SpokenText, delivery: Delivery, signal: AbortSignal, playing: () => void, allowFallback: boolean) {
    const response = await apiRequest("/api/speak", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(chunk), signal,
    });
    if (!response.ok) {
      if (allowFallback && response.status >= 500) return false;
      const detail = await response.json().catch(() => null);
      throw new Error(detail?.error || "The selected voice could not play.");
    }
    const blob = await response.blob();
    signal.throwIfAborted();
    const url = URL.createObjectURL(blob);
    const element = mediaFor(delivery.tone);
    audio.current = element;
    audioUrl.current = url;
    try {
      await waitForSpeech(signal, (done, fail) => {
        element.onplaying = playing;
        element.onended = done;
        element.onerror = () => fail();
        element.defaultPlaybackRate = delivery.speed;
        element.src = url;
        element.playbackRate = delivery.speed;
        element.preservesPitch = true;
        void element.play().catch(fail);
      });
    } finally { if (audioUrl.current === url) discardAudio(); }
    return true;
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
      const { playback: voice } = currentSettings;
      const { provider } = voice;
      const localProvider = voice.provider === "http" && isLoopbackVoiceHost(new URL(voice.endpoint).hostname);
      const delivery = { speed: currentSettings.playbackSpeed ?? playbackSpeedRange.default, tone: currentSettings.playbackTone ?? "natural" };
      if (delivery.tone === "soft" && (provider === "http" || (provider === "automatic" && localVoice))) prepareSoftAudio();
      for (const chunk of queue) {
        signal.throwIfAborted();
        const english = chunk.language.split("-")[0] === "en";
        const browser = provider === "browser" || (provider === "automatic" && (!localVoice || !english)) ||
          (voice.provider === "http" && voice.englishOnly && !english);
        if (!browser) {
          try { if (await serverSpeak(chunk, delivery, signal, playing, localProvider)) continue; }
          catch (reason) {
            if (provider === "http" || signal.aborted) throw reason;
          }
        }
        await browserSpeak(chunk, delivery, signal, playing);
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
