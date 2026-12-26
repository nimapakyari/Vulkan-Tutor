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
    html:not([data-practice-motion=reduced]) .trace-watch dd[data-changed] {animation:trace-change .25s ease-out}
    @keyframes trace-change {from {transform:translateY(3px);opacity:.5}}
  }
  .trace-line[aria-current="step"] {
    border-radius: 5px; background:var(--interaction-selection); color:var(--ink);
    box-shadow: inset 3px 0 var(--interaction-accent);
  }
  .trace-watch { display: flex; flex-wrap: wrap; gap: .25rem .8rem; margin: 0; }
  .trace-watch div { display: inline-flex; gap: .26rem; align-items: baseline; min-inline-size: 0; }
  .trace-watch dt { color: var(--muted); font-size: .79rem; }
  .trace-watch dd { margin: 0; font-size: .84rem; font-weight: 720; overflow-wrap: anywhere; }
  .trace-watch dd[data-changed] { color: var(--interaction-accent); text-decoration: underline; text-underline-offset: .15em; }
  .trace-controls { display: flex; align-items: center; flex-wrap: wrap; gap: .4rem; }
  .recipe[dir=rtl] :is(#trace-previous,#trace-next) .scene-action-icon { transform:scaleX(-1); }
  html .recipe[data-scene-kind="code-trace"] > output { display: grid; gap:var(--space-1); min-block-size:0; background:transparent; }
  #trace-description { color: var(--body-ink); font-size: .83rem; }
  #trace-counter { color: var(--muted); font-size: .76rem; margin-inline-start: auto; }
`;

function mountTrace({ cases, locale }) {
  const byId = (id) => document.getElementById(id);
  const selector = byId("trace-case");
  const previous = byId("trace-previous");
  const next = byId("trace-next");
  const lines = [...byId("trace-code").querySelectorAll("[data-line]")];
  const values = [...document.querySelectorAll("[data-trace-value]")];
  let step = 0;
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
      value.textContent = current[index];
      value.toggleAttribute("data-changed", Boolean(prior && prior[index] !== current[index]));
    });
    byId("trace-status").textContent = result;
    byId("trace-description").textContent = why;
    byId("trace-description").hidden = result === why;
    byId("trace-counter").textContent = number.format(step + 1) + " / " + number.format(example.steps.length);
    previous.disabled = step === 0;
    next.disabled = step === example.steps.length - 1;
    if (focused === next && next.disabled) previous.focus({ preventScroll: true });
    else if (focused === previous && previous.disabled) next.focus({ preventScroll: true });
  }
  selector.addEventListener("change", () => { step = 0; render(); });
  previous.addEventListener("click", () => { step--; render(); });
  next.addEventListener("click", () => { step++; render(); });
  render();
}

export function codeTrace(recipe) {
  const { cases, watch, source, codeLanguage, prompt, lang } = recipe;

  const persian = lang === "fa";
  const label = persian
    ? { trace: "روند اجرای کد", case: "ورودی", previous: "گام قبل", next: "گام بعد", watch: "مقدار متغیرها" }
    : { trace: "Code trace", case: "Input case", previous: "Previous step", next: "Next step", watch: "Variable values" };
  const navigation = actionButton("trace-previous", label.previous, "previous", { iconOnly: true }) +
    actionButton("trace-next", label.next, "next", { primary: true });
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
    controls: `<div class="trace-controls">${navigation}</div><span id="trace-counter" dir="ltr"></span>`,
    result: `<strong id="trace-status" dir="auto"></strong><span id="trace-description" dir="auto"></span>`,
    steps: [
      { action: "click", control: "trace-next", verify: makeCheck(0, 1) },
      { action: "select", control: "trace-case", value: "1", verify: makeCheck(1, 0) },
      { action: "click", control: "trace-next", verify: makeCheck(1, 1) },
    ],
    mount: mountTrace, data: { cases, locale: lang },
  };
}
