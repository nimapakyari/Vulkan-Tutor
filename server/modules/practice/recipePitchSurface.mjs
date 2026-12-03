import { midiPitch } from "../../../shared/practice/fretboard.ts";
import { createPluckPlayer } from "./fretboardAudio.mjs";

function mountPitches(notes, createPlayer) {
  const player = createPlayer();
  const result = document.getElementById("pitch-reading");
  const interval = document.getElementById("pitch-interval");
  const pads = [...document.querySelectorAll("[data-pitch-index]")];
  const choice = document.getElementById("pitch-choice");
  let previous;
  let current;

  function show() {
    const pitch = notes[current];
    choice.value = String(current);
    pads.forEach((pad, index) => pad.classList.toggle("chosen", current === index));
    result.textContent = pitch.note + " · " + pitch.hz.toFixed(2) + " Hz";
    if (previous === undefined) return;
    const steps = pitch.midi - notes[previous].midi;
    const direction = steps === 0 ? "" : steps > 0 ? " up" : " down";
    interval.textContent = Math.abs(steps) + (Math.abs(steps) === 1 ? " semitone" : " semitones") + direction;
  }
  function strike(index) {
    previous = current;
    current = index;
    show();
    void player.play([notes[current]]);
    window.any?.saveState({ current, previous });
  }
  pads.forEach((pad, index) => {
    pad.addEventListener("click", () => strike(index));
    pad.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      strike(index);
    });
  });
  choice.addEventListener("change", () => strike(Number(choice.value)));
  document.getElementById("pitch-play").addEventListener("click", () => strike(Number(choice.value)));
  const saved = window.any?.initialState;
  if (Number.isInteger(saved?.current) && notes[saved.current]) {
    current = saved.current;
    previous = Number.isInteger(saved.previous) && notes[saved.previous] ? saved.previous : undefined;
    show();
  }
}

export function pitchedSurfaces(pitches, layers) {
  const notes = pitches.map(({ midi }) => midiPitch(midi));
  const options = notes.map(({ note }, index) => `<option value="${index}">${note}</option>`).join("");
  const pads = pitches.map(({ layer }, index) => {
    const [x, y, width, height] = layers[layer].box;
    const note = notes[index].note;
    const labelSize = Math.min(7, width / 2.8, height / 2);
    return `<g><rect id="pitch-pad-${index}" class="part-hit" tabindex="0" role="button" aria-label="Play ${note}" data-pitch-index="${index}" x="${x}" y="${y}" width="${width}" height="${height}" rx="2"><title>${note}</title></rect>
      <text x="${x + width / 2}" y="${y + height / 2}" dominant-baseline="central" text-anchor="middle" pointer-events="none" fill="#162233" stroke="#fff" stroke-width=".8" paint-order="stroke" font-size="${labelSize}">${note}</text></g>`;
  }).join("");
  return {
    pads, mount: mountPitches, helper: createPluckPlayer, data: notes,
    controls: `<label>Note <select id="pitch-choice">${options}</select></label><button type="button" id="pitch-play">Play note</button>`,
    result: '<strong id="pitch-reading">Choose a note.</strong> <span id="pitch-interval"></span>',
    steps: [0, 1].map((index) => ({
      action: "click", control: "pitch-pad-" + index,
      verify: [{ target: "pitch-reading", expected: notes[index].note + " · " + notes[index].hz.toFixed(2) + " Hz" }],
    })),
  };
}
