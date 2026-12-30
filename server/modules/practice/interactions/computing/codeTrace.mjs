import { actionButton, html } from "../../recipeVisuals.mjs";

const style = `
  html .recipe[data-scene-kind="code-trace"] {
    gap: .55rem;
  }
  html .recipe[data-scene-kind="code-trace"] > [data-any-figure] {
    display: grid; gap: .6rem; padding: 0; border: 0; background: transparent; overflow: visible;
  }
  .trace-context { display:flex; flex-wrap:wrap; gap:var(--space-2); align-items:center; }
  .trace-context select { max-inline-size:100%; }
  #trace-input { white-space:pre-wrap; overflow-wrap:anywhere; font:.85rem/1.45 ui-monospace,monospace; }
  .trace-code { position: relative; margin: 0; padding: .55rem .4rem; overflow: auto; max-block-size: 15rem; }
  .trace-code code {display:block; color:var(--ink); font:.85rem/1.55 ui-monospace,monospace;}
  .trace-line { display:block; padding-inline:.55rem; white-space:pre-wrap; overflow-wrap:anywhere; }
  @media(prefers-reduced-motion:no-preference) {
    html:not([data-practice-motion=reduced]) .trace-line {transition:background-color .2s ease,box-shadow .2s ease}
  }
  .trace-line[aria-current="step"] {
    border-radius: 5px; background:var(--interaction-selection); color:var(--ink);
    box-shadow: inset 3px 0 var(--interaction-accent);
  }
  .trace-watch { display:flex; flex-wrap:wrap; gap:.4rem 1rem; margin:0; }
  .trace-watch div { display:inline-flex; flex-wrap:wrap; gap:.3rem; align-items:baseline; min-inline-size:0; }
  .trace-watch dt { color:var(--muted); font-size:.84rem; overflow-wrap:anywhere; }
  .trace-watch dd { margin:0; padding:.15rem .32rem; border-radius:.35rem; font:620 .9rem/1.4 ui-monospace,monospace; overflow-wrap:anywhere; }
  .trace-watch dd[data-changed] { background:var(--interaction-selection); color:var(--ink); }
  .trace-controls { display:flex; align-items:center; gap:.45rem; width:100%; }
  .trace-controls #trace-scrub { flex:1; min-width:2.5rem; inline-size:0; margin:0; accent-color:var(--interaction-accent); cursor:ew-resize; }
  .recipe[dir=rtl] :is(#trace-previous,#trace-next) .scene-action-icon { transform:scaleX(-1); }
  html .recipe[data-scene-kind="code-trace"] > output { display: grid; gap:var(--space-1); min-block-size:0; background:transparent; }
  #trace-description { color:var(--body-ink); font-size:.9rem; }
  #trace-counter { color:var(--muted); font-size:.84rem; font-variant-numeric:tabular-nums; white-space:nowrap; }
`;

function mountTrace({ cases, locale }) {
  const byId = (id) => document.getElementById(id);
  const selector = byId("trace-case");
  const previous = byId("trace-previous");
  const next = byId("trace-next");
  const scrub = byId("trace-scrub");
  const lines = [...byId("trace-code").querySelectorAll("[data-line]")];
  const values = [...document.querySelectorAll("[data-trace-value]")];
  const saved = window.any.initialState;
  if (Number.isInteger(saved?.index) && cases[saved.index]) selector.value = String(saved.index);
  let step = Number.isInteger(saved?.step) && cases[selector.value].steps[saved.step] ? saved.step : 0;
  let activeLine;
  const number = new Intl.NumberFormat(locale);
  function render() {
    const focused = document.activeElement;
    const example = cases[Number(selector.value)];
    const { line, values: current, result, why } = example.steps[step];
    const prior = example.steps[step - 1]?.values;
    activeLine?.removeAttribute("aria-current");
    activeLine = lines[line - 1];
    activeLine.setAttribute("aria-current", "step");
    const code = byId("trace-code");
    if (activeLine.offsetTop < code.scrollTop || activeLine.offsetTop + activeLine.offsetHeight > code.scrollTop + code.clientHeight) {
      code.scrollTop = Math.max(0, activeLine.offsetTop - code.clientHeight / 2);
    }
    byId("trace-input").textContent = example.input;
    byId("trace-input").hidden = example.name === example.input;
    values.forEach((value, index) => {
      if (value.textContent !== current[index]) {
        const replacing = Boolean(value.textContent);
        value.textContent = current[index];
        if (replacing && !window.any.motion.matches) {
          value.getAnimations().forEach(animation => animation.cancel());
          value.animate([{ opacity:.45, transform:"translateY(4px)" }, { transform:"translateY(-1px)", offset:.7 },
            { opacity:1, transform:"none" }], {duration:210, easing:"ease-out"});
        }
      }
      value.toggleAttribute("data-changed", Boolean(prior && prior[index] !== current[index]));
    });
    byId("trace-status").textContent = result;
    byId("trace-description").textContent = why;
    byId("trace-description").hidden = result === why;
    byId("trace-counter").textContent = number.format(step + 1) + " / " + number.format(example.steps.length);
    scrub.max = String(example.steps.length);
    scrub.value = String(step + 1);
    scrub.setAttribute("aria-valuetext", byId("trace-counter").textContent + " · " + result);
    previous.disabled = step === 0;
    next.disabled = step === example.steps.length - 1;
    if (focused === next && next.disabled) previous.focus({ preventScroll: true });
    else if (focused === previous && previous.disabled) next.focus({ preventScroll: true });
  }
  function move(to) {
    step = to;
    render();
    window.any.saveState({ index:Number(selector.value), step });
  }
  selector.addEventListener("change", () => move(0));
  previous.addEventListener("click", () => move(step - 1));
  next.addEventListener("click", () => move(step + 1));
  scrub.addEventListener("input", () => move(scrub.valueAsNumber - 1));
  render();
}

export function codeTrace(recipe) {
  const { cases, watch, source, codeLanguage, prompt, lang } = recipe;

  const persian = lang === "fa";
  const label = persian
    ? { trace: "روند اجرای کد", case: "ورودی", previous: "گام قبل", next: "گام بعد", watch: "مقدار متغیرها" }
    : { trace: "Code trace", case: "Input case", previous: "Previous step", next: "Next step", watch: "Variable values" };
  const navigation = actionButton("trace-previous", label.previous, "previous", { iconOnly: true }) +
    `<input type="range" data-keep-range id="trace-scrub" min="1" max="${cases[0].steps.length}" value="1" aria-label="${label.trace}">
      <span id="trace-counter" dir="ltr"></span>` +
    actionButton("trace-next", label.next, "next", { primary: true, iconOnly: true });
  const makeCheck = (caseIndex, stepIndex) => {
    const { line, values, result } = cases[caseIndex].steps[stepIndex];
    return [
      { target: "trace-line-" + line, attribute: "aria-current", expected: "step" },
      { target: "trace-value-0", expected: values[0] },
      { target: "trace-status", expected: result },
    ];
  };
  return {
    style,
    figure: `<figcaption dir="auto">${html(prompt)}</figcaption>
      <div class="trace-context"><select id="trace-case" aria-label="${label.case}">${cases.map(({ name }, index) =>
        `<option value="${index}">${html(name)}</option>`).join("")}</select><bdi id="trace-input" dir="ltr"></bdi></div>
      <pre id="trace-code" class="trace-code" data-any-object dir="ltr" tabindex="0" aria-label="${label.trace} · ${html(codeLanguage)}"><code>${source.split(/\r?\n/).map((line, index) =>
        `<span class="trace-line" data-line="${index + 1}" id="trace-line-${index + 1}">${html(line || " ")}</span>`).join("")}</code></pre>
      <dl class="trace-watch" aria-label="${label.watch}">${watch.map((name, index) =>
        `<div><dt><bdi dir="ltr">${html(name)}</bdi></dt><dd id="trace-value-${index}" data-trace-value dir="ltr"></dd></div>`).join("")}</dl>`,
    controls: `<div class="trace-controls">${navigation}</div>`,
    result: `<strong id="trace-status" dir="auto"></strong><span id="trace-description" dir="auto"></span>`,
    steps: [
      { action: "click", control: "trace-next", verify: makeCheck(0, 1) },
      { action: "key", control: "trace-scrub", key: "Home", verify: makeCheck(0, 0) },
      { action: "select", control: "trace-case", value: "1", verify: makeCheck(1, 0) },
      { action: "click", control: "trace-next", verify: makeCheck(1, 1) },
    ],
    mount: mountTrace, data: { cases, locale: lang },
  };
}
