import { ArrowLeft, ChevronRight, CircleCheck, ClipboardCheck, Layers3, RotateCcw } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { LoaderGrid } from "../../ui/LoaderGrid";
import { BidiText } from "../study/BidiText";
import type { EnglishFocusChapter } from "./EnglishFocusLesson";

export function EnglishChapterFinish({ id, chapter, count, motion, celebrate, next, nextLabel, buildingNext, onPractice, onQuiz, onBack }: {
  id: string; chapter: EnglishFocusChapter; count: number; motion: boolean; celebrate: boolean; next?: () => void; nextLabel?: string;
  buildingNext?: boolean; onPractice?: () => void; onQuiz?: () => void; onBack: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => {
    const surface = canvas.current;
    if (!surface || !motion || !celebrate) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches || document.hidden) return;
    let active = true;
    let reset: (() => void) | undefined;
    void import("canvas-confetti").then(({ default: confetti }) => {
      if (!active || reduced.matches || document.hidden) return;
      const fire = confetti.create(surface, { resize: true, disableForReducedMotion: true });
      reset = fire.reset;
      void fire({ particleCount: 34, spread: 78, startVelocity: 23, gravity: .9, ticks: 110,
        colors: ["#174d3b", "#73aa88", "#a5c5e7", "#efc68d"], origin: { x: .53, y: .60 } });
    }).catch(() => {});
    const stop = () => { if (reduced.matches || document.hidden) reset?.(); };
    reduced.addEventListener("change", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      active = false;
      reduced.removeEventListener("change", stop);
      document.removeEventListener("visibilitychange", stop);
      reset?.();
    };
  }, [celebrate, motion]);
  const complete = count === chapter.count;
  return <div className="english-chapter-finish" aria-labelledby={id} data-complete={complete || undefined}>
    {motion && celebrate && <canvas className="english-chapter-confetti" ref={canvas} aria-hidden="true" />}
    <span className="english-chapter-result-glyph" aria-hidden="true">{complete ? <CircleCheck size={30} /> : <Layers3 size={28} />}</span>
    <div><h1 ref={heading} id={id} tabIndex={-1}>{complete ? "Chapter complete" : "You’ve reached the end of the chapter"}</h1>
      <p dir="auto"><BidiText text={chapter.title} />
        {!complete && <> <span aria-hidden="true">·</span> {count} of {chapter.count} lessons finished</>}</p>
    </div>
    <div className="english-chapter-actions">
      {onPractice && <button type="button" className="subtle-button" onClick={onPractice}><RotateCcw size={17} aria-hidden="true" />Practice chapter</button>}
      {onQuiz && <button type="button" className="subtle-button" onClick={onQuiz}><ClipboardCheck size={17} aria-hidden="true" />Chapter quiz</button>}
      {buildingNext && !next && <span className="english-focus-building" role="status"><LoaderGrid />Preparing the next chapter</span>}
    </div>
    <div className="english-focus-dock english-chapter-navigation"><div className="english-focus-controls">
      <button type="button" className="english-chapter-back subtle-button" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" />Back to lesson</button>
      {next && <button type="button" className="english-focus-next" onClick={next}>{nextLabel ?? "Next chapter"}<ChevronRight size={18} aria-hidden="true" /></button>}
    </div></div>
  </div>;
}
