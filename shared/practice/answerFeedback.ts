import type { StudyCue } from "../ui/studyCue.ts";

export function showAnswerSpark(trigger?: HTMLElement, spread = 1) {
  if (!trigger || typeof trigger.animate !== "function" || document.hidden) return;
  const rect = trigger.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const easing = getComputedStyle(document.documentElement).getPropertyValue("--ease-out").trim() || "ease-out";
  for (const [x, y] of [[-18, -9], [-9, -16], [2, -19], [13, -14], [22, -5]]) {
    const spark = document.createElement("i");
    spark.setAttribute("aria-hidden", "true");
    Object.assign(spark.style, { position: "fixed", pointerEvents: "none", zIndex: "20",
      left: `${rect.left + rect.width * .5}px`, top: `${Math.max(3, rect.top + 5)}px`,
      width: "4px", height: "4px", borderRadius: "50%", background: x % 2 ? "var(--primary)" : "var(--success-ink)" });
    (trigger.closest("dialog[open]") ?? document.body).append(spark);
    const motion = spark.animate([{ transform: "translate(0,0) scale(.92)", opacity: .88 },
      { transform: `translate(${x * spread}px, ${y * spread}px) scale(.9)`, opacity: 0 }], { duration: 230, easing });
    void motion.finished.then(() => spark.remove(), () => spark.remove());
  }
}

// Serialized into the isolated practice document.
export function installAnswerFeedback(isMuted: () => boolean, reduced: { matches: boolean }, play: (context: AudioContext, cue: StudyCue) => void,
  spark: typeof showAnswerSpark, isCheckAction: (control?: Element) => boolean, onLocalVerdict: (correct: boolean) => void) {
  let trigger: HTMLElement | undefined;
  let last = -Infinity;
  let context: AudioContext | undefined;
  let pendingCheck = 0;
  document.addEventListener("click", event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    trigger = event.target.closest<HTMLElement>("button,[role=button],input[type=submit]") ?? undefined;
    pendingCheck = isCheckAction(trigger) ? performance.now() + 700 : 0;
  }, true);
  document.addEventListener("keydown", event => {
    if (event.isTrusted && event.key === "Enter" && event.target instanceof HTMLElement) trigger = event.target;
  }, true);
  function feedback(correct: unknown) {
    if (typeof correct !== "boolean" || document.hidden || performance.now() - last < 420) return;
    last = performance.now();
    if (!isMuted() && typeof AudioContext === "function") {
      try { play(context ??= new AudioContext(), correct ? "correct" : "incorrect"); }
      catch { /* Keep checking available on browsers without audio output. */ }
    }
    if (correct && !reduced.matches) spark(trigger);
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
