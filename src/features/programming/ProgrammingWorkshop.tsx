import { useId, useRef, useState, type ReactNode } from "react";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";
import "../../ui/programming.css";

const directions = {
  en: { title: "Array lab", steps: ["Guided", "Independent"] },
  fa: { title: "آزمایشگاه آرایه", steps: ["با راهنما", "مستقل"] },
};

export function ProgrammingWorkshop({ activities, language, title }: { activities: ReactNode[]; language: TeachingLanguage; title?: string }) {
  const uid = useId();
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const labels = directions[language];
  return <section className="programming-workshop" lang={language} dir={language === "fa" ? "rtl" : "ltr"} aria-label={title ?? labels.title}>
    <div className="programming-tabs" role="tablist" aria-label={title ?? labels.title}>
      {labels.steps.map((name, index) => <button key={name} type="button" role="tab" id={uid + "-tab-" + index}
        ref={node => { tabs.current[index] = node; }}
        aria-controls={uid + "-panel-" + index} aria-selected={index === active} tabIndex={index === active ? 0 : -1}
        onClick={() => setActive(index)} onKeyDown={event => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index;
          setActive(next);
          tabs.current[next]?.focus();
        }}>{name}</button>)}
    </div>
    {labels.steps.map((name, index) => <div key={name} id={uid + "-panel-" + index} role="tabpanel"
      aria-labelledby={uid + "-tab-" + index} hidden={index !== active}>
      {index === active && activities[index]}
    </div>)}
  </section>;
}
