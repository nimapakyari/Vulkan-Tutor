// Saved HTML can keep using its original input while the reader exposes the actual choices.
export function installStepChoices() {
  function legacyLabels(valueText: string, selected: number, count: number) {
    // Older scenes often declare the state names in a literal array. Read labels without running the scene again.
    const literal = /"([^"\\\r\n]*)"|'([^'\\\r\n]*)'/g;
    const sets = new Map<string, string[]>();
    for (const script of document.querySelectorAll("body script:not([src])")) {
      const source = script.textContent ?? "";
      if (!source.includes("aria-valuetext")) continue;
      for (const match of source.matchAll(/\[\s*(?:"[^"\\\r\n]*"|'[^'\\\r\n]*')(?:\s*,\s*(?:"[^"\\\r\n]*"|'[^'\\\r\n]*')){1,31}\s*,?\s*\]/g)) {
        const labels = Array.from(match[0].matchAll(literal), ([, double, single]) => double ?? single);
        if (labels.length === count && labels[selected] === valueText && new Set(labels).size === count) {
          sets.set(JSON.stringify(labels), labels);
        }
      }
    }
    if (sets.size === 1) return sets.values().next().value;
  }

  document.addEventListener("DOMContentLoaded", () => {
    for (const input of document.querySelectorAll<HTMLInputElement>("[data-any-controls] input[type=range]")) {
      if (input.hidden || input.step === "any" || input.hasAttribute("data-keep-range")) continue;
      const min = Number(input.min || 0);
      const max = Number(input.max || 100);
      const step = Number(input.step || 1);
      const count = Math.floor((max - min) / step + 1e-8) + 1;
      if (!Number.isFinite(count) || step <= 0 || count < 2 || count > 32) continue;

      const values = Array.from({ length: count }, (_, index) => String(Number((min + index * step).toPrecision(12))));
      const listed = new Map(Array.from(input.list?.options ?? [], (option) => [Number(option.value), option.label || option.value]));
      const hasFullList = listed.size === count && values.every((value) => listed.has(Number(value)));
      // Partial tick lists mark useful stops on a quantitative scale. A short set of available positions is discrete.
      if (listed.size && !hasFullList) continue;
      const valueText = input.getAttribute("aria-valuetext");
      const selected = Math.round((input.valueAsNumber - min) / step);
      const authoredLabels = hasFullList ? values.map((value) => listed.get(Number(value)) ?? value) :
        valueText ? legacyLabels(valueText, selected, count) : undefined;
      if (!authoredLabels && count > 8) continue;
      const labels = authoredLabels ?? values;
      const labeledBy = input.getAttribute("aria-labelledby");
      const name = input.getAttribute("aria-label") || input.labels?.[0]?.textContent?.trim() || "Choose a value";
      const group = document.createElement(count <= 5 ? "div" : "select");
      group.setAttribute("data-step-choices", "");
      if (group instanceof HTMLDivElement) group.setAttribute("role", "group");
      if (labeledBy) group.setAttribute("aria-labelledby", labeledBy);
      else group.setAttribute("aria-label", name);

      const choose = (index: number) => {
        if (input.valueAsNumber === Number(values[index])) return;
        input.value = values[index];
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        sync();
      };
      const items = labels.map((label, index) => {
        if (group instanceof HTMLSelectElement) return new Option(label, values[index]);
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.addEventListener("click", () => choose(index));
        return button;
      });
      function sync() {
        const current = Math.round((input.valueAsNumber - min) / step);
        if (group instanceof HTMLSelectElement) {
          group.selectedIndex = current;
          group.disabled = input.disabled;
        }
        items.forEach((item, index) => {
          if (item instanceof HTMLButtonElement) {
            item.disabled = input.disabled;
            item.setAttribute("aria-pressed", String(current === index));
          }
          const description = input.getAttribute("aria-valuetext");
          if (description && current === index && !authoredLabels) item.textContent = description;
        });
      }

      group.append(...items);
      if (group instanceof HTMLSelectElement) group.addEventListener("change", () => choose(group.selectedIndex));
      (input.closest("label") ?? input).after(group);
      input.hidden = true;
      new MutationObserver(sync).observe(input, { attributeFilter: ["aria-valuetext", "disabled", "value"] });
      input.addEventListener("input", sync);
      input.addEventListener("change", sync);
      input.form?.addEventListener("reset", () => queueMicrotask(sync));
      sync();
    }
  });
}
