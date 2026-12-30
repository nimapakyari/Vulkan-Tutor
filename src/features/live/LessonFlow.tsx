import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

// A follow-up belongs to the lesson. Keep the same completion checks and move
// the lesson's one navigation control to the end of the current work.
export const LessonEndTarget = createContext<HTMLElement | null>(null);
export function LessonEnd({children}: {children: ReactNode}) {
  const target = useContext(LessonEndTarget);
  return target ? createPortal(children,target) : children;
}

type Slot = (el:HTMLDivElement | null)=>void;
export const TeacherSlot = createContext<Slot | null>(null);
export const ExerciseSlot = createContext<Slot | null>(null);

// The live tutor and authored material use the very same column tracks.
// Leave the original work mounted so drafts and running frames survive detours.
export function LessonSlot({exercise=false}:{exercise?:boolean}) {
  const mount = useContext(exercise ? ExerciseSlot : TeacherSlot);
  return mount ? <div ref={mount} className={exercise ? "lesson-live-task" : "lesson-turn"} /> : null;
}
