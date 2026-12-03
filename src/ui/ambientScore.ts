// Adapted from Mira's original procedural score in GOAL.
const presets = {
  mira: { label: "Mira", chords: [[50, 57, 60, 64], [46, 53, 57, 64], [43, 53, 57, 62], [48, 55, 59, 62]], cutoff: 900, spacing: 20, answer: true },
  focus: { label: "Deep focus", chords: [[45, 52, 59, 64], [41, 53, 60, 67], [48, 55, 62, 69], [43, 50, 57, 65]], cutoff: 620, spacing: 23, answer: false },
  night: { label: "Night air", chords: [[43, 50, 57, 62], [46, 53, 60, 65], [41, 53, 57, 64], [48, 55, 62, 67]], cutoff: 490, spacing: 26, answer: false },
} as const;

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

  constructor(mode: Soundscape, private context: AudioContext) {
    this.mode = mode;
    this.level = context.createGain();
    this.reverb = context.createConvolver();
    this.wave = context.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, .12, .045, .008]));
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
    wet.gain.value = .26;
    this.reverb.connect(wet).connect(this.level);
  }

  setMode(mode: Soundscape) {
    if (mode === this.mode) return;
    this.mode = mode;
    const now = this.context.currentTime;
    for (const { source, volume } of this.notes) {
      if (volume.gain.cancelAndHoldAtTime) volume.gain.cancelAndHoldAtTime(now);
      else volume.gain.cancelScheduledValues(now);
      volume.gain.setTargetAtTime(0, now, .65);
      source.stop(now + 3);
    }
    this.nextAt = now + .12;
    this.chordIndex = 0;
    if (this.audible) this.schedule();
  }

  setAudible(audible: boolean) {
    if (audible === this.audible && (!audible || this.context.state === "running")) return;
    this.audible = audible;
    clearTimeout(this.sleepTimer);
    const { context } = this;
    this.level.gain.setTargetAtTime(audible ? .43 : 0, context.currentTime, audible ? .3 : .014);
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
    const { chords, cutoff, spacing, answer } = presets[this.mode];
    const index = this.chordIndex++ % 12;
    const chord = chords[index % chords.length];
    const cycle = Math.floor(index / chords.length);
    chord.forEach((note, part) => {
      const spread = cycle === 1 && part === 2 ? 12 : cycle === 2 && part === 3 ? -12 : 0;
      this.note(note + spread, this.nextAt + part * .38, spacing, cutoff, part);
    });
    if (answer && index % 3 === 2) this.note(chord[3] + 12, this.nextAt + 8, 6, cutoff * 1.3, 3, true);
    this.nextAt += spacing;
  }

  private note(midi: number, time: number, spacing: number, cutoff: number, part: number, answer = false) {
    const { context } = this;
    const source = context.createOscillator();
    const filter = context.createBiquadFilter();
    const volume = context.createGain();
    const pan = context.createStereoPanner?.() ?? context.createGain();
    if (!answer) source.setPeriodicWave(this.wave);
    source.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    source.detune.value = part % 2 ? 2.2 : -2.2;
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    filter.Q.value = .35;
    if ("pan" in pan) pan.pan.value = (part - 1.5) * .3;
    const level = answer ? .005 : part === 0 ? .022 : .015;
    const end = time + spacing + (answer ? 0 : 8);
    volume.gain.setValueAtTime(0, time);
    volume.gain.linearRampToValueAtTime(level, time + (answer ? 1.2 : 6));
    volume.gain.setTargetAtTime(0, time + Math.max(2, spacing - 2), answer ? .8 : 3);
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
