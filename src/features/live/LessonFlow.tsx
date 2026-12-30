import { createContext, useContext, useLayoutEffect, useRef, useState } from "react";
import { workspaceStorage } from "../../app/workspaceStorage";

type Slot = (el:HTMLDivElement | null)=>void;
export const TeacherSlot = createContext<Slot | null>(null);
export const ExerciseSlot = createContext<Slot | null>(null);

// The live tutor and authored material use the very same column tracks.
// Leave the original work mounted so drafts and running frames survive detours.
export function LessonSlot({exercise=false}:{exercise?:boolean}) {
  const mount = useContext(exercise ? ExerciseSlot : TeacherSlot);
  return mount ? <div ref={mount} className={exercise ? "lesson-live-task" : "lesson-turn"} /> : null;
}

const splitKey = "lesson/reading-width";
const clamp = (n:number) => Math.min(67,Math.max(34,Math.round(n)));

export function LessonDivider() {
  const active = useContext(TeacherSlot);
  const handle = useRef<HTMLDivElement>(null);
  const [width,setWidth] = useState(()=>clamp(Number(workspaceStorage.getItem(splitKey)) || 56));
  useLayoutEffect(()=>{
    const row = handle.current?.parentElement;
    const pane = row?.closest<HTMLElement>(".lesson-pane");
    if (!row || !pane) return;
    const observer = new ResizeObserver(([entry])=>{
      row.style.setProperty("--track-height",entry.contentRect.height+"px");
    });
    observer.observe(pane);
    return ()=>{observer.disconnect(); row.style.removeProperty("--track-height");};
  },[active]);
  useLayoutEffect(()=>{
    const row=handle.current?.parentElement;
    if (!row) return;
    row.style.setProperty("--reading-share",width+"%");
    return ()=>{row.style.removeProperty("--reading-share");};
  },[width,active]);
  if (!active) return null;
  function change(n:number) {
    setWidth(clamp(n));
    workspaceStorage.setItem(splitKey,String(clamp(n)));
  }
  return <div ref={handle} role="separator" aria-label="Reading width" aria-orientation="vertical"
    aria-valuemin={34} aria-valuemax={67} aria-valuenow={width} tabIndex={0} className="lesson-divider"
    onDoubleClick={()=>change(56)}
    onKeyDown={event=>{
      const next = {ArrowLeft:width-2,ArrowRight:width+2,Home:34,End:67,Enter:56}[event.key];
      if(next!==undefined){ event.preventDefault(); change(next); }
    }}
    onPointerDown={event=>{
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event=>{
      if(!event.currentTarget.hasPointerCapture(event.pointerId))return;
      const rect=event.currentTarget.parentElement!.getBoundingClientRect();
      setWidth(clamp((event.clientX-rect.left)*100/rect.width));
    }}
    onLostPointerCapture={()=>change(width)}/>;
}
