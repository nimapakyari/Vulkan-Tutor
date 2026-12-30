import { apiRequest, post } from "../../app/apiClient";
import { normalizeNarration, speechChunks } from "../study/narrationText";
import type { PlaybackVoice, VoiceTone } from "../../../shared/contracts/voice";

export type VoiceCapabilities = {
  canListen: boolean;
  canSpeak: boolean;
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
    .replace(/[`*]|^#{1,6}\s+/gm, "");
  const language = "en-US";
  const text = normalizeNarration(clean, language);
  // Start a long explanation at a natural break. The rest can synthesize
  // while that first clause is playing. Leave short sentences intact.
  const first = text.length > 95 && /^.{26,86}?[.:;,!?](?=\s+.{20})/u.exec(text)?.[0];
  const parts = first ? [first, text.slice(first.length)] : [text];
  return parts.flatMap(part => speechChunks([{ text: part, language }], 240));
}

// Synthesize the first phrase as soon as it arrives, then keep at most
// one decoded phrase ahead. Stopping invalidates even a late decoder.
export function createSpeaker(context: AudioContext, settings: VoiceCapabilities,
  onPlaying: (playing: boolean) => void, onError: () => void,
  clips = new Map<string, AudioBuffer>()) {
  const phrases: ReturnType<typeof spokenPhrases> = [];
  const controller = new AbortController();
  const { signal } = controller;
  let source: AudioBufferSourceNode | undefined;
  let prepared: { clip: AudioBuffer; pause: number } | undefined;
  let resumeAt = 0;
  let fetching = false;
  const output = context.createBiquadFilter();
  output.type = "highshelf";
  output.frequency.value = 2600;
  output.gain.value = settings.playbackTone === "soft" ? -4 : 0;
  output.connect(context.destination);

  function stop() {
    controller.abort();
    phrases.length = 0;
    prepared = undefined;
    if (source) {
      source.onended = null;
      source.stop();
      source.disconnect();
      source = undefined;
      onPlaying(false);
    }
    output.disconnect();
  }

  async function pump() {
    if (signal.aborted) return;
    try {
      if (!source && prepared) {
        if (context.state !== "running") throw new Error("Audio is suspended.");
        const node = context.createBufferSource();
        const { clip, pause } = prepared;
        node.buffer = clip;
        node.playbackRate.value = settings.playbackSpeed;
        node.connect(output);
        node.onended = () => {
          node.disconnect();
          if (signal.aborted) return;
          // Leave space between trimmed clips without adding to a network pause.
          resumeAt = context.currentTime + pause;
          source = undefined;
          if (!prepared) onPlaying(false);
          void pump();
        };
        node.start(Math.max(resumeAt, context.currentTime));
        source = node;
        prepared = undefined;
        onPlaying(true);
      }
      if (fetching || prepared || !phrases.length) return;
      fetching = true;
      const phrase = phrases.shift()!;
      // Only a few recent teacher clips live in RAM. Replaying a short explanation
      // does not need another round trip. Never cache microphone input.
      const key = JSON.stringify([settings.playbackVoice, phrase.language, phrase.text]);
      let clip = clips.get(key);
      if (!clip) {
        const response = await apiRequest("/api/voice/live/speak", {
          ...post(phrase, signal), redirect: "error",
        });
        if (!response.ok) throw new Error("Local speech unavailable.");
        const audio = await response.arrayBuffer();
        signal.throwIfAborted();
        clip = await context.decodeAudioData(audio);
        signal.throwIfAborted();
        if (clip.duration <= 10) {
          if (clips.size >= 3) clips.delete(clips.keys().next().value!);
          clips.set(key, clip);
        }
      }
      fetching = false;
      const pause = /[.!?]["'”’)]?$/.test(phrase.text) ? 0.13 : /[:,;]$/.test(phrase.text) ? 0.055 : 0;
      prepared = { clip, pause };
      void pump();
    } catch {
      if (!signal.aborted) {
        stop();
        onError();
      }
    }
  }

  return {
    speak(text: string) {
      if (signal.aborted) return;
      phrases.push(...spokenPhrases(text));
      void pump();
    },
    stop,
    get playing() { return Boolean(source); },
  };
}
