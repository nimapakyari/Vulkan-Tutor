import { useId, useLayoutEffect, useRef, useState } from "react";
import { Minus, Plus, Settings2, Check } from "lucide-react";
import { workspaceStorage } from "../app/workspaceStorage";
import { ThemeButton, useDarkMode } from "./WorkspaceTheme";
import "./readingSettings.css";

const tones = ["Ember", "Sage", "Iris", "Ocean"];
function preference(key: string) {
  try { return workspaceStorage.getItem("reading/" + key); } catch { return null; }
}

export function ReadingSettings() {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dark = useDarkMode();
  const [tone, setTone] = useState(() => tones.find(t => t === preference("tone")) ?? tones[0]);
  const [size, setSize] = useState(() => Math.min(135, Math.max(90, Number(preference("size")) || 100)));
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.readingTone = tone;
    root.style.setProperty("--reading-size", size + "%");
    try {
      workspaceStorage.setItem("reading/tone", tone);
      workspaceStorage.setItem("reading/size", String(size));
    } catch { /* Session preferences still apply. */ }
    return () => { delete root.dataset.readingTone; root.style.removeProperty("--reading-size"); };
  }, [size, tone]);
  useLayoutEffect(() => {
    function place() {
      const box = trigger.current?.getBoundingClientRect();
      if (!box || !panel.current) return;
      panel.current.style.setProperty("--anchor-bottom", box.bottom + 8 + "px");
      panel.current.style.setProperty("--anchor-right", innerWidth - box.right + "px");
    }
    const menu = panel.current;
    menu?.addEventListener("beforetoggle", place);
    window.addEventListener("resize", place);
    return () => { menu?.removeEventListener("beforetoggle", place); window.removeEventListener("resize", place); };
  }, []);
  return <>
    <button ref={trigger} type="button" className="icon-button glass-surface" data-glass data-control="glass"
      popoverTarget={id} title="Reading settings" aria-label="Reading settings"><Settings2 size={19} /></button>
    <div className="reading-settings" id={id} ref={panel} popover="auto" role="dialog" aria-label="Reading settings">
      <div>Lesson text<button aria-label="Smaller text" disabled={size <= 90} onClick={() => setSize(size - 5)}><Minus size={16}/></button>
        <output>{size}%</output><button aria-label="Larger text" disabled={size >= 135} onClick={() => setSize(size + 5)}><Plus size={16}/></button></div>
      <div>{dark ? "Dark mode" : "Light mode"}<ThemeButton /></div>
      <div>Palette{tones.map(t => <button key={t} title={t} aria-label={t} data-reading-tone={t}
        aria-pressed={tone === t} onClick={() => setTone(t)}>{tone === t && <Check size={15}/>}</button>)}</div>
    </div>
  </>;
}
