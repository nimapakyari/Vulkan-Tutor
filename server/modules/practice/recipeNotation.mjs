import { notationBeats, notationMidi } from "../../../shared/contracts/scene.ts";
import { createPluckPlayer } from "../../../shared/practice/pluckPlayer.mjs";
import { html, playbackButton } from "./recipeVisuals.mjs";

const engravingDuration = { eighth: "8", quarter: "q", half: "h", whole: "w" };

function mountNotation({ clef, beats, measures, tempo }, createPlayer) {
  const { Renderer, Stave, StaveNote, Formatter, Accidental, Voice } = globalThis.VexFlow;
  const get = id => document.getElementById(id);
  const score = get("notation-score");
  const previous = get("notation-previous");
  const next = get("notation-next");
  const play = get("notation-play");
  const result = get("notation-reading");
  const notes = measures.flat();
  const player = play ? createPlayer() : null;
  let active = -1;
  let timers = [];

  function select(index) {
    const note = notes[index];
    if (!note) return;
    active = index;
    const duration = `${note.beats} ${note.beats === 1 ? "beat" : "beats"}`;
    result.textContent = `${note.summary} · ${duration}`;
    result.dataset.noteIndex = String(index);
    previous?.setAttribute("aria-disabled", String(index < 1));
    if (previous) next.setAttribute("aria-disabled", String(index >= notes.length - 1));
    for (const mark of score.querySelectorAll("[data-notation-symbol]")) {
      mark.toggleAttribute("data-active", Number(mark.dataset.notationSymbol) === index);
    }
  }

  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
    player?.stop();
    if (play) {
      play.dataset.action = "play";
      play.title = "Play score";
      play.setAttribute("aria-label", play.title);
    }
  }

  function choose(index) {
    stop();
    select(index);
  }

  score.addEventListener("click", event => {
    const mark = event.target.closest("[data-notation-symbol]");
    if (mark && score.contains(mark)) choose(Number(mark.dataset.notationSymbol));
  });
  previous?.addEventListener("click", () => { if (active > 0) choose(active - 1); });
  next.addEventListener("click", () => {
    if (!previous || active < notes.length - 1) choose(Math.min(active + 1, notes.length - 1));
  });
  play?.addEventListener("click", event => {
    if (timers.length) { stop(); return; }
    let elapsed = 0;
    const secondsPerBeat = 60 / tempo;
    const pitchedNotes = [];
    notes.forEach((note, index) => {
      if (note.hz !== null) pitchedNotes.push({ hz: note.hz, at: elapsed });
      if (index === 0) select(0);
      else timers.push(setTimeout(() => select(index), elapsed * 1000));
      elapsed += note.beats * secondsPerBeat;
    });
    timers.push(setTimeout(stop, elapsed * 1000));
    play.dataset.action = "stop";
    play.title = "Stop score";
    play.setAttribute("aria-label", play.title);
    if (event.isTrusted && pitchedNotes.length) void player.play(pitchedNotes);
  });
  window.addEventListener("pagehide", stop, { once: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });

  function engrave() {
    let index = 0;
    measures.forEach((measure, bar) => {
      const width = 350;
      const height = 136;
      const container = get("notation-measure-" + bar);
      const renderer = new Renderer(container, Renderer.Backends.SVG);
      renderer.resize(width, height);
      const context = renderer.getContext();
      context.setFillStyle("currentColor").setStrokeStyle("currentColor");
      const stave = new Stave(10, 11, width - 20).addClef(clef);
      if (bar === 0) stave.addTimeSignature(beats + "/4");
      stave.setContext(context).draw();
      const tickables = measure.map(({ key, accidental, duration }) => {
        const note = new StaveNote({ keys: [key], duration, clef, autoStem: true });
        if (accidental) note.addModifier(new Accidental(accidental), 0);
        note.setAttribute("id", "notation-symbol-" + index++);
        return note;
      });
      const voice = new Voice({ numBeats: beats, beatValue: 4 }).addTickables(tickables);
      new Formatter().joinVoices([voice]).formatToStave([voice], stave);
      voice.draw(context, stave);

      const graphic = container.querySelector("svg");
      graphic.setAttribute("viewBox", `0 0 ${width} ${height}`);
      graphic.removeAttribute("width");
      graphic.removeAttribute("height");
      graphic.style.removeProperty("width");
      graphic.style.removeProperty("height");
      graphic.setAttribute("aria-hidden", "true");
      container.style.removeProperty("width");
      const symbols = Array.from(graphic.querySelectorAll("g[id*='notation-symbol-']"), mark => {
        const { x, width: markWidth } = mark.getBBox();
        return { mark, center: x + markWidth / 2, radius: Math.max(16, markWidth / 2 + 4) };
      });
      symbols.forEach(({ mark, center, radius }, position) => {
        mark.dataset.notationSymbol = mark.id.split("-").at(-1);
        const prior = symbols[position - 1];
        const later = symbols[position + 1];
        const left = Math.max(center - radius, prior ? (prior.center + center) / 2 : 0);
        const right = Math.min(center + radius, later ? (later.center + center) / 2 : width);
        const hit = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        hit.setAttribute("x", String(left));
        hit.setAttribute("y", "12");
        hit.setAttribute("width", String(right - left));
        hit.setAttribute("height", String(height - 24));
        hit.setAttribute("fill", "transparent");
        hit.setAttribute("stroke", "none");
        hit.setAttribute("pointer-events", "all");
        hit.setAttribute("rx", "5");
        hit.dataset.notationHit = "";
        mark.prepend(hit);
      });
    });
    score.dataset.engraved = "true";
    if (previous) previous.disabled = false;
    next.disabled = false;
    if (play) play.disabled = false;
  }

  void document.fonts.ready.then(engrave);
}

export function notation({ prompt, clef, beats, measures, tempo }) {
  const score = measures.map(measure => {
    const carried = new Map();
    return measure.map(({ pitch, duration }) => {
      const length = notationBeats[duration];
      const code = engravingDuration[duration];
      const durationName = duration[0].toUpperCase() + duration.slice(1);
      if (pitch === null) return { key: clef === "treble" ? "b/4" : "d/3", duration: code + "r", beats: length,
        hz: null, summary: durationName + " rest" };
      const letter = pitch[0];
      const octave = pitch.at(-1);
      const tone = pitch.slice(1, -1);
      const pitchPosition = letter + octave;
      const accidental = tone === (carried.get(pitchPosition) ?? "") ? null : (tone || "n");
      carried.set(pitchPosition, tone);
      const note = pitch.replace("#", "♯").replace("b", "♭");
      return { key: `${letter.toLowerCase()}${tone}/${octave}`, accidental, duration: code, beats: length,
        hz: 440 * 2 ** ((notationMidi(pitch) - 69) / 12), summary: `${note} · ${durationName.toLowerCase()} note` };
    });
  });
  const single = measures.length === 1 && measures[0].length === 1;
  const scoreLabel = `${clef === "treble" ? "Treble" : "Bass"} clef, ${beats}/4 time`;
  return {
    figure: `<figcaption class="notation-caption">${html(prompt)}</figcaption>
      <div id="notation-score" class="notation-score" role="img" aria-label="${scoreLabel}" data-any-object dir="ltr">${score.map((_, index) =>
      `<div id="notation-measure-${index}" class="notation-measure"></div>`).join("")}</div>`,
    controls: `${tempo ? playbackButton("notation-play", "Play score").replace("<button ", "<button disabled ") : ""}${
      single ? "" : '<button type="button" id="notation-previous" aria-disabled="true" disabled>Previous note</button>'}
      <button type="button" id="notation-next" disabled>${single ? "Read note" : "Next note"}</button>`,
    result: '<span id="notation-reading"></span>',
    libraries: ["notation"], mount: mountNotation, ...(tempo && { helper: createPluckPlayer }),
    data: { clef, beats, measures: score, tempo },
    steps: [{ action: "click", control: "notation-next", verify: [
      { target: "notation-score", attribute: "data-engraved", expected: "true" },
      { target: "notation-reading", attribute: "data-note-index", expected: "0" },
    ] }],
    style: `
      .recipe .notation-caption { color:var(--ink); margin:0 0 .45rem; }
      .recipe .notation-score { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr)); gap:var(--space-2,8px); }
      .recipe .notation-measure { min-inline-size:0; min-block-size:5.25rem; color:var(--ink,#24334e);
        background:var(--paper,#fff); border:1px solid var(--soft-line,#dfe5ec); border-radius:var(--radius-control,8px); }
      .recipe .notation-measure svg { display:block; inline-size:100%; block-size:auto; }
      .recipe .notation-measure [data-notation-symbol] { cursor:pointer; }
      .recipe .notation-measure [data-notation-symbol] :not([data-notation-hit]) { pointer-events:none; }
      .recipe .notation-measure [data-notation-symbol] [stroke=black] { stroke:currentColor; }
      .recipe .notation-measure [data-active] { color:var(--primary,#36578e); }
      .recipe .notation-measure [data-active] [data-notation-hit] { fill:color-mix(in srgb,var(--primary,#36578e) 10%,transparent); }
      .recipe [data-any-controls] :is(#notation-previous,#notation-next,#notation-play) { min-block-size:44px; }
      .recipe [data-any-controls] :is(#notation-previous,#notation-next)[aria-disabled=true] { opacity:.5; cursor:default; }
      .recipe[data-scene-kind=notation] > [data-any-result]:has(#notation-reading:empty) {
        position:absolute; inline-size:1px; min-block-size:0; block-size:1px; padding:0; margin:-1px;
        overflow:hidden; clip-path:inset(50%);
      }
    `,
  };
}
