import { html } from "../../recipeVisuals.mjs";

function mountDialogue({ states }) {
  const get = id => document.getElementById(id);
  let current = 0;
  let replyAnimation;
  states.forEach((state, index) => get("scene-choice-" + index).addEventListener("click", () => {
    if (index === current) return;
    get("scene-choice-" + current).setAttribute("aria-pressed", "false");
    get("scene-choice-" + index).setAttribute("aria-pressed", "true");
    get("scene-line").textContent = state.line;
    const reply = get("scene-reply");
    reply.textContent = state.reply;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches && document.documentElement.dataset.practiceMotion !== "reduced") {
      replyAnimation?.cancel();
      replyAnimation = reply.animate([{ opacity: 0.55, transform: "translateY(3px)" }, { opacity: 1, transform: "none" }],
        { duration: 150, easing: "ease-out" });
    }
    get("scene-result").textContent = state.note;
    current = index;
    window.any.complete?.({ outcome: "finished" });
  }));
}

export function dialogue({ setup, exampleLang, choices: states }) {
  const exampleLanguage = exampleLang ? ` lang="${exampleLang}"` : "";
  const controls = states.map(({ label }, index) =>
    `<button type="button" id="scene-choice-${index}" aria-pressed="${index === 0}">${html(label)}</button>`).join("");
  const steps = [1, 0].map(index => ({ action: "click", control: `scene-choice-${index}`, verify: [
    { target: "scene-line", expected: states[index].line }, { target: "scene-reply", expected: states[index].reply },
    { target: "scene-result", expected: states[index].note },
  ] }));
  return {
    figure: `<div data-any-object class="scene-dialogue"><p class="scene-context">${html(setup)}</p>
      <p class="scene-bubble" id="scene-line" dir="auto"${exampleLanguage}>${html(states[0].line)}</p>
      <p class="scene-bubble scene-reply" id="scene-reply" dir="auto"${exampleLanguage}>${html(states[0].reply)}</p></div>`,
    controls, result: html(states[0].note), steps, mount: mountDialogue, data: { states },
  };
}
