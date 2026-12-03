import { getLessonMedia } from "../../../shared/contracts/lessonMedia.ts";
import { actionButton, html } from "./recipeVisuals.mjs";

function mountMedia({ asset, mime, duration, captions }) {
  const stage = document.getElementById("lesson-media-stage");
  const player = document.getElementById("lesson-media-player");
  const status = document.getElementById("lesson-media-status");
  const retry = document.getElementById("lesson-media-retry");
  const track = document.getElementById("lesson-media-captions");
  const mark = document.getElementById("lesson-media-mark");
  const list = document.getElementById("lesson-media-moments");
  const feedback = document.getElementById("lesson-media-bookmark-status");
  const bridge = window.any;
  const limit = 12;
  const saved = bridge?.initialState;
  let times = saved?.asset === asset && Array.isArray(saved.moments)
    ? [...new Set(saved.moments.filter(time => Number.isFinite(time) && time >= 0 && time <= duration + .25))]
      .sort((a, b) => a - b).slice(0, limit)
    : [];
  let clipUrl;
  let captionsUrl;
  let watchdog;
  let request = 0;

  function timestamp(time) {
    const ticks = Math.round(time * 1000);
    const minutes = Math.floor(ticks / 60000);
    const seconds = String(Math.floor(ticks / 1000) % 60).padStart(2, "0");
    const fraction = String(ticks % 1000).padStart(3, "0").replace(/0+$/, "");
    return `${minutes}:${seconds}${fraction ? "." + fraction : ""}`;
  }

  function updateMarks() {
    if (!mark) return;
    const ready = stage.dataset.mediaState === "ready";
    mark.disabled = !ready || times.length >= limit;
    list.hidden = !times.length;
    list.replaceChildren(...times.map(time => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.disabled = !ready;
      button.dataset.mediaBookmark = String(time);
      button.textContent = timestamp(time);
      button.setAttribute("aria-label", `Go to ${button.textContent}`);
      button.addEventListener("click", () => {
        player.currentTime = Math.min(time, player.duration);
        feedback.textContent = `Moved to ${timestamp(time)}.`;
      });
      item.append(button);
      return item;
    }));
  }

  mark?.addEventListener("click", () => {
    const time = player.currentTime;
    if (!Number.isFinite(time) || times.length >= limit) return;
    if (times.some(savedTime => Math.abs(savedTime - time) < .001)) {
      feedback.textContent = `Already marked at ${timestamp(time)}.`;
      return;
    }
    times = [...times, time].sort((a, b) => a - b);
    updateMarks();
    if (mark.disabled) list.querySelector(`[data-media-bookmark="${time}"]`)?.focus({ preventScroll: true });
    bridge?.saveState({ asset, moments: times });
    feedback.textContent = `Marked at ${timestamp(time)}.${times.length === limit ? " All 12 marks are in use." : ""}`;
  });

  function show(state, message = "") {
    stage.dataset.mediaState = state;
    player.controls = state === "ready";
    status.textContent = message;
    retry.setAttribute("aria-disabled", String(state === "loading"));
    if (state === "ready" && document.activeElement === retry) player.focus({ preventScroll: true });
    if (state !== "loading") retry.hidden = state !== "error";
    updateMarks();
  }

  function release() {
    clearTimeout(watchdog);
    player.pause();
    if (clipUrl) {
      player.removeAttribute("src");
      URL.revokeObjectURL(clipUrl);
      clipUrl = undefined;
    }
    if (captionsUrl) {
      track.removeAttribute("src");
      URL.revokeObjectURL(captionsUrl);
      captionsUrl = undefined;
    }
  }

  function loadFailed() {
    const wasFocused = document.activeElement === player;
    release();
    show("error", "This clip couldn’t load.");
    if (wasFocused) retry.focus({ preventScroll: true });
  }

  async function load() {
    const currentRequest = ++request;
    release();
    show("loading", "Loading clip…");
    try {
      const source = await bridge.lessonMedia();
      if (currentRequest !== request) return;
      if (!(source?.bytes instanceof ArrayBuffer) || !source.bytes.byteLength || source.mime !== mime) {
        throw new Error("Media type does not match the lesson asset.");
      }
      if (track) {
        captionsUrl = URL.createObjectURL(new Blob([captions], { type: "text/vtt" }));
        track.src = captionsUrl;
      }
      clipUrl = URL.createObjectURL(new Blob([source.bytes], { type: mime }));
      watchdog = setTimeout(loadFailed, 8000);
      player.src = clipUrl;
    } catch {
      if (currentRequest === request) loadFailed();
    }
  }

  retry.addEventListener("click", () => { if (stage.dataset.mediaState === "error") void load(); });
  player.addEventListener("loadedmetadata", () => {
    if (player.currentSrc !== clipUrl) return;
    if (!Number.isFinite(player.duration) || player.duration <= 0) { loadFailed(); return; }
    clearTimeout(watchdog);
    if (track) track.track.mode = "showing";
    times = times.filter(time => time <= player.duration);
    show("ready");
  });
  player.addEventListener("error", () => { if (clipUrl && player.error) loadFailed(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) player.pause(); });
  window.addEventListener("pagehide", event => {
    if (event.persisted) player.pause();
    else { request++; release(); }
  });

  void load();
}

export function media({ asset, prompt, moments }) {
  const source = getLessonMedia(asset);
  if (!source) throw new Error("Use an approved lesson media asset.");
  const { kind, label, description, mime, duration, credit, transcript, captions, width, height } = source;
  const video = kind === "video";
  const videoAttributes = video ? ` playsinline${width && height ? ` width="${width}" height="${height}"` : ""}` : "";
  const transcriptMarkup = transcript ? `<details id="lesson-media-transcript" lang="en">
    <summary>Transcript</summary><p>${html(transcript)}</p></details>` : "";
  return {
    figure: `<figcaption>${html(prompt)}</figcaption>
      <div id="lesson-media-stage" data-media-kind="${kind}" data-media-state="loading">
        <div class="lesson-media-slot">
          <${kind} id="lesson-media-player" data-any-object tabindex="0" preload="metadata"${videoAttributes}
            aria-label="${html(label)}" aria-describedby="lesson-media-description">
            ${video && captions ? '<track id="lesson-media-captions" kind="captions" srclang="en" label="English" default>' : ""}
          </${kind}>
          <div class="lesson-media-recovery">
            <p id="lesson-media-status" role="status">Loading clip…</p>
            <button type="button" id="lesson-media-retry" hidden>Retry</button>
          </div>
        </div>
        <p id="lesson-media-description" class="lesson-media-sr-only" lang="en">${html(description)}</p>
        ${transcriptMarkup}
        ${credit ? `<small class="lesson-media-credit">${html(credit)}</small>` : ""}
      </div>`,
    controls: moments ? `${actionButton("lesson-media-mark", "Mark moment", "bookmark").replace("<button ", "<button disabled ")}
      <ol id="lesson-media-moments" aria-label="Marked moments" hidden></ol>
      <span class="lesson-media-sr-only" id="lesson-media-bookmark-status" role="status"></span>` : "",
    result: "", steps: [], mount: mountMedia, data: { asset, mime, duration, captions },
    style: `
      .recipe[data-scene-kind=media] > [data-any-figure] { background:transparent; padding:0; margin:0; }
      .recipe[data-scene-kind=media] > [data-any-figure] figcaption { margin:0 0 var(--space-2); color:var(--body-ink); font-size:.875rem; }
      .recipe[data-scene-kind=media] > :is([data-any-controls],[data-any-result]):empty { display:none; }
      .lesson-media-slot { display:grid; min-inline-size:0; min-block-size:3.375rem; }
      .lesson-media-slot > * { grid-area:1 / 1; }
      #lesson-media-player { display:block; inline-size:100%; min-inline-size:0; margin:0; align-self:center; color-scheme:light; }
      video#lesson-media-player { align-self:start; background:#182331; border-radius:var(--radius-control); object-fit:contain; object-position:center; }
      #lesson-media-stage:not([data-media-state=ready]) #lesson-media-player { visibility:hidden; }
      .lesson-media-recovery { display:flex; flex-wrap:wrap; align-content:center; align-items:center; justify-content:center;
        gap:var(--space-2); background:var(--stage); border-radius:var(--radius-control); padding:var(--space-2); }
      .lesson-media-recovery p { margin:0; color:var(--muted); font-size:.875rem; }
      #lesson-media-stage[data-media-state=error] .lesson-media-recovery p { color:var(--error-ink); }
      #lesson-media-stage[data-media-state=ready] .lesson-media-recovery { position:absolute; inline-size:1px; block-size:1px;
        overflow:hidden; clip-path:inset(50%); padding:0; }
      #lesson-media-retry[aria-disabled=true] { cursor:wait; }
      #lesson-media-transcript { margin-block:var(--space-1); }
      #lesson-media-transcript summary { min-block-size:var(--control-size); inline-size:fit-content;
        align-content:center; cursor:pointer; color:var(--primary); font-weight:var(--weight-control); }
      #lesson-media-transcript p { margin:0 0 var(--space-2); white-space:pre-line; color:var(--body-ink); line-height:1.55; }
      .lesson-media-credit { display:block; margin-block-start:var(--space-1); color:var(--muted); font-size:.75rem; }
      #lesson-media-moments { list-style:none; display:flex; flex-wrap:wrap; gap:var(--space-2); margin:0; padding:0; }
      #lesson-media-moments button { min-inline-size:var(--control-size); font-variant-numeric:tabular-nums; }
      .lesson-media-sr-only { position:absolute; inline-size:1px; block-size:1px; overflow:hidden; clip-path:inset(50%); margin:-1px; }
    `,
  };
}
