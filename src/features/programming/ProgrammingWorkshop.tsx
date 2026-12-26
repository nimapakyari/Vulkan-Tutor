import { milliseconds } from "../../../shared/practice/motionDuration";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";
import { ActivityNext } from "../practice/ActivityFrame";
import "../../ui/programming.css";

const directions = {
  en: { title: "Array lab", steps: ["Guided", "Independent"] },
  fa: { title: "آزمایشگاه آرایه", steps: ["با راهنما", "مستقل"] },
};

export function ProgrammingWorkshop({ activities, language, title, steps, lessonId, motion = true }: {
  activities: ReactNode[]; language: TeachingLanguage; title?: string; steps?: string[]; lessonId?: string; motion?: boolean;
}) {
  const uid = useId();
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const panels = useRef<HTMLDivElement>(null);
  const change = useRef<{ height: number; direction: number }>(null);
  const names = steps ?? directions[language].steps;
  const heading = title ?? (steps ? (language === "fa" ? "تمرین‌های درس" : "Lesson activities") : directions[language].title);

  function choose(index: number) {
    if (index === active) return;
    const height = panels.current?.getBoundingClientRect().height;
    if (height) change.current = { height, direction: (index > active ? 1 : -1) * (language === "fa" ? -1 : 1) };
    setActive(index);
  }

  useLayoutEffect(() => {
    const start = change.current;
    change.current = null;
    const surface = panels.current;
    const panel = surface?.querySelector<HTMLElement>("[role=tabpanel]:not([hidden])");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!start || !surface || !panel || !motion || reduced.matches) return;
    const style = getComputedStyle(surface);
    const duration = milliseconds(style.getPropertyValue("--disclosure-duration"), 200);
    const options = { duration, easing: style.getPropertyValue("--ease-out").trim() || "ease-out" };
    const entry = panel.animate([
      { opacity: .48, transform: `translateX(${start.direction * 6}px)` },
      { opacity: 1, transform: "none" },
    ], options);
    let height = start.height;
    let resizing: Animation | undefined;
    let settled: ReturnType<typeof setTimeout>;
    const finish = () => {
      observer.disconnect();
      clearTimeout(settled);
      resizing?.cancel();
      surface.style.removeProperty("height");
      surface.removeAttribute("data-switching");
    };
    const fit = () => {
      const target = panel.getBoundingClientRect().height;
      if (Math.abs(height - target) < 1) return;
      const current = surface.getBoundingClientRect().height;
      resizing?.cancel();
      height = target;
      surface.style.height = `${target}px`;
      resizing = surface.animate([{ height: `${current}px` }, { height: `${target}px` }], options);
      clearTimeout(settled);
      settled = setTimeout(finish, duration + 180);
    };
    const observer = new ResizeObserver(fit);
    surface.style.height = `${height}px`;
    surface.setAttribute("data-switching", "");
    observer.observe(panel);
    settled = setTimeout(finish, duration + 180);
    fit();
    function reduceMotion() { if (reduced.matches) { entry.cancel(); finish(); } }
    reduced.addEventListener("change", reduceMotion);
    return () => { entry.cancel(); finish(); reduced.removeEventListener("change", reduceMotion); };
  }, [active, motion]);

  return <section className="programming-workshop" lang={language} dir={language === "fa" ? "rtl" : "ltr"} aria-label={heading}>
    <div className="programming-tabs" data-motion={motion ? undefined : "off"} role="tablist" aria-label={heading}>
      {names.map((name, index) => <button key={name} type="button" role="tab" id={uid + "-tab-" + index}
        ref={node => { tabs.current[index] = node; }}
        data-practice-target={lessonId && lessonId + "-activity-" + index}
        aria-controls={uid + "-panel-" + index} aria-selected={index === active} tabIndex={index === active ? 0 : -1}
        onClick={() => choose(index)} onKeyDown={event => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const forward = event.key === (language === "fa" ? "ArrowLeft" : "ArrowRight");
          const next = event.key === "Home" ? 0 : event.key === "End" ? names.length - 1 :
            (index + (forward ? 1 : -1) + names.length) % names.length;
          choose(next);
          tabs.current[next]?.focus();
        }}>{name}</button>)}
    </div>
    <div className="programming-panels" ref={panels}>
      {names.map((name, index) => <div key={name} id={uid + "-panel-" + index} role="tabpanel"
        aria-labelledby={uid + "-tab-" + index} hidden={index !== active}>
        {index === active && <ActivityNext.Provider value={index + 1 < names.length ? () => { choose(index + 1); tabs.current[index + 1]?.focus(); } : undefined}>
          {activities[index]}
        </ActivityNext.Provider>}
      </div>)}
    </div>
  </section>;
}
