export const interactionMotionStyle = `
html[data-any-embedded] :is(.recipe,.vk-scene) {
  --scene-control-gap:var(--space-2);
  --scene-control-row-gap:var(--space-3);
  --scene-gap:var(--space-4);
}
html[data-any-embedded] :is(.recipe,.vk-scene) :is(button,select,input,textarea) {
  max-inline-size:100%;
}
@media (prefers-reduced-motion:no-preference) {
  html:not([data-practice-motion=reduced]) .recipe :is(.reading-line,.headings-line,.word-choices button,
    .voice-phrase,.scope-member,.tense-event,.guitar-score-notes button) {
    transition:background-color 165ms ease,color 165ms ease,box-shadow 200ms var(--ease-out);
  }
  html:not([data-practice-motion=reduced]) .recipe :is(.reading-line[data-evidence-key],.reading-line[aria-pressed=true]) {
    background-image:linear-gradient(to right,var(--primary),var(--primary)); background-size:100% 2px;
    background-repeat:no-repeat; background-position:left bottom; animation:vk-underline 250ms var(--ease-out);
  }
  html:not([data-practice-motion=reduced]) .recipe :is(#lab-tip,#lab-follow-up,#lab-example,.draft-review-feedback,
    #writing-so-far,.writing-drill-feedback,.writing-values,
    #headings-contrast,#scope-suggestion,#voice-model,#tense-model,#register-model,#word-gloss,.lab-revision[open] > p):not([hidden],:empty) {
    animation:vk-ink-in 230ms var(--ease-out) both;
  }
  html:not([data-practice-motion=reduced]) .recipe :is(.guitar-score-notes button[aria-pressed=true],
    .scope-member[aria-pressed=true]) { animation:vk-settle 290ms var(--ease-out); }
  html:not([data-practice-motion=reduced]) .recipe .tense-event[data-in-window] {
    animation:vk-window 230ms var(--ease-out);
  }
  @keyframes vk-window { from { opacity:.42; } }
  @keyframes vk-settle { from { scale:.94; } 60% { scale:1.035; } }
  @keyframes vk-ink-in { from { opacity:.12; translate:0 5px; } }
  @keyframes vk-underline { from { background-size:0% 2px; } }
  html:not([data-practice-motion=reduced]) .recipe .chart-data button {transition:background-color .17s,box-shadow .17s}
  html:not([data-practice-motion=reduced]) .recipe .chart-data button[aria-pressed=true] {animation:vk-settle 230ms var(--ease-out)}
  html:not([data-practice-motion=reduced]) .scene-chart :is(.chart-band,.chart-group .scene-fill) {
    transition:opacity var(--press-duration) var(--ease-out);
  }
  html:not([data-practice-motion=reduced]) :is(.recipe,.vk-scene) :where(button,[role=button]):not(:disabled):active {
    scale:.97;
  }
  html:not([data-practice-motion=reduced]) :is(.recipe,.vk-scene) [data-any-controls] button {
    transition:scale var(--press-duration) var(--ease-spring),background-color var(--press-duration) ease,
      color var(--press-duration) ease,border-color var(--press-duration) ease;
  }
  html:not([data-practice-motion=reduced]) .recipe :is(.quiz-choice-bank,.word-choices,[data-step-choices],.computing-group) button {
    transition:scale 150ms var(--ease-spring),background-color 165ms ease,color 165ms ease,border-color 165ms ease;
  }
  html:not([data-practice-motion=reduced]) .recipe :is(.quiz-choice-bank,.word-choices,[data-step-choices],.computing-group) button:active:not(:disabled) {
    scale:.96;
  }
  html:not([data-practice-motion=reduced]) .recipe :is(#lab-follow-up,.lab-tip,.lab-example,#compose-reply,#compose-example):not([hidden]),
  html:not([data-practice-motion=reduced]) .recipe > [data-any-result][data-feedback-collapse]:not([data-result-empty],[hidden]) {
    animation:vk-diagram-step 210ms var(--ease-out) backwards;
  }
  html:not([data-practice-motion=reduced]) .recipe [id^=diagram-frame-]:not([hidden]) {
    animation:vk-diagram-step 210ms var(--ease-out) backwards;
  }
  html:not([data-practice-motion=reduced]) .recipe :is(#workbench-prediction,#workbench-reading-note):not([hidden],:empty) {
    animation:vk-diagram-step 200ms var(--ease-out) backwards;
  }
  @keyframes vk-diagram-step { from { opacity:.24; translate:0 3px; } }
}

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
  background:var(--ink); color:var(--paper); font:650 var(--text-caption)/1.4 var(--font-ui);
  overflow-wrap:anywhere; transition:opacity var(--press-duration) var(--ease-out);
}
@starting-style { .icon-tooltip:popover-open { opacity:0; } }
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
      let lastHeight: number | undefined;
      let reveal: Animation | undefined;
      const reduce = matchMedia("(prefers-reduced-motion: reduce)");
      function sync() {
        const text = hasText();
        const visual = !text && Array.from(result.querySelectorAll("img,svg,canvas,video,meter,progress,button,input,select,textarea")).some(element =>
          !element.closest(excluded) && getComputedStyle(element).visibility === "visible" && element.getClientRects().length > 0);
        const empty = !text && !visual;
        if (empty) result.setAttribute("data-feedback-collapse", "");
        const wasEmpty = result.hasAttribute("data-result-empty");
        result.toggleAttribute("data-result-empty", empty);
        // WebKit cannot always interpolate auto height. Measure only on feedback changes.
        if (CSS.supports("interpolate-size", "allow-keywords") && wasEmpty !== empty) {
          lastHeight = undefined;
          return;
        }
        const from = reveal?.playState === "running" ? result.getBoundingClientRect().height : lastHeight;
        reveal?.cancel();
        const to = lastHeight = result.getBoundingClientRect().height;
        if (from === undefined || Math.abs(from - to) < 2 || reduce.matches ||
            document.documentElement.dataset.practiceMotion === "reduced" || !result.getClientRects().length) return;
        reveal = result.animate([{ height: from + "px", overflow:"clip" }, { height: to + "px", overflow:"clip" }],
          { duration: to > from ? 230 : 155, easing:"cubic-bezier(.22,1,.36,1)" });
      }
      new MutationObserver(sync).observe(result, { subtree: true, childList: true, characterData: true,
        attributes: true, attributeFilter: ["hidden", "class", "style", "inert", "aria-hidden"] });
      sync();
    }
  });
}

// Serialized into the isolated activity frame alongside the other interaction helpers.
export function installTableMotion(ms: typeof import("./motionDuration.ts").milliseconds, motion: { readonly matches: boolean; addEventListener: MediaQueryList["addEventListener"] }) {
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
    const options = { duration: ms(styles.getPropertyValue("--disclosure-duration"), 200),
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

// Observe only the value cells. Older saved labs rebuild their text nodes on every step.
export function installReadingMotion(motion: Pick<MediaQueryList, "matches">) {
  document.addEventListener("DOMContentLoaded", () => {
    const fields = document.querySelectorAll<HTMLElement>(".workbench-trace dd, #workbench-measured, [data-node-reading]");
    if (!fields.length) return;
    const previous = new Map<Element, string | null>();
    const active = new WeakMap<Element, Animation>();
    const observer = new MutationObserver(records => {
      for (const { target } of records) {
        if (!(target instanceof HTMLElement) || previous.get(target) === target.textContent) continue;
        previous.set(target, target.textContent);
        active.get(target)?.cancel();
        if (motion.matches || !target.textContent || target.closest("[hidden]")) continue;
        active.set(target, target.animate([
          { opacity: .42, translate: "0 4px" },
          { opacity: 1, translate: "0 -1px", offset: .7 },
          { opacity: 1, translate: "0 0" }
        ], { duration: 220, easing: "ease-out" }));
      }
    });
    for (const field of fields) {
      previous.set(field, field.textContent);
      observer.observe(field, { childList: true });
    }
  });
}

// A single reveal on first visibility. Axes, labels and hit targets stay in place.
export function installChartEntrance(motion: Pick<MediaQueryList, "matches" | "addEventListener">) {
  document.addEventListener("DOMContentLoaded", () => {
    if (motion.matches || !window.IntersectionObserver) return;
    const plots = document.querySelectorAll<SVGSVGElement>("svg.scene-chart");
    if (!plots.length) return;
    const active = new Set<Animation>();
    const stop = () => {
      observer.disconnect();
      for (const animation of active) animation.cancel();
      active.clear();
    };
    function reveal(mark: SVGElement, frames: Keyframe[], delay: number) {
      const animation = mark.animate(frames, { duration: 280, delay, fill: "backwards", easing: "cubic-bezier(.23,1,.32,1)" });
      active.add(animation);
      animation.onfinish = animation.oncancel = () => active.delete(animation);
    }
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (motion.matches) continue;
        const axis = target.querySelector<SVGPathElement>(".chart-zero")?.getPointAtLength(0).y;
        target.querySelectorAll<SVGGElement>(".chart-group").forEach((group, index) => {
          for (const bar of group.querySelectorAll<SVGRectElement>("rect.scene-fill")) {
            const origin = axis !== undefined && Math.abs(bar.y.baseVal.value - axis) < .5 ? "center top" : "center bottom";
            reveal(bar, [{ transformBox: "fill-box", transformOrigin: origin, transform: "scaleY(.05)", opacity: .2 },
              { transformBox: "fill-box", transformOrigin: origin, transform: "scaleY(1)" }], Math.min(index, 5) * 32);
          }
        });
        target.querySelectorAll<SVGPolylineElement>("polyline.scene-path").forEach((line, i) => {
          reveal(line, [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)" }], i * 45);
        });
        for (const point of target.querySelectorAll<SVGCircleElement>("circle.scene-fill:not([id])")) {
          reveal(point, [{ opacity: 0 }, { opacity: 1 }], Math.min(145, point.cx.baseVal.value * .33));
        }
      }
    });
    plots.forEach(plot => observer.observe(plot));
    motion.addEventListener("change", stop, { once: true });
    document.addEventListener("pointerdown", stop, { once: true, capture: true });
    document.addEventListener("keydown", stop, { once: true, capture: true });
  });
}
