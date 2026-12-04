import { applyAction, evaluateExpression, initialState, isSceneNumber, movePad, padDirection } from "./composedMath.mjs";
import { resolveSceneGeometry, toWorld } from "./composedGeometry.mjs";
import { resolvePlaybackCues } from "./composedScore.mjs";
import { choiceTargetKey } from "./composedScales.mjs";
import { cameraFrame, cameraViews, containFlatScene, createSvgRenderer, fitFraming, sceneDimensions } from "./composedProjection.mjs";
import { createWebGLRenderer } from "./composedWebGL.mjs";
import { createPluckPlayer } from "./pluckPlayer.mjs";

const arrowActions = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };

export function mount(scene) {
  const { controls, localState, marks, rig, readings, goal, extent, view, grid, backdrop, playback, framing } = scene;
  const get = id => document.getElementById(id);
  const surface = get("composition-plane");
  const tray = get("composition-canvas");
  const root = surface.closest(".composition-stage");
  const feedback = get("composition-feedback");
  const feedbackPanel = feedback.closest("[data-practice-disclosure]");
  const pad = controls.find(control => control.type === "pad");
  const targets = new Map(controls.filter(control => control.type === "choice").flatMap(control =>
    control.options.flatMap((option, index) => option.target ? [[choiceTargetKey(option.target), { control, index }]] : [])));
  const hasTickTargets = [...targets.keys()].some(key => key.includes(":"));
  const cameraButtons = [...document.querySelectorAll("[data-composition-camera]")];
  const flat = view === "flat";
  const viewportHeight = surface.viewBox.baseVal.height;
  const drawSvg = createSvgRenderer(surface, extent, { grid, backdrop, flat, gridStep: pad?.step, framing });
  let state = initialState(controls, localState);
  let pose = [...cameraViews[flat ? 0 : 3]];
  let scheduled = 0;
  let playing = 0;
  let began = 0;
  let pausedAt;
  const playButton = get("composition-play");
  const playRange = controls.find(control => control.id === playback?.control);
  const scorePlayer = playback?.cues ? createPluckPlayer() : undefined;
  const audioStatus = get("composition-audio-status");
  const reducedMotion = window.any?.motion ?? matchMedia("(prefers-reduced-motion: reduce)");
  let live;
  let pointer;
  let focusFrame;
  const focus = get("composition-focus");
  let currentMarks = [];
  let activeCamera = cameraFrame(pose, extent, framing);
  const labelResize = marks.some(mark => mark.scale || mark.shape === "label") ? new ResizeObserver(queueDraw) : undefined;
  labelResize?.observe(surface);
  const round = (value, precision) => (Math.abs(value) < .5 * 10 ** -precision ? 0 : value).toFixed(precision);
  const hideFeedback = () => {
    if (feedbackPanel) {
      feedbackPanel.removeAttribute("data-open");
      feedbackPanel.inert = true;
    } else {
      feedback.hidden = true;
      feedback.textContent = "";
      get("scene-result").removeAttribute("data-tone");
    }
  };
  function message(text, success = false) {
    feedback.textContent = text;
    if (feedbackPanel) {
      feedback.dataset.tone = success ? "success" : "hint";
      feedbackPanel.setAttribute("data-open", "");
      feedbackPanel.inert = false;
    } else {
      feedback.hidden = false;
      get("scene-result").dataset.tone = success ? "success" : "hint";
    }
  }

  function useFallback() {
    live?.dispose();
    live = undefined;
    tray.hidden = true;
    tray.removeAttribute("tabindex");
    surface.removeAttribute("data-native");
    if (!flat) surface.tabIndex = 0;
    root.dataset.renderer = "svg";
  }
  useFallback();
  if (view === "3d" && globalThis.THREE) {
    const native = createWebGLRenderer(tray, globalThis.THREE, extent, marks, rig, () => { useFallback(); draw(); });
    if (native) {
      live = native;
      tray.hidden = false;
      tray.tabIndex = 0;
      tray.setAttribute("role", "group");
      tray.setAttribute("aria-label", surface.getAttribute("aria-label"));
      surface.setAttribute("data-native", "");
      surface.removeAttribute("tabindex");
      root.dataset.renderer = "webgl";
    }
  }

  function drawingState() {
    const values = state.values;
    const { figures, person, guides } = resolveSceneGeometry(scene, values);
    const evaluate = expression => evaluateExpression(expression, values);
    const origin = [0, 0, 0];
    const selected = new Set(controls.filter(control => control.type === "choice").map(control =>
      choiceTargetKey(control.options.find(option => option.value === values[control.id])?.target)));
    for (const mark of figures) {
      mark.selected = selected.has(mark.id);
      mark.pickable = targets.has(mark.id);
      if (mark.scale) mark.tickChoices = mark.scale.ticks.map((_, index) => {
        const key = mark.id + ":" + index;
        return { pickable: targets.has(key), selected: selected.has(key) };
      });
      if (mark.opacity !== undefined) mark.opacity = Math.min(1, Math.max(.15, mark.opacity));
    }
    const traces = pad?.trace ? [{ points: state.trails.get(pad.id).map(([x, y]) => [x, y, 0]),
      side: pad.side ? (values[pad.side] ? 1 : 0) : undefined, color: pad.side && values[pad.side] ? "amber" : "blue" }] : [];
    if (pad) {
      figures.push({ id: "drag-handle", shape: "sphere", at: [values[pad.id + "X"], values[pad.id + "Y"], 0],
        rotate: origin, size: [extent / 18, extent / 18, extent / 18], show: true, color: "teal" });
    }
    return { figures, person, traces, guides, evaluate };
  }

  function draw() {
    scheduled = 0;
    const { figures, person, traces, guides, evaluate } = drawingState();
    currentMarks = figures;
    const contained = flat && framing && viewportHeight < sceneDimensions.height ?
      containFlatScene(framing, viewportHeight, figures, person, guides) : framing;
    activeCamera = cameraFrame(pose, extent, focusFrame ?? contained);
    root.dataset.focused = String(Boolean(focusFrame));
    if (live) {
      try { live.draw(figures, person, activeCamera); }
      catch { useFallback(); }
    }
    drawSvg(figures, person, traces, activeCamera, Boolean(live), guides);
    readings.forEach((reading, index) => {
      const value = evaluate(reading.value);
      get("composition-reading-" + index).textContent = isSceneNumber(value) ? round(value, reading.precision) : "—";
    });
  }
  function queueDraw() {
    if (!scheduled) scheduled = requestAnimationFrame(draw);
  }
  function redrawFromInput() {
    hideFeedback();
    queueDraw();
  }
  function syncChoice(input, index) {
    if (input.tagName === "SELECT") {
      input.value = String(index);
      return;
    }
    for (const radio of input.querySelectorAll("[data-choice-index]")) {
      const selected = Number(radio.dataset.choiceIndex) === index;
      radio.setAttribute("aria-checked", String(selected));
      radio.tabIndex = selected ? 0 : -1;
    }
  }
  function writeChoice(control, index) {
    if (scorePlayer) stopPlayback();
    state.values[control.id] = control.options[index].value;
    syncChoice(get("composition-" + control.id), index);
    redrawFromInput();
  }
  function mountChoice(control, input) {
    if (input.tagName === "SELECT") {
      input.addEventListener("change", () => writeChoice(control, Number(input.value)));
      if (!control.options.some(option => Array.isArray(option.target))) return;
      input.addEventListener("keydown", event => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const index = Number(input.value) + (event.key === "ArrowRight" ? 1 : -1);
        writeChoice(control, Math.min(control.options.length - 1, Math.max(0, index)));
      });
      return;
    }
    const radios = [...input.querySelectorAll("[data-choice-index]")];
    radios.forEach((radio, index) => {
      radio.addEventListener("click", () => writeChoice(control, index));
      radio.addEventListener("keydown", event => {
        const last = radios.length - 1;
        let next;
        switch (event.key) {
          case "ArrowRight": case "ArrowDown": next = index === last ? 0 : index + 1; break;
          case "ArrowLeft": case "ArrowUp": next = index === 0 ? last : index - 1; break;
          case "Home": next = 0; break;
          case "End": next = last; break;
          default: return;
        }
        event.preventDefault();
        writeChoice(control, next);
        radios[next].focus();
      });
    });
  }
  function setRange(control, value) {
    const input = get("composition-" + control.id);
    input.value = String(value);
    state.values[control.id] = input.valueAsNumber;
    get(input.id + "-value").textContent = input.value;
    redrawFromInput();
  }
  function setPlaybackState(active) {
    if (!playButton) return;
    const label = scorePlayer ? (reducedMotion.matches ? "sound" : "sequence") : "";
    const action = scene.lang === "fa" ? (active ? "توقف" : "پخش") : (active ? "Pause" : "Play");
    const name = label ? action + " " + label : action;
    playButton.setAttribute("aria-label", name);
    playButton.setAttribute("aria-pressed", String(active));
    playButton.dataset.action = active ? "pause" : "play";
    playButton.title = playButton.disabled ? "Use the slider to step through the animation" : name;
  }
  function showAudioStatus(text = "") {
    if (!audioStatus) return;
    audioStatus.textContent = text;
    audioStatus.hidden = !text;
  }
  function stopPlayback() {
    if (playing) cancelAnimationFrame(playing);
    playing = 0;
    pausedAt = undefined;
    scorePlayer?.stop();
    showAudioStatus();
    setPlaybackState(false);
  }
  if (playButton && playRange) {
    const syncMotionPreference = () => {
      playButton.disabled = reducedMotion.matches && !scorePlayer;
      stopPlayback();
    };
    syncMotionPreference();
    reducedMotion.addEventListener("change", syncMotionPreference);
    document.addEventListener("visibilitychange", () => { if (document.hidden) stopPlayback(); });
    playButton.addEventListener("click", event => {
      const duration = playback.seconds * 1000;
      if (playing) {
        const elapsed = Math.max(0, Math.min(duration, performance.now() - began));
        stopPlayback();
        pausedAt = elapsed;
        return;
      }
      const { id, min, max, step } = playRange;
      const span = max - min;
      const current = state.values[id] >= max ? min : state.values[id];
      const offset = pausedAt ?? (reducedMotion.matches ? 0 : (current - min) / span * duration);
      pausedAt = undefined;
      showAudioStatus();
      const wantsSound = scorePlayer && event.isTrusted && !window.any?.soundMuted?.();
      const startsAt = performance.now() + (wantsSound ? 85 : 0);
      began = startsAt - offset;
      if (!reducedMotion.matches) setRange(playRange, current);
      setPlaybackState(true);
      if (wantsSound) {
        resolveSceneGeometry(scene, state.values, false);
        const { notes } = resolvePlaybackCues(playback, playRange, state.values);
        const remaining = notes?.filter(note => note.at * 1000 >= offset - .01)
          .map(note => ({ ...note, at: Math.max(0, note.at - offset / 1000) }));
        const playbackStart = began;
        if (remaining?.length) {
          void scorePlayer.play(remaining, undefined, { startsAt, level: .65 / Math.sqrt(remaining.length) }).then(played => {
            if (!played && playing && began === playbackStart) showAudioStatus("Sound is unavailable.");
          });
        } else if (!notes) showAudioStatus("Sound is unavailable at this setting.");
      } else if (reducedMotion.matches && scorePlayer && window.any?.soundMuted?.()) {
        showAudioStatus("Sound is muted.");
      }
      function frame(now) {
        const fraction = Math.max(0, Math.min(1, (now - began) / duration));
        const position = fraction * span / step;
        const value = fraction === 1 ? max : min + (scorePlayer ? Math.floor(position + 1e-8) : Math.round(position)) * step;
        if (!reducedMotion.matches && value !== state.values[id]) setRange(playRange, value);
        if (fraction < 1) { playing = requestAnimationFrame(frame); return; }
        playing = 0;
        setPlaybackState(false);
      }
      playing = requestAnimationFrame(frame);
    });
  }
  for (const control of controls) {
    if (control.type === "pad") continue;
    const input = get("composition-" + control.id);
    if (control.type === "choice") mountChoice(control, input);
    else if (control.type === "action") input.addEventListener("click", () => {
      if (scorePlayer) stopPlayback();
      resolveSceneGeometry(scene, state.values, false);
      if (applyAction(state.values, control.set)) redrawFromInput();
      else message("That action gives no result at these settings.");
    });
    else input.addEventListener("input", () => {
      if (control === playRange || scorePlayer) stopPlayback();
      setRange(control, input.valueAsNumber);
    });
  }

  function setCamera(index) {
    for (const [i, button] of cameraButtons.entries()) button.setAttribute("aria-pressed", String(i === index));
    if (index >= 0) pose = [...cameraViews[index]];
    queueDraw();
  }
  cameraButtons.forEach((button, index) => button.addEventListener("click", () => setCamera(index)));
  function setFocus(value) {
    focusFrame = value;
    focus?.setAttribute("aria-pressed", String(Boolean(value)));
    queueDraw();
  }
  focus?.addEventListener("click", () => {
    if (focusFrame) setFocus(undefined);
    else {
      const { figures, person, guides } = drawingState();
      setFocus(fitFraming(figures, person, extent, guides));
    }
  });
  function movePointer(point) {
    if (point) move((point.x - sceneDimensions.width / 2) / activeCamera.scale,
      (sceneDimensions.height / 2 - point.y) / activeCamera.scale);
  }
  function move(x, y) {
    if (scorePlayer) stopPlayback();
    movePad(state, pad, x, y, extent);
    redrawFromInput();
  }
  function svgPoint(event) {
    const matrix = surface.getScreenCTM();
    if (!matrix) return null;
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  }
  function hit(event) {
    if (!targets.size) return;
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const tick = element?.closest("[data-tick]")?.dataset.tick;
    let id;
    if (hasTickTargets && (tick || live || pad)) {
      const point = svgPoint(event);
      let closest = 16;
      if (point) for (const mark of currentMarks) {
        if (!mark.show || !mark.scale || tick && mark.id !== tick.split(":")[0]) continue;
        mark.scale.ticks.forEach(({ point: start, tip }, index) => {
          if (!mark.tickChoices[index].pickable) return;
          const [x, y] = activeCamera.project(toWorld(mark, start));
          const [tx, ty] = activeCamera.project(toWorld(mark, tip));
          const dx = tx - x, dy = ty - y;
          const ratio = Math.max(0, Math.min(1, ((point.x - x) * dx + (point.y - y) * dy) / (dx * dx + dy * dy || 1)));
          const distance = Math.hypot(point.x - x - ratio * dx, point.y - y - ratio * dy);
          if (distance < closest) {
            closest = distance;
            id = mark.id + ":" + index;
          }
        });
      }
    }
    id ??= live?.pick(event.clientX, event.clientY, targets) ?? element?.closest("[data-mark]")?.dataset.mark;
    if (!id && !live && !flat) {
      const point = svgPoint(event);
      if (point) {
        const nearby = currentMarks.filter(mark => mark.show && targets.has(mark.id)).map(mark => {
          const [x, y, depth] = activeCamera.project(toWorld(mark, [0, 0, 0]));
          return { id: mark.id, distance: Math.hypot(x - point.x, y - point.y), depth };
        }).filter(mark => mark.distance <= 26).sort((a, b) => a.distance - b.distance || b.depth - a.depth);
        id = nearby[0]?.id;
      }
    }
    const option = targets.get(id);
    if (option) {
      writeChoice(option.control, option.index);
      return true;
    }
  }
  for (const element of [surface, tray]) {
    element.addEventListener("keydown", event => {
      const key = arrowActions[event.key];
      if (!key || (!pad && flat)) return;
      event.preventDefault();
      const [x, y] = padDirection[key];
      if (pad) move(state.values[pad.id + "X"] + pad.step * x, state.values[pad.id + "Y"] + pad.step * y);
      else {
        pose = [(pose[0] + x * 8) % 360, Math.max(-89.9, Math.min(89.9, pose[1] + y * 8))];
        setCamera(-1);
      }
    });
    element.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0 || (flat && !pad)) return;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, pose: [...pose], moved: false };
      element.setPointerCapture(event.pointerId);
    });
    element.addEventListener("pointermove", event => {
      if (pointer?.id !== event.pointerId) return;
      const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
      pointer.moved ||= Math.hypot(dx, dy) > 3;
      if (!pointer.moved) return;
      if (pad) {
        movePointer(svgPoint(event));
      } else {
        pose = [(pointer.pose[0] + dx * .55) % 360, Math.max(-89.9, Math.min(89.9, pointer.pose[1] + dy * .55))];
        setCamera(-1);
      }
    });
    element.addEventListener("pointerup", event => {
      if (pointer?.id !== event.pointerId) return;
      if (!pointer.moved) {
        if (pad && !hit(event)) {
          movePointer(svgPoint(event));
        } else if (!pad) hit(event);
      }
      pointer = undefined;
    });
    element.addEventListener("pointercancel", () => { pointer = undefined; });
    element.addEventListener("lostpointercapture", () => { pointer = undefined; });
  }
  if (flat && !pad) surface.addEventListener("click", hit);

  get("composition-reset").addEventListener("click", () => {
    stopPlayback();
    state = initialState(controls, localState);
    for (const control of controls) {
      if (control.type === "pad" || control.type === "action") continue;
      const input = get("composition-" + control.id);
      if (control.type === "choice") {
        syncChoice(input, control.start);
        continue;
      }
      input.value = String(control.start);
      get(input.id + "-value").textContent = input.value;
    }
    if (!flat) {
      setFocus(undefined);
      setCamera(3);
    }
    redrawFromInput();
  });
  get("composition-check")?.addEventListener("click", () => {
    stopPlayback();
    resolveSceneGeometry(scene, state.values, false);
    const value = evaluateExpression(goal.when, state.values);
    if (!isSceneNumber(value) || scene.measures?.some(({ id }) => !isSceneNumber(state.values[id]))) {
      message("That setting gives no result. Adjust the controls and try again.");
      return;
    }
    const correct = Boolean(value);
    message(correct ? goal.success : goal.hint, correct);
    const answer = readings.map(({ label, value, precision, unit }) =>
      label + " " + round(evaluateExpression(value, state.values), precision) + (unit ? " " + unit : "")).join(" · ");
    window.any?.answer({ question: scene.prompt, answer: answer.slice(0, 500), expected: goal.success, correct });
  });
  window.addEventListener("pagehide", () => {
    stopPlayback();
    scorePlayer?.dispose();
    labelResize?.disconnect();
    if (scheduled) cancelAnimationFrame(scheduled);
    live?.dispose();
  }, { once: true });
  draw();
}
