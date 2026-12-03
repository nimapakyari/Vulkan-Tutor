import { html } from "./recipeVisuals.mjs";

export const contextPalettes = {
  lightness: { sample: "#919191", surrounds: [[42, 42, 42], [224, 224, 224]], neutral: [104, 104, 104] },
  hue: { sample: "#989898", surrounds: [[184, 115, 97], [78, 142, 152]], neutral: [104, 104, 104] },
};

export function blendSurround(neutral, surround, strength) {
  const weight = strength / 100;
  const channels = neutral.map((channel, index) => Math.round(channel + (surround[index] - channel) * weight));
  return "rgb(" + channels.join(", ") + ")";
}

function mountColorContext({ palette, labels, locale }, blend) {
  const get = (id) => document.getElementById(id);
  const fields = [get("context-first-field"), get("context-second-field")];
  const captions = [get("context-first-caption"), get("context-second-caption")];
  const range = get("context-strength");
  const strength = get("context-value");
  const compare = get("context-compare");
  const swap = get("context-swap");
  const proof = get("context-proof");
  const observation = get("context-observation");
  const saved = window.any.initialState;
  const percent = new Intl.NumberFormat(locale, { style: "percent" });
  let amount = Number.isInteger(saved?.amount) && saved.amount >= 0 && saved.amount <= 100 ? saved.amount : 100;
  let swapped = saved?.swapped === true;
  let comparing = saved?.comparing === true && amount > 0;

  function render() {
    const visibleAmount = comparing ? 0 : amount;
    const equality = visibleAmount === 0;
    const formatted = percent.format(visibleAmount / 100);
    fields.forEach((field, index) => {
      const source = swapped ? 1 - index : index;
      const color = blend(palette.neutral, palette.surrounds[source], visibleAmount);
      field.dataset.rgb = color;
      field.style.setProperty("--context-field", color);
      captions[index].textContent = equality ? labels.neutral : labels.surrounds[source];
    });
    range.disabled = comparing;
    range.value = String(visibleAmount);
    range.setAttribute("aria-valuetext", formatted);
    strength.textContent = formatted;
    swap.disabled = equality;
    compare.disabled = !comparing && amount === 0;
    compare.setAttribute("aria-expanded", String(equality));
    compare.textContent = comparing ? labels.restore : labels.compare;
    proof.hidden = !equality;
    observation.hidden = equality;
  }
  function save() { window.any.saveState({ amount, comparing, swapped }); }
  range.addEventListener("input", () => { amount = Number(range.value); render(); save(); });
  compare.addEventListener("click", () => { comparing = !comparing; render(); save(); });
  swap.addEventListener("click", () => { swapped = !swapped; render(); save(); });
  render();
}

const style = `
  .recipe[data-scene-kind=color-context] {
    gap:.72rem; --contrast-line:#53606a; --contrast-ink:#e4edf2; --contrast-muted:#b4c0cb;
  }
  .recipe[data-scene-kind=color-context] > [data-any-figure] {
    padding:0; background:transparent; border-radius:0; color:var(--contrast-ink);
  }
  .recipe .context-question { margin:0 0 .63rem; font-size:.98rem; font-weight:730; }
  .recipe .context-study { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1px; }
  .recipe .context-piece { display:grid; min-inline-size:0; gap:.35rem; text-align:center; }
  .recipe .context-field {
    background-color:var(--context-field); display:grid; place-items:center; aspect-ratio:1.36;
    min-block-size:100px; max-block-size:230px; outline:1px solid #86888a; outline-offset:-1px;
  }
  .recipe .context-piece:first-child .context-field { border-start-start-radius:13px; border-end-start-radius:13px; }
  .recipe .context-piece:last-child .context-field { border-start-end-radius:13px; border-end-end-radius:13px; }
  .recipe .context-swatch { display:block; inline-size:clamp(32px,33%,91px); aspect-ratio:1; background-color:var(--context-swatch); }
  .recipe .context-caption { display:block; color:var(--contrast-muted); font-size:.77rem; min-block-size:1.25rem; }
  @media (prefers-reduced-motion:no-preference) {
    .recipe .context-field { transition:background-color 210ms cubic-bezier(.2,.72,.28,1); }
  }
  .recipe[data-scene-kind=color-context] > [data-any-controls] { gap:.42rem .65rem; }
  .recipe .context-slider { display:grid; grid-template-columns:1fr auto; gap:0 .55rem; flex:1 0 min(100%,14rem); align-items:center; }
  .recipe .context-slider label { font-size:.83rem; font-weight:700; color:var(--contrast-ink); }
  .recipe .context-slider span { color:#b5e6d5; font-size:.81rem; font-variant-numeric:tabular-nums; }
  .recipe .context-slider input { grid-column:1/-1; min-block-size:44px; margin:0; inline-size:100%; accent-color:var(--brand-ice); cursor:ew-resize; }
  .recipe .context-slider input:disabled { opacity:.56; cursor:default; }
  .recipe[data-scene-kind=color-context] > [data-any-result] {
    background:transparent; border:0; padding:.43rem 0 .1rem; min-block-size:2.6rem; color:var(--activity-line); font-size:.84rem;
    border-block-start:1px solid var(--contrast-line); border-radius:0;
  }
  .recipe .context-proof { display:flex; flex-wrap:wrap; align-items:center; gap:.28rem .55rem; }
  .recipe .context-proof strong { color:#b6e8d7; }
  .recipe .context-proof bdi { color:#dee8eb; font:650 .78rem ui-monospace,Consolas,monospace; }
`;

export function colorContext({ mode, prompt, lang }) {

  const palette = contextPalettes[mode];
  const labels = {
    figure: "Two color squares against two surrounds", strength: "Surround difference", compare: "Match backgrounds",
    restore: "Restore surrounds", swap: "Swap backgrounds", neutral: "Equal surround",
    proof: "Both squares have the same color.", observation: "Watch the squares as the surrounds change.",
    surrounds: mode === "lightness" ? ["Dark surround", "Light surround"] : ["Warm surround", "Cool surround"],
  };
  const [first, second] = palette.surrounds.map((color) => blendSurround(palette.neutral, color, 100));
  const equal = blendSurround(palette.neutral, palette.neutral, 0);
  const piece = (id, color, caption) => '<div class="context-piece"><span id="context-' + id + '-field" class="context-field" style="--context-field:' +
    color + '" data-rgb="' + color + '"><i class="context-swatch" aria-hidden="true"></i></span><span class="context-caption" id="context-' + id +
    '-caption">' + caption + '</span></div>';
  const field = (id, expected) => ({ target: "context-" + id + "-field", attribute: "data-rgb", expected });
  return {
    figure: '<p class="context-question">' + html(prompt) + '</p><div class="context-study" data-any-object role="group" aria-label="' + labels.figure +
      '" style="--context-swatch:' + palette.sample + '" dir="ltr">' + piece("first", first, labels.surrounds[0]) +
      piece("second", second, labels.surrounds[1]) + '</div>',
    controls: '<div class="context-slider"><label for="context-strength">' + labels.strength + '</label><span id="context-value" aria-hidden="true"></span>' +
      '<input id="context-strength" type="range" min="0" max="100" step="5" value="100" dir="ltr"></div>' +
      '<button type="button" id="context-compare" aria-controls="context-proof" data-any-primary disabled>' + labels.compare + '</button>' +
      '<button type="button" id="context-swap" disabled>' + labels.swap + '</button>',
    result: '<span id="context-observation">' + labels.observation + '</span><span class="context-proof" id="context-proof" hidden><strong>' + labels.proof +
      '</strong><bdi dir="ltr" id="context-code">' + palette.sample.toUpperCase() + '</bdi></span>',
    steps: [
      { action: "click", control: "context-compare", verify: [field("first", equal), field("second", equal),
        { target: "context-code", expected: palette.sample.toUpperCase() }] },
      { action: "click", control: "context-compare", verify: [field("first", first), field("second", second)] },
      { action: "click", control: "context-swap", verify: [field("first", second), field("second", first)] },
      { action: "key", control: "context-strength", key: "Home", verify: [field("first", equal), field("second", equal)] },
    ],
    mount: mountColorContext, helper: blendSurround, data: { palette, labels, locale: "en" }, style, sharedStyle: false,
  };
}
