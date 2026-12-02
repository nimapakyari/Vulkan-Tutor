// Serialized into the activity frame. Author styles and host styles stay inside the frame.
export function installActivityContrast() {
  const control = 'button,input:not([type="hidden"]),select,textarea,[role="button"],[role="tab"],[role="option"],[role="switch"],[role="checkbox"],[role="radio"]';
  const text = 'p,span,strong,em,small,label,li,th,td,h1,h2,h3,h4,output,[role="status"],[role="alert"]';
  const selected = '[aria-pressed="true"],[aria-selected="true"],[aria-checked="true"],[data-state="active"],[data-state="checked"]';
  const adjusted = 'data-any-contrast';
  const surface = 'data-any-surface';
  const muted = 'data-any-disabled';
  const selectors = control + "," + text;
  const attributes = [adjusted, surface, muted];
  const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!probe) return;

  function rgb(value: string): number[] | null {
    if (value.startsWith("#") && value.length === 7) {
      return value.slice(1).match(/../g)!.map((pair) => parseInt(pair, 16));
    }
    if (value.startsWith("rgb")) return value.match(/[\d.]+/g)?.map(Number) ?? null;
    if (value.startsWith("color(") || value.startsWith("okl")) {
      probe!.clearRect(0, 0, 1, 1);
      probe!.fillStyle = "transparent";
      probe!.fillStyle = value;
      probe!.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = probe!.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    }
    return null;
  }

  function luminance(color: readonly number[]) {
    return color.slice(0, 3).reduce((total, part, index) => {
      const c = part / 255;
      const linear = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      return total + [0.2126, 0.7152, 0.0722][index] * linear;
    }, 0);
  }

  function mix(top: readonly number[], bottom: readonly number[], opacity = top[3] ?? 1) {
    return bottom.slice(0, 3).map((base, index) => base * (1 - opacity) + top[index] * opacity);
  }

  function ratio(foreground: readonly number[], background: readonly number[], opacity: number) {
    const visible = mix(foreground, background, (foreground[3] ?? 1) * opacity);
    const [a, b] = [luminance(visible), luminance(background)];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  function inspect(roots: Element[]) {
    const items = new Set<Element>();
    for (const root of roots) {
      if (root.matches(selectors)) items.add(root);
      for (const child of root.querySelectorAll(selectors)) items.add(child);
      // Clear existing corrections in this subtree before collecting styles.
      for (const attribute of attributes) {
        if (root.hasAttribute(attribute)) root.removeAttribute(attribute);
        for (const child of root.querySelectorAll("[" + attribute + "]")) child.removeAttribute(attribute);
      }
    }
    const theme = getComputedStyle(document.documentElement);
    const token = (name: string) => rgb(theme.getPropertyValue(name).trim()) ?? [32, 36, 41];
    const page = token(document.documentElement.hasAttribute("data-any-embedded") ? "--lesson-surface" : "--paper");
    const stage = token("--stage");
    const active = token("--accent");
    const hover = token("--accent-hover");
    const disabled = token("--disabled-fill");
    const ink = token("--ink");
    const cache = new Map<Element, number[][]>();
    const corrections = new Map<Element, Map<string, string>>();
    const individual = (node: Element, attribute: string, value: string) => {
      const values = corrections.get(node) ?? new Map<string, string>();
      values.set(attribute, value);
      corrections.set(node, values);
    };

    function backdrops(node: Element | null): number[][] {
      if (!node) return [page];
      const cached = cache.get(node);
      if (cached) return cached;
      const style = getComputedStyle(node);
      const below = backdrops(node.parentElement);
      const own = rgb(style.backgroundColor);
      let colors = own ? below.map((under) => mix(own, under)) : below;
      const stops = style.backgroundImage.includes("gradient(") && !style.backgroundImage.includes("url(")
        ? style.backgroundImage.match(/rgba?\([^)]*\)|color\([^)]*\)/g) ?? [] : [];
      if (stops.length) colors = stops.flatMap((stop) => {
        const stopColor = rgb(stop);
        return stopColor ? colors.map((under) => mix(stopColor, under)) : [];
      });
      if (colors.length > 8) {
        colors.sort((a, b) => luminance(a) - luminance(b));
        colors = [colors[0], colors[Math.floor(colors.length / 2)], colors[colors.length - 1]];
      }
      const isControl = node.matches(control);
      const busy = node.matches(':disabled,[aria-disabled="true"]');
      const foreground = rgb(style.color);
      const readablePrimary = node.matches("[data-any-primary]") &&
        foreground && colors.every((color) => ratio(foreground, color, 1) >= 4.5);
      if (busy && isControl && Number(style.opacity) < 1) individual(node, muted, "");
      if (isControl && !readablePrimary && (own || stops.length) && colors.some((color) => luminance(color) < 0.24) &&
          node instanceof HTMLElement && !node.matches("html,body,canvas,img,video,picture")) {
        const state = !isControl ? "stage" : busy ? "disabled" : node.matches(":hover,:focus-visible") ? "hover"
          : node.matches(selected) ? "selected" : "stage";
        individual(node, surface, state);
        colors = [{ stage, disabled, hover, selected: active }[state]];
      }
      if (!colors.length) colors = below;
      cache.set(node, colors);
      return colors;
    }

    for (const item of items) {
      if (!item.matches(control) && ![...item.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && child.textContent?.trim())) continue;
      const style = getComputedStyle(item);
      if (style.display === "none" || style.visibility === "hidden" || !item.getClientRects().length) continue;
      const colors = backdrops(item);
      const foreground = rgb(style.color);
      const low = (color: readonly number[], opacity = 1) => Math.min(...colors.map((bg) => ratio(color, bg, opacity)));
      if (foreground && low(foreground, corrections.get(item)?.has(muted) ? 1 : Number(style.opacity)) < 4.5) {
        const candidates = [[ink, "ink"], [[255, 255, 255], "white"], [[16, 19, 24], "dark"]] as const;
        const best = [...candidates].sort(([a], [b]) => low(b) - low(a))[0];
        individual(item, adjusted, low(ink) >= 4.5 ? "ink" : best[1]);
      }
    }
    for (const [node, values] of corrections) {
      for (const [attribute, value] of values) node.setAttribute(attribute, value);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const css = document.createElement("style");
    css.setAttribute("data-any-host-style", "");
    css.textContent = [
      '[data-any-surface="stage"]{background:var(--stage)!important}',
      '[data-any-surface="hover"]{background:var(--accent-hover)!important;border-color:var(--accent-line)!important}',
      '[data-any-surface="selected"]{background:var(--accent)!important;border-color:var(--accent-line)!important}',
      '[data-any-surface="disabled"]{background:var(--disabled-fill)!important}',
      '[data-any-disabled]{opacity:1!important;color:var(--disabled-ink)!important}',
      '[data-any-contrast="ink"]{color:var(--ink)!important}',
      '[data-any-contrast="white"]{color:#fff!important}',
      '[data-any-contrast="dark"]{color:#101318!important}',
    ].join("");
    document.head.append(css);
    let frame = 0;
    const dirty = new Set<Element>();
    const refresh = (node: Element | null) => {
      if (!node) return;
      dirty.add(node);
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const roots = [...dirty].filter((item) => item.isConnected);
        dirty.clear();
        inspect(roots.filter((item) => !roots.some((root) => root !== item && root.contains(item))));
      });
    };
    const observer = new MutationObserver((changes) => {
      for (const { target, addedNodes, type } of changes) {
        if (target instanceof HTMLStyleElement || [...addedNodes].some((node) => node instanceof HTMLStyleElement)) {
          refresh(document.body);
        } else if (target instanceof Element && !target.closest("script, svg, canvas")) {
          if (type === "attributes" || target.matches(selectors)) refresh(target);
          else for (const node of addedNodes) if (node instanceof HTMLElement) refresh(node);
        } else if (type === "characterData") {
          refresh(target.parentElement?.closest(text) ?? null);
        }
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ["class", "style", "aria-pressed", "aria-current", "aria-checked", "aria-selected", "aria-disabled", "disabled", "hidden", "data-state"] });
    // A color transition caused by our own correction must never schedule another correction.
    for (const event of ["pointerover", "pointerout", "focusin", "focusout", "change"]) {
      document.addEventListener(event, (event) => {
        const item = event.target instanceof Element ? event.target.closest(control + ",label") : null;
        if (event instanceof PointerEvent && event.relatedTarget instanceof Node && item?.contains(event.relatedTarget)) return;
        refresh(item);
      }, true);
    }
    inspect([document.body]);
  });
}
