import { milliseconds } from "../../../shared/practice/motionDuration";
// Let the child keep its natural size. Only the space it occupies in the page
// animates, so editors and embedded scenes never need to recompute their layout.
export function animatePanelHeight(element: HTMLElement, from: number, to: number) {
  if (!element.animate || document.documentElement.dataset.workspaceMotion === "reduced" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches || Math.abs(from - to) < 3) return;
  const style = getComputedStyle(element);
  return element.animate({ height: [from + "px", to + "px"], overflow: ["clip", "clip"] }, {
    duration: milliseconds(style.getPropertyValue(to > from ? "--disclosure-duration" : "--press-duration"), 180),
    easing: style.getPropertyValue("--ease-out").trim() || "ease-out",
  });
}
