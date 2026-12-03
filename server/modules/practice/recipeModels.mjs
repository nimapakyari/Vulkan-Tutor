import { actionButton, html } from "./recipeVisuals.mjs";

function mountPhases({ target }) {
  const get = id => document.getElementById(id);
  const dial = get("phase-angle");
  const orbit = get("phase-orbit");
  const names = { 0: "New Moon", 90: "First quarter", 180: "Full Moon", 270: "Third quarter" };
  const checkpoints = { new: 0, "first-quarter": 90, full: 180, "third-quarter": 270 };
  const radius = 46;
  const radians = Math.PI / 180;
  function draw() {
    const degrees = dial.valueAsNumber;
    const sine = Math.sin(degrees * radians);
    const cosine = Math.cos(degrees * radians);
    const x = 132 - 74 * cosine;
    const y = 104 + 74 * sine;
    get("phase-moon").setAttribute("transform", "translate(" + x + " " + y + ")");
    get("phase-viewline").setAttribute("d", "M132 104L" + x + " " + y);
    const edge = [];
    const terminator = [];
    const waxing = degrees <= 180;
    for (let i = 0; i <= 40; i++) {
      const y = radius * (i / 20 - 1);
      const x = Math.sqrt(Math.max(0, radius ** 2 - y ** 2)) * (waxing ? 1 : -1);
      edge.push(x + "," + y);
      terminator.unshift(x * cosine + "," + y);
    }
    get("phase-lit").setAttribute("d", "M" + [...edge, ...terminator].join("L") + "Z");
    const name = names[degrees] ?? (degrees < 180
      ? degrees < 90 ? "Waxing crescent" : "Waxing gibbous"
      : degrees < 270 ? "Waning gibbous" : "Waning crescent");
    const percent = String(Math.round((1 - cosine) * 50)) + "%";
    get("phase-name").textContent = name;
    get("phase-percent").textContent = percent;
    get("phase-position").textContent = degrees + "°";
    dial.setAttribute("aria-valuetext", degrees + " degrees, " + name + ", " + percent + " lit");
    get("phase-feedback").textContent = "";
    get("scene-result").removeAttribute("data-tone");
  }
  function move(event) {
    const screen = orbit.getScreenCTM();
    if (!screen) return;
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(screen.inverse());
    if (Math.hypot(x - 132, y - 104) < 14) return;
    dial.value = (Math.round(Math.atan2(y - 104, 132 - x) / radians) + 360) % 360;
    draw();
  }
  orbit.addEventListener("pointerdown", event => {
    if (event.button !== 0 || !event.isPrimary) return;
    orbit.setPointerCapture(event.pointerId);
    move(event);
  });
  orbit.addEventListener("pointermove", event => {
    if (orbit.hasPointerCapture(event.pointerId)) move(event);
  });
  dial.addEventListener("input", draw);
  get("phase-check")?.addEventListener("click", () => {
    const delta = Math.abs(checkpoints[target] - dial.valueAsNumber);
    const correct = Math.min(delta, 360 - delta) <= 6;
    if (correct) { dial.value = checkpoints[target]; draw(); }
    get("scene-result").dataset.tone = correct ? "success" : "hint";
    get("phase-feedback").textContent = correct ? "The orbit and the Earth view agree." :
      "Check the Earth view. A quarter phase shows half of the disc lit.";
    if (!correct && (target === "new" || target === "full")) get("phase-feedback").textContent =
      "Compare which side of Earth the Moon is on relative to the incoming sunlight.";
  });
  draw();
}

export function phaseLab({ prompt, start, target }) {
  const firstPosition = start === 0 ? 359 : 0;
  const nextPosition = firstPosition === 0 ? 1 : 358;
  return {
    figure: `<figcaption>${html(prompt)}</figcaption><div class="phase-views" data-any-object>
      <div class="phase-view"><strong>Orbit view</strong>
        <svg id="phase-orbit" viewBox="0 0 230 208" aria-label="Drag the Moon around Earth" role="img">
          <title>Orbit viewed from its north side, with sunlight from the left</title>
          <circle class="phase-track" cx="132" cy="104" r="74"/>
          <path class="phase-rays" d="M11 70h28m-5-5 5 5-5 5M11 104h28m-5-5 5 5-5 5M11 138h28m-5-5 5 5-5 5"/>
          <text x="11" y="41" class="phase-small">Sunlight</text>
          <path id="phase-viewline"/>
          <circle class="phase-earth" cx="132" cy="104" r="13"/>
          <text x="132" y="132" text-anchor="middle" class="phase-small">Earth</text>
          <g id="phase-moon"><circle class="phase-grip" r="17"/><circle class="phase-disc" r="10"/>
            <path class="phase-light" d="M0-10A10 10 0 0 0 0 10Z"/>
          </g>
        </svg>
      </div>
      <div class="phase-view phase-observer"><strong>Seen from Earth</strong>
        <svg viewBox="-58 -58 116 116" aria-label="Lit part of the Moon visible from Earth" role="img">
          <circle class="phase-disc" r="46"/><path id="phase-lit" class="phase-light"/>
          <circle class="phase-outline" r="46" fill="none"/>
        </svg>
        <span><b id="phase-percent"></b> lit</span>
      </div>
    </div>`,
    controls: `<div class="phase-actions"><label class="phase-dial" for="phase-angle"><span>Orbital position <b id="phase-position"></b></span>
      <input id="phase-angle" type="range" min="0" max="359" value="${start}" dir="ltr"></label>
      ${target ? actionButton("phase-check", "Check phase", "check", { primary: true }) : ""}</div>`,
    result: '<strong id="phase-name"></strong><p id="phase-feedback"></p>',
    style: phaseStyle,
    mount: mountPhases,
    data: { target },
    steps: [
      { action: "key", control: "phase-angle", key: firstPosition === 0 ? "Home" : "End",
        verify: [{ target: "phase-percent", expected: "0%" }, { target: "phase-position", expected: firstPosition + "°" }] },
      { action: "key", control: "phase-angle", key: firstPosition === 0 ? "ArrowRight" : "ArrowLeft",
        verify: [{ target: "phase-position", expected: nextPosition + "°" }] },
    ],
  };
}

const phaseStyle = `
  .recipe[data-scene-kind=phase-lab] [data-any-figure] {
    display:grid; gap:var(--space-2); padding:0; background:none; overflow:visible; border-radius:0;
  }
  .recipe[data-scene-kind=phase-lab] figcaption { margin:0; color:var(--body-ink); font-size:.875rem }
  .recipe .phase-views { display:grid; gap:var(--space-3); min-inline-size:0 }
  .recipe .phase-views { grid-template-columns: minmax(0,1.3fr) minmax(0,1fr) }
  .recipe .phase-view { display:grid; grid-template-rows:auto minmax(0,1fr); align-content:center; min-inline-size:0; padding:var(--space-2); background:var(--stage); border-radius:var(--radius-control) }
  .recipe .phase-view strong { padding-inline:.25rem; font-size:.84rem }
  .recipe .phase-view svg { inline-size:100%; block-size:auto; max-block-size:15rem; display:block }
  .recipe .phase-observer { grid-template-rows:auto 1fr auto; text-align:center }
  .recipe .phase-observer svg { align-self:center; justify-self:center; inline-size:min(75%,8rem) }
  .recipe .phase-observer span { color:var(--muted); font-size:.83rem }
  .recipe .phase-track { fill:none; stroke:var(--soft-line); stroke-width:1.75; stroke-dasharray:3 3 }
  .recipe #phase-orbit { touch-action:none; cursor:grab }
  .recipe #phase-orbit:active { cursor:grabbing }
  .recipe .phase-rays { fill:none; stroke:var(--notice-ink); stroke-width:2; stroke-linecap:round; stroke-linejoin:round }
  .recipe .phase-small { fill:var(--muted); font:700 12px Any Latin,system-ui,sans-serif }
  .recipe .phase-earth { fill:var(--canvas-blue) }
  .recipe #phase-viewline { stroke:var(--canvas-blue); stroke-width:1.35; stroke-dasharray:2 4; opacity:.65 }
  .recipe .phase-grip { fill:var(--accent); stroke:var(--accent-line); stroke-width:1.1 }
  .recipe .phase-disc { fill:#263954 }
  .recipe .phase-light { fill:#f9d99a }
  .recipe .phase-outline { stroke:var(--soft-line); stroke-width:1.5 }
  .recipe .phase-actions { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:end; inline-size:100%; gap:var(--space-3) }
  .recipe .phase-dial { display:grid; gap:.1rem; min-inline-size:0; font-size:.84rem }
  .recipe .phase-dial span { display:flex; justify-content:space-between; gap:var(--space-2) }
  .recipe .phase-dial input { margin:0; min-block-size:var(--control-size); inline-size:100%; accent-color:var(--focus) }
  .recipe #phase-feedback { margin:.25rem 0 0; font-size:.86rem }
  .recipe #phase-feedback:empty { display:none }
  @media(max-width:360px) {
    .recipe .phase-views { gap:var(--space-2) }
    .recipe .phase-small { font-size:15px }
  }
  @media(max-width:400px) {
    .recipe .phase-actions { grid-template-columns:1fr; gap:var(--space-2) }
    .recipe #phase-check { justify-self:end }
  }
`;
