import { apiRequest, post } from "../../app/apiClient";
import { normalizeNarration } from "../study/narrationText";
import type { PlaybackVoice, VoiceTone } from "../../../shared/contracts/voice";

export type VoiceCapabilities = {
  canListen: boolean;
  canSpeak: boolean;
  englishModel?: "supertonic" | "kokoro";
  playbackVoice?: PlaybackVoice;
  playbackSpeed: number;
  playbackTone: VoiceTone;
};

const operators: Record<string, string> = {
  "===": "strictly equals", "!==": "does not strictly equal", "==": "equals", "!=": "does not equal",
  "=>": "maps to", "->": "points to",
  "<=": "is at most", ">=": "is at least", ">": "is greater than", "<": "is less than", "=": "equals",
  "+=": "increases by", "-=": "decreases by", "*": "times", "/": "divided by", "&&": "and", "||": "or",
};

function readExpression(raw: string) {
  return raw.replace(/\b([a-zA-Z_$][\w$]*)\(\)/g, "$1")
    .replace(/!==|===|=>|->|==|!=|<=|>=|\+=|-=|&&|\|\||[><=*/]/g, symbol => " " + operators[symbol] + " ")
    .replace(/(\w)_(?=\w)/g, "$1 ")
    .replace(/([a-z])([A-Z])/g, "$1 $2");
}

export function spokenPhrases(raw: string) {
  const clean = raw.replace(/```[\s\S]*?(?:```|$)/g, " ")
    .replace(/!?(?:\[([^\]]+)\])\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/`([^`\n]+)`/g, (_, expression: string) => readExpression(expression))
    .replace(/→/g," becomes ").replace(/⇒/g," implies ").replace(/≠/g," is not equal to ")
    .replace(/==([^=\n]+)==/g,"$1")
    .replace(/[`*]|^#{1,6}\s+/gm, "");
  return englishPhrases(normalizeNarration(clean, "en-US"));
}

// Favor complete sentences over commas, especially in the opening phrase.
// The first request stays short so later clauses can render during playback.
export function englishPhrases(text: string, language = "en-US") {
  const phrases: { text: string; language: string }[] = [];
  let remaining = text.trim();
  while (remaining) {
    // A very short opening buys less time to render the next sentence.
    const previous = phrases.at(-1);
    const limit = previous ? Math.max(70, Math.min(180, previous.text.length * 2)) : 95;
    if (remaining.length <= limit) {
      phrases.push({ text: remaining, language });
      break;
    }
    const head = remaining.slice(0, limit + 1);
    let boundary = 0;
    for (const match of head.matchAll(/[.?!]["’”)]?(?=\s)/g)) {
      const end = match.index + match[0].length;
      if (end < 18 || /\b(?:Dr|Mrs?|Ms|Prof|e\.g|i\.e|[A-Z])\.$/.test(head.slice(0, end))) continue;
      boundary = end;
      break;
    }
    if (!boundary) boundary = /^.{26,}?[:;,](?=\s)/u.exec(head)?.[0].length ?? 0;
    if (!boundary) {
      // A sentence slightly over budget sounds better in one breath.
      if (remaining.length <= limit + 36) {
        phrases.push({ text: remaining, language });
        break;
      }
      boundary = head.lastIndexOf(" ");
      if (boundary < 1) boundary = /[\uD800-\uDBFF]/.test(head[limit - 1]) ? limit - 1 : limit;
    }
    phrases.push({ text: remaining.slice(0, boundary), language });
    remaining = remaining.slice(boundary).trimStart();
  }
  return phrases;
}

export type SpeechClip = AudioBuffer | Blob;

// A media element can change tempo while preserving pitch. A buffer source
// cannot, so play at the original rate on hosts without this capability.
function tempoPlayer(context: AudioContext, output: AudioNode, speed: number) {
  if (speed === 1 || typeof Audio !== "function" || !context.createMediaElementSource) return;
  try {
    const element = new Audio();
    if (!("preservesPitch" in element)) return;
    const link = context.createMediaElementSource(element);
    link.connect(output);
    element.preservesPitch = true;
    element.defaultPlaybackRate = speed;
    let url = "";
    function clear() {
      element.onended = element.onplaying = null;
      element.pause();
      element.removeAttribute("src");
      if (url) URL.revokeObjectURL(url);
      url = "";
    }
    return {
      async play(blob: Blob, begin: () => void, end: () => void) {
        element.src = url = URL.createObjectURL(blob);
        element.playbackRate = speed;
        element.onplaying = begin;
        element.onended = () => { clear(); end(); };
        try { await element.play(); }
        catch (error) { clear(); throw error; }
      },
      stop() { clear(); link.disconnect(); },
    };
  } catch { return; }
}

// Synthesize the first phrase as soon as it arrives, then keep at most
// one clip ahead. Stopping invalidates even a late decoder.
export function createSpeaker(context: AudioContext, settings: VoiceCapabilities,
  onPlaying: (playing: boolean) => void, onError: () => void,
  clips = new Map<string, SpeechClip>(), onWaiting?: (value: boolean) => void) {
  const phrases: ReturnType<typeof spokenPhrases> = [];
  const controller = new AbortController();
  const { signal } = controller;
  let source: AudioBufferSourceNode | undefined;
  let prepared: { clip: SpeechClip; pause: number } | undefined;
  let resumeAt = 0;
  let fetching = false;
  let active = false;
  let playing = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const output = context.createBiquadFilter();
  output.type = "highshelf";
  output.frequency.value = 3500;
  output.gain.value = settings.playbackTone === "soft" ? -1.5 : 0;
  output.connect(context.destination);
  const player = tempoPlayer(context, output, settings.playbackSpeed);
  let meter: AnalyserNode | undefined;
  const samples = new Float32Array(512);

  function level() {
    if (!playing || !context.createAnalyser) return 0;
    if (!meter) {
      meter = context.createAnalyser();
      meter.fftSize = samples.length;
      output.connect(meter);
    }
    meter.getFloatTimeDomainData(samples);
    let energy = 0;
    for (const sample of samples) energy += sample * sample;
    return Math.min(1, Math.sqrt(energy / samples.length) * 6);
  }

  function stop() {
    if (signal.aborted) return;
    controller.abort();
    clearTimeout(timer);
    phrases.length = 0;
    prepared = undefined;
    if (source) {
      source.onended = null;
      source.stop();
      source.disconnect();
      source = undefined;
    }
    player?.stop();
    output.disconnect();
    meter?.disconnect();
    playing = false;
    onPlaying(false);
    onWaiting?.(false);
  }

  function fail() {
    if (!signal.aborted) {
      stop();
      onError();
    }
  }

  async function play(clip: SpeechClip, pause: number) {
    if (signal.aborted) return;
    function begin() {
      if (signal.aborted) return;
      playing = true;
      onWaiting?.(false);
      onPlaying(true);
    }
    function end() {
      if (signal.aborted) return;
      source?.disconnect();
      source = undefined;
      active = false;
      resumeAt = context.currentTime + pause;
      if (!prepared) {
        playing = false;
        onPlaying(false);
        onWaiting?.(fetching || phrases.length > 0);
      }
      void pump();
    }
    if (context.state !== "running") throw new Error("Audio is suspended.");
    if (clip instanceof Blob) {
      if (player) {
        try { await player.play(clip, begin, end); return; }
        catch { signal.throwIfAborted(); } // Some WebViews restrict media autoplay.
      }
      clip = await context.decodeAudioData(await clip.arrayBuffer());
      signal.throwIfAborted();
    }
    const node = context.createBufferSource();
    node.buffer = clip;
    node.connect(output);
    node.onended = end;
    source = node;
    node.start();
    begin();
  }

  async function pump() {
    if (signal.aborted) return;
    try {
      if (!active && prepared) {
        const { clip, pause } = prepared;
        prepared = undefined;
        active = true;
        const wait = resumeAt - context.currentTime;
        const begin = () => void play(clip, pause).catch(fail);
        if (wait > 0) timer = setTimeout(begin, wait * 1000);
        else begin();
      }
      if (fetching || prepared || !phrases.length) return;
      fetching = true;
      const phrase = phrases.shift()!;
      // Only a few recent teacher clips live in RAM. Never cache microphone input.
      const key = JSON.stringify([settings.englishModel, settings.playbackVoice, phrase.language, phrase.text]);
      let clip = clips.get(key);
      if (!clip) {
        const response = await apiRequest("/api/voice/live/speak", {
          ...post(phrase, signal), redirect: "error",
        });
        if (!response.ok) throw new Error("Local speech unavailable.");
        clip = player ? await response.blob() : await context.decodeAudioData(await response.arrayBuffer());
        signal.throwIfAborted();
        if (clip instanceof Blob ? clip.size <= 1_000_000 : clip.duration <= 10) {
          if (clips.size >= 3) clips.delete(clips.keys().next().value!);
          clips.set(key, clip);
        }
      }
      fetching = false;
      const pause = /[.!?]["'”’)]?$/.test(phrase.text) ? 0.21 : /[:,;]$/.test(phrase.text) ? 0.085 : 0;
      prepared = { clip, pause };
      void pump();
    } catch { fail(); }
  }

  return {
    speak(text: string) {
      if (signal.aborted) return;
      const next = spokenPhrases(text);
      if (!next.length) return;
      if (!playing) onWaiting?.(true);
      phrases.push(...next);
      void pump();
    },
    stop, level,
    get playing() { return playing; },
  };
}
