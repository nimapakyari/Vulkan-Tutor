import { compositionCueLimits } from "../contracts/playbackLimits.ts";
import { evaluateExpression } from "./composedMath.mjs";
import { midiPitch } from "./fretboard.ts";

export function resolvePlaybackCues(playback, range, values) {
  const { min, max, step } = range;
  const notes = [];
  for (const cue of playback.cues) {
    const position = evaluateExpression(cue.at, values);
    const midi = evaluateExpression(cue.midi, values);
    const index = (position - min) / step;
    if (!Number.isFinite(index) || Math.abs(index - Math.round(index)) > 1e-7 ||
        position < min - 1e-8 || position > max + 1e-8) {
      return { issue: "Set every audio cue to a reachable position on the playback control." };
    }
    if (!Number.isInteger(midi) || midi < compositionCueLimits.lowMidi || midi > compositionCueLimits.highMidi) {
      return { issue: `Set every cue pitch to a whole MIDI note from ${compositionCueLimits.lowMidi} to ${compositionCueLimits.highMidi}.` };
    }
    notes.push({ hz: midiPitch(midi).hz, at: (Math.round(index) * step / (max - min)) * playback.seconds });
  }
  return { notes };
}
