import type { z } from "zod";
import type { coachMessageSchema } from "../contracts/study.ts";

export const writingFeedbackStyle = `
  .draft-review-error { color:var(--error-ink); margin:0; font-size:.8rem; }
  .draft-review-error:empty { display:none; }
`;

// Serialized into the frame so saved, precompiled lessons receive the same review control.
export function installWritingFeedback(coach: (data: z.input<typeof coachMessageSchema>) => Promise<unknown>, limit: number, reviewLabel: string) {
  document.addEventListener("DOMContentLoaded", () => {
    const scene = document.querySelector<HTMLElement>("main[data-scene-kind]");
    const kind = scene?.dataset.sceneKind;
    const draft = scene?.querySelector<HTMLTextAreaElement>("#scene-draft, #lab-draft, #tense-draft, #voice-draft");
    const controls = scene?.querySelector<HTMLElement>("[data-any-controls]");
    if (!scene || !draft || !controls) return;

    const create = (tag: string, value = "") => {
      const node = document.createElement(tag);
      node.textContent = value;
      return node;
    };
    const button = document.createElement("button");
    button.type = "button";
    button.id = "writing-review-check";
    button.dataset.aiReview = "";
    const status = create("p");
    status.setAttribute("role", "status");
    status.className = "draft-review-error";
    const actions = create("span");
    actions.className = "draft-actions";
    const sample = controls.querySelector(":scope > [data-any-primary]");
    actions.append(button);
    if (sample) actions.append(sample);
    controls.prepend(actions);
    controls.after(status);

    const text = (selector: string) => scene.querySelector(selector)?.textContent?.trim() ?? "";
    const labClock = scene.querySelector<HTMLElement>("#lab-clock-row");
    const task = draft.labels?.[0];
    const step = scene.querySelector("#lab-progress");
    const range = scene.querySelector("#tense-rail");
    const key = () => step?.getAttribute("aria-valuenow") ?? range?.getAttribute("data-window-mode") ?? "draft";
    let pending = false;
    let errorKey: string | undefined;
    const reviews = new Map<string, string>();

    function render() {
      const value = draft?.value.trim() ?? "";
      const localCheck = draft?.dataset.mode === "retrieve";
      const visible = !localCheck && (draft?.dataset.mode !== "speak" || Boolean(value));
      status.hidden = button.hidden = !visible;
      controls?.toggleAttribute("data-draft-review", visible);
      const current = reviews.get(key());
      button.disabled = pending || !value || value.length > limit || current === value;
      button.textContent = pending ? "Reviewing…" : reviewLabel;
      status.textContent = errorKey === key() ? "Feedback is unavailable. Try again." : "";
    }
    button.addEventListener("click", async (event) => {
      if (!event.isTrusted || pending || !draft || draft.dataset.mode === "retrieve") return;
      const answer = draft.value.trim();
      if (!answer || answer.length > limit) return;
      const requested = key();
      const speaking = draft.dataset.mode === "speak";
      const task2 = draft.hasAttribute("data-task2") || (draft.dataset.mode === "essay" && /\btask\s*2\b/i.test(text("#lab-task")));
      const focus = kind === "tense-timeline" || kind === "voice-shift" || draft.dataset.mode === "rewrite" ? "grammar" :
        scene.querySelector("#writing-count") ? "task1" : task2 ? "task2" : "short";
      const table = scene.querySelector(".writing-evidence table");
      const chart = table ? [...table.querySelectorAll("tr")].map((row) => [...row.querySelectorAll("th,td")].map((cell) => cell.textContent?.trim()).join(" | ")).join("\n") : "";
      const instructions = [text(".lab-situation"), text(".tense-context"), text("#lab-task") || task?.textContent?.trim(), text("#lab-cue") || text("#voice-cue")].filter(Boolean).join("\n");
      const checks = [speaking ? "This is a typed speaking practice response. Review the content, organization and natural wording. Do not assess pronunciation or delivery." : "",
        chart ? "Source figures (unit: " + (table?.getAttribute("aria-label") || "unspecified") + "):\n" + chart :
        scene.querySelector(".writing-evidence [aria-label]")?.getAttribute("aria-label"), text("#writing-checklist"),
        text("#tense-count"), text("#tense-boundary"), text("#writing-tip"), text("#lab-reason") || text("#tense-reason"),
        kind === "voice-shift" ? "Use passive voice and accept natural alternatives to this model: " + text("#voice-sample") : ""];
      pending = true;
      errorKey = undefined;
      render();
      try {
        await coach({ prompt: instructions.slice(0, 1200) || "Review the submitted response.", answer,
          rubric: checks.filter(Boolean).join("\n").slice(0, 1200) || "Check whether the text fulfills the task and suggest one concrete improvement.",
          writing: { focus, language: "en", draftLanguage: "en" } });
        reviews.set(requested, answer);
      } catch { errorKey = requested; }
      finally { pending = false; render(); }
    });
    draft.addEventListener("input", render);
    const observer = new MutationObserver(render);
    if (step) observer.observe(step, { attributes: true, attributeFilter: ["aria-valuenow"] });
    if (range) observer.observe(range, { attributes: true, attributeFilter: ["data-window-mode"] });
    if (labClock) observer.observe(labClock, { attributes: true, attributeFilter: ["hidden"] });
    render();
  }, { once: true });
}
