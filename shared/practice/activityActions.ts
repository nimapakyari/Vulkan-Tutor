// Serialized alongside the practice skin, for current recipes and older saved scenes.
export function installActivityActions() {
  const actionSelector = "button,[role=button],input[type=submit]";
  const findLabel = (control: Element) => (control.getAttribute("aria-label") ||
    (control instanceof HTMLInputElement ? control.value : control.textContent) || control.getAttribute("title") || "").trim();
  const isCheckAction = (control?: Element | null) => Boolean(control && (control.hasAttribute("data-practice-check") ||
    control.getAttribute("data-activity-action") === "check" ||
    /^(?:(?:check|submit|validate|grade)(?:\s|$)|بررسی(?:\s|$)|ارسال(?:\s|$)|تصحیح(?:\s|$))/iu.test(findLabel(control))));
  function decorate(control: Element) {
    const label = findLabel(control);
    if (control instanceof HTMLButtonElement && !control.children.length && !control.hasAttribute("data-any-primary")) {
      const helper = /^(?:get a hint|show hint|hint|راهنما)$/iu.test(label) ? "hint" :
        /^(?:see an example|show example|نمونه)$/iu.test(label) ? "example" : null;
      if (helper) {
        control.dataset.helper = helper;
        control.dataset.tooltip = label;
        control.setAttribute("aria-label", label);
      }
    }
    const authored = control.getAttribute("data-action");
    const kind = isCheckAction(control) ? "check" : control.getAttribute("data-activity-action") ?? (
      /^(?:reset|start over|restart)(?:\s|$)|^(?:شروع دوباره|بازنشانی|از نو)(?:\s|$)/iu.test(label) ? "reset" :
      /^(?:retry|try again)(?:\s|$)|^تلاش دوباره(?:\s|$)/iu.test(label) ? "retry" :
      authored && /^(?:play|pause|stop|replay|step)$/.test(authored) ? "transport" :
      /^(?:play|pause|replay)(?:\s|$)|^(?:پخش|مکث)(?:\s|$)/iu.test(label) ? "transport" :
      control.hasAttribute("data-any-primary") ? "primary" : undefined);
    if (kind) control.setAttribute("data-activity-action", kind);
    if (kind === "check") control.setAttribute("data-practice-check", "");
  }
  document.addEventListener("DOMContentLoaded", () => {
    for (const control of document.querySelectorAll(actionSelector)) decorate(control);
    // Move the live controls, keeping the original listeners and saved state.
    const listen = document.getElementById("phrase-listen");
    if (listen) document.querySelector(".phrase-top")?.append(listen);
    // Saved recipes create the input only after the learner spots the error.
    // Return the original before the next sentence replaces all its children.
    const original = document.getElementById("phrase-original");
    const sentence = document.getElementById("phrase-sentence");
    if (original && sentence) {
      const syncEdit = () => {
        const input = sentence.querySelector<HTMLInputElement>("#phrase-input");
        if (input && !input.readOnly && !original.hidden) {
          if (input.previousSibling !== original) input.before(original);
        } else if (sentence.contains(original)) sentence.before(original);
      };
      const observer = new MutationObserver(syncEdit);
      observer.observe(sentence, { childList:true, subtree:true, attributes:true, attributeFilter:["readonly"] });
      syncEdit();
    }
    const guide = document.getElementById("writing-drills-toggle");
    const tips = document.getElementById("writing-tip");
    if (guide && tips && document.getElementById("writing-join")) {
      const guidePanel = guide.closest("details");
      if (guidePanel) {
        // Read the question before opening its optional sentence scaffold.
        tips.after(guidePanel);
        if (guide.textContent === "Build it sentence by sentence") guide.textContent = "Sentence guide";
      }
    }
    const table = document.querySelector<HTMLTableElement>(".writing-evidence .chart-data table");
    if (table?.tHead && table.tBodies[0]) {
      const output = document.createElement("output");
      output.className = "writing-values";
      output.hidden = true;
      const summary = table.closest("details")?.querySelector("summary");
      if (summary && document.documentElement.hasAttribute("data-language-practice")) summary.textContent = "Compare values";
      table.closest("details")?.after(output);
      const chosen: HTMLButtonElement[] = [];
      for (const row of table.tBodies[0].rows) {
        for (const cell of Array.from(row.cells).slice(1)) {
          const column = table.tHead.rows[0].cells[cell.cellIndex];
          if (!column) continue;
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = cell.textContent;
          cell.setAttribute("aria-label", cell.textContent ?? "");
          const text = [column.textContent, row.cells[0].textContent, cell.textContent].join(" · ");
          button.setAttribute("aria-label", text);
          button.setAttribute("aria-pressed", "false");
          button.addEventListener("click", () => {
            const index = chosen.indexOf(button);
            if (index >= 0) chosen.splice(index, 1);
            else {
              if (chosen.length === 2) chosen.shift()?.setAttribute("aria-pressed", "false");
              chosen.push(button);
            }
            button.setAttribute("aria-pressed", String(index < 0));
            output.hidden = !chosen.length;
            output.replaceChildren(...chosen.map(item => {
              const value = document.createElement("span");
              value.textContent = item.getAttribute("aria-label");
              return value;
            }));
          });
          cell.replaceChildren(button);
        }
      }
    }
    const prompt = document.querySelector(".compose-prompt");
    if (prompt) document.querySelector(".compose-card")?.prepend(prompt);
    const task = document.querySelector(".lab-instructions");
    const context = document.querySelector(".lab-context");
    if (task && context) context.before(task);
    // Older saved lessons render step labels themselves. Only match navigation,
    // never a score, table size, word goal or a fraction in the teaching material.
    const counters = "#phrase-count,#transition-step,#trace-counter,#writing-drill-step,#deck-progress,#reading-step,#listening-progress,#workbench-progress,#scene-worked-progress";
    for (const counter of document.querySelectorAll(counters)) {
      const sync = () => {
        const text = (counter.textContent ?? "").trim().replace(/[٠۰]/g, "0").replace(/[١۱]/g, "1");
        counter.toggleAttribute("data-single-step", /^(?:Review |Step |گام )?[01] *(?:\/|of|از) *1(?: answered)?$/i.test(text));
      };
      sync();
      new MutationObserver(sync).observe(counter, { childList: true, characterData: true, subtree: true });
    }
    for (const row of document.querySelectorAll("[data-any-scene] > [data-any-controls]")) {
      row.setAttribute("data-activity-region", "actions");
      if (row.children.length && !row.hasAttribute("role") && !row.hasAttribute("aria-label")) {
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", row.closest("[lang]")?.getAttribute("lang") === "fa" ? "عملیات تمرین" : "Activity actions");
      }
    }
  });
  return { actionSelector, isCheckAction };
}

// Header actions use the original recipe control so old saved exercises keep their
// own reveal rules, state and feedback. No selectors or lesson HTML cross the port.
export function installHeaderHint(send: (kind: string, data: unknown) => void, record: () => void) {
  let activate = () => {};
  document.addEventListener("DOMContentLoaded", () => {
    const button = document.querySelector<HTMLButtonElement>(
      ".recipe button:is(#phrase-hint,#compose-hint,#lab-hint,#array-hint,[data-helper=hint])");
    if (!button) return;
    const available = () => button.isConnected && !button.disabled && !button.closest("[inert],[hidden],[aria-disabled=true]");
    const update = () => {
      const expanded = button.getAttribute("aria-expanded");
      send("hint-state", available() ? { expanded: expanded === null ? null : expanded === "true" } : null);
    };
    button.dataset.headerHint = "";
    const observer = new MutationObserver(update);
    for (let node: Element | null = button; node; node = node.parentElement) {
      observer.observe(node, { attributes: true, attributeFilter: ["hidden", "inert", "disabled", "aria-disabled", "aria-expanded"] });
    }
    activate = () => {
      if (!available()) return;
      if (button.getAttribute("aria-expanded") !== "true") record();
      button.click();
    };
    update();
  });
  return () => activate();
}
