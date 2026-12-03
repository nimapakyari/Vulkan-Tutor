type PointEvent = Pick<PointerEvent, "clientX" | "clientY">;
type ViewSide = { label: string };
type ViewTools = {
  compare?: { before: ViewSide; after: ViewSide; initial?: number };
  layers?: { id: string; label: string; initial?: boolean }[];
  magnifier?: { zoom?: number };
};
type ViewState = { compare?: number; layers?: Readonly<Record<string, boolean>> };
type ViewAction = { type: "set-compare"; value: number } | { type: "set-layer"; layer: string; visible: boolean };
type ViewSurface = {
  compareValue?(event: PointEvent): number | null;
  previewCompare?(value: number): void;
  setMagnifier?(event: PointEvent | null): void;
  stepMagnifier?(dx: number, dy: number): void;
};

const viewStyles = `
.vk-scene .vk-scene-view-tools { display:grid; gap:.7rem; }
.vk-scene .vk-scene-compare-control {
  display:grid; grid-template-columns:minmax(0,max-content) minmax(3.75rem,1fr) minmax(0,max-content);
  gap:.6rem; align-items:center; color:var(--scene-ink); font-size:.85rem; font-weight:690;
}
.vk-scene .vk-scene-compare-control span { max-inline-size:clamp(4rem,24cqi,12rem); overflow-wrap:anywhere; }
.vk-scene .vk-scene-compare-control input { inline-size:100%; min-inline-size:0; margin:0; }
.vk-scene .vk-scene-view-layers { border:0; margin:0; padding:0; min-inline-size:0; }
.vk-scene .vk-scene-view-layers legend { color:var(--scene-muted); padding:0; font-size:.81rem; font-weight:710; }
.vk-scene .vk-scene-layer-bank { display:flex; flex-wrap:wrap; gap:.35rem .7rem; }
.vk-scene .vk-scene-layer-bank label {
  display:inline-flex; min-block-size:44px; align-items:center; gap:.4rem;
  color:var(--scene-ink); font-size:.85rem; cursor:pointer; overflow-wrap:anywhere;
}
.vk-scene .vk-scene-layer-bank input[type="checkbox"] {
  flex:none; inline-size:17px; block-size:17px; min-block-size:0; margin:0; padding:0;
  accent-color:var(--scene-action);
}
.vk-scene [data-scene-view-divider] { cursor:ew-resize; touch-action:none; }
.vk-scene .vk-scene-stage[data-magnifier-active] { cursor:crosshair; touch-action:none; }
.vk-scene .vk-scene-magnifier-toggle {
  min-block-size:44px; justify-self:start; display:inline-flex; align-items:center; gap:7px;
}
.vk-scene .vk-scene-magnifier-toggle svg { display:block; inline-size:17px; block-size:17px; }
.vk-scene .vk-scene-magnifier-toggle[aria-pressed=true] {
  border-color:var(--scene-action); color:var(--scene-action);
}
@media (max-width:320px) {
  .vk-scene .vk-scene-compare-control { gap:.4rem; }
}
`;

const directions = new Map([
  ["ArrowLeft", [-1, 0]], ["ArrowRight", [1, 0]], ["ArrowUp", [0, -1]], ["ArrowDown", [0, 1]],
]);

function comparisonLabel(label: string) {
  const caption = document.createElement("span");
  caption.textContent = label;
  caption.dir = "auto";
  return caption;
}

function magnifierIcon() {
  const namespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(namespace, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const drawing = document.createElementNS(namespace, "path");
  drawing.setAttribute("d", "M20 20l-4.1-4.1M6.5 10.5h8m-4-4v8m6.5-4A6.5 6.5 0 1 1 4 10.5a6.5 6.5 0 0 1 13 0Z");
  drawing.setAttribute("fill", "none");
  drawing.setAttribute("stroke", "currentColor");
  drawing.setAttribute("stroke-width", "1.7");
  drawing.setAttribute("stroke-linecap", "round");
  icon.append(drawing);
  return icon;
}

export function mountViewControls(stage: HTMLElement, {
  interactions, getState, perform, getSurface, signal, onMagnifier,
}: {
  interactions: ViewTools; getState: () => ViewState; perform: (action: ViewAction) => boolean;
  getSurface: () => ViewSurface | null; signal: AbortSignal; onMagnifier?: (active: boolean) => void;
}) {
  const { compare, layers = [], magnifier } = interactions;
  if (!compare && !layers.length && !magnifier) return null;
  const element = document.createElement("div");
  element.className = "vk-scene-view-tools";
  const stylesheet = document.createElement("style");
  stylesheet.textContent = viewStyles;
  element.append(stylesheet);
  let compareInput: HTMLInputElement | undefined;
  const layerInputs = new Map<string, HTMLInputElement>();
  let magnifierButton: HTMLButtonElement | undefined;
  let activeMagnifier = false;
  let oldTabIndex: number;
  let oldDescription: string | null;
  let pointer: { id: number; kind: "compare" | "magnifier"; value: number } | null = null;
  const capture = { signal, capture: true };

  function showCompare(value: number) {
    if (!compareInput || !compare) return;
    compareInput.value = String(value);
    compareInput.setAttribute("aria-valuetext", `${value}% ${compare.before.label}, ${100 - value}% ${compare.after.label}`);
  }

  if (compare) {
    const label = document.createElement("label");
    label.className = "vk-scene-compare-control";
    label.dir = "ltr";
    compareInput = document.createElement("input");
    compareInput.type = "range";
    compareInput.id = "scene-compare";
    compareInput.min = "0";
    compareInput.max = "100";
    compareInput.step = "any";
    compareInput.setAttribute("aria-label", `Compare ${compare.before.label} and ${compare.after.label}`);
    const slider = compareInput;
    slider.addEventListener("input", () => {
      if (!perform({ type: "set-compare", value: slider.valueAsNumber })) sync(getState());
    }, { signal });
    label.append(comparisonLabel(compare.before.label), slider, comparisonLabel(compare.after.label));
    element.append(label);
  }

  if (layers.length) {
    const group = document.createElement("fieldset");
    group.className = "vk-scene-view-layers";
    const legend = document.createElement("legend");
    legend.textContent = "Layers";
    const bank = document.createElement("div");
    bank.className = "vk-scene-layer-bank";
    for (const layer of layers) {
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.id = `scene-layer-${layer.id}`;
      checkbox.addEventListener("change", () => {
        if (!perform({ type: "set-layer", layer: layer.id, visible: checkbox.checked })) sync(getState());
      }, { signal });
      label.append(checkbox, comparisonLabel(layer.label));
      bank.append(label);
      layerInputs.set(layer.id, checkbox);
    }
    group.append(legend, bank);
    element.append(group);
  }

  function setMagnifier(active: boolean) {
    if (active === activeMagnifier || !magnifierButton) return;
    const surface = getSurface();
    if (active && !surface?.stepMagnifier) return;
    activeMagnifier = active;
    magnifierButton.setAttribute("aria-pressed", String(active));
    stage.toggleAttribute("data-magnifier-active", active);
    if (active) {
      onMagnifier?.(true);
      oldTabIndex = stage.tabIndex;
      oldDescription = stage.getAttribute("aria-description");
      stage.tabIndex = 0;
      stage.setAttribute("aria-description", "Move the lens with the arrow keys or your pointer. Press Escape to close the magnifier.");
      surface?.stepMagnifier?.(0, 0);
      stage.focus({ preventScroll: true });
    } else {
      surface?.setMagnifier?.(null);
      if (!stage.hasAttribute("data-ruler-active")) {
        stage.tabIndex = oldTabIndex;
        if (oldDescription === null) stage.removeAttribute("aria-description");
        else stage.setAttribute("aria-description", oldDescription);
      }
      onMagnifier?.(false);
    }
  }

  if (magnifier) {
    magnifierButton = document.createElement("button");
    magnifierButton.type = "button";
    magnifierButton.id = "scene-magnifier";
    magnifierButton.className = "vk-scene-magnifier-toggle";
    magnifierButton.setAttribute("aria-pressed", "false");
    magnifierButton.append(magnifierIcon(), "Magnify");
    magnifierButton.addEventListener("click", () => setMagnifier(!activeMagnifier), { signal });
    element.append(magnifierButton);
    stage.addEventListener("keydown", event => {
      if (!activeMagnifier || event.target !== stage || event.altKey || event.ctrlKey || event.metaKey) return;
      const direction = directions.get(event.key);
      if (!direction && event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (direction) getSurface()?.stepMagnifier?.(direction[0], direction[1]);
      else {
        setMagnifier(false);
        magnifierButton?.focus({ preventScroll: true });
      }
    }, capture);
  }

  function updatePointer(event: PointerEvent) {
    if (pointer?.kind === "compare") {
      const value = getSurface()?.compareValue?.(event);
      if (typeof value !== "number") return;
      pointer.value = value;
      getSurface()?.previewCompare?.(value);
      showCompare(value);
    } else if (activeMagnifier) getSurface()?.setMagnifier?.(event);
  }

  function finishPointer(event: PointerEvent, save: boolean) {
    if (!pointer || pointer.id !== event.pointerId) return;
    event.stopImmediatePropagation();
    if (save) updatePointer(event);
    const { kind, id, value } = pointer;
    pointer = null;
    if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
    if (kind === "compare" && (!save || !perform({ type: "set-compare", value }))) {
      const committed = getState().compare ?? compare?.initial ?? 50;
      getSurface()?.previewCompare?.(committed);
      showCompare(committed);
    }
  }

  if (compare || magnifier) {
    stage.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary || stage.hasAttribute("data-ruler-active")) return;
      if (!(event.target instanceof Element) || event.target.closest("button")) return;
      const dragDivider = compare && event.target.closest("[data-scene-view-divider]");
      if (!activeMagnifier && !dragDivider) return;
      if (!activeMagnifier && !getSurface()?.compareValue) return;
      event.stopImmediatePropagation();
      pointer = { id: event.pointerId, kind: activeMagnifier ? "magnifier" : "compare", value: getState().compare ?? compare?.initial ?? 50 };
      stage.setPointerCapture(event.pointerId);
      if (!activeMagnifier) compareInput?.focus({ preventScroll: true });
      updatePointer(event);
    }, capture);
    stage.addEventListener("pointermove", event => {
      if (pointer ? pointer.id !== event.pointerId : !activeMagnifier || event.pointerType !== "mouse") return;
      if (stage.hasAttribute("data-ruler-active") || (event.target instanceof Element && event.target.closest("button"))) return;
      event.stopImmediatePropagation();
      updatePointer(event);
    }, capture);
    stage.addEventListener("pointerup", event => finishPointer(event, true), capture);
    stage.addEventListener("pointercancel", event => finishPointer(event, false), capture);
    stage.addEventListener("lostpointercapture", event => finishPointer(event, false), capture);
  }

  function sync(state: ViewState) {
    if (compareInput && compare) {
      compareInput.disabled = !getSurface()?.compareValue;
      showCompare(pointer?.kind === "compare" ? pointer.value : state.compare ?? compare.initial ?? 50);
    }
    for (const layer of layers) {
      const input = layerInputs.get(layer.id);
      if (input) input.checked = state.layers?.[layer.id] ?? layer.initial !== false;
    }
    if (magnifierButton) magnifierButton.disabled = !getSurface()?.stepMagnifier;
  }

  sync(getState());
  return {
    element,
    sync,
    reset() {
      const id = pointer?.id;
      pointer = null;
      if (id !== undefined && stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
      setMagnifier(false);
      const state = getState();
      if (compare) getSurface()?.previewCompare?.(state.compare ?? compare.initial ?? 50);
      sync(state);
    },
  };
}
