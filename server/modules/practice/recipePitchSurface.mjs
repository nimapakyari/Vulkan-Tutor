import { midiPitch } from "../../../shared/practice/fretboard.ts";
import { actionButton, html, playbackButton } from "./recipeVisuals.mjs";
import { createPluckPlayer } from "../../../shared/practice/pluckPlayer.mjs";

function mountPitches({ notes, phrase, task }, createPlayer) {
  const player = createPlayer();
  const result = document.getElementById("pitch-reading");
  const interval = document.getElementById("pitch-interval");
  const pads = [...document.querySelectorAll("[data-pitch-index]")];
  const choice = document.getElementById("pitch-choice");
  let previous;
  let current;
  let attempt = [];
  let timers = [];
  const playPhrase = document.getElementById("pitch-reference");
  const entered = document.getElementById("pitch-attempt");
  const feedback = document.getElementById("pitch-feedback");

  function stopPhrase() {
    timers.forEach(clearTimeout);
    timers = [];
    if (!playPhrase) return;
    playPhrase.dataset.action = "play";
    playPhrase.setAttribute("aria-label", "Play reference");
    playPhrase.title = "Play reference";
    player.stop();
  }

  function showAttempt() {
    if (!phrase) return;
    entered.textContent = attempt.map(index => notes[index].note).join(" · ");
    feedback.textContent = "";
    feedback.closest("output").removeAttribute("data-tone");
  }

  function show() {
    const pitch = notes[current];
    choice.value = String(current);
    pads.forEach((pad, index) => pad.classList.toggle("chosen", current === index));
    result.textContent = pitch.note + " · " + pitch.hz.toFixed(2) + " Hz";
    interval.textContent = "";
    if (previous === undefined) return;
    const steps = pitch.midi - notes[previous].midi;
    const direction = steps === 0 ? "" : steps > 0 ? " up" : " down";
    interval.textContent = Math.abs(steps) + (Math.abs(steps) === 1 ? " semitone" : " semitones") + direction;
  }
  function strike(index) {
    stopPhrase();
    previous = current;
    current = index;
    show();
    void player.play([notes[current]]);
    if (phrase) {
      if (attempt.length === phrase.notes.length) attempt = [];
      attempt.push(current);
      showAttempt();
    }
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
  if (phrase) {
    playPhrase.addEventListener("click", () => {
      if (timers.length) { stopPhrase(); return; }
      playPhrase.dataset.action = "pause";
      playPhrase.setAttribute("aria-label", "Pause reference");
      playPhrase.title = "Pause reference";
      void player.play(phrase.notes.map(index => notes[index]), phrase.beatMs / 1000);
      timers = phrase.notes.map((index, i) => setTimeout(() => {
        previous = i ? phrase.notes[i - 1] : undefined;
        current = index;
        show();
      }, i * phrase.beatMs));
      timers.push(setTimeout(() => {
        stopPhrase();
        pads.forEach(pad => pad.classList.remove("chosen"));
      }, (phrase.notes.length - 1) * phrase.beatMs + 580));
    });
    document.getElementById("pitch-clear").addEventListener("click", () => {
      stopPhrase();
      attempt = [];
      showAttempt();
    });
    document.getElementById("pitch-check").addEventListener("click", () => {
      if (attempt.length < phrase.notes.length) {
        feedback.textContent = "Play " + phrase.notes.length + " notes before checking.";
        return;
      }
      const correct = phrase.notes.every((index, i) => notes[index].midi === notes[attempt[i]].midi);
      feedback.textContent = correct ? phrase.reason : phrase.retry;
      feedback.closest("output").dataset.tone = correct ? "success" : "hint";
      window.any?.answer({ question: task, answer: entered.textContent,
        expected: phrase.notes.map(index => notes[index].note).join(" · "), correct });
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) stopPhrase(); });
    window.addEventListener("pagehide", stopPhrase, { once: true });
    document.addEventListener("vulkan-mute", stopPhrase);
  }
  const saved = window.any?.initialState;
  if (Number.isInteger(saved?.current) && notes[saved.current]) {
    current = saved.current;
    previous = Number.isInteger(saved.previous) && notes[saved.previous] ? saved.previous : undefined;
    show();
  }
}

export function pitchedSurfaces(pitches, layers, phrase, task) {
  const notes = pitches.map(({ midi }) => midiPitch(midi));
  const surfaceName = index => pitches[index].label ? pitches[index].label + " · " + notes[index].note : notes[index].note;
  const options = notes.map((_, index) => `<option value="${index}">${html(surfaceName(index))}</option>`).join("");
  const pads = pitches.map(({ layer }, index) => {
    const [x, y, width, height] = layers[layer].box;
    const note = notes[index].note;
    const labelSize = Math.min(7, width / 2.8, height / 2);
    return `<g><rect id="pitch-pad-${index}" class="part-hit" tabindex="0" role="button" aria-label="Play ${html(surfaceName(index))}" data-pitch-index="${index}" x="${x}" y="${y}" width="${width}" height="${height}" rx="2"><title>${note}</title></rect>
      <text x="${x + width / 2}" y="${y + height / 2}" dominant-baseline="central" text-anchor="middle" pointer-events="none" fill="#162233" stroke="#fff" stroke-width=".8" paint-order="stroke" font-size="${labelSize}">${note}</text></g>`;
  }).join("");
  return {
    pads, mount: mountPitches, helper: createPluckPlayer, data: { notes, phrase, task },
    controls: `<div class="pitch-actions">${phrase ? playbackButton("pitch-reference", "Play reference") : ""}<label>Note <select id="pitch-choice">${options}</select></label><button type="button" id="pitch-play">Play note</button>
      ${phrase ? actionButton("pitch-clear", "Clear notes", "reset") + actionButton("pitch-check", "Check phrase", "check", { primary: true }) : ""}</div>`,
    result: '<strong id="pitch-reading">Choose a note.</strong> <span id="pitch-interval"></span>' +
      (phrase ? '<span id="pitch-attempt"></span><span id="pitch-feedback"></span>' : ""),
    steps: [0, 1].map((index) => ({
      action: "click", control: "pitch-pad-" + index,
      verify: [{ target: "pitch-reading", expected: notes[index].note + " · " + notes[index].hz.toFixed(2) + " Hz" }],
    })),
  };
}
