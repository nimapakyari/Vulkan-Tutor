import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

// A follow-up belongs to the lesson. Keep the same completion checks and move
// the lesson's one navigation control to the end of the current work.
export const LessonEndTarget = createContext<HTMLElement | null>(null);
export function LessonEnd({children}: {children: ReactNode}) {
  const target = useContext(LessonEndTarget);
  return target ? createPortal(children,target) : children;
}
