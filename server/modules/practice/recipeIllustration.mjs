import { icons } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { html, playbackButton } from "./recipeVisuals.mjs";

import { pitchedSurfaces } from "./recipePitchSurface.mjs";
import { editablePath, pathMarkup } from "./recipeEditablePath.mjs";

const shapes = {
  oval: "M50 1a49 49 0 1 1 0 98a49 49 0 1 1 0-98Z",
  bottle: "M37 1H63V14Q63 19 72 22L86 27Q97 31 97 41V90Q97 98 88 98H12Q3 98 3 90V41Q3 31 14 27L28 22Q37 19 37 14Z",
  drop: "M50 2Q93 52 93 66A43 33 0 1 1 7 66Q7 49 50 2Z",
  panel: "M8 1H92Q99 1 99 8V92Q99 99 92 99H8Q1 99 1 92V8Q1 1 8 1Z",
  capsule: "M28 1H72Q99 1 99 29V71Q99 99 72 99H28Q1 99 1 71V29Q1 1 28 1Z",
  leaf: "M4 93Q1 16 97 3Q98 88 4 93Z",
};

function contourPath(stations) {
  const edge = (sign, points) => points.map(([y, width]) => (50 + sign * width / 2) + " " + y);
  return "M" + [...edge(1, stations), ...edge(-1, stations.toReversed())].join("L") + "Z";
}

function character(color) {
  return `<g stroke="#354250" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7">
    <path d="M37 73q-4 8-7 16l-8 3q-3 3 2 4l16-1 8-19m8-1 4 15 9 5q5 1 7-2l-8-7-2-14" fill="#435369"/>
    <path d="M32 46q-5 15-14 16l-6-4q-5-1-3 5 4 9 14 6 10-2 17-13m26-10 13 10 5-9q3-5 6-2 4 4-2 15-4 8-10 5L61 56" fill="#efb68b"/>
    <path d="M33 42q15-9 30-2 10 14 9 34-17 7-43-1 1-17 4-31Z" fill="${color}"/>
    <path d="M36 69q15 4 29 1m-28-25-3 11" fill="none" stroke="#fff" opacity=".58"/>
    <path d="M40 35v8q5 6 13 0v-8" fill="#dd9c7d"/>
    <path d="M28 17Q30 2 49 2q20 0 24 16l-2 12q-3 11-21 11-13 0-19-9-8 0-8-7 0-5 6-4Z" fill="#f2bd94"/>
    <path d="M27 21Q19 11 30 7q-1-9 10-5 10-6 17 0 16-2 17 13-9 4-16-6-8 9-22 8l-3 9Z" fill="#384756"/>
    <path d="M49 22v2m13-3v2m-11 7q5 3 9-1" fill="none"/>
    <path d="M44 28h3m16-2h3" stroke="#cf856e"/></g>`;
}

function layerArtwork({ shape, color, finish = "paper", box, profile }, index, vessel) {
  const [x, y, w, h] = box;
  if (shape.startsWith("icon:")) {
    const name = shape.slice(5);
    if (!Object.hasOwn(icons, name)) throw new Error("Unknown Lucide symbol " + name + ". Use a recognized symbol or a short outline path.");
    const icon = renderToStaticMarkup(createElement(icons[name], { x, y, width: w, height: h, color,
      strokeWidth: 1.6, "aria-hidden": true }));
    return `<g id="art-${index}">${icon}</g>`;
  }
  if (shape === "figure") return `<g id="art-${index}" transform="translate(${x} ${y}) scale(${w / 100} ${h / 100})">${character(color)}</g>`;
  const d = html(profile ? contourPath(profile) : shapes[shape] ?? shape);
  const gloss = finish === "metal" || finish === "glass";
  const fill = finish === "ink" ? "none" : `url(#pigment-${index})`;
  return `<linearGradient id="pigment-${index}" x2="1" y2=".35" gradientUnits="objectBoundingBox">
    <stop stop-color="${color}" stop-opacity="${finish === "glass" ? ".25" : ".78"}"/>
    <stop offset=".46" stop-color="${gloss ? "#ffffff" : color}" stop-opacity="${finish === "glass" ? ".52" : "1"}"/>
    <stop offset="1" stop-color="${color}"/></linearGradient>
    <clipPath id="cut-${index}"><path data-outline="${index}" d="${d}"/></clipPath>
    <g id="art-${index}" transform="translate(${x} ${y}) scale(${w / 100} ${h / 100})">
      <path data-outline="${index}" d="${d}" fill="${fill}"/>
      <g clip-path="url(#cut-${index})">
        ${vessel ? '<rect id="ink-level" width="100" height="0"/><path id="meniscus" stroke="#fff" opacity=".7" fill="none" stroke-width="2"/>' : ""}
        ${finish === "fabric" ? '<rect width="100" height="100" fill="url(#weave)"/>' : ""}
        ${gloss ? '<path d="M13 21Q8 38 11 83M16 91H68" fill="none" stroke="#fff" opacity=".8" stroke-linecap="round" stroke-width="2.6"/>' : ""}
      </g>
      <path data-outline="${index}" d="${d}" fill="none" stroke="${finish === "ink" ? color : "#334453"}" stroke-opacity="${finish === "ink" ? 1 : .72}"
        vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round" stroke-width="${finish === "ink" ? 2 : 1.25}"/>
      ${shape === "bottle" ? '<g fill="url(#cap-metal)" stroke="#4c4a4b" stroke-width=".7"><rect x="34" y="0" width="32" height="9" rx="1.6"/><path d="M39 1v6m4-6v6m4-6v6m4-6v6m4-6v6m4-6v6" stroke="#fff" opacity=".34"/></g>' : ""}
    </g>`;
}

function poseTransform(box, pose) {
  const [, dx = 0, dy = 0, angle = 0, sx = 1, sy = 1] = pose ?? [];
  const cx = box[0] + box[2] / 2, cy = box[1] + box[3] / 2;
  return `translate(${cx + dx} ${cy + dy}) rotate(${angle}) scale(${sx} ${sy}) translate(${-cx} ${-cy})`;
}

function mountFrames({ frames, adjust, box, basePoses }, transform) {
  const get = (id) => document.getElementById(id);
  const buttons = [...document.querySelectorAll(".pose-button")];
  const play = get("pose-play");
  const reduced = window.any?.motion ?? matchMedia("(prefers-reduced-motion: reduce)");
  const dial = get("pose-dial");
  const saved = window.any?.initialState;
  const edits = frames.map((_, i) => {
    const n = saved?.edits?.[i];
    return adjust && Number.isInteger(n) && n >= adjust.range[0] && n <= adjust.range[1] ? n : 0;
  });
  let current = Number.isInteger(saved?.frame) && frames[saved.frame] ? saved.frame : 0;
  let timer;
  function applyEdit(i) {
    if (!adjust) return;
    const [, dx = 0, dy = 0, angle = 0, sx = 1, sy = 1] = basePoses[i] ?? [];
    const pose = [adjust.layer, dx, dy, angle, sx, sy];
    const value = edits[i];
    const prop = adjust.property;
    if (prop === "width" || prop === "height") pose[prop === "width" ? 4 : 5] *= 1 + value / 100;
    else pose[{ dx: 1, dy: 2, angle: 3 }[prop]] += value;
    get("pose-" + i).children[adjust.layer].setAttribute("transform", transform(box, pose));
  }
  function showDial() {
    if (!adjust) return;
    dial.value = edits[current];
    const unit = { dx: " units", dy: " units", angle: "°", width: "%", height: "%" }[adjust.property];
    const value = (edits[current] > 0 ? "+" : "") + edits[current] + unit;
    dial.setAttribute("aria-valuetext", value);
    get("pose-value").textContent = value;
  }
  dial?.addEventListener("input", () => {
    stop();
    edits[current] = Number(dial.value);
    applyEdit(current);
    showDial();
    window.any?.saveState({ frame: current, edits });
  });
  function show(index) {
    get("pose-art").setAttribute("href", "#pose-" + index);
    get("illustration-stage").dataset.frame = String(index);
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === index)));
    get("pose-name").textContent = frames[index].name;
    get("pose-note").textContent = frames[index].note;
    current = index;
    showDial();
  }
  function stop() {
    clearInterval(timer);
    timer = undefined;
    play.dataset.action = reduced.matches ? "step" : current === frames.length - 1 ? "replay" : "play";
    play.title = reduced.matches ? "Next pose" : current === frames.length - 1 ? "Replay poses" : "Play poses";
    play.setAttribute("aria-label", play.title);
  }
  buttons.forEach((b, i) => b.addEventListener("click", () => { show(i); stop(); window.any?.saveState({ frame: i, edits }); }));
  play.addEventListener("click", () => {
    if (timer) return stop();
    if (reduced.matches) { show((current + 1) % frames.length); return; }
    if (current === frames.length - 1) show(0);
    play.dataset.action = "pause";
    play.title = "Pause poses";
    play.setAttribute("aria-label", play.title);
    timer = setInterval(() => {
      show(current + 1);
      if (current === frames.length - 1) stop();
    }, 480);
  });
  frames.forEach((_, i) => applyEdit(i));
  show(current);
  stop();
  reduced.addEventListener("change", stop);
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  window.addEventListener("pagehide", stop);
}

function mountMixture({ parts, unit, target }) {
  const get = (id) => document.getElementById(id);
  const controls = parts.map((_, i) => get("dose-" + i));
  const capacity = parts.reduce((sum, p) => sum + p.max, 0);
  function paint() {
    const amounts = controls.map((control) => Number(control.value));
    const total = amounts.reduce((sum, v) => sum + v, 0);
    const height = 100 * total / capacity;
    const channels = [1, 3, 5].map((at) => Math.round(parts.reduce((sum, p, i) =>
      sum + parseInt(p.color.slice(at, at + 2), 16) * amounts[i], 0) / (total || 1)));
    const level = get("ink-level");
    level.setAttribute("fill", "rgb(" + channels.join(",") + ")");
    level.setAttribute("y", 100 - height);
    level.setAttribute("height", height);
    get("meniscus").setAttribute("d", total ? "M0 " + (100 - height) + "q50 3 100 0" : "");
    get("mix-total").textContent = total + " " + unit;
    if (target) {
      const remaining = target.findIndex((n, i) => n !== amounts[i]);
      get("mix-match").textContent = remaining < 0 ? "Formula matched." :
        (amounts[remaining] < target[remaining] ? "Increase " : "Reduce ") + parts[remaining].name + " to move toward the formula.";
    }
    parts.forEach((_, i) => {
      const reading = amounts[i] + " " + unit + " · " + (total ? Math.round(1000 * amounts[i] / total) / 10 : 0) + "%";
      controls[i].setAttribute("aria-valuetext", reading);
      get("share-" + i).textContent = reading;
    });
  }
  controls.forEach((control, i) => {
    const prior = window.any?.initialState?.amounts?.[i];
    if (Number.isInteger(prior) && prior >= 0 && prior <= parts[i].max) control.value = prior;
    control.addEventListener("input", () => {
      paint();
      window.any?.saveState({ amounts: controls.map((input) => Number(input.value)) });
    });
  });
  paint();
}

const style = `
html .recipe[data-scene-kind=illustration] {width:min(100%,46rem);margin-inline:auto}
.recipe .illustrated-stage { display:block;width:100%;max-height:17rem;background:#f7f5ee;border-radius:12px }
.recipe .illustrated-task {margin:0 0 .45rem;font-weight:650;color:var(--body-ink)}
.recipe .mix-doses {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr));gap:.5rem 1rem;width:100%}
.recipe .mix-doses label {display:grid;gap:.12rem;color:var(--ink);font-weight:650}
.recipe .mix-doses small {color:var(--muted);font-variant-numeric:tabular-nums}
.recipe .mix-doses input {width:100%;margin:0}
.recipe .pose-adjust {display:grid;grid-template-columns:1fr auto;width:100%;font-weight:650}
.recipe .pose-adjust input {grid-column:1/-1;width:100%;margin:0}
.recipe .part-hit {fill:transparent;stroke:#718387;stroke-width:.7;stroke-dasharray:2 2;cursor:pointer}
.recipe .pitch-actions { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2); }
.recipe #pitch-attempt:not(:empty) { display:block; margin-block-start:var(--space-1); }
.recipe .part-hit:is(:hover,.chosen) {fill:#c5ddd633;stroke:#216b60;stroke-width:1.5;stroke-dasharray:none}
.recipe .path-key {display:block;width:100%;color:var(--muted);font-weight:650}
.recipe [data-handle][data-selected=true] circle:last-child {fill:#d7eee9;stroke-width:1.5}
.recipe .pose-strip {display:flex;flex-wrap:wrap;gap:.32rem;align-items:center}
.recipe .pose-button {padding:.2rem .4rem;min-height:44px}
.recipe .pose-button svg {display:block;width:2.9rem;height:1.75rem;background:var(--activity-control);border-radius:4px}
.recipe .pose-button[aria-pressed=true] {outline:2px solid var(--primary);outline-offset:-2px}
.recipe #pose-note {display:block}`;

function mountContour({ box, profile, layer, station, unit, fullWidth }, path) {
  const get = (id) => document.getElementById(id);
  const slider = get("contour-width"), stage = get("illustration-stage");
  const edge = get("contour-edge"), handle = get("contour-handle");
  const outlines = stage.querySelectorAll('[data-outline="' + layer + '"]');
  const [x, y, w, h] = box;
  function draw(width) {
    profile[station][1] = width;
    slider.value = width;
    const d = path(profile);
    outlines.forEach((p) => p.setAttribute("d", d));
    const at = y + h * profile[station][0] / 100;
    const end = x + w * (.5 + width / 200);
    edge.setAttribute("x1", x + w * (.5 - width / 200));
    edge.setAttribute("x2", end);
    edge.setAttribute("y1", at);
    edge.setAttribute("y2", at);
    handle.setAttribute("cx", end);
    handle.setAttribute("cy", at);
    const reading = Number((width * fullWidth / 100).toFixed(2)) + " " + unit;
    get("contour-reading").textContent = reading;
    slider.setAttribute("aria-valuetext", reading);
  }
  function change(width) {
    draw(width);
    window.any?.saveState({ width });
  }
  handle.style.touchAction = "none";
  handle.style.cursor = "ew-resize";
  handle.addEventListener("pointerdown", (e) => { handle.setPointerCapture(e.pointerId); });
  handle.addEventListener("pointermove", (e) => {
    if (!handle.hasPointerCapture(e.pointerId)) return;
    const local = new DOMPoint(e.clientX, e.clientY).matrixTransform(stage.getScreenCTM().inverse());
    change(Math.min(100, Math.max(0, Math.round(200 * ((local.x - x) / w - .5)))));
  });
  slider.addEventListener("input", () => change(Number(slider.value)));
  const prior = window.any?.initialState?.width;
  draw(Number.isInteger(prior) && prior >= 0 && prior <= 100 ? prior : profile[station][1]);
}

function mountInspection({ spots }) {
  const selector = document.getElementById("part-choice");
  const result = document.getElementById("part-finding");
  function inspect(index) {
    selector.value = String(index);
    result.textContent = spots[index].finding;
    document.querySelectorAll(".part-hit").forEach((hit, i) => hit.classList.toggle("chosen", index === i));
    window.any?.saveState({ part: index });
  }
  selector.addEventListener("change", () => inspect(Number(selector.value)));
  document.querySelectorAll(".part-hit").forEach((hit, i) => hit.addEventListener("click", () => inspect(i)));
  const prior = window.any?.initialState?.part;
  if (Number.isInteger(prior) && spots[prior]) inspect(prior);
}

export function illustration({ task, layers, mix, frames, adjust, spots, pitches, phrase, shapeEdit, pathEdit }) {
  if (pathEdit) layers = layers.map((layer, i) => i === pathEdit.layer ? { ...layer, shape: pathMarkup(pathEdit.segments), finish: pathEdit.segments.at(-1)?.op === "Z" ? layer.finish : "ink" } : layer);
  const defs = layers.map((layer, i) => layerArtwork(layer, i, i === mix?.layer)).join("");
  const poses = (frames ?? [{ poses: [] }]).map((frame, i) => `<g id="pose-${i}">` +
    layers.map(({ box }, j) => `<use href="#art-${j}" transform="${poseTransform(box, frame.poses.find(([n]) => n === j))}"/>`).join("") + "</g>").join("");
  const hits = (spots ?? []).map(({ layer, label }) => {
    const [x, y, w, h] = layers[layer].box;
    return `<rect class="part-hit" x="${x}" y="${y}" width="${w}" height="${h}" rx="2"><title>${html(label)}</title></rect>`;
  }).join("");
  const editable = pathEdit && editablePath(pathEdit, layers[pathEdit.layer].box);
  const playable = pitches && pitchedSurfaces(pitches, layers, phrase, task);
  const guide = editable ? editable.handles : shapeEdit ? '<g id="contour-guide"><line id="contour-edge" stroke="#236a61" stroke-width="1" stroke-dasharray="2 1"/><circle id="contour-handle" r="3" fill="white" stroke="#236a61"/></g>' : "";
  const figure = `<p class="illustrated-task">${html(task)}</p>
    <svg id="illustration-stage" class="illustrated-stage" role="${pitches ? "group" : "img"}" aria-label="${html(task)}" viewBox="0 0 200 120">
    <defs><linearGradient id="cap-metal"><stop stop-color="#34343c"/><stop offset=".43" stop-color="#9d9890"/><stop offset="1" stop-color="#49474b"/></linearGradient><pattern id="weave" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 0H6M0 2H6M0 0V6" fill="none" stroke="#fff" opacity=".26" stroke-width=".8"/></pattern>
    ${defs}${poses}</defs>
    <use id="pose-art" href="#pose-0"/>${hits}${guide}${playable?.pads ?? ""}</svg>`;
  if (playable) return { ...playable, figure, style };
  if (editable) return { ...editable, figure, style };
  if (shapeEdit) {
    const { layer, station, fullWidth, unit, label } = shapeEdit;
    const { box, profile } = layers[layer];
    const start = profile[station][1];
    const step = (key, width) => ({ action: "key", control: "contour-width", key, verify: [
      { target: "contour-reading", expected: Number((width * fullWidth / 100).toFixed(2)) + " " + unit },
      { target: "contour-handle", attribute: "cx", expected: String(box[0] + box[2] * (.5 + width / 200)) },
    ] });
    return { figure,
      controls: `<label class="pose-adjust">${html(label)}<input id="contour-width" type="range" min="0" max="100" step="1" value="${start}"/></label>`,
      result: `${html(label)} · <strong id="contour-reading"></strong>`, style, mount: mountContour, helper: contourPath,
      data: { box, profile, layer, station, unit, fullWidth }, steps: start === 100 ? [step("Home", 0), step("End", 100)] : [step("End", 100), step("Home", 0)] };
  }
  if (spots) {
    const options = spots.map((s, i) => `<option value="${i}">${html(s.label)}</option>`).join("");
    return { figure, style, controls: `<label>Inspect a part <select id="part-choice"><option disabled selected value="">Choose a part</option>${options}</select></label>`,
      result: '<span id="part-finding">Select a part to inspect it.</span>', mount: mountInspection, data: { spots },
      steps: [0, 1].map((i) => ({ action: "select", control: "part-choice", value: String(i),
        verify: [{ target: "part-finding", expected: spots[i].finding }] })) };
  }
  if (mix) {
    const { parts, unit } = mix;
    const controls = parts.map((p, i) => `<label for="dose-${i}">${html(p.name)}
      <small id="share-${i}"></small><input type="range" id="dose-${i}" min="0" max="${p.max}" value="${p.start}"/></label>`).join("");
    const rest = parts.slice(1).reduce((sum, p) => sum + p.start, 0);
    const step = (key, amount) => ({ action: "key", control: "dose-0", key,
      verify: [{ target: "mix-total", expected: (rest + amount) + " " + unit }] });
    const endpoints = parts[0].start === parts[0].max ? ["Home", "End"] : ["End", "Home"];
    return { figure, style, controls: `<div class="mix-doses">${controls}</div>`,
      result: 'Total · <strong id="mix-total"></strong>' + (mix.target ? ' <span id="mix-match"></span>' : ""),
      mount: mountMixture, data: mix,
      steps: endpoints.map((key) => step(key, key === "End" ? parts[0].max : 0)) };
  }
  const buttons = frames.map((f, i) => `<button id="frame-${i}" class="pose-button" type="button" aria-pressed="${i === 0}"
    aria-label="${html(f.name)}" title="${html(f.name)}"><svg aria-hidden="true" viewBox="0 0 200 120"><use href="#pose-${i}"/></svg></button>`).join("");
  const dial = adjust ? `<label class="pose-adjust">${html(adjust.label)} <bdi id="pose-value"></bdi>
    <input id="pose-dial" type="range" min="${adjust.range[0]}" max="${adjust.range[1]}" value="0"/></label>` : "";
  return { figure, style, controls: `${dial}<div class="pose-strip">${playbackButton("pose-play", "Play poses")}${buttons}</div>`,
    result: `<strong id="pose-name">${html(frames[0].name)}</strong> <span id="pose-note">${html(frames[0].note)}</span>`,
    mount: mountFrames, helper: poseTransform, data: { frames: frames.map(({ name, note }) => ({ name, note })),
      adjust, box: adjust && layers[adjust.layer].box, basePoses: adjust && frames.map((f) => f.poses.find(([i]) => i === adjust.layer)) },
    steps: [1, 0].map((i) => ({ action: "click", control: "frame-" + i, verify: [{ target: "pose-name", expected: frames[i].name },
      { target: "illustration-stage", attribute: "data-frame", expected: String(i) }] })) };
}
