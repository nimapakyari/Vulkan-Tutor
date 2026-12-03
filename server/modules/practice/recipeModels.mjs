import { actionButton, actionIcon, html } from "./recipeVisuals.mjs";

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
    style: modelStyle,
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

function mountEvents({ events }) {
  const get = id => document.getElementById(id);
  const guard = get("event-guard");
  const register = get("event-register");
  const attempts = get("event-attempts");
  let writes = 0;
  const seen = new Set();
  let count = 0;
  function record({ key, label }) {
    count++;
    const repeated = seen.has(key);
    const accepted = !guard.checked || !repeated;
    if (accepted) {
      writes++;
      const row = document.createElement("li");
      row.textContent = key + " · " + label;
      row.toggleAttribute("data-duplicate", repeated);
      register.append(row);
    }
    const attempt = document.createElement("li");
    attempt.textContent = "#" + count + " · " + key + (accepted ? " → committed" : " → skipped");
    attempts.prepend(attempt);
    if (attempts.children.length > 4) attempts.lastElementChild.remove();
    if (register.children.length > 6) register.firstElementChild.remove();
    seen.add(key);
    get("event-last").textContent = accepted ? repeated ? "A duplicate was written." : "One new entry was written." : "Same key. No new entry.";
    get("event-count").textContent = String(writes);
    get("scene-result").dataset.tone = repeated ? accepted ? "hint" : "success" : "";
  }
  events.forEach((event, index) => {
    get("event-send-" + index).onclick = () => record(event);
  });
  get("event-reset").onclick = () => {
    writes = 0;
    seen.clear();
    count = 0;
    register.replaceChildren();
    attempts.replaceChildren();
    get("event-count").textContent = "0";
    get("event-last").textContent = "";
    get("scene-result").removeAttribute("data-tone");
  };
}

export function eventLab({ prompt, register, events }) {
  const expectCount = (control, expected) => ({ action: "click", control, verify: [{ target: "event-count", expected }] });
  return {
    figure: `<figcaption>${html(prompt)}</figcaption><div class="event-flow" data-any-object>
      <section><h3>Requests</h3><ol id="event-attempts"></ol></section>
      <div class="event-connector" aria-hidden="true">→</div>
      <section><h3>${html(register)} <strong id="event-count">0</strong></h3><ol id="event-register"></ol></section></div>`,
    controls: `<div class="event-controls"><div class="event-sends" role="group" aria-label="Send a request">
      ${events.map(({ label, key }, index) => `<button id="event-send-${index}" type="button" aria-label="Send ${html(label)}" class="scene-action">
        ${actionIcon("send")}<span>${html(label)} <small>${html(key)}</small></span></button>`).join("")}</div>
      <div class="scene-actions event-settings">
        <label class="event-rule"><input id="event-guard" type="checkbox"> Reject repeated keys</label>
        ${actionButton("event-reset", "Reset", "reset")}
      </div></div>`,
    result: '<span id="event-last"></span>',
    style: modelStyle,
    mount: mountEvents,
    data: { events },
    steps: [expectCount("event-send-0", "1"), expectCount("event-send-0", "2"),
      { action: "key", control: "event-guard", key: "Space", verify: [{ target: "event-count", expected: "2" }] },
      expectCount("event-send-0", "2"), expectCount("event-send-1", "3")],
  };
}

const modelStyle = `
  .recipe:is([data-scene-kind=phase-lab],[data-scene-kind=event-lab]) [data-any-figure] {
    display:grid; gap:var(--space-2); padding:0; background:none; overflow:visible; border-radius:0;
  }
  .recipe:is([data-scene-kind=phase-lab],[data-scene-kind=event-lab]) figcaption { margin:0; color:var(--body-ink); font-size:.875rem }
  .recipe :is(.phase-views,.event-flow) { display:grid; gap:var(--space-3); min-inline-size:0 }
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
  .recipe .event-flow { grid-template-columns:minmax(0,1fr) auto minmax(0,1fr); align-items:center }
  .recipe .event-flow section { min-inline-size:0; min-block-size:9rem; align-self:stretch; background:var(--stage); border-radius:var(--radius-control); padding:var(--space-2) }
  .recipe .event-flow h3 { display:flex; align-items:center; justify-content:space-between; gap:.25rem; margin:.1rem 0 .45rem; font-size:.84rem; overflow-wrap:anywhere }
  .recipe .event-flow ol { display:grid; gap:.25rem; margin:0; padding:0; list-style:none }
  .recipe .event-flow ol:empty::after { content:"Empty"; color:var(--muted); font-size:.79rem }
  .recipe .event-flow li { border-inline-start:2px solid var(--canvas-blue); padding:.3rem; overflow-wrap:anywhere; background:var(--paper); border-radius:4px; font-size:.78rem; font-variant-numeric:tabular-nums }
  .recipe .event-flow [data-duplicate] { border-inline-start-color:var(--notice-ink); background:var(--notice-fill) }
  .recipe .event-connector { color:var(--muted); font-size:1.2rem }
  .recipe .event-rule { display:flex; align-items:center; gap:var(--space-2); min-block-size:var(--control-size); font-size:.86rem }
  .recipe .event-rule input { inline-size:1.1rem; block-size:1.1rem; accent-color:var(--focus) }
  .recipe .event-controls { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:start; gap:var(--space-2) var(--space-3); inline-size:100% }
  .recipe .event-sends { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,8.6rem),1fr)); gap:var(--scene-control-gap); min-inline-size:0 }
  .recipe .event-sends button { justify-content:flex-start; text-align:start; min-inline-size:0; padding:.45rem .6rem }
  .recipe .event-sends small { display:block; opacity:.85; line-height:1 }
  .recipe .event-settings { justify-content:space-between }
  .recipe[data-scene-kind=event-lab] [data-any-result]:has(span:empty) { display:none }
  @media(max-width:360px) {
    .recipe :is(.phase-views,.event-flow) { gap:var(--space-2) }
    .recipe .phase-small { font-size:15px }
  }
  @media(max-width:560px) {
    .recipe .event-controls { grid-template-columns:1fr }
    .recipe .event-sends { grid-template-columns:repeat(2,minmax(0,1fr)) }
  }
  @media(max-width:400px) {
    .recipe .phase-actions { grid-template-columns:1fr; gap:var(--space-2) }
    .recipe #phase-check { justify-self:end }
  }
`;
