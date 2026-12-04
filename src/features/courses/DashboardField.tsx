import { useEffect, useRef, useState } from "react";
import { div as MotionDiv } from "motion/react-m";
import { BrandGlass } from "../../ui/BrandGlass";

export function DashboardField({ motion, working, engaged, layout }: {
  motion: boolean; working: boolean; engaged: boolean; layout?: "empty" | "library";
}) {
  const field = useRef<HTMLDivElement>(null);
  const [animate, setAnimate] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const element = field.current;
    const hero = element?.parentElement;
    if (!element || !hero) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const highContrast = matchMedia("(forced-colors: active), (prefers-contrast: more)");
    let visible = false;
    let frame = 0;
    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      element?.removeAttribute("data-tracking");
      element?.style.removeProperty("--field-x");
      element?.style.removeProperty("--field-y");
    }
    function sync() {
      const displayed = visible && !document.hidden && !highContrast.matches;
      if (displayed && motion && !reduced.matches) setMounted(true);
      const moving = motion && displayed && !reduced.matches;
      if (!moving) reset();
      setAnimate(moving);
    }
    function move(event: PointerEvent) {
      if (!motion || !visible || document.hidden || reduced.matches || highContrast.matches || frame || event.pointerType === "touch") return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const bounds = hero!.getBoundingClientRect();
        if (!bounds.width || !bounds.height) return;
        element!.setAttribute("data-tracking", "");
        element!.style.setProperty("--field-x", `${((event.clientX - bounds.left) / bounds.width - .5) * 18}px`);
        element!.style.setProperty("--field-y", `${((event.clientY - bounds.top) / bounds.height - .5) * 14}px`);
      });
    }
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    observer.observe(element);
    document.addEventListener("visibilitychange", sync);
    hero.addEventListener("pointermove", move, { passive: true });
    hero.addEventListener("pointerleave", reset);
    reduced.addEventListener("change", sync);
    highContrast.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      reset();
      document.removeEventListener("visibilitychange", sync);
      hero.removeEventListener("pointermove", move);
      hero.removeEventListener("pointerleave", reset);
      reduced.removeEventListener("change", sync);
      highContrast.removeEventListener("change", sync);
    };
  }, [motion]);

  const phase = !animate ? "still" : working ? "working" : engaged ? "engaged" : "idle";
  return <MotionDiv className="dashboard-field" ref={field} layout={Boolean(layout)} layoutDependency={layout}
    data-animated={animate || undefined} data-working={working || undefined}
    data-engaged={engaged || undefined} aria-hidden="true">
    {mounted && <BrandGlass phase={phase} />}
  </MotionDiv>;
}
