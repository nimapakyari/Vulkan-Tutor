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
    if (!element) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const highContrast = matchMedia("(forced-colors: active), (prefers-contrast: more)");
    let visible = false;
    function sync() {
      const displayed = visible && !document.hidden && !highContrast.matches;
      const moving = motion && displayed && !reduced.matches;
      setAnimate(moving);
    }
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    observer.observe(element);
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    highContrast.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
      highContrast.removeEventListener("change", sync);
    };
  }, [motion]);

  // Don't start the shader's async texture load during transient navigation.
  // WebKit can cancel the load on reload before the shader has mounted.
  useEffect(() => {
    if (mounted || !animate) return;
    const timer = window.setTimeout(() => setMounted(true), 250);
    return () => window.clearTimeout(timer);
  }, [animate, mounted]);

  const phase = !animate ? "still" : working ? "working" : engaged ? "engaged" : "idle";
  return <MotionDiv className="dashboard-field" ref={field} layout={Boolean(layout)} layoutDependency={layout}
    data-animated={animate || undefined} data-working={working || undefined}
    data-engaged={engaged || undefined} aria-hidden="true">
    {mounted && <BrandGlass phase={phase} />}
  </MotionDiv>;
}
