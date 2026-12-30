import { playStudyCue, type StudyCue } from "../../shared/ui/studyCue";

// Adapted from Mira's original procedural score.
const presets = {
  mira: { label: "Mira", chords: [[48, 55, 60, 64], [45, 52, 60, 64], [41, 53, 60, 64], [43, 55, 60, 62]], cutoff: 760, spacing: 22 },
  focus: { label: "Deep focus", chords: [[45, 52, 57, 60], [41, 48, 53, 57], [48, 55, 60, 64], [43, 50, 55, 60]], cutoff: 540, spacing: 24 },
  night: { label: "Night air", chords: [[43, 50, 55, 58], [46, 53, 58, 62], [41, 48, 53, 57], [48, 53, 55, 60]], cutoff: 420, spacing: 28 },
} as const;

const ambientLevel = .16;

export type Soundscape = keyof typeof presets;
export type SoundscapeChoice = "auto" | Soundscape;
export const soundscapeChoices = [{ value: "auto", label: "By page" }, ...Object.entries(presets).map(([value, score]) => ({ value, label: score.label }))];
export const isSoundscapeChoice = (value: unknown): value is SoundscapeChoice => soundscapeChoices.some((choice) => choice.value === value);

export class AmbientScore {
  private level: GainNode;
  private reverb: ConvolverNode;
  private wave: PeriodicWave;
  private notes = new Set<{ source: OscillatorNode; volume: GainNode }>();
  private timer?: ReturnType<typeof setInterval>;
  private sleepTimer?: ReturnType<typeof setTimeout>;
  private mode: Soundscape;
  private nextAt = 0;
  private chordIndex = 0;
  private audible = false;
  private quiet = false;

  constructor(mode: Soundscape, private context: AudioContext) {
    this.mode = mode;
    this.level = context.createGain();
    this.reverb = context.createConvolver();
    this.wave = context.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, .055, .014, .002]));
    this.level.gain.value = 0;
    this.level.connect(context.destination);
    const impulse = context.createBuffer(2, Math.round(context.sampleRate * 2.8), context.sampleRate);
    for (let channel = 0; channel < impulse.numberOfChannels; channel++) {
      const samples = impulse.getChannelData(channel);
      let soft = 0;
      for (let i = 0; i < samples.length; i++) {
        soft = soft * .82 + (Math.random() * 2 - 1) * .18;
        samples[i] = soft * (1 - i / samples.length) ** 3;
      }
    }
    this.reverb.buffer = impulse;
    const wet = context.createGain();
    wet.gain.value = .20;
    this.reverb.connect(wet).connect(this.level);
  }

  setMode(mode: Soundscape, atNextChord: boolean) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.chordIndex = 0;
    if (atNextChord) return;
    const now = this.context.currentTime;
    for (const { source, volume } of this.notes) {
      if (volume.gain.cancelAndHoldAtTime) volume.gain.cancelAndHoldAtTime(now);
      else volume.gain.cancelScheduledValues(now);
      volume.gain.setTargetAtTime(0, now, .85);
      source.stop(now + 4);
    }
    this.nextAt = now + .12;
    if (this.audible) this.schedule();
  }

  playCue(cue: StudyCue) { playStudyCue(this.context, cue); }

  // Make room for spoken words without stopping or restarting the score.
  setConversation(active: boolean) {
    this.quiet = active;
    if (this.audible) this.level.gain.setTargetAtTime(this.volume(), this.context.currentTime, active ? .06 : .4);
  }

  private volume() { return this.quiet ? ambientLevel * .2 : ambientLevel; }

  setAudible(audible: boolean) {
    if (audible === this.audible && (!audible || this.context.state === "running")) return;
    this.audible = audible;
    clearTimeout(this.sleepTimer);
    const { context } = this;
    this.level.gain.setTargetAtTime(audible ? this.volume() : 0, context.currentTime, audible ? .9 : .014);
    if (!audible) {
      clearInterval(this.timer);
      this.timer = undefined;
      this.sleepTimer = setTimeout(() => { if (!this.audible) void context.suspend().catch(() => {}); }, 85);
      return;
    }
    void context.resume().then(() => {
      if (!this.audible || this.timer) return;
      this.schedule();
      this.timer = setInterval(() => this.schedule(), 1000);
    }).catch(() => {});
  }

  private schedule() {
    const now = this.context.currentTime;
    if (this.nextAt < now) this.nextAt = now + .12;
    if (this.nextAt > now + 2) return;
    const { chords, cutoff, spacing } = presets[this.mode];
    const chord = chords[this.chordIndex];
    this.chordIndex = (this.chordIndex + 1) % chords.length;
    chord.forEach((note, part) => this.note(note, this.nextAt + part * .56, spacing, cutoff, part));
    this.nextAt += spacing;
  }

  private note(midi: number, time: number, spacing: number, cutoff: number, part: number) {
    const { context } = this;
    const source = context.createOscillator();
    const filter = context.createBiquadFilter();
    const volume = context.createGain();
    const pan = context.createStereoPanner?.() ?? context.createGain();
    source.setPeriodicWave(this.wave);
    source.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    source.detune.value = part % 2 ? .9 : -.9;
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    filter.Q.value = .35;
    if ("pan" in pan) pan.pan.value = (part - 1.5) * .3;
    const level = part === 0 ? .016 : .011;
    const end = time + spacing + 8;
    volume.gain.setValueAtTime(0, time);
    volume.gain.linearRampToValueAtTime(level, time + 8);
    volume.gain.setValueAtTime(level, time + spacing - 5);
    volume.gain.linearRampToValueAtTime(0, end);
    source.connect(filter).connect(volume).connect(pan);
    pan.connect(this.level);
    pan.connect(this.reverb);
    const voice = { source, volume };
    this.notes.add(voice);
    source.onended = () => {
      [source, filter, volume, pan].forEach((node) => node.disconnect());
      this.notes.delete(voice);
    };
    source.start(time);
    source.stop(end + .04);
  }

  close() {
    this.audible = false;
    clearInterval(this.timer);
    clearTimeout(this.sleepTimer);
    void this.context.close().catch(() => {});
  }
}
