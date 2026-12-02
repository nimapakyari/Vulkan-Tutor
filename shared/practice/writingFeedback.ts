import type { z } from "zod";
import type { coachMessageSchema } from "../contracts/study.ts";

type WritingResult = {
  feedback: string;
  hint: string;
  edits?: { original: string; revision: string; reason: string }[];
};

export const writingFeedbackStyle = `
  .draft-review { display:grid; gap:.45rem; justify-items:start; color:var(--body-ink); font-size:.86rem; min-inline-size:0; }
  .draft-review:has([role=status]:empty + .draft-feedback[hidden]) { display:none; }
  .draft-send { background:transparent; color:var(--on-accent); border:1px solid var(--accent-line); box-shadow:none;
    min-block-size:44px; padding:.37rem .72rem; border-radius:9px; font-size:.82rem; font-weight:740; }
  .draft-send:enabled:hover { border-color:var(--focus); }
  .draft-review [role=status] { color:var(--muted); margin:0; font-size:.79rem; }
  .draft-review [role=status]:empty { display:none; }
  .draft-review [data-review-state=prior] { border-color:#c49a70; }
  .draft-review .draft-feedback { box-sizing:border-box; width:100%; display:grid; gap:.58rem; text-align:start;
    border-inline-start:1px solid var(--accent-line); padding:.5rem .65rem; }
  .draft-feedback :is(p,ul) { margin:0; }
  .draft-feedback ul { display:grid; gap:.58rem; padding:0; list-style:none; }
  .draft-feedback li { display:grid; gap:.18rem; border-block-start:1px solid var(--soft-line); padding-block-start:.4rem; }
  .draft-feedback :is(del,ins) { display:block; width:fit-content; max-width:100%; overflow-wrap:anywhere; padding:.13rem .25rem; border-radius:4px; }
  .draft-feedback :is(del,ins)[dir=ltr] { justify-self:left; }
  .draft-feedback :is(del,ins)[dir=rtl] { justify-self:right; }
  .draft-feedback del { background:var(--error-fill); color:var(--error-ink); }
  .draft-feedback ins { background:var(--success-fill); color:var(--success-ink); text-decoration:none; }
  .draft-feedback small { color:var(--muted); }
  .draft-feedback .draft-next strong { display:block; color:var(--on-accent); font-size:.8rem; }
`;

// Serialized into the frame so saved, precompiled lessons receive the same review control.
export function installWritingFeedback(coach: (data: z.input<typeof coachMessageSchema>) => Promise<WritingResult>, limit: number) {
  document.addEventListener("DOMContentLoaded", () => {
    const scene = document.querySelector<HTMLElement>("main[data-scene-kind]");
    const kind = scene?.dataset.sceneKind;
    const draft = scene?.querySelector<HTMLTextAreaElement>("#scene-draft, #lab-draft, #tense-draft, #voice-draft");
    const controls = scene?.querySelector<HTMLElement>("[data-any-controls]");
    if (!scene || !draft || !controls) return;

    const labels = {
      button: "Review my writing", busy: "Reviewing your draft…", ready: "Feedback is ready.", next: "Revise this first",
      changed: "This feedback is for your earlier draft.", error: "Feedback is unavailable. Try again.",
    };
    const create = (tag: string, value = "") => {
      const node = document.createElement(tag);
      node.textContent = value;
      return node;
    };
    const panel = create("section");
    panel.className = "draft-review";
    const button = document.createElement("button");
    button.type = "button";
    button.id = "writing-review-check";
    button.className = "draft-send";
    const status = create("p");
    status.setAttribute("role", "status");
    const result = create("div");
    result.id = "writing-review-result";
    result.className = "draft-feedback";
    result.hidden = true;
    panel.append(status, result);
    const actions = create("span");
    actions.className = "draft-actions";
    const sample = controls.querySelector(":scope > [data-any-primary]");
    actions.append(button);
    if (sample) actions.append(sample);
    controls.prepend(actions);
    controls.after(panel);

    const text = (selector: string) => scene.querySelector(selector)?.textContent?.trim() ?? "";
    const labClock = scene.querySelector<HTMLElement>("#lab-clock-row");
    const task = draft.labels?.[0];
    const step = scene.querySelector("#lab-progress");
    const range = scene.querySelector("#tense-rail");
    const key = () => step?.getAttribute("aria-valuenow") ?? range?.getAttribute("data-window-mode") ?? "draft";
    let pending = false;
    let errorKey: string | undefined;
    const reviews = new Map<string, { draft: string; feedback: WritingResult }>();

    function show(feedback: WritingResult) {
      result.append(create("p", feedback.feedback));
      if (feedback.edits?.length) {
        const list = create("ul");
        list.setAttribute("role", "list");
        for (const { original, revision, reason } of feedback.edits) {
          const item = create("li");
          const before = create("del", original);
          const after = create("ins", revision);
          before.lang = after.lang = draft?.lang || "en";
          before.dir = after.dir = /^(?:ar|he|ps|ur)(?:-|$)/i.test(before.lang) ? "rtl" : "ltr";
          item.append(before, after, create("small", reason));
          list.append(item);
        }
        result.append(list);
      }
      if (feedback.hint) {
        const next = create("p");
        next.className = "draft-next";
        next.append(create("strong", labels.next), document.createTextNode(feedback.hint));
        result.append(next);
      }
    }
    function render() {
      const localCheck = draft?.dataset.mode === "retrieve" || Boolean(labClock && !labClock.hidden);
      panel.hidden = button.hidden = localCheck;
      controls?.toggleAttribute("data-draft-review", !localCheck);
      const value = draft?.value.trim() ?? "";
      const current = reviews.get(key());
      button.disabled = pending || !value || value.length > limit || current?.draft === value;
      button.textContent = pending ? labels.busy : labels.button;
      status.textContent = pending ? labels.busy : errorKey === key() ? labels.error : current ? (current.draft === value ? labels.ready : labels.changed) : "";
      result.hidden = !current;
      result.dataset.reviewState = current?.draft === value ? "current" : "prior";
      // Revising a draft changes its status but keeps the same feedback in view.
      const displayed = result.dataset.reviewKey;
      if (displayed === key()) return;
      result.dataset.reviewKey = current ? key() : "";
      result.replaceChildren();
      if (current) show(current.feedback);
    }
    button.addEventListener("click", async (event) => {
      if (!event.isTrusted || pending || !draft) return;
      const answer = draft.value.trim();
      if (!answer || answer.length > limit) return;
      const requested = key();
      const focus = kind === "tense-timeline" || kind === "voice-shift" || draft.dataset.mode === "rewrite" ? "grammar" :
        scene.querySelector("#writing-count") ? "task1" :
        scene.querySelector<HTMLElement>("#lab-words")?.hidden === false ? "task2" : "short";
      const table = scene.querySelector(".writing-evidence table");
      const chart = table ? [...table.querySelectorAll("tr")].map((row) => [...row.querySelectorAll("th,td")].map((cell) => cell.textContent?.trim()).join(" | ")).join("\n") : "";
      const instructions = [text(".lab-situation"), text(".tense-context"), text("#lab-task") || task?.textContent?.trim(), text("#lab-cue") || text("#voice-cue")].filter(Boolean).join("\n");
      const checks = [chart ? "Source figures (unit: " + (table?.getAttribute("aria-label") || "unspecified") + "):\n" + chart :
        scene.querySelector(".writing-evidence [aria-label]")?.getAttribute("aria-label"), text("#writing-checklist"),
        text("#tense-count"), text("#tense-boundary"), text("#writing-tip"), text("#lab-reason") || text("#tense-reason"),
        kind === "voice-shift" ? "Use passive voice and accept natural alternatives to this model: " + text("#voice-sample") : ""];
      pending = true;
      errorKey = undefined;
      render();
      try {
        const feedback = await coach({ prompt: instructions.slice(0, 1200) || "Review the submitted response.", answer,
          rubric: checks.filter(Boolean).join("\n").slice(0, 1200) || "Check whether the text fulfills the task and suggest one concrete improvement.",
          writing: { focus, language: "en", draftLanguage: "en" } });
        reviews.set(requested, { draft: answer, feedback });
        if (result.dataset.reviewKey === requested) delete result.dataset.reviewKey;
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
