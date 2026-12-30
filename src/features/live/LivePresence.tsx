import { useEffect, useRef, type CSSProperties } from "react";
import type { useLiveVoice } from "./useLiveVoice";

type Voice = ReturnType<typeof useLiveVoice>;
const bars = [.48, .82, 1, .78, .42];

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
    let frame = 0, last = 0, level = 0;
    const tick = (now: number) => {
      if (now - last >= 40) {
        last = now;
        level += (Math.min(1, sample()) - level) * .38;
        node.style.setProperty("--voice-level", String(.25 + level * .75));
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

// No generated HTML. Incomplete emphasis stays plain until the delimiter arrives.
export function TeacherWords({text}: {text:string}) {
  const segments = text.split(/(\*\*[^*\n]+\*\*|==[^=\n]+==|\x60[^\x60\n]+\x60|“[^”\n]+”|"[^"\n]+"|→)/g);
  return <>{segments.map((part,i) => {
    if (!(i % 2)) return part.split(/(\s+)/).map((word,j) =>
      word.trim() ? <span key={i+"-"+j}>{word}</span> : word);
    if (part.startsWith("**")) return <strong key={i}>{part.slice(2,-2)}</strong>;
    if (part.startsWith("==")) return <mark key={i}>{part.slice(2,-2)}</mark>;
    if (part.startsWith("\x60")) return <code key={i}>{part.slice(1,-1)}</code>;
    if (part==="→") return <span key={i} className="lv-arrow">→</span>;
    return <strong key={i}>{part}</strong>;
  })}</>;
}
