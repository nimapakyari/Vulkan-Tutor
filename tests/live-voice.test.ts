import { afterEach, expect, test, vi } from "vitest";
import { detectUtterances, encodeUtterance } from "../src/features/live/liveSignal";
import { createSpeaker, spokenPhrases } from "../src/features/live/liveSpeech";

const quiet = new Float32Array(320).fill(.001);
const loud = new Float32Array(320).fill(.12);

test("ambient noise and a tap do not interrupt; speech interrupts the tutor in four frames", () => {
  const started = vi.fn(), ended = vi.fn();
  const detector = detectUtterances(started, ended);
  const push = (frame: Float32Array, count: number) => {
    for (let i = 0; i < count; i++) detector.push(frame, true, false);
  };
  push(quiet, 100);
  push(loud, 2);
  push(quiet, 20);
  push(loud, 3);
  expect(started).not.toHaveBeenCalled();
  push(loud, 1);
  expect(started).toHaveBeenCalledTimes(1);
  push(loud, 10);
  push(quiet, 23);
  expect(ended).not.toHaveBeenCalled();
  push(quiet, 1);
  detector.flush();
  expect(ended).toHaveBeenCalledTimes(1);
  expect(ended.mock.calls[0][0]).toHaveLength(28); // includes pre-roll and a short release
});

test("language practice keeps an unfinished sentence through a one-second pause and allows manual finish", () => {
  const started = vi.fn(), ended = vi.fn();
  const detector = detectUtterances(started, ended);
  for (let i = 0; i < 10; i++) detector.push(loud, false, true);
  for (let i = 0; i < 50; i++) detector.push(quiet, false, true);
  expect(ended).not.toHaveBeenCalled();
  detector.push(loud, false, true);
  detector.flush();
  expect(started).toHaveBeenCalledTimes(1);
  expect(ended).toHaveBeenCalledTimes(1);
  expect(ended.mock.calls[0][0]).toHaveLength(61);
});

test.each([16000, 44100, 48000])("encodes %i Hz input to a mono 16 kHz PCM WAV", async rate => {
  const samples = new Float32Array(rate / 50).fill(-1);
  const clip = encodeUtterance([samples, samples], rate);
  const bytes = await clip.arrayBuffer();
  const data = new DataView(bytes);
  expect(clip.type).toBe("audio/wav");
  expect(new TextDecoder().decode(bytes.slice(0,4))).toBe("RIFF");
  expect(data.getUint32(4,true)).toBe(bytes.byteLength - 8);
  expect(data.getUint16(22,true)).toBe(1);
  expect(data.getUint32(24,true)).toBe(16000);
  expect(data.getUint32(40,true)).toBe(1280);
  expect(data.getInt16(44,true)).toBe(-32768);
});

test("English narration reads technical terms and skips raw code and links", () => {
  const phrases = spokenPhrases("**Try** C++ on [this page](https://example.test/).\n```\nprint(0)\n```");
  expect(phrases).toEqual([{ language: "en-US", text: "Try C plus plus on this page." }]);
});

test("live narration distinguishes inline code comparisons and multiplication from formatting", () => {
  const phrases = spokenPhrases("In **C++**, if `items[i] * 2 >= max_size`, return `true`. Otherwise try the next item.");
  expect(phrases.map(part => part.text).join(" ")).toBe(
    "In C plus plus, if items at index i times 2 is at least max size, return true. Otherwise try the next item.");
});

test("technical speech reads common acronyms, percentages and identifiers without changing learner text", () => {
  const text = "Call `getTotal()` in the iOS UI. Compare the APIs at 25%.";
  expect(spokenPhrases(text).map(part => part.text).join(" ")).toBe(
    "Call get Total in the i O S U I. Compare the A P Is at 25 percent.");
});

test("long live directions preserve every word across bounded speech requests", () => {
  const directions = "Read the whole question first, then predict the outcome before you check the result. ".repeat(9).trim();
  const phrases = spokenPhrases(directions);
  expect(phrases.every(part => part.text.length <= 240)).toBe(true);
  expect(phrases.map(part => part.text).join(" ")).toBe(directions);
});

test("a long explanation can begin at a natural break without dropping words", () => {
  const line = "A sorted list lets you rule out half the remaining items: if the middle number is 8, you can skip everything on its right.";
  const parts = spokenPhrases(line).map(item => item.text);
  expect(parts[0]).toBe("A sorted list lets you rule out half the remaining items:");
  expect(parts.join(" ")).toBe(line);
});

afterEach(() => vi.unstubAllGlobals());

test("replay uses a recent teacher clip only for the same speaker and keeps a bounded buffer", async () => {
  const fetcher = vi.fn(async () => new Response(new Uint8Array([0])));
  vi.stubGlobal("fetch", fetcher);
  const clips = new Map<string, AudioBuffer>();
  const context = {
    state: "running",
    createBufferSource: () => ({ start() {}, stop() {}, connect() {}, disconnect() {}, playbackRate: {} }),
    createBiquadFilter: () => ({ connect() {}, disconnect() {}, gain: {}, frequency: {} }),
    decodeAudioData: async () => ({ duration: 2 }),
  };
  async function play(text: string, playbackVoice: "male" | "female" = "female") {
    const speaker = createSpeaker(context as unknown as AudioContext, {
      playbackVoice, canListen: true, canSpeak: true, playbackSpeed: 1, playbackTone: "soft",
    }, vi.fn(), vi.fn(), clips);
    speaker.speak(text);
    await vi.waitFor(() => expect(speaker.playing).toBe(true));
    speaker.stop();
  }
  await play("Include the zero.");
  await play("Include the zero.");
  expect(fetcher).toHaveBeenCalledTimes(1);
  await play("Include the zero.", "male");
  expect(fetcher).toHaveBeenCalledTimes(2);
  await play("Look at this comparison.");
  await play("Try another value.");
  expect(clips.size).toBe(3);
  await play("Include the zero.");
  expect(fetcher).toHaveBeenCalledTimes(5);
});

test("one-clip lookahead respects order and interruption discards even a late decoder", async () => {
  const stop = vi.fn(), start = vi.fn(), failure = vi.fn(), state = vi.fn();
  const fetcher = vi.fn(async () => new Response(new Uint8Array([0])));
  vi.stubGlobal("fetch", fetcher);
  const late = Promise.withResolvers<AudioBuffer>();
  const context = {
    state: "running",
    createBufferSource: () => ({ stop, start, connect() {}, disconnect() {}, playbackRate: {} }),
    createBiquadFilter: () => ({ connect() {}, disconnect() {}, gain: {}, frequency: {} }),
    decodeAudioData: vi.fn().mockResolvedValueOnce({}).mockImplementation(() => late.promise),
  };
  const voice = createSpeaker(context as unknown as AudioContext, {
    canListen: true, canSpeak: true, playbackSpeed: 1, playbackTone: "natural",
  }, state, failure);
  voice.speak("First sentence.");
  voice.speak("Second.");
  voice.speak("Third.");
  await vi.waitFor(() => expect(context.decodeAudioData).toHaveBeenCalledTimes(2));
  expect(voice.playing).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(2);
  voice.stop();
  expect(voice.playing).toBe(false);
  expect(stop).toHaveBeenCalledTimes(1);
  late.resolve({} as AudioBuffer);
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(start).toHaveBeenCalledTimes(1);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(failure).not.toHaveBeenCalled();
});
