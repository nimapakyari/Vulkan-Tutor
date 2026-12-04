import { workspaceStorage } from "../app/workspaceStorage";
import { createContext, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { AmbientScore, type Soundscape } from "./ambientScore";

export const OutputMuted = createContext(false);

const soundPreference = "vulkan.workspace-audio";

export function useWorkspaceSound(mode: Soundscape, followPage: boolean) {
  const [enabled, setEnabled] = useState(() => {
    try { return workspaceStorage.getItem(soundPreference) !== "muted"; }
    catch { return true; }
  });
  const score = useRef<AmbientScore | null>(null);

  function startScore() {
    if (score.current) return;
    const AudioEngine = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioEngine) return;
    let context: AudioContext | undefined;
    try {
      context = new AudioEngine();
      score.current = new AmbientScore(mode, context);
      score.current.setMode(mode, followPage);
    } catch { void context?.close().catch(() => {}); }
  }

  useEffect(() => {
    score.current?.setMode(mode, followPage);
    function sync(event?: Event) {
      if (event?.target instanceof Element && event.target.closest(".workspace-sound")) return;
      const audible = enabled && !document.hidden;
      if (audible && event?.isTrusted && (event.type === "pointerup" || event.type === "keydown")) startScore();
      score.current?.setAudible(audible);
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    document.addEventListener("pointerup", sync);
    document.addEventListener("keydown", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      document.removeEventListener("pointerup", sync);
      document.removeEventListener("keydown", sync);
    };
  }, [enabled, mode, followPage]);
  useEffect(() => () => { score.current?.close(); score.current = null; }, []);

  function toggle() {
    const next = !enabled;
    if (next && !document.hidden) {
      startScore();
      score.current?.setAudible(true);
    }
    setEnabled(next);
    try { workspaceStorage.setItem(soundPreference, next ? "enabled" : "muted"); }
    catch { /* The preference still applies for this session. */ }
  }

  return { enabled, toggle };
}

export function SoundButton({ enabled, onClick }: { enabled: boolean; onClick: () => void }) {
  const label = enabled ? "Mute sound" : "Unmute sound";
  return <button className="icon-button workspace-sound glass-surface" data-control="glass" data-glass data-sound-enabled={enabled || undefined} type="button" aria-label={label} title={label} onClick={onClick}>
    <Volume2 className="workspace-sound-on" aria-hidden="true" />
    <VolumeX className="workspace-sound-off" aria-hidden="true" />
  </button>;
}
