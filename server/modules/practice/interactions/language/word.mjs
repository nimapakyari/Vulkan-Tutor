import { sceneGlyph } from "./focus.mjs";
import { html } from "../../recipeVisuals.mjs";

function mountWord(examples) {
  const get = (id) => document.getElementById(id);
  const figure = get("word-examples");
  const gloss = get("word-gloss");
  const reveal = get("word-reveal");
  const buttons = examples.map((_, index) => get("word-choice-" + index));
  const panels = examples.map((_, index) => get("word-example-" + index));
  const saved = window.any.initialState;
  const revealed = [saved?.revealed?.[0] === true, saved?.revealed?.[1] === true];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let current = 0;
  const save = () => window.any.saveState({ current, revealed });
  function showMeaning() {
    gloss.hidden = !revealed[current];
    reveal.setAttribute("aria-expanded", String(revealed[current]));
    gloss.textContent = examples[current];
  }
  function show(index, animate = false) {
    if (index === current) return;
    panels[current].hidden = true;
    buttons[current].setAttribute("aria-pressed", "false");
    current = index;
    panels[current].hidden = false;
    buttons[current].setAttribute("aria-pressed", "true");
    figure.dataset.example = String(current);
    showMeaning();
    if (animate && !motion.matches && document.documentElement.dataset.practiceMotion !== "reduced") panels[current].animate([
      { opacity: 0.65, transform: "translateY(3px)" }, { opacity: 1, transform: "none" },
    ], { duration: 140, easing: "ease-out" });
  }
  buttons.forEach((button, index) => button.addEventListener("click", (event) => {
    if (current !== index) window.any.complete?.({ outcome: "finished" });
    show(index, event.detail > 0);
    save();
  }));
  reveal.addEventListener("click", () => {
    revealed[current] = !revealed[current];
    showMeaning();
    if (revealed[current]) window.any.complete?.({ outcome: "finished" });
    save();
  });
  if (saved?.current === 1 || saved === 1) show(1);
  else showMeaning();
}

function highlight(line, term) {
  const index = line.toLowerCase().indexOf(term.toLowerCase());
  if (index < 0) return html(line);
  return html(line.slice(0, index)) + "<mark>" + html(line.slice(index, index + term.length)) + "</mark>" +
    html(line.slice(index + term.length));
}

export function word({ lang, term, exampleLang, examples }) {

  const direction = /^(?:ar|fa|he|ur|ps|ckb)(?:-|$)/.test(exampleLang) ? "rtl" : "ltr";
  const check = (index) => ({ action: "click", control: "word-choice-" + index, verify: [
    { target: "word-examples", attribute: "data-example", expected: String(index) },
    { target: "word-reveal", attribute: "aria-expanded", expected: "false" },
  ] });
  return {
    figure: `<div id="word-examples" data-any-object data-example="0">${examples.map(({ line, icon }, index) =>
      `<div id="word-example-${index}" class="word-example"${index ? " hidden" : ""}>
        <span class="word-icon" data-icon="${icon}">${sceneGlyph(icon, 44)}</span>
        <p lang="${exampleLang}" dir="${direction}">${highlight(line, term)}</p>
      </div>`).join("")}</div>`,
    controls: `<div class="word-choices" role="group" aria-label="Usage situation">
      ${examples.map(({ cue }, index) => `<button type="button" id="word-choice-${index}" aria-pressed="${index === 0}">${html(cue)}</button>`).join("")}</div>`,
    result: `<span class="word-response"><button type="button" id="word-reveal" aria-expanded="false" aria-controls="word-gloss">
      Show meaning</button><span id="word-gloss" hidden>${html(examples[0].gloss)}</span></span>`,
    steps: [check(1), { action: "click", control: "word-reveal", verify: [{ target: "word-gloss", expected: examples[1].gloss }] }, check(0)],
    data: examples.map(({ gloss }) => gloss), mount: mountWord, style: wordStyle, sharedStyle: false,
  };
}

const wordStyle = `
  .recipe[data-scene-kind=word] { gap:.36rem; }
  .recipe[data-scene-kind=word] > [data-any-figure] { padding:.48rem .64rem; border-radius:12px; background:#f7f4ea; color:#202a45; }
  .recipe .word-example { display:grid; grid-template-columns:auto minmax(0,1fr); min-block-size:3.28rem; gap:.72rem; align-items:center; }
  .recipe .word-example p { margin:0; font-size:clamp(.94rem,3.8vw,1.15rem); line-height:1.44; font-weight:680; text-align:start; }
  .recipe .word-example mark { padding:.05rem .23rem; border-radius:4px; background:#cce7da; color:#204e43; box-decoration-break:clone; }
  .recipe .word-icon { --soft:#c8e7d8; display:grid; place-items:center; color:#225f55; background:#e5eee4; border-radius:11px; padding:.16rem; }
  .recipe .word-icon[data-icon=ticket], .recipe .word-icon[data-icon=door] { --soft:#f7d8bc; color:#77492c; background:#f2e4d3; }
  .recipe .word-icon[data-icon=clock], .recipe .word-icon[data-icon=bag] { --soft:#dcd4f1; color:#51477a; background:#ede5f2; }
  .recipe .word-icon svg { display:block; inline-size:clamp(36px,12vw,44px); block-size:auto; }
  .recipe .word-choices { display:flex; flex-wrap:wrap; gap:.3rem; inline-size:100%; }
  .recipe .word-choices button { flex:1 1 auto; min-block-size:44px; padding:.22rem .55rem; font-size:.87rem; }
  .recipe[data-scene-kind=word] > [data-any-result] { min-block-size:2.65rem; font-size:.87rem; padding:.2rem .46rem; }
  .recipe .word-response { display:grid; justify-items:start; inline-size:100%; }
  .recipe #word-reveal { display:inline-flex; align-items:center; gap:.42rem; min-block-size:44px; padding:.15rem .36rem;
    color:#c2f3df; border:0; border-radius:6px; background:transparent; font-size:.87rem; font-weight:690; box-shadow:none; }
  .recipe #word-reveal::after { content:""; width:7px; height:7px; border-block-end:1.5px solid currentColor;
    border-inline-end:1.5px solid currentColor; transform:rotate(45deg); translate:0 -2px; }
  .recipe[dir=rtl] #word-reveal::after { transform:rotate(-45deg); }
  .recipe #word-reveal[aria-expanded=true]::after { scale:1 -1; translate:0 1px; }
  .recipe #word-gloss { padding:0 .36rem .46rem; font-weight:570; }
  @media (min-width:510px) {
    .recipe[data-scene-kind=word] { grid-template-columns:minmax(0,1.25fr) minmax(10rem,1fr); align-items:center; column-gap:.55rem; }
    .recipe[data-scene-kind=word] > [data-any-figure] { grid-row:span 2; align-self:stretch; display:grid; align-items:center; }
    .recipe[data-scene-kind=word] > [data-any-controls] { grid-column:2; }
    .recipe[data-scene-kind=word] > [data-any-result] { grid-column:2; }
  }
`;
