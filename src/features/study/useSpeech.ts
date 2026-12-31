import { apiRequest } from "../../app/apiClient";
import { offlinePreview } from "../../app/offlinePreview";
import { useCallback, useEffect, useRef, useState } from "react";
import { useVoiceSettings } from "./voiceSettings";
import { groupSpeech, speechChunks, type SpokenText } from "./narrationText";
import { isSupertonic, selectedVoice, supertonicEnglishRate, type PlaybackVoice, type VoiceTone } from "../../../shared/contracts/voice";
import { englishPhrases } from "../live/liveSpeech";

type Playback = { id?: string; phase: "loading" | "playing" | "error" };
type Delivery = { speed: number; tone: VoiceTone; speaker: PlaybackVoice };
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
    const names = delivery.speaker === "male"
      ? /\b(daniel|alex|aaron|fred|guy|david|mark|ryan|tom|oliver|male)\b/i
      : /\b(samantha|ava|allison|jenny|zira|aria|karen|moira|female|google us english)\b/i;
    const preferred = base === "en" && candidates
      .filter(voice => names.test(voice.name))
      .map(voice => ({ voice, score: Number(exact.includes(voice)) +
        (/premium|natural|enhanced|neural/i.test(voice.name) ? 4 : 0) +
        (/daniel|samantha/i.test(voice.name) ? 1 : 0) - (/\bfred\b/i.test(voice.name) ? 3 : 0) }))
      .sort((a, b) => b.score - a.score)[0]?.voice;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    utterance.rate = base === "en" ? .94 : 1;
    utterance.pitch = 1;
    utterance.voice = preferred || exact[0] || candidates[0] || null;
    utterance.onstart = playing;
    utterance.onend = done;
    utterance.onerror = () => fail();
    window.speechSynthesis.speak(utterance);
  });
}

export function useSpeech(localVoice: boolean, muted = false, split?: (part: SpokenText) => SpokenText[]) {
  const settings = useVoiceSettings();
  const narrationEnabled = Boolean(settings.data && settings.data.playback.provider !== "off");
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
  useEffect(() => { if (muted || !narrationEnabled) { stop(); setError(""); } }, [muted, narrationEnabled, stop]);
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
        filter.frequency.value = 3500;
        filter.gain.value = -1.5;
        soft.context.createMediaElementSource(element).connect(filter).connect(soft.context.destination);
        soft.element = element;
        return element;
      } catch { /* Keep playback available when the browser can't route the audio graph. */ }
    }
    return plainAudio.current ??= new Audio();
  }

  async function synthesize(chunk: SpokenText, signal: AbortSignal) {
    const response = await apiRequest("/api/speak", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(chunk), signal,
    });
    if (!response.ok) {
      const detail = await response.json().catch(() => null);
      throw new Error(detail?.error || "The selected voice could not play.");
    }
    return response.blob();
  }

  async function playAudio(blob: Blob, delivery: Delivery, signal: AbortSignal, playing: () => void) {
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
  }

  async function narrate(parts: SpokenText[], id?: string) {
    if (muted || !narrationEnabled) return;
    const configured = settings.data?.playback;
    const chunks = speechChunks(split ? parts.flatMap(split) : parts,
      configured?.provider === "http" && configured.format === "segments" ? 240 : undefined);
    if (!chunks.length) return;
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
      if (provider === "off") { stop(); return; }
      const delivery: Delivery = { speed: 1, tone:"soft", speaker:selectedVoice(currentSettings) };
      if (delivery.tone === "soft" && (provider === "http" || (provider === "automatic" && localVoice))) prepareSoftAudio();
      function useBrowser(chunk: SpokenText) {
        const base = chunk.language.split("-")[0];
        const english = base === "en";
        return provider === "browser" || (provider === "automatic" && (!localVoice || !english)) ||
          (voice.provider === "http" && ((voice.englishOnly && !english) ||
            (voice.languages && !voice.languages.includes(base))));
      }
      const groups: (SpokenText & { segments?: SpokenText[] })[] = voice.provider === "http" && voice.format === "segments"
        ? groupSpeech(chunks, chunk => !useBrowser(chunk) &&
          !(currentSettings.englishModel === "kokoro" && isSupertonic(voice) && /^en\b/.test(chunk.language))) : chunks;
      const supertonic = isSupertonic(voice);
      const queue = supertonic ? groups.flatMap(chunk => !chunk.segments && /^en\b/.test(chunk.language)
        ? englishPhrases(chunk.text, chunk.language) : [chunk]) : groups;
      // Prepare at most one upcoming phrase while the current voice plays.
      const prepare = (chunk?: SpokenText) => chunk && !useBrowser(chunk)
        ? synthesize(chunk, signal).then(blob => ({ blob }), (error: unknown) => ({ error })) : undefined;
      let pending = prepare(queue[0]);
      for (const [index, chunk] of queue.entries()) {
        const audio = await pending;
        signal.throwIfAborted();
        pending = prepare(queue[index + 1]);
        if (audio) {
          try {
            if ("error" in audio) throw audio.error;
            const paced = supertonic && /^en\b/.test(chunk.language)
              ? { ...delivery, speed: supertonicEnglishRate } : delivery;
            await playAudio(audio.blob, paced, signal, playing);
            continue;
          } catch (reason) {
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

  return { error, stop, playback, muted, narrationEnabled, narrate, speak: (text: string, language = "en-US") => narrate([{ text, language }]),
    clearError: () => setError("") };
}
