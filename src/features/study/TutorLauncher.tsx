import { Component as AiLoader } from "@/components/ui/ai-loader";
import type { Ref } from "react";
import { openFromButton } from "../../ui/Dialog";
import "./tutorLauncher.css";

export function TutorLauncher({ open, motion, working, onOpen, ref }: {
  working: boolean; open: boolean; motion: boolean; onOpen: () => void; ref?: Ref<HTMLButtonElement>;
}) {
  return <button ref={ref} type="button" className="tutor-launch" aria-label="Ask Vulcan" aria-haspopup="dialog"
      aria-expanded={open} aria-hidden={open || undefined} tabIndex={open ? -1 : 0} title="Ask Vulcan"
      onClick={event => openFromButton(event, onOpen)}>
      {!open && <AiLoader size="100%" text={working ? "Working" : "Vulcan"} working={working} motion={motion} />}
    </button>;
}
