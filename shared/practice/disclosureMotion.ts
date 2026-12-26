// Runs in both the workspace and the sandbox. Keep this function self-contained.
export function installDisclosureMotion(ms: typeof import("./motionDuration.ts").milliseconds) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const active = new Map<HTMLDetailsElement, { animation: Animation; opening: boolean }>();
  function finish(panel: HTMLDetailsElement) {
    const current = active.get(panel);
    if (!current) return;
    active.delete(panel);
    current.animation.cancel();
    if (!current.opening) panel.open = false;
  }
  reduced.addEventListener("change", () => {
    if (reduced.matches) active.forEach((_, panel) => finish(panel));
  });
  document.addEventListener("click", event => {
    if (event.defaultPrevented || !(event.target instanceof Element) || event.button !== 0 ||
        event.target.closest("button,a,input,select,textarea,[contenteditable]")) return;
    const summary = event.target.closest("summary");
    const panel = summary?.parentElement;
    if (!summary || !(panel instanceof HTMLDetailsElement) || !panel.animate) return;
    const root = document.documentElement;
    if (reduced.matches || root.dataset.workspaceMotion === "reduced" || root.dataset.practiceMotion === "reduced") return;
    event.preventDefault();
    const previous = active.get(panel);
    const opening = previous ? !previous.opening : !panel.open;
    const start = panel.getBoundingClientRect().height;
    previous?.animation.cancel();
    // Keep the content laid out during collapse. Native toggle events and focus still work.
    if (opening) panel.open = true;
    const style = getComputedStyle(panel);
    const px = (value: string) => parseFloat(value) || 0;
    const edges = px(style.paddingTop) + px(style.paddingBottom) + px(style.borderTopWidth) + px(style.borderBottomWidth);
    const offset = style.boxSizing === "border-box" ? 0 : edges;
    const end = opening ? panel.getBoundingClientRect().height : summary.getBoundingClientRect().height + edges;
    const animation = panel.animate(
      { height: [start - offset + "px", end - offset + "px"], overflow: ["clip", "clip"] },
      { duration: ms(style.getPropertyValue(opening ? "--disclosure-duration" : "--press-duration"), opening ? 220 : 150),
        easing: style.getPropertyValue("--ease-out").trim() || "ease-out", fill: "both" });
    active.set(panel, { animation, opening });
    animation.onfinish = () => { if (active.get(panel)?.animation === animation) finish(panel); };
  });
}
