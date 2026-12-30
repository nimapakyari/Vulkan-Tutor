import { json } from "../../app/apiClient";
import workletUrl from "./liveMic.js?url&no-inline";
import { detectUtterances, encodeUtterance } from "./liveSignal";

type CaptureEvents = {
  onReady: () => void;
  onSpeechStart: () => void;
  onTranscript: (text: string) => void;
  onProcessing: (pending: boolean) => void;
  onError: (message: string) => void;
  speaking: () => boolean;
  languagePractice: () => boolean;
};

const disconnected = "Microphone disconnected. Reconnect it or type your question.";
const unavailable = "Microphone unavailable. Check your permissions or type instead.";

export function createCapture(context: AudioContext, events: CaptureEvents) {
  const controller = new AbortController();
  const { signal } = controller;
  let active = false;
  let pending = 0;
  let transcript = "";
  let queue = Promise.resolve();

  function fail(message: string) {
    if (signal.aborted) return;
    controller.abort();
    events.onError(message);
  }

  // A learner can continue speaking before the last recognition request
  // finishes. Collect the parts in order and send the combined turn once.
  const detector = detectUtterances(() => {
    active = true;
    events.onSpeechStart();
  }, frames => {
    active = false;
    events.onProcessing(true);
    pending++;
    const audio = encodeUtterance(frames, context.sampleRate);
    queue = queue.then(async () => {
      if (signal.aborted) return;
      const result = await json<{text: string}>("/api/voice/live/transcribe", {
        method: "POST", body: audio, signal, redirect: "error",
      });
      if (signal.aborted) return;
      const text = result.text.replace(/\[(?:blank_audio|silence|music|noise)\]/gi, "").trim();
      if (/[\p{L}\p{N}]/u.test(text)) transcript = (transcript + " " + text).trim();
      pending--;
      if (pending || active) return;
      events.onProcessing(false);
      const message = transcript;
      transcript = "";
      events.onTranscript(message);
    }).catch(() => fail("Local dictation stopped. Check the service or type instead."));
  });

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      const release = () => stream.getTracks().forEach(track => track.stop());
      if (signal.aborted) return release();
      signal.addEventListener("abort", release, { once: true });
      const [track] = stream.getAudioTracks();
      if (!track || track.readyState !== "live") return fail(disconnected);
      track.addEventListener("ended", () => fail(disconnected), { signal });
      track.addEventListener("mute", () => fail("Microphone muted. Unmute it and start again."), { signal });
      await context.audioWorklet.addModule(workletUrl);
      if (signal.aborted) return;
      if (context.state !== "running" || track.muted) return fail(unavailable);

      const source = context.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(context, "vulkan-live-mic");
      signal.addEventListener("abort", () => {
        source.disconnect();
        node.disconnect();
        node.port.close();
      }, { once: true });
      node.onprocessorerror = () => fail(unavailable);
      node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
        if (!signal.aborted) detector.push(data, events.speaking(), events.languagePractice());
      };
      source.connect(node).connect(context.destination);
      events.onReady();
    } catch (reason) {
      fail(reason instanceof DOMException && reason.name === "NotAllowedError"
        ? "Microphone access denied. Allow it in your system settings or type instead." : unavailable);
    }
  }

  return { start, get level() { return detector.level; }, finish: detector.flush, stop: () => controller.abort(), get active() { return active || pending > 0; } };
}
