import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";

const GemSmoke = lazy(() => import("@paper-design/shaders-react").then(({ GemSmoke }) => ({ default: GemSmoke })));
const colors = ["#7690d7", "#a5b7ed", "#b7c2fa", "#b8e2e3", "#f8f7f3"];

class FieldFallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

export function DashboardField({ motion, working, engaged }: { motion: boolean; working: boolean; engaged: boolean }) {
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
    function sync() {
      if (visible && !document.hidden && !highContrast.matches) setMounted(true);
      setAnimate(motion && visible && !document.hidden && !reduced.matches && !highContrast.matches);
    }
    function move(event: PointerEvent) {
      if (!motion || reduced.matches || frame || event.pointerType === "touch") return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const bounds = hero!.getBoundingClientRect();
        element!.style.setProperty("--field-x", `${((event.clientX - bounds.left) / bounds.width - .5) * 18}px`);
        element!.style.setProperty("--field-y", `${((event.clientY - bounds.top) / bounds.height - .5) * 14}px`);
      });
    }
    const reset = () => { element.style.removeProperty("--field-x"); element.style.removeProperty("--field-y"); };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    observer.observe(element);
    document.addEventListener("visibilitychange", sync);
    hero.addEventListener("pointermove", move, { passive: true });
    hero.addEventListener("pointerleave", reset);
    reduced.addEventListener("change", sync);
    highContrast.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      reset();
      document.removeEventListener("visibilitychange", sync);
      hero.removeEventListener("pointermove", move);
      hero.removeEventListener("pointerleave", reset);
      reduced.removeEventListener("change", sync);
      highContrast.removeEventListener("change", sync);
    };
  }, [motion]);

  const speed = animate ? working ? .56 : engaged ? .29 : .11 : 0;
  return <div className="dashboard-field" ref={field} data-animated={animate || undefined} data-working={working || undefined}
    data-engaged={engaged || undefined} aria-hidden="true">
    {mounted && <FieldFallback><Suspense fallback={null}>
      <GemSmoke className="dashboard-field-canvas" width="100%" height="100%" shape="metaballs" colors={colors}
        colorBack="#00000000" colorInner="#f8f7f338" speed={speed} frame={64} size={.82} scale={.98}
        innerGlow={.88} outerGlow={.84} innerDistortion={.96} outerDistortion={.88} angle={-29}
        maxPixelCount={530_000} minPixelRatio={1} />
    </Suspense></FieldFallback>}
  </div>;
}
