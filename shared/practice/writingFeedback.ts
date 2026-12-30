import type { z } from "zod";
import type { coachMessageSchema } from "../contracts/study.ts";

export const writingFeedbackStyle = `
  .draft-review-error { color:var(--error-ink); margin:0; font-size:var(--interaction-label-size); }
  .draft-review-error:empty { display:none; }
  .draft-review-feedback { display:grid; gap:var(--space-2); padding:var(--interaction-row-gap); border-inline-start:2px solid var(--interaction-accent);
    border-radius:var(--interaction-radius); background:var(--interaction-field); color:var(--interaction-ink);
    font-size:var(--interaction-body-size); line-height:1.55; overflow-wrap:anywhere; }
  .draft-review-feedback :is(p,ul) { margin:0; }
  .draft-review-feedback ul { padding-inline-start:var(--space-5); }
`;

type WritingReview = { feedback: string; hint: string; edits?: { original: string; revision: string; reason: string }[] };

// Serialized into the frame so saved, precompiled lessons receive the same review control.
export function installWritingFeedback(coach: (data: z.input<typeof coachMessageSchema>) => Promise<unknown>, limit: number,
  reviewLabel: string, inlineReview = false, finishReview?: (data: { outcome: "reviewed" }) => void) {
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
    const feedback = create("div");
    feedback.className = "draft-review-feedback";
    feedback.setAttribute("role", "status");
    feedback.hidden = true;
    const labActions = controls.querySelector(".lab-response-actions");
    if (labActions) labActions.querySelector("#lab-reveal")?.before(button);
    else {
      const actions = create("span");
      actions.className = "draft-actions";
      const sample = controls.querySelector(":scope > [data-any-primary]");
      actions.append(button);
      if (sample) actions.append(sample);
      controls.prepend(actions);
    }
    controls.after(status);
    if (inlineReview) status.after(feedback);

    const text = (selector: string) => scene.querySelector(selector)?.textContent?.trim() ?? "";
    const task = draft.labels?.[0];
    const step = scene.querySelector("#lab-progress");
    const range = scene.querySelector("#tense-rail");
    const key = () => step?.getAttribute("aria-valuenow") ?? range?.getAttribute("data-window-mode") ?? "draft";
    let pending = false;
    let errorKey: string | undefined;
    const reviews = new Map<string, { answer: string; result: WritingReview }>();
    const previous = document.createElement("details");
    previous.className = "lab-revision";
    const summary = create("summary", scene.lang === "fa" ? "بازخورد نسخهٔ قبلی" : "Feedback on your previous draft");
    const quoted = create("p");
    quoted.dir = "auto";
    previous.append(summary, quoted);
    if (inlineReview) feedback.after(previous);
    let previousStep: string | undefined;
    let displayedReview: WritingReview | undefined;

    function renderFeedback(result: WritingReview | undefined) {
      if (!inlineReview || displayedReview === result) return;
      displayedReview = result;
      feedback.hidden = !result;
      feedback.replaceChildren();
      if (!result) return;
      feedback.append(create("p", result.feedback));
      if (result.hint) feedback.append(create("p", result.hint));
      if (result.edits?.length) {
        const list = create("ul");
        for (const edit of result.edits) list.append(create("li", `${edit.original} → ${edit.revision}. ${edit.reason}`));
        feedback.append(list);
      }
    }

    function render() {
      const value = draft?.value.trim() ?? "";
      const mode = draft?.dataset.mode;
      // The reply itself is already the feedback for a simulated conversation.
      const dialogue = inlineReview && Boolean(controls?.querySelector("#lab-send:not([hidden])"));
      const visible = mode !== "retrieve" && !dialogue && (Boolean(value) || (labActions ? mode === "essay" : kind !== "writing" && mode !== "speak"));
      const current = reviews.get(key());
      const reviewed = current?.answer === value;
      status.hidden = !visible;
      button.hidden = !visible || inlineReview && reviewed;
      controls?.toggleAttribute("data-draft-review", visible);
      button.disabled = pending || !value || value.length > limit || reviewed;
      button.textContent = pending ? "Reviewing…" : reviewLabel;
      status.textContent = errorKey === key() ? "Feedback is unavailable. Try again." : "";
      if (!inlineReview) return;
      // Keep the advice accessible while the learner edits, clearly tied to the
      // reviewed text. Never present it as a fresh verdict on the edited draft.
      const revised = current && !reviewed && Boolean(value);
      if (previousStep !== key() || !revised) previous.open = false;
      previousStep = key();
      previous.hidden = !revised;
      if (revised && current) {
        if (quoted.textContent !== current.answer) quoted.textContent = current.answer;
        if (feedback.parentElement !== previous) previous.append(feedback);
      } else if (feedback.parentElement === previous) previous.before(feedback);
      renderFeedback(visible ? current?.result : undefined);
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
      const criteria = [...scene.querySelectorAll("#writing-checklist label")].map(label => label.textContent?.trim()).filter(Boolean).join("; ");
      const checks = [speaking ? "This is a typed speaking practice response. Review the content, organization and natural wording. Do not assess pronunciation or delivery." : "",
        chart ? "Source figures (unit: " + (table?.getAttribute("aria-label") || "unspecified") + "):\n" + chart :
        scene.querySelector(".writing-evidence [aria-label]")?.getAttribute("aria-label"), criteria,
        text("#tense-count"), text("#tense-boundary"), text("#writing-tip"), text("#lab-reason") || text("#tense-reason"),
        kind === "voice-shift" ? "Use passive voice and accept natural alternatives to this model: " + text("#voice-sample") : ""];
      pending = true;
      errorKey = undefined;
      render();
      try {
        const result = await coach({ prompt: instructions.slice(0, 1200) || "Review the submitted response.", answer,
          rubric: checks.filter(Boolean).join("\n").slice(0, 1200) || "Check whether the text fulfills the task and suggest one concrete improvement.",
          writing: { focus, language: "en", draftLanguage: draft.lang || "en" } }) as WritingReview | undefined;
        if (typeof result?.feedback !== "string" || !result.feedback.trim()) throw new Error("Empty feedback");
        reviews.set(requested, { answer, result });
        if (inlineReview) {
          if (kind === "language-lab") draft.dispatchEvent(new CustomEvent("language-review", { detail: { step: requested, answer } }));
          else if (draft.value.trim() === answer) finishReview?.({ outcome: "reviewed" });
        }
      } catch { errorKey = requested; }
      finally { pending = false; render(); }
    });
    draft.addEventListener("input", render);
    const observer = new MutationObserver(render);
    if (step) observer.observe(step, { attributes: true, attributeFilter: ["aria-valuenow"] });
    if (range) observer.observe(range, { attributes: true, attributeFilter: ["data-window-mode"] });
    const labSend = controls.querySelector("#lab-send");
    if (labSend) observer.observe(labSend, { attributes: true, attributeFilter: ["hidden"] });
    render();
  }, { once: true });
}
