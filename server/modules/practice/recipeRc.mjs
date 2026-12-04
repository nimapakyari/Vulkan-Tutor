import { html, playbackButton } from "./recipeVisuals.mjs";

const labels = {
    schematic: "A voltage source and a series resistor feed a capacitor and parallel load.",
    plot: "Capacitor voltage over time. Use the time slider for exact readings.",
    reference: "Reference", load: "Load resistance", time: "Time", voltage: "Capacitor voltage",
    final: "Final voltage", tau: "Time constant", play: "Play", pause: "Pause", step: "Step forward",
    jump: "Go to τ", jumpLabel: "Go to one time constant", timeUnit: "milliseconds",
  };

export function rcState({ supplyV, initialV, sourceKOhm, capacitanceMicroF }, load) {
  const total = sourceKOhm + load;
  return { load, initialV, steady: supplyV * load / total, tau: sourceKOhm * load / total * capacitanceMicroF };
}

export function rcVoltage({ initialV, steady, tau }, time) {
  return initialV + (steady - initialV) * -Math.expm1(-time / tau);
}

const plotBounds = { x: 52, right: 436, top: 22, bottom: 163 };
const numeric = (value) => Number(value.toPrecision(4));

function scales(states) {
  const horizon = 4.6 * states[2].tau;
  const timeUnit = 10 ** Math.floor(Math.log10(horizon)) / 5;
  const maxTime = numeric(Math.ceil(horizon / timeUnit) * timeUnit);
  const values = [0, states[0].initialV, ...states.map(({ steady }) => steady)];
  const high = Math.max(...values);
  const low = Math.min(...values);
  const tickEstimate = Math.max(0.4, high - low) / 3;
  const unit = 10 ** Math.floor(Math.log10(tickEstimate));
  const voltageStep = Math.ceil(tickEstimate / unit) * unit;
  const minTick = Math.floor(low / voltageStep);
  const maxTick = Math.ceil(high / voltageStep);
  const ticks = Array.from({ length: maxTick - minTick + 1 }, (_, index) => numeric((minTick + index) * voltageStep));
  return { ...plotBounds, maxTime, minV: ticks[0], maxV: ticks.at(-1), ticks };
}

function graph(scale, labels) {
  const { x, right, top, bottom, minV, maxV, maxTime, ticks } = scale;
  const voltageTicks = ticks.map((value) => {
    const py = bottom - (value - minV) / (maxV - minV) * (bottom - top);
    return `<path class="scene-grid" d="M${x} ${py}H${right}"/>
      <text class="rc-tick" x="${x - 9}" y="${py + 4}" text-anchor="end">${value}</text>`;
  }).join("");
  const timeTicks = [0, 0.25, 0.5, 0.75, 1].map((part) => {
    const px = x + (right - x) * part;
    return `<text class="rc-tick" x="${px}" y="183" text-anchor="middle">${numeric(maxTime * part)}</text>`;
  }).join("");
  return `<svg id="rc-plot" class="scene-svg" viewBox="0 0 460 212" role="img" aria-label="${html(labels.plot)}" dir="ltr">
    <defs><linearGradient id="rc-area-fill" x1="0" x2="0" y2="100%"><stop stop-color="#b7ddca" stop-opacity=".67"/>
      <stop offset="1" stop-color="#dbebdf" stop-opacity=".12"/></linearGradient></defs>
    ${voltageTicks}${timeTicks}
    <path class="rc-axis" d="M${x} ${top}V${bottom}H${right}"/>
    <text class="rc-tick" x="${x}" y="12">V<tspan baseline-shift="sub" font-size="10">C</tspan> (V)</text>
    <text class="rc-tick" x="${right}" y="204" text-anchor="end">t (ms)</text>
    <path id="rc-area" fill="url(#rc-area-fill)"/>
    <path id="rc-reference" class="scene-path scene-quiet" stroke-dasharray="6 6" hidden/>
    <path id="rc-curve" class="scene-path scene-active"/>
    <path id="rc-tau-line" class="rc-tau-line" d=""/>
    <line id="rc-cursor" class="rc-cursor" x1="${x}" x2="${x}" y1="${top}" y2="${bottom}"/>
    <text id="rc-tau-mark" y="${top + 14}" class="rc-accent">τ</text>
    <g id="rc-point"><circle r="11" fill="#addec9" opacity=".8"/><circle r="5" fill="#166b60" stroke="#fffdf7" stroke-width="1.5"/></g>
  </svg>`;
}

function schematic({ supplyV, sourceKOhm, capacitanceMicroF }, start, labels) {
  return `<svg class="scene-svg rc-schematic" viewBox="0 0 288 132" role="img" aria-label="${html(labels.schematic)}" dir="ltr">
    <path class="rc-wire" d="M37 43V28H75M142 28H242V50M242 82V104H37V77M181 28V54M181 67V104M181 104V115m-10 0h20m-16 5h12m-8 5h4"/>
    <path class="rc-wire" d="M75 28h8l5 -7 8 14 8 -14 8 14 8 -14 8 14 6 -7h8"/>
    <path class="rc-load" d="M242 50l-7 4 14 5 -14 5 14 5 -14 5 7 8"/>
    <circle cx="37" cy="60" r="17" class="rc-source"/>
    <path class="rc-wire" d="M33 53h8m-4 -4v8m-4 9h8"/>
    <path class="scene-path scene-active" d="M164 54h34m-34 13h34"/>
    <circle cx="181" cy="28" r="5.2" class="rc-node"/><circle cx="181" cy="104" r="3.1" fill="#53637b"/>
    <text x="37" y="126" text-anchor="middle">${supplyV} V</text>
    <text x="110" y="14" text-anchor="middle">${sourceKOhm} kΩ</text>
    <text x="149" y="65" text-anchor="end">${capacitanceMicroF} µF</text>
    <text id="rc-load-label" class="rc-load-text" x="244" y="126" text-anchor="middle">${start.load} kΩ</text>
  </svg>`;
}

function mountRc({ scale, states, labels }, voltageAt) {
  const byId = (id) => document.getElementById(id);
  const range = byId("rc-time-input");
  const play = byId("rc-play");
  const plot = byId("rc-plot");
  const result = byId("scene-result");
  const motion = window.any?.motion ?? matchMedia("(prefers-reduced-motion: reduce)");
  const { x, right, top, bottom, minV, maxV, maxTime } = scale;
  const plotX = (time) => x + (right - x) * time / maxTime;
  const plotY = (volts) => bottom - (bottom - top) * (volts - minV) / (maxV - minV);
  const display = (value) => value.toFixed(2);
  const loadButtons = states.map((_, index) => byId("rc-load-" + index));
  let state = states[1];
  let selected = 1;
  let time = 0;
  let frame = 0;
  let grip = null;
  const elapsed = byId("rc-time");
  const voltage = byId("rc-voltage");
  const point = byId("rc-point");
  const cursor = byId("rc-cursor");
  const reference = byId("rc-reference");
  const regularTimes = Array.from({ length: 41 }, (_, index) => maxTime * index / 40);
  const traces = states.map((test) => {
    const early = Array.from({ length: 25 }, (_, index) => index * test.tau / 6).filter((at) => at <= maxTime);
    const times = [...new Set([...regularTimes, ...early])].sort((a, b) => a - b);
    return times.map((at, index) => (index ? "L" : "M") + plotX(at).toFixed(2) + " " + plotY(voltageAt(test, at)).toFixed(2)).join("");
  });
  reference.setAttribute("d", traces[1]);

  function draw(at) {
    time = Math.min(maxTime, Math.max(0, at));
    const volts = voltageAt(state, time);
    const px = plotX(time).toFixed(2);
    const py = plotY(volts).toFixed(2);
    range.value = time;
    if (!frame) range.setAttribute("aria-valuetext", display(time) + " " + labels.timeUnit);
    cursor.setAttribute("x1", px);
    cursor.setAttribute("x2", px);
    point.setAttribute("transform", "translate(" + px + " " + py + ")");
    elapsed.textContent = display(time);
    voltage.textContent = display(volts);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    play.dataset.action = motion.matches ? "step" : time >= maxTime ? "replay" : "play";
    play.title = motion.matches ? labels.step : time >= maxTime ? "Replay charge" : labels.play;
    play.setAttribute("aria-label", play.title);
    play.setAttribute("aria-pressed", "false");
    range.setAttribute("aria-valuetext", display(time) + " " + labels.timeUnit);
    result.setAttribute("aria-live", "polite");
  }

  function switchLoad(index) {
    state = states[index];
    loadButtons[selected].setAttribute("aria-pressed", "false");
    loadButtons[index].setAttribute("aria-pressed", "true");
    selected = index;
    byId("rc-load-label").textContent = state.load + " kΩ";
    byId("rc-curve").setAttribute("d", traces[index]);
    byId("rc-area").setAttribute("d", traces[index] + "L" + right + " " + bottom + "H" + x + "Z");
    reference.toggleAttribute("hidden", index === 1);
    byId("rc-reference-key").style.visibility = index === 1 ? "hidden" : "visible";
    byId("rc-final").textContent = display(state.steady);
    byId("rc-tau").textContent = display(state.tau);
    const marker = plotX(state.tau).toFixed(2);
    byId("rc-tau-line").setAttribute("d", "M" + marker + " " + (top + 21) + "V" + bottom);
    byId("rc-tau-mark").setAttribute("x", marker);
    draw(0);
    stop();
  }

  function seek(value) {
    draw(value);
    stop();
  }

  loadButtons.forEach((button, index) => button.addEventListener("click", () => {
    if (selected !== index) switchLoad(index);
  }));
  range.addEventListener("input", () => seek(Number(range.value)));
  byId("rc-jump").addEventListener("click", () => seek(state.tau));
  play.addEventListener("click", () => {
    const start = time >= maxTime ? 0 : time;
    if (motion.matches) { seek(start + state.tau / 2); return; }
    if (frame) { stop(); return; }
    const began = performance.now() - start / maxTime * 2800;
    result.setAttribute("aria-live", "off");
    play.dataset.action = "pause";
    play.title = labels.pause;
    play.setAttribute("aria-label", play.title);
    play.setAttribute("aria-pressed", "true");
    function tick(now) {
      draw((now - began) * maxTime / 2800);
      if (time < maxTime) frame = requestAnimationFrame(tick);
      else stop();
    }
    frame = requestAnimationFrame(tick);
  });

  function slide(event) {
    const transform = plot.getScreenCTM();
    if (!transform) return;
    const pointer = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
    seek((pointer.x - x) * maxTime / (right - x));
  }

  plot.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || grip !== null) return;
    grip = event.pointerId;
    plot.setPointerCapture(grip);
    slide(event);
  });
  plot.addEventListener("pointermove", (event) => { if (event.pointerId === grip) slide(event); });
  plot.addEventListener("lostpointercapture", () => { grip = null; });
  motion.addEventListener("change", stop);
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  switchLoad(1);
}

export function rc(recipe) {
  const states = recipe.loadsKOhm.map((load) => rcState(recipe, load));
  const start = states[1];
  const scale = scales(states);
  const metric = (id, name, value, unit) => `<span class="rc-metric"><span>${html(name)}</span>
    <bdi dir="ltr"><strong id="${id}">${value.toFixed(2)}</strong> ${unit}</bdi></span>`;
  const button = (id, text, attributes = "") => `<button type="button" id="${id}" ${attributes}>${html(text)}</button>`;
  const options = `<div class="rc-load-options" role="group" aria-label="${html(labels.load)}">
    <span>${html(labels.load)}</span><div dir="ltr">${states.map(({ load }, index) =>
      button("rc-load-" + index, load + " kΩ", `aria-pressed="${index === 1}"`)).join("")}</div></div>`;
  const { load } = states[2];
  const verify = (target, expected) => ({ target, expected });
  const ratio = (numerator) => ({ operation: "ratio", numbers: [numerator, recipe.sourceKOhm + load], tolerance: 0.00501 });
  const click = (control, ...checks) => ({ action: "click", control, verify: checks });

  return {
    figure: `<div class="rc-layout"><div class="rc-circuit">${schematic(recipe, start, labels)}${options}</div>
      ${graph(scale, labels)}</div>
      <figcaption class="rc-caption"><span id="rc-reference-key" style="visibility:hidden">
        ${html(labels.reference)} <bdi dir="ltr">${start.load} kΩ</bdi></span></figcaption>`,
    controls: `<div class="rc-controls"><div class="rc-scrub"><label for="rc-time-input">${html(labels.time)}</label>
      <input id="rc-time-input" type="range" min="0" max="${scale.maxTime}" step="any" value="0" dir="ltr"/></div>
      <div class="rc-actions">${playbackButton("rc-play", labels.play)}
      ${button("rc-jump", labels.jump, `aria-label="${html(labels.jumpLabel)}"`)}</div></div>`,
    result: `<span class="rc-metrics">${metric("rc-time", labels.time, 0, "ms")}
      ${metric("rc-voltage", labels.voltage, start.initialV, "V")}
      ${metric("rc-final", labels.final, start.steady, "V")}${metric("rc-tau", labels.tau, start.tau, "ms")}</span>`,
    steps: [
      click("rc-load-2", verify("rc-load-label", load + " kΩ"), verify("rc-final", ratio(recipe.supplyV * load)),
        verify("rc-tau", ratio(recipe.sourceKOhm * load * recipe.capacitanceMicroF))),
      click("rc-jump", verify("rc-time", states[2].tau.toFixed(2)),
        verify("rc-voltage", rcVoltage(states[2], states[2].tau).toFixed(2))),
      { action: "key", control: "rc-time-input", key: "Home", verify: [verify("rc-voltage", start.initialV.toFixed(2))] },
    ],
    mount: mountRc, helper: rcVoltage, data: { scale, states, labels }, style: rcStyle,
  };
}

const rcStyle = `
  .recipe .rc-layout { display:grid; grid-template-columns:minmax(0,1fr); align-items:center; gap:.42rem }
  .recipe .rc-circuit { background:#e9eee4; border:1px solid #d4ded3; border-radius:13px; padding:.44rem; }
  .recipe .rc-schematic { display:block; max-block-size:8rem; }
  .recipe :is(#rc-plot,.rc-schematic) { direction:ltr; unicode-bidi:isolate; }
  .recipe .rc-wire, .recipe .rc-load, .recipe .rc-axis { fill:none; stroke:#5b6c80; stroke-width:2; stroke-linecap:round; stroke-linejoin:round }
  .recipe .rc-load { stroke:#a44d2c; stroke-width:2.6 }
  .recipe .rc-source { fill:#f9f6ea; stroke:#617492; stroke-width:2 }
  .recipe .rc-node { fill:#2d8d75; stroke:#f9f6ea; stroke-width:1.7 }
  .recipe .scene-svg .rc-load-text { fill:#943d20 }
  .recipe #rc-plot { display:block; touch-action:pan-y; cursor:ew-resize; }
  .recipe .rc-tau-line { stroke:#a44d2c; stroke-dasharray:3 5; stroke-width:1.5; }
  .recipe .rc-cursor { stroke:#378271; stroke-width:1.4; }
  .recipe .scene-svg .rc-tick { fill:#42596e; font-size:15px }
  .recipe .scene-svg .rc-accent { fill:#943d20; text-anchor:middle; paint-order:stroke; stroke:var(--lab-paper); stroke-width:3px }
  .recipe > [data-any-figure] .rc-caption { color:#42596e; text-align:end; font-size:.78rem; min-block-size:1.55em; }
  .recipe #rc-reference-key::before { content:""; display:inline-block; inline-size:.9rem; margin-inline-end:.3rem; border-block-start:2px dashed #50698d; vertical-align:middle }
  .recipe .rc-controls { display:grid; inline-size:100%; row-gap:.12rem; padding-block:.15rem; }
  .recipe .rc-scrub, .recipe .rc-actions { display:flex; flex-wrap:wrap; gap:.35rem .55rem; align-items:center; }
  .recipe .rc-load-options { display:grid; gap:.24rem; padding:.36rem .15rem 0; }
  .recipe .rc-load-options > div { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.3rem; }
  .recipe .rc-load-options button, .recipe .rc-actions button { min-inline-size:44px; min-block-size:44px; }
  .recipe .rc-load-options > span { color:#44575e; font-size:.78rem; }
  .recipe .rc-load-options button {
    background:var(--lesson-surface); color:var(--body-ink); border:1px solid var(--line); border-radius:8px; padding:.45rem .18rem;
    font-size:.79rem; font-variant-numeric:tabular-nums; box-shadow:none; overflow-wrap:anywhere;
  }
  .recipe .rc-load-options button[aria-pressed=true] { background:var(--notice-fill); color:var(--notice-ink); border-color:var(--canvas-copper); font-weight:760; }
  .recipe .rc-load-options button:focus-visible { outline-color:var(--canvas-teal); outline-offset:2px; }
  .recipe .rc-scrub label { font-size:.84rem; color:var(--muted); }
  .recipe .rc-scrub input { flex:1 0 min(145px,100%); }
  .recipe .rc-metrics { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.36rem .55rem; font-variant-numeric:tabular-nums }
  .recipe .rc-metric { display:grid; gap:.12rem; font-size:.79rem; min-inline-size:0; }
  .recipe .rc-metric bdi { font-size:1rem; justify-self:start; }
  .recipe .rc-metric strong { color:#acead6; }
  @media (min-width:620px) {
    .recipe .rc-layout { grid-template-columns:minmax(0,.75fr) minmax(0,1fr); gap:.65rem }
    .recipe .rc-schematic { max-block-size:none; }
  }
  @media (max-width:420px) { .recipe .scene-svg .rc-tick { font-size:19px; } }
  @media (min-width:470px) { .recipe .rc-metrics { grid-template-columns:repeat(4,minmax(0,1fr)); } }
`;
