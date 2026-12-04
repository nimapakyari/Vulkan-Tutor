import { actionButton, html } from "../../recipeVisuals.mjs";

const style = `
  html .recipe[data-scene-kind="code-trace"] {
    gap: .55rem;
  }
  html .recipe[data-scene-kind="code-trace"] > [data-any-figure] {
    display: grid; gap: .6rem; padding: 0; border: 0; background: transparent; overflow: visible;
  }
  .trace-context { display: grid; gap: .2rem; }
  .trace-context strong { font-size: .86rem; }
  .trace-context small { color: var(--muted); font-size: .77rem; }
  .trace-code { position: relative; margin: 0; padding: .55rem .4rem; overflow: auto; max-block-size: 15rem; }
  .trace-code code { color: var(--ink); }
  .trace-line { display: flex; padding-inline: .35rem; min-inline-size: max-content; white-space: pre; }
  .trace-line::before { content: attr(data-line); color: var(--muted); inline-size: 2rem; flex: none; user-select: none; }
  .trace-line[aria-current="step"] {
    border-radius: 5px; background: var(--accent); color: var(--on-accent);
    box-shadow: inset 3px 0 var(--focus);
  }
  .trace-watch { display: flex; flex-wrap: wrap; gap: .25rem .8rem; margin: 0; }
  .trace-watch div { display: inline-flex; gap: .26rem; align-items: baseline; min-inline-size: 0; }
  .trace-watch dt { color: var(--muted); font-size: .79rem; }
  .trace-watch dd { margin: 0; font-size: .84rem; font-weight: 720; overflow-wrap: anywhere; }
  .trace-watch dd[data-changed] { color: var(--on-accent); text-decoration: underline; text-underline-offset: .15em; }
  .trace-controls { display: flex; align-items: center; flex-wrap: wrap; gap: .4rem; }
  .trace-controls label { display: flex; align-items: center; flex-wrap: wrap; gap: .25rem .4rem; font-size: .82rem; font-weight: 700; }
  .trace-controls select { max-inline-size: 100%; }
  .recipe[dir=rtl] :is(#trace-previous,#trace-next) .scene-action-icon { transform:scaleX(-1); }
  html .recipe[data-scene-kind="code-trace"] > output { display: grid; min-block-size: 5.2rem; background: var(--stage); }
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
    values.forEach((value, index) => {
      value.textContent = current[index];
      value.toggleAttribute("data-changed", Boolean(prior && prior[index] !== current[index]));
    });
    byId("trace-status").textContent = result;
    byId("trace-description").textContent = why;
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
  const navigation = persian
    ? actionButton("trace-previous", label.previous, "previous", { iconOnly: true }) +
      actionButton("trace-next", label.next, "next", { iconOnly: true, primary: true })
    : `<button id="trace-previous" type="button" disabled>${label.previous}</button>
      <button id="trace-next" type="button" data-any-primary>${label.next}</button>`;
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
    figure: `<div class="trace-context"><strong dir="auto">${html(prompt)}</strong><small>${label.trace} · <bdi dir="ltr">${html(codeLanguage)}</bdi></small></div>
      <pre id="trace-code" class="trace-code" data-any-object dir="ltr" tabindex="0" aria-label="${label.trace}"><code>${source.split(/\r?\n/).map((line, index) =>
        `<span class="trace-line" data-line="${index + 1}" id="trace-line-${index + 1}">${html(line || " ")}</span>`).join("")}</code></pre>
      <dl class="trace-watch" aria-label="${label.watch}">${watch.map((name, index) =>
        `<div><dt><bdi dir="ltr">${html(name)}</bdi></dt><dd id="trace-value-${index}" data-trace-value dir="ltr"></dd></div>`).join("")}</dl>`,
    controls: `<div class="trace-controls"><label>${label.case}<select id="trace-case">${cases.map(({ name }, index) =>
      `<option value="${index}">${html(name)}</option>`).join("")}</select></label>
      ${navigation}</div><span id="trace-counter" dir="ltr"></span>`,
    result: `<bdi id="trace-input" dir="ltr"></bdi><strong id="trace-status" dir="auto"></strong><span id="trace-description" dir="auto"></span>`,
    steps: [
      { action: "click", control: "trace-next", verify: makeCheck(0, 1) },
      { action: "select", control: "trace-case", value: "1", verify: makeCheck(1, 0) },
      { action: "click", control: "trace-next", verify: makeCheck(1, 1) },
    ],
    mount: mountTrace, data: { cases, locale: lang },
  };
}
