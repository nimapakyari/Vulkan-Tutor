export function installIconTooltips({ showOnHover = true, hoverDelay = 0 } = {}) {
  const hint = document.createElement("div");
  hint.className = "icon-tooltip";
  hint.setAttribute("popover", "manual");
  hint.setAttribute("role", "tooltip");
  let active: HTMLElement | null = null;
  let pending: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout>;
  let nativeTitle: string | null = null;
  let addedLabel = false;

  function close() {
    clearTimeout(timer);
    pending = null;
    if (active && nativeTitle !== null) active.setAttribute("title", nativeTitle);
    if (addedLabel) active?.removeAttribute("aria-label");
    addedLabel = false;
    active = null;
    nativeTitle = null;
    if (hint.isConnected) { hint.hidePopover(); hint.remove(); }
  }

  function iconControl(target: EventTarget | null) {
    const control = target instanceof Element ?
      target.closest<HTMLElement>("button[aria-label],button[title],a[aria-label],[role=button][aria-label]") : null;
    return control && (control.dataset.tooltip || !control.textContent?.trim()) ? control : null;
  }

  function show(control: HTMLElement | null) {
    if (control === active) return;
    close();
    if (!control) return;
    const label = control.dataset.tooltip || control.title || control.getAttribute("aria-label");
    if (!label || typeof hint.showPopover !== "function") return;
    nativeTitle = control.getAttribute("title");
    addedLabel = !control.hasAttribute("aria-label");
    if (addedLabel) control.setAttribute("aria-label", label);
    control.removeAttribute("title");
    active = control;
    hint.textContent = label;
    document.body.append(hint);
    hint.showPopover();
    const box = control.getBoundingClientRect();
    const size = hint.getBoundingClientRect();
    const gap = Number.parseFloat(getComputedStyle(hint).getPropertyValue("--tooltip-gap")) || 6;
    hint.style.left = Math.max(gap, Math.min(innerWidth - size.width - gap, box.left + (box.width - size.width) / 2)) + "px";
    const top = box.top > size.height + gap * 2 ? box.top - size.height - gap : box.bottom + gap;
    hint.style.top = Math.max(gap, Math.min(innerHeight - size.height - gap, top)) + "px";
  }

  function leave(event: PointerEvent) {
    const control = pending ?? active;
    if (control && !(event.relatedTarget instanceof Node && control.contains(event.relatedTarget))) close();
  }
  function pointer(event: PointerEvent) {
    if (!showOnHover || event.pointerType === "touch") return;
    const control = iconControl(event.target);
    if (!hoverDelay) { show(control); return; }
    if (control === active || control === pending) return;
    close();
    if (!control) return;
    pending = control;
    timer = setTimeout(() => { if (control.matches(":hover")) show(control); }, hoverDelay);
  }
  function focus(event: FocusEvent) {
    if (event.target instanceof Element && event.target.matches(":focus-visible")) show(iconControl(event.target));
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
