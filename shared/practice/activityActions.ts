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
