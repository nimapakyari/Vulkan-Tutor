import { applyAction, evaluateExpression, initialState, isSceneNumber, movePad, padDirection } from "./composedMath.mjs";
import { resolveSceneGeometry, toWorld } from "./composedGeometry.mjs";
import { handleDetail, mountHandles } from "./composedHandles.mjs";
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
  // Groups have no surface of their own. Pick their visible descendants instead.
  const gripIds = new Set(controls.flatMap(control => control.handle ? [control.handle.mark] : []));
  for (const mark of marks) {
    if (!gripIds.has(mark.id) && !targets.has(mark.id) && targets.has(mark.parent)) {
      targets.set(mark.id, targets.get(mark.parent));
    }
  }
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
  const handles = mountHandles(scene, surface, targets, reducedMotion, setRange);
  const detail = document.querySelector("[data-composition-detail]");
  function showDetail(text) {
    if (!detail || detail.textContent === (text ?? "")) return;
    const panel = detail.closest("[data-practice-disclosure]");
    panel.inert = !text;
    panel.toggleAttribute("data-open", Boolean(text));
    detail.textContent = text ?? "";
    if (text && !reducedMotion.matches) {
      detail.getAnimations().forEach(animation => animation.cancel());
      detail.animate([{opacity:.3,transform:"translateY(3px)"}, {opacity:1,transform:"none"}], {duration:185,easing:"ease-out"});
    }
  }
  const initialDetail = controls.find(control => control.type === "choice" && control.options[control.start]?.note);
  const firstGrip = controls.find(control => control.handle?.stops);
  const defaultDetail = initialDetail?.options[initialDetail.start]?.note ??
    (firstGrip && handleDetail(firstGrip.handle, firstGrip.start));
  showDetail(defaultDetail);
  let live;
  let pointer;
  let focusFrame;
  let zoomMotion, zoom = 0;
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
      mark.selected = selected.has(mark.id) || Boolean(mark.parent?.selected && !gripIds.has(mark.id));
      mark.pickable = targets.has(mark.id) || gripIds.has(mark.id);
      mark.draggable = handles?.draggable.has(mark.id);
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

  // Save what the learner actually saw, with the same precision and units.
  // Old saved lessons can still call this runtime without a pin control.
  const pin = get("composition-pin");
  const displays = readings.map((_, i) => get("composition-reading-" + i));
  function pinReadings(on) {
    if (!pin) return;
    pin.setAttribute("aria-pressed", String(on));
    displays.forEach((display, i) => {
      const snapshot = get("composition-pinned-" + i);
      snapshot.hidden = !on;
      snapshot.textContent = on ? display.textContent + " →" : "";
    });
  }
  pin?.addEventListener("click", () => pinReadings(pin.getAttribute("aria-pressed") !== "true"));

  function draw() {
    scheduled = 0;
    const { figures, person, traces, guides, evaluate } = drawingState();
    currentMarks = figures;
    const contained = flat && framing && viewportHeight < sceneDimensions.height ?
      containFlatScene(framing, viewportHeight, figures, person, guides) : framing;
    activeCamera = cameraFrame(pose, extent, framing?.spans ? { ...framing, zoom } : focusFrame ?? contained);
    root.dataset.focused = String(Boolean(focusFrame));
    if (live) {
      try { live.draw(figures, person, activeCamera); }
      catch { useFallback(); }
    }
    drawSvg(figures, person, traces, activeCamera, Boolean(live), guides);
    handles?.paint(figures, activeCamera);
    readings.forEach((reading, index) => {
      const value = evaluate(reading.value);
      const formatted = isSceneNumber(value) ? String(round(value, reading.precision)) : "—";
      if (displays[index].textContent !== formatted) displays[index].textContent = formatted;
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
    handles?.stop();
    if (scorePlayer) stopPlayback();
    state.values[control.id] = control.options[index].value;
    syncChoice(get("composition-" + control.id), index);
    showDetail(control.options[index].note);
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
    if (control.handle) showDetail(handleDetail(control.handle, state.values[control.id]));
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
      handles?.stop();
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
      handles?.stop();
      if (scorePlayer) stopPlayback();
      resolveSceneGeometry(scene, state.values, false);
      if (applyAction(state.values, control.set)) redrawFromInput();
      else message("That action gives no result at these settings.");
    });
    else input.addEventListener("input", () => {
      handles?.stop();
      if (control === playRange || scorePlayer) stopPlayback();
      setRange(control, input.valueAsNumber);
    });
  }

  // Interpolate the actual camera, including labels and hit geometry. A new
  // preset, a drag or the arrow keys can take over from the current pose.
  let cameraMotion;
  function setCamera(index) {
    cancelAnimationFrame(cameraMotion);
    root.removeAttribute("data-orbiting");
    for (const [i, button] of cameraButtons.entries()) button.setAttribute("aria-pressed", String(i === index));
    if (index < 0) return queueDraw();
    const target = cameraViews[index];
    const [yaw, pitch] = pose;
    const turn = (target[0] - yaw + 540) % 360 - 180;
    const lift = target[1] - pitch;
    const start = performance.now();
    const duration = Math.min(420, 160 + Math.hypot(turn, lift) * 1.4);
    function orbit(now) {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      const amount = t * t * (3 - 2 * t);
      if (t === 1 || reducedMotion.matches || (!turn && !lift)) {
        pose = [...target];
        root.removeAttribute("data-orbiting");
      } else {
        if (!t) root.setAttribute("data-orbiting", "");
        pose = [(yaw + turn * amount) % 360, pitch + lift * amount];
        cameraMotion = requestAnimationFrame(orbit);
      }
      queueDraw();
    }
    orbit(start);
  }
  cameraButtons.forEach((button, index) => button.addEventListener("click", () => setCamera(index)));
  function setFocus(value) {
    focusFrame = value;
    focus?.setAttribute("aria-pressed", String(Boolean(value)));
    if (framing?.spans) {
      // Unlike a static inspection, a moving part still needs room to travel
      // when focused. Tighten the margins without cropping the open pose.
      cancelAnimationFrame(zoomMotion);
      const start = performance.now(), from = zoom, to = Number(Boolean(value));
      function step(now) {
        const t = reducedMotion.matches || to === from ? 1 : Math.max(0, Math.min(1, (now - start) / 230));
        zoom = from + (to - from) * t * t * (3 - 2 * t);
        queueDraw();
        if (t < 1) zoomMotion = requestAnimationFrame(step);
      }
      step(start);
      return;
    }
    queueDraw();
  }
  focus?.addEventListener("click", () => {
    if (focusFrame) setFocus(undefined);
    else if (framing?.spans) setFocus(framing);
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
      if (!event.isPrimary || event.button !== 0 || (flat && !pad && !handles)) return;
      if (root.hasAttribute("data-orbiting")) setCamera(-1);
      cancelAnimationFrame(zoomMotion);
      const handle = handles?.begin(event, svgPoint(event), state.values, activeCamera, live);
      if (handle) {
        stopPlayback();
        showDetail(handleDetail(handle.control.handle, state.values[handle.control.id]));
      }
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, pose: [...pose], moved: false, handle };
      element.setPointerCapture(event.pointerId);
    });
    element.addEventListener("pointermove", event => {
      if (pointer?.id !== event.pointerId) return;
      const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
      pointer.moved ||= Math.hypot(dx, dy) > 3;
      if (!pointer.moved) return;
      if (pointer.handle) {
        handles.drag(pointer.handle, svgPoint(event), state.values);
      } else if (pad) {
        movePointer(svgPoint(event));
      } else if (!flat) {
        pose = [(pointer.pose[0] + dx * .55) % 360, Math.max(-89.9, Math.min(89.9, pointer.pose[1] + dy * .55))];
        setCamera(-1);
      }
    });
    element.addEventListener("pointerup", event => {
      if (pointer?.id !== event.pointerId) return;
      if (pointer.handle) {
        if (pointer.moved) handles.stop();
        else handles.toggle(pointer.handle, state.values);
      } else if (!pointer.moved) {
        if (pad && !hit(event)) {
          movePointer(svgPoint(event));
        } else if (!pad) hit(event);
      }
      pointer = undefined;
    });
    const cancelPointer = () => {
      if (pointer?.handle) handles.stop();
      pointer = undefined;
    };
    element.addEventListener("pointercancel", cancelPointer);
    element.addEventListener("lostpointercapture", cancelPointer);
  }
  if (flat && !pad && !handles) surface.addEventListener("click", hit);

  get("composition-reset").addEventListener("click", () => {
    handles?.stop();
    showDetail(defaultDetail);
    pinReadings(false);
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
    handles?.stop();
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
    handles?.stop();
    stopPlayback();
    scorePlayer?.dispose();
    labelResize?.disconnect();
    if (scheduled) cancelAnimationFrame(scheduled);
    cancelAnimationFrame(cameraMotion);
    cancelAnimationFrame(zoomMotion);
    live?.dispose();
  }, { once: true });
  draw();
}
