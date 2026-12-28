import { createContext, useContext, useEffect, useId, type MouseEvent, type ReactNode } from "react";
import { LoaderCircle, Square, Volume2, VolumeX } from "lucide-react";
import type { SpokenText } from "./narrationText";
import type { useSpeech } from "./useSpeech";
import "./narration.css";

export const NarrationPlayer = createContext<ReturnType<typeof useSpeech> | undefined>(undefined);
export const NarrationLanguage = createContext<string | undefined>(undefined);

export function selectNarrationBlock(event: MouseEvent<HTMLElement>) {
  if (event.defaultPrevented || !(event.target instanceof Element) ||
      event.target.closest("a,button,input,select,textarea,[role=button]") ||
      window.getSelection()?.isCollapsed === false) return;
  event.currentTarget.focus({ preventScroll: true });
}

export function readNarration(root: Element | null, heading?: Element | null): SpokenText[] {
  if (!root) return [];
  const blocks = [...root.querySelectorAll<HTMLElement>("[data-narration-text]")];
  const start = heading ? blocks.indexOf(heading as HTMLElement) : -1;
  const next = start < 0 ? -1 : blocks.findIndex((element, index) =>
    index > start && /^H[1-6]$/.test(element.tagName) && element.tagName <= heading!.tagName);
  return blocks.slice(Math.max(start, 0), next < 0 ? blocks.length : next)
    .filter(element => !element.closest("[hidden],[inert],[aria-hidden=true]") && element.getClientRects().length > 0)
    .map(element => ({ text: element.dataset.narrationText ?? "", language: element.dataset.narrationLang ?? "en-US" }))
    .filter(({ text }) => text);
}

export function NarrationButton({ label, content, className }: {
  label: string; content: (button: HTMLButtonElement) => SpokenText[]; className?: string;
}) {
  const id = useId();
  const voice = useContext(NarrationPlayer);
  const language = useContext(NarrationLanguage);
  const stop = voice?.stop;
  useEffect(() => () => stop?.(id), [id, stop]);
  const fa = language?.startsWith("fa");
  if (!voice?.narrationEnabled || !language) return null;
  const phase = voice.playback?.id === id ? voice.playback.phase : undefined;
  const active = phase === "loading" || phase === "playing";
  const action = voice.muted ? (fa ? "صدا خاموش است" : "Sound is muted") :
    active ? (fa ? "توقف خواندن" : "Stop reading") : phase === "error" ? (fa ? "تلاش دوباره برای خواندن" : "Retry reading") : label;
  const Icon = voice.muted ? VolumeX : phase === "loading" ? LoaderCircle : active ? Square : Volume2;
  return <button className={["narration-button", className].filter(Boolean).join(" ")} type="button" aria-label={action}
    title={action} aria-description={phase === "error" ? voice.error : undefined} aria-pressed={active} aria-disabled={voice.muted || undefined} data-speech-phase={phase}
    onClick={event => {
      if (voice.muted) return;
      if (active) voice.stop();
      else void voice.narrate(content(event.currentTarget), id);
    }}><Icon size={13} aria-hidden="true" /></button>;
}

export function NarrationParagraph({ text, language, children }: { text: string; language: string; children?: ReactNode }) {
  const locale = useContext(NarrationLanguage);
  const enabled = useContext(NarrationPlayer)?.narrationEnabled && locale;
  return <p className={enabled ? "narrated-block" : undefined} lang={language} dir="auto"
    tabIndex={enabled ? -1 : undefined} data-narration-on-select={enabled ? "" : undefined}
    onClick={enabled ? selectNarrationBlock : undefined}
    data-narration-text={enabled ? text : undefined} data-narration-lang={enabled ? language : undefined}>
    {children ?? text}
    {enabled && <NarrationButton label={enabled.startsWith("fa") ? "خواندن این بند" : "Read this paragraph"}
      content={() => [{ text, language }]} />}
  </p>;
}
