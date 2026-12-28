import type { StudyCue } from "../ui/studyCue.ts";

export function showAnswerSpark(trigger?: HTMLElement, spread = 1) {
  if (!trigger || typeof trigger.animate !== "function" || document.hidden) return;
  const rect = trigger.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const easing = getComputedStyle(document.documentElement).getPropertyValue("--ease-out").trim() || "ease-out";
  for (const [x, y] of [[-42,-11],[-31,-32],[-13,-44],[5,-32],[19,-45],[36,-26],[44,-6],[-20,-17],[22,-14]]) {
    const spark = document.createElement("i");
    spark.setAttribute("aria-hidden", "true");
    Object.assign(spark.style, { position: "fixed", pointerEvents: "none", zIndex: "20",
      left: `${rect.left + rect.width * .5}px`, top: `${Math.max(3, rect.top + 5)}px`,
      width: "5px", height: x % 2 ? "8px" : "5px", borderRadius: x % 2 ? "2px" : "50%", background: x % 2 ? "var(--primary)" : "var(--success-ink)" });
    (trigger.closest("dialog[open]") ?? document.body).append(spark);
    const motion = spark.animate([{ transform: "translate(0,0) scale(.4)", opacity: 1 },
      { transform: `translate(${x * spread}px, ${y * spread}px) rotate(${x * 6}deg)`, opacity: 1, offset: .55 },
      { transform: `translate(${x * spread * 1.15}px, ${y * spread + 14}px) rotate(${x * 9}deg) scale(.55)`, opacity: 0 }],
      { duration: 510, easing });
    void motion.finished.then(() => spark.remove(), () => spark.remove());
  }
}

// Serialized into the isolated practice document.
export function installAnswerFeedback(isMuted: () => boolean, reduced: { matches: boolean }, play: (context: AudioContext, cue: StudyCue) => void,
  spark: typeof showAnswerSpark, isCheckAction: (control?: Element) => boolean, onLocalVerdict: (correct: boolean) => void) {
  let trigger: HTMLElement | undefined;
  let last = -Infinity;
  let lastCorrect: boolean | undefined;
  let context: AudioContext | undefined;
  let pendingCheck = 0;
  let marked: HTMLElement | null = null;
  function clearMark() {
    marked?.removeAttribute("data-answer-verdict");
    marked = null;
  }
  document.addEventListener("input", clearMark, true);
  document.addEventListener("click", event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    clearMark();
    trigger = event.target.closest<HTMLElement>("button,[role=button],input[type=submit]") ?? undefined;
    pendingCheck = isCheckAction(trigger) ? performance.now() + 700 : 0;
  }, true);
  document.addEventListener("keydown", event => {
    if (event.isTrusted && event.key === "Enter" && event.target instanceof HTMLElement) trigger = event.target;
  }, true);
  function feedback(correct: unknown) {
    if (typeof correct !== "boolean" || document.hidden || (correct === lastCorrect && performance.now() - last < 420)) return;
    last = performance.now();
    lastCorrect = correct;
    if (!isMuted() && typeof AudioContext === "function") {
      try { play(context ??= new AudioContext(), correct ? "correct" : "incorrect"); }
      catch { /* Keep checking available on browsers without audio output. */ }
    }
    // A check can replace its submit button with a reply in this same event.
    const origin = trigger;
    queueMicrotask(() => {
      const result = document.getElementById("scene-result");
      // Mark a real verdict only. A hint or an example alone carries no grade.
      if (result && !result.hasAttribute("data-compose-state") && result.innerText.trim()) {
        clearMark();
        marked = result;
        marked.dataset.answerVerdict = correct ? "correct" : "incorrect";
      }
      if (reduced.matches) return;
      const anchor = document.querySelector<HTMLElement>("#compose-draft[data-sent]") ??
        (origin?.getClientRects().length ? origin : result);
      if (correct) spark(anchor ?? undefined);
      else if (anchor) anchor.animate([{ translate:"0" }, { translate:"-3px" }, { translate:"2px" },
        { translate:"0" }], { duration: 190, easing:"ease-out" });
    });
  }
  // Some older renderers publish a local verdict only through their feedback element.
  const verdicts = new MutationObserver(records => {
    if (performance.now() > pendingCheck) return;
    const verdict = records.find(({ target }) => target instanceof Element &&
      target.closest("[data-any-result],[data-practice-disclosure],output,[role=status]") &&
      (/^(success|hint)$/.test(target.getAttribute("data-tone") ?? "") || /^(true|false)$/.test(target.getAttribute("data-success") ?? "")));
    if (!verdict) return;
    pendingCheck = 0;
    const result = verdict.target as Element;
    const correct = result.getAttribute("data-tone") === "success" || result.getAttribute("data-success") === "true";
    feedback(correct);
    onLocalVerdict(correct);
  });
  verdicts.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["data-tone", "data-success"] });
  return (correct: unknown) => { pendingCheck = 0; feedback(correct); };
}
