import { useEffect, useRef, type CSSProperties } from "react";
import type { useLiveVoice } from "./useLiveVoice";

type Voice = ReturnType<typeof useLiveVoice>;
const bars = [.36, .59, .87, .65, 1, .7, .82, .46, .32];

export function LivePresence({ voice, busy, audible }: { voice: Voice; busy: boolean; audible: boolean }) {
  const meter = useRef<HTMLSpanElement>(null);
  const state = voice.capturing ? "input" : voice.speaking ? "output" :
    voice.transcribing || voice.requesting || voice.waitingForSpeech || busy ? "pending" :
    voice.listening ? "ready" : audible ? "enabled" : "off";
  const label = {
    input: "Hearing you", output: "Vulkan is speaking", pending: voice.transcribing ? "Transcribing" :
      voice.requesting ? "Connecting microphone" : voice.waitingForSpeech ? "Preparing audio" : "Preparing reply",
    ready: "Microphone on", enabled: "Teacher audio on", off: "",
  }[state];
  const sample = state === "input" ? voice.inputLevel : state === "output" ? voice.playbackLevel : null;

  useEffect(() => {
    const node = meter.current;
    if (!node || !sample) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0, last = 0;
    const tick = (now: number) => {
      if (now - last >= 40) {
        last = now;
        node.style.setProperty("--voice-level", String(.23 + sample() * .77));
      }
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      node.style.removeProperty("--voice-level");
      if (!reduced.matches && document.documentElement.dataset.workspaceMotion !== "reduced") frame = requestAnimationFrame(tick);
    };
    sync();
    reduced.addEventListener("change",sync);
    return () => {
      reduced.removeEventListener("change",sync);
      cancelAnimationFrame(frame);
      node.style.removeProperty("--voice-level");
    };
  },[sample]);

  return <span className="lv-presence" data-state={state} ref={meter} title={label || undefined} role="status">
    <span className="lv-assist">{label}</span>
    {bars.map((scale,i)=><i aria-hidden key={i} style={{ "--bar": scale, animationDelay: (i * 70 - 600)+"ms" } as CSSProperties}/>)}
  </span>;
}

// Keep punctuation and whitespace intact so that saving a selection or
// asking about part of an example still uses the original text.
export function TeacherWords({text}: {text:string}) {
  return <>{text.split(/(“[^”\n]+”|"[^"\n]+")/g).map((part,i) =>
    i % 2 ? <strong key={i}>{part}</strong> : part.split(/(\s+)/).map((word,j) =>
      word.trim() ? <span key={i+"-"+j}>{word}</span> : word
    )
  )}</>;
}
