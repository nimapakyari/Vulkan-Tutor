// Serialized into the practice frame with its other offline helpers.
export function installFeedbackMotion(ms: typeof import("./motionDuration.ts").milliseconds) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const regions = [
    ".writing-values", "[data-any-result]", "[data-any-feedback]", "output[aria-live]", "[role=status]:not(.screen-reader-only)",
    "[data-any-figure] figcaption", ".vk-scene-step", ".vk-scene-details",
    ".vk-scene-progress-current", ".vk-scene-chart-note", "[data-histogram-reading]",
  ].join(",");
  let baseline = new Map<HTMLElement, string>();
  let until = 0;
  const shown = new Set<HTMLElement>();
  const animations = new Map<HTMLElement, Animation>();
  const targets = () => document.querySelectorAll<HTMLElement>(regions);
  const signature = (element: HTMLElement) => !element.hidden && element.textContent?.trim() && element.getClientRects().length ?
    (element.innerText ?? element.textContent ?? "").trim().replace(/\s+/gu, " ") : "";

  function arm() {
    if (reduced.matches || !document.body) return;
    baseline = new Map([...targets()].map(element => [element, signature(element)]));
    shown.clear();
    until = performance.now() + 220;
  }

  reduced.addEventListener("change", () => {
    if (!reduced.matches) return;
    until = 0;
    for (const animation of animations.values()) animation.cancel();
    animations.clear();
  });
  document.addEventListener("DOMContentLoaded", () => {
    const rootStyle = getComputedStyle(document.documentElement);
    const easing = rootStyle.getPropertyValue("--ease-out").trim() || "cubic-bezier(.23, 1, .32, 1)";
    const duration = ms(rootStyle.getPropertyValue("--press-duration"), 140);
    const scene = document.querySelector("[data-vulkan-scene]");
    const captions = () => Array.from(scene?.querySelectorAll<HTMLElement>(".vk-scene-step,.vk-scene-progress-current") ?? []);
    const captionText = (element: HTMLElement) => element.textContent?.trim().replace(/\s+/gu, " ");
    let lastCaptions = new Map(captions().map(element => [element, captionText(element)]));
    let wasPlaying = false;
    const observer = new MutationObserver(() => {
      const prompted = performance.now() <= until;
      if (reduced.matches || (!prompted && !scene)) return;
      const stepChanges = new Set<HTMLElement>();
      if (scene) {
        const playing = Boolean(scene.querySelector('#scene-play[data-playing="true"]'));
        const nextCaptions = new Map(captions().map(element => [element, captionText(element)]));
        if (playing || wasPlaying) {
          for (const [element, text] of nextCaptions) {
            if (text && text !== lastCaptions.get(element)) stepChanges.add(element);
          }
        }
        lastCaptions = nextCaptions;
        wasPlaying = playing;
      }
      if (!prompted && !stepChanges.size) return;
      const changed = new Set(stepChanges);
      if (prompted) {
        for (const element of targets()) {
          if (shown.has(element)) continue;
          const text = signature(element);
          if (text && text !== baseline.get(element)) changed.add(element);
        }
      }
      for (const element of changed) {
        shown.add(element);
        if ([...changed].some(other => other !== element && element.contains(other))) continue;
        if (!element.getClientRects().length) continue;
        animations.get(element)?.cancel();
        const frames = stepChanges.has(element)
          ? [{ opacity: .86 }, { opacity: 1 }]
          : [{ opacity: .66, translate: "0 3px" }, { opacity: 1, translate: "none" }];
        const animation = element.animate(frames, { duration, easing });
        animations.set(element, animation);
        const clear = () => { if (animations.get(element) === animation) animations.delete(element); };
        void animation.finished.then(clear, clear);
      }
    });
    // In reduced motion even a busy scene should incur no per-mutation work.
    const observe = () => observer.observe(document.body, {
      childList: true, characterData: true, subtree: true, attributes: true,
      attributeFilter: ["hidden", "aria-hidden", "data-tone", "data-result", "data-playing"],
    });
    if (!reduced.matches) observe();
    reduced.addEventListener("change", () => {
      if (reduced.matches) observer.disconnect();
      else observe();
    });
  });
  document.addEventListener("click", event => {
    if (!event.isTrusted || !(event.target instanceof Element) ||
        event.target.closest(":disabled,[aria-disabled=true],.vk-scene-stage")) return;
    if (event.target.matches("input:is([type=button],[type=submit],[type=checkbox],[type=radio])") ||
        (!event.target.closest("input,textarea,select") &&
          event.target.closest("button,[role=button],[data-any-figure],[data-vulkan-scene]"))) arm();
  }, true);
  document.addEventListener("pointerup", event => {
    if (event.isTrusted && event.button === 0 && event.target instanceof Element &&
        event.target.closest(".vk-scene-stage")) arm();
  }, true);
  document.addEventListener("change", event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    if (event.target.matches("select") ||
        (performance.now() > until && event.target.matches("input[type=checkbox],input[type=radio]"))) arm();
  }, true);
  document.addEventListener("submit", event => {
    if (event.isTrusted && performance.now() > until) arm();
  }, true);
  document.addEventListener("input", event => {
    if (event.isTrusted && event.target instanceof Element &&
        event.target.matches('input:not([type=checkbox],[type=radio]),textarea,[contenteditable="true"]')) until = 0;
  }, true);
  return arm;
}
