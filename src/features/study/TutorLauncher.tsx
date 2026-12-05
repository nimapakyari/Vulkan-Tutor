import { Component as AiLoader } from "@/components/ui/ai-loader";
import type { Ref } from "react";
import { openFromButton } from "../../ui/Dialog";
import "./tutorLauncher.css";

export function TutorLauncher({ open, motion, working, onOpen, ref }: {
  working: boolean; open: boolean; motion: boolean; onOpen: () => void; ref?: Ref<HTMLButtonElement>;
}) {
  return <button ref={ref} type="button" className="tutor-launch" aria-label="Ask Vulkan" aria-haspopup="dialog"
      aria-expanded={open} aria-hidden={open || undefined} tabIndex={open ? -1 : 0} title="Ask Vulkan"
      onClick={event => openFromButton(event, onOpen)}>
      {!open && <>
        <AiLoader size="100%" text="" working={working} motion={motion} />
        <span className="tutor-launch-label" aria-hidden="true">
          <strong>Ask</strong>
          <span>Vulkan</span>
        </span>
      </>}
    </button>;
}
