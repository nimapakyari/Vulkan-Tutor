import { useEffect, useRef } from "react";

export function useGlassChrome(studying: boolean) {
  const shell = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = shell.current;
    if (!root) return;
    const pointer = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    let lit: HTMLElement | null = null;
    let frame = 0;
    function clear() {
      cancelAnimationFrame(frame);
      lit?.removeAttribute("data-lit");
      lit = null;
    }
    function move(event: PointerEvent) {
      if (!pointer.matches || event.pointerType === "touch") return;
      const next = event.target instanceof Element
        ? event.target.closest<HTMLElement>("[data-glass]") : null;
      if (next !== lit) {
        clear();
        lit = next;
      }
      if (!next) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = next.getBoundingClientRect();
        next.style.setProperty("--light-x", `${event.clientX - box.left}px`);
        next.style.setProperty("--light-y", `${event.clientY - box.top}px`);
        next.setAttribute("data-lit", "");
      });
    }

    root.addEventListener("pointermove", move, { passive: true });
    root.addEventListener("pointerleave", clear);
    pointer.addEventListener("change", clear);
    return () => {
      clear();
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", clear);
      pointer.removeEventListener("change", clear);
    };
  }, []);

  useEffect(() => {
    const overlay = dock.current;
    const root = shell.current;
    if (!studying || !root || !overlay) return;
    const update = () => {
      root.style.setProperty("--dock-height", `${overlay.offsetHeight}px`);
    };
    const observer = new ResizeObserver(update);
    update();
    observer.observe(overlay);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--dock-height");
    };
  }, [studying]);

  useEffect(() => {
    const root = shell.current;
    const viewport = window.visualViewport;
    if (!root || !viewport) return;
    let frame = 0;
    const update = () => {
      const typing = document.activeElement?.matches(
        '.dialog[open] :is(textarea, input:not([type=checkbox],[type=radio],[type=range],[type=file],[type=button],[type=submit]), [contenteditable=true])');
      if (typing && viewport.scale === 1 && root.clientHeight - viewport.height > 75) {
        root.style.setProperty("--keyboard-viewport-height", `${Math.round(viewport.height)}px`);
      } else if (!typing || viewport.scale !== 1 || window.innerHeight - viewport.height < 75) {
        root.style.removeProperty("--keyboard-viewport-height");
      }
    };
    const afterFocus = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    viewport.addEventListener("resize", update);
    root.addEventListener("focusin", update);
    root.addEventListener("focusout", afterFocus);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", update);
      root.removeEventListener("focusin", update);
      root.removeEventListener("focusout", afterFocus);
      root.style.removeProperty("--keyboard-viewport-height");
    };
  }, []);

  return { shell, dock };
}
