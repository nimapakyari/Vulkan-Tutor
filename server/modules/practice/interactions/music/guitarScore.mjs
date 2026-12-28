import { midiPitch, standardTuning } from "../../../../../shared/practice/fretboard.ts";
import { createPluckPlayer } from "../../../../../shared/practice/pluckPlayer.mjs";
import { html, playbackButton } from "../../recipeVisuals.mjs";

const writtenNames = ["c", "c#", "d", "eb", "e", "f", "f#", "g", "g#", "a", "bb", "b"];
const durationBeats = { eighth: .5, quarter: 1, half: 2, whole: 4 };
const notationDurations = { eighth: "8", quarter: "q", half: "h", whole: "w" };

function mountScore({ measures, beats, tempo, labels }, createPlayer) {
  const { Renderer, Stave, StaveNote, TabStave, TabNote, Formatter, Accidental, Voice } = globalThis.VexFlow;
  const get = (id) => document.getElementById(id);
  const display = get("guitar-score-result");
  const tempoInput = get("guitar-score-tempo");
  const tempoLabel = get("guitar-score-bpm");
  const play = get("guitar-score-play");
  const notes = measures.flat();
  const buttons = notes.map((_, index) => get("guitar-score-note-" + index));
  const player = createPlayer();
  let timers = [];
  let active = -1;

  function select(index) {
    active = index;
    const note = notes[index];
    display.textContent = note.pitch + " · " + labels.string + " " + note.string + " · " + labels.fret + " " + note.fret +
      " · " + note.beats + " " + (note.beats === 1 ? labels.beat : labels.beats);
    display.dataset.pitch = note.pitch;
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    const marker = get("guitar-hit-" + index);
    if (marker) {
      const cursor = marker.parentElement.querySelector(".guitar-cursor");
      document.querySelectorAll(".guitar-cursor").forEach(line => line.style.opacity = line === cursor ? "1" : "0");
      cursor.style.transform = "translateX(" + marker.dataset.x + "px)";
    }
    document.querySelectorAll("[data-score-note]").forEach((node) => node.toggleAttribute("data-active", Number(node.dataset.scoreNote) === index));
  }

  function engrave() {
    let index = 0;
    measures.forEach((measure, bar) => {
      const width = 440;
      const height = 230;
      const container = get("guitar-score-bar-" + bar);
      const renderer = new Renderer(container, Renderer.Backends.SVG);
      renderer.resize(width, height);
      const context = renderer.getContext();
      context.setFillStyle("#24334e").setStrokeStyle("#24334e");
      const stave = new Stave(5, 8, width - 10).addClef("treble", "default", "8vb").addTimeSignature(beats + "/4");
      const tab = new TabStave(5, 85, width - 10).addTabGlyph();
      const target = Math.max(stave.getNoteStartX(), tab.getNoteStartX());
      stave.setNoteStartX(target).setContext(context).draw();
      tab.setNoteStartX(target).setContext(context).draw();
      const staffNotes = [], tabNotes = [];
      measure.forEach(({ written, duration, string, fret }) => {
        const staff = new StaveNote({ keys: [written], duration, clef: "treble", autoStem: true });
        const accidental = /^[a-g]([#b])/.exec(written)?.[1];
        if (accidental) staff.addModifier(new Accidental(accidental), 0);
        staff.setAttribute("id", "guitar-notation-staff-" + index);
        const tablature = new TabNote({ positions: [{ str: string, fret }], duration });
        tablature.setAttribute("id", "guitar-notation-tab-" + index);
        staffNotes.push(staff);
        tabNotes.push(tablature);
        index++;
      });
      const staffVoice = new Voice({ numBeats: beats, beatValue: 4 }).addTickables(staffNotes);
      const tabVoice = new Voice({ numBeats: beats, beatValue: 4 }).addTickables(tabNotes);
      new Formatter().joinVoices([staffVoice]).joinVoices([tabVoice]).formatToStave([staffVoice, tabVoice], stave);
      staffVoice.draw(context, stave);
      tabVoice.draw(context, tab);
      const graphic = container.querySelector("svg");
      graphic.setAttribute("viewBox", "0 0 " + width + " " + height);
      graphic.removeAttribute("width");
      graphic.removeAttribute("height");
      graphic.style.removeProperty("width");
      graphic.style.removeProperty("height");
      container.style.removeProperty("width");
      graphic.setAttribute("aria-hidden", "true");
      graphic.querySelectorAll("[id*='guitar-notation-']").forEach((node) => {
        node.dataset.scoreNote = node.id.split("-").at(-1);
      });
      // Preserve the labelled button path for keyboard users. Use the same
      // coordinates as the engraver for generous staff and TAB hit targets.
      const rect = (x, w, className) => {
        const el = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        el.setAttribute("class", className);
        el.setAttribute("x", String(x));
        el.setAttribute("y", "8");
        el.setAttribute("width", String(w));
        el.setAttribute("height", "210");
        graphic.append(el);
        return el;
      };
      rect(-12, 24, "guitar-cursor");
      const centers = staffNotes.map(note => note.getAbsoluteX() + note.getGlyphWidth() / 2);
      centers.forEach((x, i) => {
        const start = i ? (centers[i - 1] + x) / 2 : x - 22;
        const end = i + 1 < centers.length ? (x + centers[i + 1]) / 2 : Math.min(width, x + 32);
        const id = index - measure.length + i;
        const hit = rect(start, end - start, "guitar-hit");
        hit.id = "guitar-hit-" + id;
        hit.dataset.x = String(x);
        hit.addEventListener("click", event => audition(id, event));
      });
    });
    get("guitar-score-bars").dataset.engraved = "true";
    if (active >= 0) select(active);
  }

  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
    player.stop();
    play.dataset.action = "play";
    play.title = labels.play;
    play.setAttribute("aria-label", play.title);
    play.setAttribute("aria-pressed", "false");
  }
  function updateTempo() { tempoLabel.textContent = tempoInput.value + " BPM"; }
  function audition(index, event) {
    stop();
    select(index);
    if (event.isTrusted) void player.play([notes[index]]);
  }
  buttons.forEach((button, index) => button.addEventListener("click", event => audition(index, event)));
  tempoInput.addEventListener("input", () => { stop(); updateTempo(); });
  play.addEventListener("click", (event) => {
    if (timers.length) { stop(); return; }
    const seconds = 60 / Number(tempoInput.value || tempo);
    let beat = 0;
    const timeline = notes.map((note, index) => {
      const at = beat * seconds;
      timers.push(setTimeout(() => select(index), at * 1000));
      beat += note.beats;
      return { ...note, at };
    });
    timers.push(setTimeout(stop, beat * seconds * 1000));
    play.dataset.action = "stop";
    play.title = labels.stop;
    play.setAttribute("aria-label", play.title);
    play.setAttribute("aria-pressed", "true");
    if (event.isTrusted) void player.play(timeline);
  });
  window.addEventListener("pagehide", stop);
  void document.fonts.ready.then(engrave);
}

export function guitarScore({ lang, prompt, beats, measures, tempo }) {
  const labels = { play: "Play phrase", stop: "Stop phrase", tempo: "Tempo", string: "String", fret: "Fret", beat: "beat", beats: "beats" };
  const tempoText = tempo + " BPM";
  const engravings = measures.map((bar) => bar.map(({ string, fret, duration }) => {
    const pitch = midiPitch(standardTuning[string - 1] + fret);
    const written = pitch.midi + 12;
    return { string, fret, pitch: pitch.note, hz: pitch.hz, beats: durationBeats[duration], duration: notationDurations[duration],
      written: writtenNames[written % 12] + "/" + (Math.floor(written / 12) - 1) };
  }));
  const figure = `<p class="guitar-score-prompt">${html(prompt)}</p><div id="guitar-score-bars" class="guitar-score-bars" data-any-object dir="ltr">` +
    engravings.map((_, index) => `<div class="guitar-score-bar" id="guitar-score-bar-${index}"></div>`).join("") + `</div>
    <div class="guitar-score-notes" dir="ltr">${engravings.flat().map(({ pitch, string, fret }, index) =>
      `<button type="button" id="guitar-score-note-${index}" aria-label="${index + 1}. ${pitch}, ${labels.string} ${string}, ${labels.fret} ${fret}" aria-pressed="false">${pitch}</button>`).join("")}</div>`;
  return {
    figure, libraries: ["notation"], helper: createPluckPlayer, mount: mountScore, data: { measures: engravings, tempo, beats, labels },
    controls: `${playbackButton("guitar-score-play", labels.play)}
      <label class="guitar-score-tempo">${labels.tempo}<input id="guitar-score-tempo" type="range" min="40" max="180" step="1" value="${tempo}">
      <span id="guitar-score-bpm" dir="ltr">${tempoText}</span></label>`,
    result: '<span id="guitar-score-result" dir="auto"></span>',
    steps: [{ action: "click", control: "guitar-score-note-0", verify: [
      { target: "guitar-score-bars", attribute: "data-engraved", expected: "true" },
      { target: "guitar-score-result", attribute: "data-pitch", expected: engravings[0][0].pitch },
    ] }],
    style: `
      .recipe .guitar-score-prompt { margin:0 0 .55rem; font-weight:730 }
      .recipe .guitar-score-bars { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr)); gap:.35rem }
      .recipe .guitar-score-bar { min-inline-size:0; min-block-size:5.2rem }
      .recipe .guitar-score-bar svg { width:100%; max-width:32rem; height:auto; display:block }
      .recipe .guitar-score-bar [data-active] :is(path,text) { fill:var(--primary); stroke:var(--primary) }
      .recipe .guitar-score-bar .guitar-hit { fill:transparent; pointer-events:all; cursor:pointer; }
      .guitar-cursor { fill:var(--primary); fill-opacity:.12; opacity:0; pointer-events:none; rx:8px; }
      @media (prefers-reduced-motion:no-preference) {
        html:not([data-practice-motion=reduced]) .guitar-cursor { transition:transform 150ms var(--ease-out),opacity 100ms ease; }
      }
      .recipe .guitar-score-notes { display:flex; gap:.35rem; flex-wrap:wrap; margin-block:.2rem }
      .recipe .guitar-score-notes button { min-width:44px; min-height:42px; border-radius:9px; font-size:.84rem }
      .recipe .guitar-score-tempo { color:var(--muted); display:flex; align-items:center; gap:.5rem; font-size:.82rem; flex:1 1 14rem; max-width:25rem }
      .recipe .guitar-score-tempo input { min-width:5rem; flex:1 }
      .recipe #guitar-score-bpm { white-space:nowrap; font-variant-numeric:tabular-nums }
    `,
  };
}
