import { createContext, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { AmbientScore, type Soundscape } from "./ambientScore";

export const OutputMuted = createContext(false);

export function useWorkspaceSound(mode: Soundscape) {
  const [enabled, setEnabled] = useState(false);
  const score = useRef<AmbientScore | null>(null);
  useEffect(() => { score.current?.setMode(mode); }, [mode]);
  useEffect(() => {
    const sync = () => score.current?.setAudible(enabled && !document.hidden);
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [enabled]);
  useEffect(() => () => { score.current?.close(); score.current = null; }, []);

  function toggle() {
    const next = !enabled;
    const AudioEngine = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (next && !score.current && AudioEngine) {
      let context: AudioContext | undefined;
      try { context = new AudioEngine(); score.current = new AmbientScore(mode, context); }
      catch { void context?.close().catch(() => {}); }
    }
    score.current?.setAudible(next && !document.hidden);
    setEnabled(next);
  }

  return { enabled, toggle };
}

export function SoundButton({ enabled, onClick, dashboard = false }: { enabled: boolean; onClick: () => void; dashboard?: boolean }) {
  const label = enabled ? "Mute sound" : "Enable sound";
  return <button className={dashboard ? "icon-button dashboard-sound glass-surface" : "icon-button workspace-sound"}
    data-glass={dashboard || undefined} data-sound-enabled={enabled || undefined} type="button" aria-label={label} title={label} onClick={onClick}>
    {enabled ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
  </button>;
}
