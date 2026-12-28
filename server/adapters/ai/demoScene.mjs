// One working reference scene for the offline demo and browser tests.
export const demoSceneInteraction = { steps: [{
  action: "drag", control: "end-handle", to: "target-point",
  keyboard: { control: "gain", key: "ArrowRight", count: 6 },
  verify: [
    { target: "total", expected: "12 + 24 = 36" },
    { target: "end-handle", attribute: "cy", expected: "36" },
    { target: "gain-amount", expected: { operation: "difference", numbers: [36, 12] } },
  ],
}, {
  action: "key", control: "gain", key: "Home",
  verify: [{ target: "total", expected: "12 + 0 = 12" }, { target: "end-handle", attribute: "cy", expected: "108" }],
}] };

const growthDiagram = `<svg id="growth-chart" viewBox="0 0 360 169" aria-label="A quantity of 12 and its adjustable new value">
    <defs><linearGradient id="growth-area" x2="0" y2="1">
      <stop stop-color="#87bded" stop-opacity=".26"/><stop offset="1" stop-color="#87bded" stop-opacity=".03"/>
    </linearGradient></defs>
    <path class="gain-grid" d="M47 36H321 M47 72H321 M47 108H321 M47 144H321"/>
    <path id="gain-area" fill="url(#growth-area)" d="M78 144V108L286 54V144Z"/>
    <path id="gain-curve" class="gain-curve" d="M78 108L286 54"/>
    <path class="gain-guide" d="M286 18V144"/>
    <circle class="gain-origin" cx="78" cy="108" r="4"/>
    <circle id="target-point" class="gain-target" cx="286" cy="36" r="8"/>
    <text class="gain-target-label" x="271" y="36" text-anchor="end" dominant-baseline="middle">Goal</text>
    <circle id="end-handle" cx="286" cy="54" r="12" class="gain-handle"/>
    <text class="gain-axis" x="78" y="161" text-anchor="middle">Start</text>
    <text class="gain-axis" x="286" y="161" text-anchor="middle">End</text>
  </svg>`;

export const demoSceneMarkup = `
<figure class="gain-scene">
  ${growthDiagram}
  <div class="gain-controls">
    <label for="gain">Explore the increase</label><input id="gain" type="range" min="0" max="30" value="18">
    <p class="gain-result"><strong id="total">12 + 18 = 30</strong><span>Change <b id="gain-amount">18</b></span></p>
  </div>
</figure>`;

export const demoSceneStyle = `
.gain-scene { max-width: 32rem; margin-block: 1rem; }
.gain-scene svg { display: block; width: 100%; border-radius: 18px; background: #202733; }
.gain-grid,.gain-guide { fill: none; stroke: #415065; stroke-width: 1; }
.gain-guide { stroke-dasharray: 3 5; }
.gain-curve { fill: none; stroke: var(--scene-active); stroke-width: 2.5; stroke-linecap: round; }
.gain-origin { fill: #d3deec; }
.gain-handle { fill: #b7ddf8; stroke: #23364b; stroke-width: 2; cursor: grab; touch-action: none; }
.gain-handle:active { cursor: grabbing; }
.gain-target { fill: #30445c; stroke: var(--scene-compare); stroke-dasharray: 2 3; cursor: pointer; }
.gain-axis,.gain-target-label { fill: var(--ink, #263648); font-size: 15px; }
.gain-controls { display: grid; padding: .65rem .2rem 0; gap: .3rem; }
.gain-controls label { color: var(--muted); font-size: .82rem; }
.gain-controls input { width: 100%; min-height: 32px; margin: 0; }
.example .gain-result { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: .25rem .85rem; margin: .35rem 0 0; }
.gain-result strong { font-variant-numeric: tabular-nums; font-size: clamp(1.12rem, 4.7vw, 1.6rem); }
.gain-result span { color: var(--muted); font-size: .9rem; }
`;

export const demoSceneScript = `
const gain = document.getElementById("gain");
if (gain) {
  const chart = document.getElementById("growth-chart");
  const handle = document.getElementById("end-handle");
  const curve = document.getElementById("gain-curve");
  const area = document.getElementById("gain-area");
  const goal = document.getElementById("target-point");
  const total = document.getElementById("total");
  const amount = document.getElementById("gain-amount");
  let screenToChart;
  let motion;
  function render() {
    const change = Number(gain.value);
    const end = 12 + change;
    const y = 144 - end * 3;
    handle.setAttribute("cy", y);
    curve.setAttribute("d", "M78 108L286 " + y);
    area.setAttribute("d", "M78 144V108L286 " + y + "V144Z");
    amount.textContent = change;
    total.textContent = "12 + " + change + " = " + end;
    expected = String(end);
    question = "What is 12 + " + change + "?";
  }
  gain.addEventListener("input", render);
  handle.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    motion?.stop();
    screenToChart = chart.getScreenCTM()?.inverse();
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener("pointermove", (event) => {
    if (!screenToChart || !handle.hasPointerCapture(event.pointerId)) return;
    const { y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(screenToChart);
    gain.value = Math.round((108 - y) / 3);
    render();
  });
  handle.addEventListener("lostpointercapture", () => { screenToChart = null; });
  function confirmChange() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !window.Motion) return;
    motion?.stop();
    motion = window.Motion.animate(curve, { opacity: [.55, 1] }, { duration: .18 });
  }
  handle.addEventListener("pointerup", confirmChange);
  goal.addEventListener("click", () => { gain.value = 24; render(); confirmChange(); });
}
`;

export const demoTeachingGrowth = ":::activity " + JSON.stringify({
  title: "Explore the change", skill: "absolute-change", libraries: ["motion"], interaction: demoSceneInteraction,
}) + `
<main data-any-scene lang="en" dir="ltr">
  <figure data-any-figure>${growthDiagram}</figure>
  <div data-any-controls><label for="gain">Explore the increase</label><input id="gain" type="range" min="0" max="30" value="18"></div>
  <output data-any-result aria-live="polite"><strong id="total">12 + 18 = 30</strong><span>Change <b id="gain-amount">18</b></span></output>
</main>
<style>${demoSceneStyle}</style>
<script>let question, expected;${demoSceneScript}</script>
:::end`;
