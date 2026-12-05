export const interactionMotionStyle = `
:is(.recipe,[data-vulkan-scene]) [data-practice-disclosure] {
  display:grid; grid-template-rows:0fr; min-block-size:0;
  transition:grid-template-rows var(--press-duration) var(--ease-out);
}
:is(.recipe,[data-vulkan-scene]) [data-practice-disclosure] > :first-child { min-block-size:0; overflow:clip; opacity:0; visibility:hidden;
  transition:opacity var(--press-duration) var(--ease-out), visibility var(--press-duration); }
:is(.recipe,[data-vulkan-scene]) [data-practice-disclosure][data-open] { grid-template-rows:1fr; transition-duration:var(--disclosure-duration); }
:is(.recipe,[data-vulkan-scene]) [data-practice-disclosure][data-open] > :first-child { opacity:1; visibility:visible;
  transition-duration:var(--disclosure-duration), 0s; }
@supports (interpolate-size:allow-keywords) {
  :is(.recipe, [data-vulkan-scene]) details::details-content {
    interpolate-size:allow-keywords; block-size:0; overflow:clip; contain:layout; opacity:0;
    transition:block-size var(--press-duration) var(--ease-out), opacity var(--press-duration) var(--ease-out),
      content-visibility var(--press-duration) allow-discrete;
  }
  :is(.recipe, [data-vulkan-scene]) details[open]::details-content {
    block-size:auto; opacity:1; transition-duration:var(--disclosure-duration);
  }
  .recipe > [data-any-result][data-feedback-collapse] {
    interpolate-size:allow-keywords; block-size:auto; overflow:clip;
    transition:block-size var(--disclosure-duration) var(--ease-out),
      margin-block-start var(--disclosure-duration) var(--ease-out), padding-block var(--disclosure-duration) var(--ease-out),
      background-color var(--press-duration) ease;
  }
  .recipe > [data-any-result][data-result-empty] { transition-duration:var(--press-duration); }
}
.recipe > [data-any-result][data-result-empty] {
  block-size:0; min-block-size:0; margin-block-start:calc(-1 * var(--scene-gap)); padding:0;
  border:0; background:transparent; overflow:clip;
}
.recipe > [data-any-result][data-motion-managed] { align-self:start; }
.recipe[data-figure-panel] > [data-any-result][data-result-empty] { margin-block-start:0; }
.recipe [data-table-sizing] { overflow:clip; }
.icon-tooltip {
  position:fixed; inset:auto; margin:0; pointer-events:none; padding:var(--space-1) var(--space-2);
  max-inline-size:min(16rem,calc(100vw - 12px)); border:0; border-radius:var(--radius-small);
  background:var(--ink); color:var(--on-primary); font:650 var(--text-caption)/1.4 var(--font-ui);
  overflow-wrap:anywhere; transition:opacity var(--press-duration) var(--ease-out);
}
@starting-style { .icon-tooltip:popover-open { opacity:0; } }
html[data-practice-motion=reduced] details::details-content { transition:none; }
@media (prefers-reduced-motion:reduce) { details::details-content { transition:none; } }
`;

export function installEmptyFeedback() {
  document.addEventListener("DOMContentLoaded", () => {
    const excluded = "[hidden],[inert],[aria-hidden=true],.sr-only,.screen-reader-only";
    for (const result of document.querySelectorAll<HTMLElement>(".recipe > [data-any-result]:not([data-motion-managed])")) {
      const range = document.createRange();
      function hasText() {
        // innerText can omit the contents of an already collapsed region in WebKit.
        const text = document.createTreeWalker(result, NodeFilter.SHOW_TEXT);
        for (let node = text.nextNode(); node; node = text.nextNode()) {
          const parent = node.parentElement;
          if (!node.nodeValue?.replace(/[\u200b-\u200f\u2066-\u2069\ufeff]/g, "").trim() ||
              !parent || parent.closest(excluded) || getComputedStyle(parent).visibility !== "visible") continue;
          range.selectNodeContents(node);
          if (range.getClientRects().length > 0) return true;
        }
        return false;
      }
      function sync() {
        const text = hasText();
        const visual = !text && Array.from(result.querySelectorAll("img,svg,canvas,video,meter,progress,button,input,select,textarea")).some(element =>
          !element.closest(excluded) && getComputedStyle(element).visibility === "visible" && element.getClientRects().length > 0);
        const empty = !text && !visual;
        if (empty) result.setAttribute("data-feedback-collapse", "");
        result.toggleAttribute("data-result-empty", empty);
      }
      new MutationObserver(sync).observe(result, { subtree: true, childList: true, characterData: true,
        attributes: true, attributeFilter: ["hidden", "class", "style", "inert", "aria-hidden"] });
      sync();
    }
  });
}

// Serialized into the isolated activity frame alongside the other interaction helpers.
export function installTableMotion(motion: { readonly matches: boolean; addEventListener: MediaQueryList["addEventListener"] }) {
  const surfaces = new Map<HTMLElement, Animation>();
  const moving = new Map<HTMLElement, Animation>();
  const snapshot = (surface: HTMLElement) => new Map(Array.from(surface.querySelectorAll("table"), (table, index) =>
    Array.from(table.querySelectorAll("tbody > tr"), row => {
      const element = row as HTMLTableRowElement;
      return [`${index}:${element.dataset.motionKey ?? element.cells[0]?.textContent?.trim()}`, {
        element, box: element.getBoundingClientRect(), contents: Array.from(element.cells, cell => cell.hidden ? "" : cell.textContent),
      }] as const;
    })).flat());

  motion.addEventListener("change", () => {
    if (!motion.matches) return;
    for (const animation of [...surfaces.values(), ...moving.values()]) animation.cancel();
  });

  function animate(element: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions, active: Map<HTMLElement, Animation>) {
    active.get(element)?.cancel();
    const animation = element.animate(frames, options);
    active.set(element, animation);
    function clear() {
      if (active.get(element) !== animation) return;
      active.delete(element);
      if (active === surfaces) element.removeAttribute("data-table-sizing");
    }
    void animation.finished.then(clear, clear);
  }

  return function updateTable(surface: HTMLElement, update: () => void) {
    if (motion.matches || !surface.getClientRects().length) { update(); return; }
    const styles = getComputedStyle(document.documentElement);
    const options = { duration: Number.parseFloat(styles.getPropertyValue("--disclosure-duration")) || 200,
      easing: styles.getPropertyValue("--ease-out").trim() || "ease-out" };
    const before = snapshot(surface);
    const oldHeight = surface.getBoundingClientRect().height;
    surfaces.get(surface)?.cancel();
    for (const row of before.values()) moving.get(row.element)?.cancel();
    update();
    const after = snapshot(surface);
    const newHeight = surface.getBoundingClientRect().height;
    if (before.size && after.size && Math.abs(oldHeight - newHeight) > 2) {
      surface.setAttribute("data-table-sizing", "");
      animate(surface, [{ height: `${oldHeight}px` }, { height: `${newHeight}px` }], options, surfaces);
    }
    for (const [key, { element, box, contents }] of after) {
      const previous = before.get(key);
      if (!previous) {
        animate(element, [{ opacity: .45, transform: "translateY(-4px)" }, { opacity: 1, transform: "none" }], options, moving);
      } else {
        moving.get(element)?.cancel();
        const offset = previous.box.top - box.top;
        if (Math.abs(offset) > 1) animate(element, [{ transform: `translateY(${offset}px)` }, { transform: "none" }], options, moving);
        for (const [index, cell] of Array.from(element.cells).entries()) {
          if (contents[index] && contents[index] !== previous.contents[index]) {
            animate(cell, [{ opacity: .52 }, { opacity: 1 }], options, moving);
          }
        }
      }
    }
  };
}
