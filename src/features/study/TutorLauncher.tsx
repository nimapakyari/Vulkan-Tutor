import { Component as AiLoader } from "@/components/ui/ai-loader";
import { openFromButton } from "../../ui/Dialog";

export function TutorLauncher({ open, motion, working, onOpen }: { working: boolean; open: boolean; motion: boolean; onOpen: () => void }) {
  return <button type="button" className="tutor-launch" aria-label="Open lesson tutor" aria-haspopup="dialog"
      aria-expanded={open} aria-hidden={open || undefined} tabIndex={open ? -1 : 0} title="Ask the lesson tutor"
      onClick={event => openFromButton(event, onOpen)}>
      {!open && <AiLoader size="100%" text={working ? "Working" : "Tutor"} working={working} motion={motion} />}
    </button>;
}
