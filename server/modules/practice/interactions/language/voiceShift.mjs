import { html } from "../../recipeVisuals.mjs";

function mountVoice({ agent, receiver, activeVerb, be, participle, time, activeWhy, passiveWhy, labels }) {
  const get = (id) => document.getElementById("voice-" + id);
  const line = get("tokens");
  const tokens = { agent: get("agent"), receiver: get("receiver"), action: get("action"), ...(time && { time: get("time") }) };
  const active = get("active");
  const passive = get("passive");
  const by = get("by");
  const draft = get("draft");
  const reveal = get("reveal");
  const model = get("model");
  const saved = window.any.initialState;
  let isPassive = saved?.passive === true;
  let includeAgent = saved?.agent !== false;
  let shown = saved?.shown === true;
  if (typeof saved?.draft === "string") draft.value = saved.draft.slice(0, 420);
  const capitalize = (value) => value.charAt(0).toUpperCase() + value.slice(1);
  const save = () => window.any.saveState({ passive: isPassive, agent: includeAgent, shown, draft: draft.value });

  function report() {
    model.hidden = !shown;
    reveal.disabled = !shown && !draft.value.trim();
    reveal.setAttribute("aria-expanded", String(shown));
    reveal.textContent = shown ? labels.hide : labels.show;
  }
  function paint(motion) {
    const before = new Map();
    if (motion && !matchMedia("(prefers-reduced-motion: reduce)").matches &&
        document.documentElement.dataset.practiceMotion !== "reduced") {
      Object.values(tokens).forEach((node) => {
        node.getAnimations().forEach((animation) => animation.cancel());
        if (!node.hidden) before.set(node, node.getBoundingClientRect());
      });
    }
    const values = isPassive ? { receiver: capitalize(receiver), action: be + " " + participle, agent: "by " + agent } :
      { agent: capitalize(agent), action: activeVerb, receiver };
    const order = isPassive ? ["receiver", "action", "agent"] : ["agent", "action", "receiver"];
    if (time) { values.time = time; order.push("time"); }
    const omit = isPassive && !includeAgent;
    order.forEach((role, position) => {
      const node = tokens[role];
      node.hidden = omit && role === "agent";
      node.toggleAttribute("data-first", position === 0);
      node.querySelector("strong").textContent = values[role];
      line.append(node);
    });
    before.forEach((position, node) => {
      if (node.hidden) return;
      const after = node.getBoundingClientRect();
      const x = position.x - after.x;
      const y = position.y - after.y;
      if (x || y) node.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: "translate(0,0)" }],
        { duration: 285, easing: "cubic-bezier(.2,.78,.24,1)" });
    });
    get("sentence").textContent = order.filter((role) => !omit || role !== "agent").map((role) => values[role]).join(" ") + ".";
    get("reason").textContent = isPassive ? (omit ? labels.omitted : passiveWhy) : activeWhy;
    active.setAttribute("aria-pressed", String(!isPassive));
    passive.setAttribute("aria-pressed", String(isPassive));
    by.hidden = !isPassive;
    by.setAttribute("aria-pressed", String(includeAgent));
  }
  active.addEventListener("click", () => { isPassive = false; paint(true); save(); });
  passive.addEventListener("click", () => { isPassive = true; paint(true); save(); });
  by.addEventListener("click", () => { includeAgent = !includeAgent; paint(true); save(); });
  draft.addEventListener("input", () => { report(); save(); });
  reveal.addEventListener("click", () => {
    shown = !shown;
    if (shown) {
      window.any.markHelp("solution");
      if (draft.value.trim().length >= 5) window.any.complete?.({ outcome: "finished" });
    }
    report();
    save();
  });
  paint(false);
  report();
}

const style = `
  .recipe[data-scene-kind=voice-shift] > [data-any-figure] { background:transparent; padding:0; display:grid; gap:.7rem; }
  .recipe .voice-context,.recipe #voice-reason { margin:0; color:#c3d4dc; font-size:.89rem; }
  .recipe .voice-controls,.recipe .voice-tokens { display:flex; flex-wrap:wrap; align-items:center; gap:.45rem; }
  .recipe .voice-controls button { min-block-size:44px; color:var(--rail); background:var(--ink); border:1px solid var(--disabled-ink); border-radius:8px; padding:.36rem .68rem; }
  .recipe .voice-controls button[aria-pressed=true] { background:var(--body-ink); border-color:var(--brand-ice); color:var(--success-fill); }
  .recipe .voice-phrase { display:grid; flex:0 1 auto; min-inline-size:0; padding:.38rem .55rem; border:1px solid #67798a; border-radius:8px; background:#283744; }
  .recipe .voice-phrase small { color:#bdcdd6; font-size:.7rem; }
  .recipe .voice-phrase strong { font-size:.98rem; overflow-wrap:anywhere; }
  .recipe .voice-phrase[data-first] { background:#2d4842; border-color:#99d7c6; color:#d2f3e9; }
  .recipe #voice-action { background:#40392f; border-color:#ad8c68; color:#ffe0bd; }
  .recipe #voice-action small { color:#e5ceb4; }
  .recipe .voice-accessible { position:absolute; inline-size:1px; block-size:1px; overflow:hidden; clip-path:inset(50%); }
  .recipe .voice-editor { display:grid; gap:.41rem; border-block-start:1px solid #465765; padding-block-start:.66rem; }
  .recipe .voice-editor label { font-weight:710; font-size:.91rem; }
  .recipe #voice-cue { margin:0; color:#cfe2ef; padding-inline-start:.5rem; border-inline-start:2px solid #8eb1ca; font-size:.9rem; }
  .recipe .voice-editor textarea { inline-size:100%; min-block-size:4rem; background:var(--ink); color:var(--disabled-fill); border:1px solid var(--success-line); padding:.46rem .62rem; border-radius:8px; font:inherit; }
  .recipe[data-scene-kind=voice-shift] > [data-any-result] { background:transparent; padding:0; min-block-size:0; }
  .recipe #voice-model { border-inline-start:2px solid #91cabd; display:grid; gap:.3rem; padding:.35rem .62rem; }
  .recipe #voice-model small { color:#b9e7dc; }
`;

export function voiceShift(recipe) {
  const { lang, agent, receiver, be, participle, time, situation, task, cue, sample } = recipe;
  const labels = {
    active: "Focus on the doer", passive: "Focus on what changed", by: "Name the doer", group: "Sentence focus", agent: "Doer", receiver: "What changed", action: "Verb",
    show: "See a sample", hide: "Hide sample", model: "One possible response", when: "When", omitted: "The event is the same. Leave out the by-phrase when your listener does not need the doer.",
  };
  const button = (id, label, pressed, hidden = "") => `<button type="button" id="voice-${id}" aria-pressed="${pressed}" ${hidden}>${label}</button>`;
  const role = (id, label) => `<span id="voice-${id}" class="voice-phrase"><small dir="auto">${label}</small><strong></strong></span>`;
  const sentence = receiver.charAt(0).toUpperCase() + receiver.slice(1) + " " + be + " " + participle;
  const finish = time ? " " + time + "." : ".";
  const step = (control, target, expected, attribute) => ({ action: "click", control: "voice-" + control,
    verify: [{ target: "voice-" + target, expected, attribute }] });
  return {
    figure: `<p class="voice-context">${html(situation)}</p><div class="voice-controls" role="group" aria-label="${labels.group}">
${button("active", labels.active, true)}${button("passive", labels.passive, false)}${button("by", labels.by, true, "hidden")}</div>
<div id="voice-tokens" class="voice-tokens" data-any-object lang="en" dir="ltr" aria-hidden="true">${role("agent", labels.agent)}${role("action", labels.action)}${role("receiver", labels.receiver)}${time ? role("time", labels.when) : ""}</div>
<span id="voice-sentence" class="voice-accessible" aria-live="polite" lang="en"></span><p id="voice-reason"></p>
<div class="voice-editor"><label for="voice-draft">${html(task)}</label>${cue ? `<p id="voice-cue" dir="ltr" lang="en">${html(cue)}</p>` : ""}
<textarea id="voice-draft" lang="en" dir="ltr" rows="2" maxlength="420"${cue ? ` aria-describedby="voice-cue"` : ""}></textarea></div>`,
    controls: `<button type="button" id="voice-reveal" data-any-primary disabled aria-expanded="false" aria-controls="voice-model">${labels.show}</button>`,
    result: `<span id="voice-model" hidden><small>${labels.model}</small><strong id="voice-sample" lang="en" dir="ltr">${html(sample)}</strong></span>`,
    steps: [step("passive", "sentence", sentence + " by " + agent + finish), step("by", "sentence", sentence + finish),
      { action: "input", control: "voice-draft", value: "✎", verify: [{ target: "voice-draft", expected: "✎", attribute: "value" }] },
      step("reveal", "sample", sample)],
    mount: mountVoice, data: { ...recipe, labels }, style, sharedStyle: false,
  };
}
