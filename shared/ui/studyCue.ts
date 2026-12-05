export type StudyCue = "correct" | "incorrect" | "next";

// Also serialized into practice frames. Keep it independent of the workspace audio graph.
export function playStudyCue(context: AudioContext, cue: StudyCue, level = 1) {
  if (context.state === "closed") return;
  if (context.state !== "running") void context.resume().catch(() => undefined);
  const notes = cue === "correct" ? [523.25, 659.25] : cue === "incorrect" ? [392, 349.23] : [440, 554.37];
  const start = context.currentTime + .015;
  notes.forEach((frequency, index) => {
    const at = start + index * (cue === "next" ? .08 : .052);
    const end = at + (cue === "next" ? .21 : .145);
    const tone = context.createOscillator();
    const envelope = context.createGain();
    tone.frequency.value = frequency;
    envelope.gain.setValueAtTime(.0001, at);
    envelope.gain.exponentialRampToValueAtTime((cue === "incorrect" ? .012 : .023) * level, at + .024);
    envelope.gain.exponentialRampToValueAtTime(.0001, end);
    tone.connect(envelope).connect(context.destination);
    tone.onended = () => { tone.disconnect(); envelope.disconnect(); };
    tone.start(at);
    tone.stop(end);
  });
}
