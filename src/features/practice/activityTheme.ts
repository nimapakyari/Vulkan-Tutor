// Runs inside the activity frame and adapts literal colors in older lessons.
export function adaptActivityTheme() {
  const swatch = document.createElement("canvas").getContext("2d");
  if (!swatch) return;
  const theme = getComputedStyle(document.documentElement);
  function themeColor(name: string, fallback: number[]) {
    const value = theme.getPropertyValue(name).trim();
    return /^#[\da-f]{6}$/i.test(value) ? value.slice(1).match(/../g)!.map((channel) => Number.parseInt(channel, 16)) : fallback;
  }
  const shades = {
    surface: themeColor("--activity-surface", [242, 241, 239]),
    line: themeColor("--activity-line", [203, 208, 220]),
  };
  const properties = [
    ["background-color", "surface"],
    ["border-top-color", "line"], ["border-right-color", "line"], ["border-bottom-color", "line"],
    ["border-left-color", "line"], ["outline-color", "line"],
  ] as const;
  const cache = new Map<string, string>();

  function colorFor(value: string, role: keyof typeof shades) {
    const key = role + ":" + value;
    const cached = cache.get(key);
    if (cached !== undefined) return cached;
    swatch!.fillStyle = "transparent";
    swatch!.fillStyle = value;
    const normalized = swatch!.fillStyle as string;
    const channels = normalized.startsWith("#")
      ? normalized.slice(1).match(/../g)?.map((pair) => Number.parseInt(pair, 16))
      : normalized.startsWith("rgba(") ? normalized.match(/[\d.]+/g)?.map(Number) : null;
    let result = value;
    if (channels && channels.length >= 3) {
      const [r, g, b, alpha = 1] = channels;
      const light = [r, g, b].reduce((sum, channel, index) => {
        const value = channel / 255;
        const linear = value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
        return sum + linear * [0.2126, 0.7152, 0.0722][index];
      }, 0);
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      const weight = role === "surface" && light > .65 && chroma < 28 ? .22 :
        role === "surface" && light < .26 ? .06 : role === "line" && light < .32 ? .13 : 1;
      if (alpha >= .2 && weight < 1) {
        const mixed = shades[role].map((base, index) => Math.round(base * (1 - weight) + channels[index] * weight));
        result = "rgba(" + mixed.join(",") + "," + alpha + ")";
      }
    }
    cache.set(key, result);
    return result;
  }

  function adapt(style: CSSStyleDeclaration) {
    for (const [property, role] of properties) {
      const value = style.getPropertyValue(property);
      if (!value || /var\(|currentcolor|inherit|transparent/i.test(value)) continue;
      const adapted = colorFor(value, role);
      if (adapted !== value) style.setProperty(property, adapted, style.getPropertyPriority(property));
    }
    const image = style.getPropertyValue("background-image");
    if (image.includes("gradient(") && !image.includes("url(")) {
      const adapted = image.replace(/rgba?\([^)]*\)|#[a-f0-9]{3,8}\b|\b(?:black|navy|midnightblue|darkslategray)\b/gi,
        (color) => colorFor(color, "surface"));
      if (adapted !== image) style.setProperty("background-image", adapted, style.getPropertyPriority("background-image"));
    }
  }

  const base = document.getElementById("any-theme");
  function adaptSheet(node: HTMLStyleElement) {
    if (node === base || node.hasAttribute("data-any-host-style") || !node.sheet) return;
    function visit(rules: CSSRuleList) {
      for (const rule of rules) {
        if ("style" in rule && rule.style instanceof CSSStyleDeclaration) adapt(rule.style);
        if ("cssRules" in rule && rule.cssRules instanceof CSSRuleList) visit(rule.cssRules);
      }
    }
    visit(node.sheet.cssRules);
  }

  function adaptNewNode(node: Element) {
    if (node instanceof HTMLStyleElement) adaptSheet(node);
    else if (node instanceof HTMLElement && node.hasAttribute("style")) adapt(node.style);
    for (const child of node.querySelectorAll("style, [style]")) {
      if (child instanceof HTMLStyleElement) adaptSheet(child);
      else if (child instanceof HTMLElement) adapt(child.style);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    adaptNewNode(document.documentElement);
    const roots = [...document.body.children].filter((child) => !child.matches("style,script,template,link"));
    if (roots.length === 1 && roots[0].matches("div,main,section,article,form")) {
      roots[0].setAttribute("data-any-layout-root", "");
      const painted = (element: Element) => {
        const css = getComputedStyle(element);
        return css.backgroundColor !== "rgba(0, 0, 0, 0)" || css.backgroundImage !== "none" ||
          css.boxShadow !== "none" || parseFloat(css.borderTopWidth) > 0;
      };
      let root: Element | null = roots[0];
      while (root?.matches("div,main,section,article,form")) {
        const nested = root.querySelectorAll("div,section,article,fieldset,table,[role=region]");
        if (painted(root) && (root.hasAttribute("data-any-scene") || [...nested].some(painted))) root.setAttribute("data-any-activity-root", "");
        root = root.childElementCount === 1 ? root.firstElementChild : null;
      }
    }
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.target instanceof HTMLStyleElement) adaptSheet(record.target);
        else if (record.type === "attributes" && record.target instanceof HTMLElement) adapt(record.target.style);
        for (const node of record.addedNodes) if (node instanceof Element) adaptNewNode(node);
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["style"] });
  });
}
