export const reviewLabel = "Review my answer";
export const focusedReviewLabel = "Review answer";

export const reviewActionStyle = `
  html body button[data-ai-review]:is(:enabled,:disabled) {
    display:inline-flex; align-items:center; justify-content:center; gap:.38rem;
    min-block-size:44px; padding:.38rem .72rem; border:1px solid var(--accent-line); border-radius:10px;
    background:var(--accent); color:var(--on-accent); line-height:1.3;
    font-family:inherit; font-size:.83rem; font-weight:720; box-shadow:none;
  }
  html body button[data-ai-review]::before { content:""; width:.85em; height:.85em; background:currentColor;
    clip-path:polygon(50% 0,64% 36%,100% 50%,64% 64%,50% 100%,36% 64%,0 50%,36% 36%); }
  html body button[data-ai-review]:disabled {opacity:.55}
  html body button[data-ai-review]:enabled:hover {border-color:var(--focus)}
  html[data-language-practice] body button[data-ai-review]:enabled {
    border-color:var(--primary); background:var(--primary); color:var(--on-primary);
  }
  html[data-language-practice] body button[data-ai-review]:enabled:hover {
    border-color:var(--primary-hover); background:var(--primary-hover);
  }
  #scene-worked-action[data-completed] { display:none !important }
  .lab-extra-tools:has(button:not([hidden])) {display:block}
  .lab-extra-tools {display:none;color:var(--muted);font-size:.84rem}
  .lab-extra-tools summary {cursor:pointer;min-height:44px;align-content:center}
`;

// Executed inside the offline exercise frame, including previously compiled scenes.
export function installReviewControls(label: string) {
  document.addEventListener("DOMContentLoaded", () => {
    const buttons = document.querySelectorAll<HTMLButtonElement>("#scene-code-review,#scene-worked-review,#register-coach,button[data-ai-review]");
    for (const button of buttons) {
      button.dataset.aiReview = "";
      button.removeAttribute("data-any-primary");
      if (button.id === "writing-review-check") continue;
      const normalize = () => {
        if (button.textContent !== label && !button.textContent?.startsWith("Reviewing")) button.textContent = label;
      };
      normalize();
      new MutationObserver(normalize).observe(button, { childList: true });
    }
    const workedDraft = document.querySelector<HTMLTextAreaElement>("#scene-worked-draft");
    const workedReview = document.querySelector<HTMLButtonElement>("#scene-worked-review");
    const workedAction = document.getElementById("scene-worked-action");
    if (workedDraft && workedReview && workedAction) {
      const update = () => {
        const answer = workedDraft.value.trim().normalize("NFKC");
        workedReview.hidden = !answer || /^[+−-]?(?:[\p{Nd}]+(?:[.٫][\p{Nd}]*)?|[.٫][\p{Nd}]+)$/u.test(answer);
        workedAction.toggleAttribute("data-completed", /^(try again|see previous steps)$/i.test(workedAction.textContent?.trim() ?? ""));
      };
      update();
      workedDraft.addEventListener("input", update);
      new MutationObserver(update).observe(workedAction, { childList: true });
    }
    const hint = document.getElementById("lab-hint");
    const listen = document.getElementById("lab-listen");
    if (hint && listen && hint.parentElement === listen.parentElement) {
      const tools = document.createElement("details");
      tools.className = "lab-extra-tools";
      const summary = document.createElement("summary");
      summary.textContent = "Practice tools";
      hint.before(tools);
      tools.append(summary);
      const arrange = () => {
        const grouped = !hint.hidden && !listen.hidden;
        if (grouped) tools.append(hint, listen);
        else {
          tools.before(hint, listen);
          tools.open = false;
        }
        tools.hidden = !grouped;
      };
      const visibility = new MutationObserver(arrange);
      for (const control of [hint, listen]) visibility.observe(control, { attributes: true, attributeFilter: ["hidden"] });
      arrange();
    }
  });
}
