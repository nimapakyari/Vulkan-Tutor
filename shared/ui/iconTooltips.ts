export function installIconTooltips() {
  const hint = document.createElement("div");
  hint.className = "icon-tooltip";
  hint.setAttribute("popover", "manual");
  hint.setAttribute("role", "tooltip");
  let active: HTMLElement | null = null;
  let inlineHint: HTMLElement | null = null;
  let nativeTitle: string | null = null;
  let addedLabel = false;

  function close() {
    if (active && nativeTitle !== null) active.setAttribute("title", nativeTitle);
    if (addedLabel) active?.removeAttribute("aria-label");
    addedLabel = false;
    active = null;
    nativeTitle = null;
    if (inlineHint) {
      inlineHint.textContent = "";
      delete inlineHint.dataset.control;
      inlineHint = null;
    }
    if (hint.isConnected) { hint.hidePopover(); hint.remove(); }
  }

  function show(target: EventTarget | null) {
    const control = target instanceof Element ?
      target.closest<HTMLElement>("button[aria-label],button[title],a[aria-label],[role=button][aria-label]") : null;
    if (control === active) return;
    close();
    if (!control || (!control.dataset.tooltip && control.textContent?.trim())) return;
    const label = control.dataset.tooltip || control.title || control.getAttribute("aria-label");
    if (!label) return;
    const slot = control.closest("[data-inline-icon-hints]")?.querySelector<HTMLElement>("[data-icon-hint]");
    if (!slot && typeof hint.showPopover !== "function") return;
    nativeTitle = control.getAttribute("title");
    addedLabel = !control.hasAttribute("aria-label");
    if (addedLabel) control.setAttribute("aria-label", label);
    control.removeAttribute("title");
    active = control;
    if (slot) {
      inlineHint = slot;
      slot.dataset.control = control.id;
      slot.textContent = control.dataset.shortHint ?? label;
      return;
    }
    hint.textContent = label;
    document.body.append(hint);
    hint.showPopover();
    const box = control.getBoundingClientRect();
    const size = hint.getBoundingClientRect();
    const gap = Number.parseFloat(getComputedStyle(hint).getPropertyValue("--tooltip-gap")) || 6;
    hint.style.left = Math.max(gap, Math.min(innerWidth - size.width - gap, box.left + (box.width - size.width) / 2)) + "px";
    hint.style.top = (box.top > size.height + gap * 2 ? box.top - size.height - gap : box.bottom + gap) + "px";
  }

  function leave(event: PointerEvent) {
    if (active && !(event.relatedTarget instanceof Node && active.contains(event.relatedTarget))) close();
  }
  function pointer(event: PointerEvent) {
    if (event.pointerType !== "touch") show(event.target);
  }
  function focus(event: FocusEvent) {
    if (event.target instanceof Element && event.target.matches(":focus-visible")) show(event.target);
  }
  function escape(event: KeyboardEvent) {
    if (event.key === "Escape") close();
  }

  document.addEventListener("pointerover", pointer);
  document.addEventListener("pointerout", leave);
  document.addEventListener("pointerdown", close, true);
  document.addEventListener("focusin", focus);
  document.addEventListener("focusout", close);
  document.addEventListener("keydown", escape);
  window.addEventListener("resize", close);
  document.addEventListener("scroll", close, true);
  return () => {
    close();
    document.removeEventListener("pointerover", pointer);
    document.removeEventListener("pointerout", leave);
    document.removeEventListener("pointerdown", close, true);
    document.removeEventListener("focusin", focus);
    document.removeEventListener("focusout", close);
    document.removeEventListener("keydown", escape);
    window.removeEventListener("resize", close);
    document.removeEventListener("scroll", close, true);
  };
}
