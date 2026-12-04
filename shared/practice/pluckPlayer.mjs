export function createPluckPlayer() {
  let context;
  let voices = [];
  let sequence = 0;
  let media;
  const waves = new Map();
  const spacing = 0.61;
  const duration = 0.57;
  const partials = (string) => string === undefined ? Float32Array.of(0, 1) : Float32Array.from([0, 1, 0.43, 0.23, 0.17, 0.084, 0.043, 0.027],
    (amplitude, harmonic) => amplitude * (1 - (string - 1) * harmonic * 0.013));
  const brightness = (string = 3) => 1 + (3 - string) * 0.1;

  function clearMedia() {
    if (!media) return;
    const { element, url } = media;
    media = undefined;
    element.pause();
    element.removeAttribute("src");
    URL.revokeObjectURL(url);
  }

  function stop() {
    sequence++;
    clearMedia();
    for (const { oscillator, gain } of voices) {
      const now = context.currentTime;
      gain.gain.cancelAndHoldAtTime?.(now);
      gain.gain.setTargetAtTime(0, now, 0.009);
      oscillator.stop(now + 0.03);
    }
    voices = [];
  }

  function wav(notes, interval, level) {
    const rate = 24_000;
    const length = Math.round(rate * (duration + (notes.at(-1)?.at ?? (notes.length - 1) * interval)));
    const samples = new Float32Array(length);
    notes.forEach(({ hz, string, at }, index) => {
      const offset = Math.round((at ?? index * interval) * rate);
      const count = Math.round(duration * rate);
      partials(string).forEach((strength, harmonic) => {
        if (!harmonic) return;
        const angle = 2 * Math.PI * hz * harmonic / rate;
        const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
        const decay = Math.exp(-(8 + harmonic * 2 / brightness(string)) / rate);
        let x = 1, y = 0, amplitude = strength * 0.14 * level;
        for (let sample = 0; sample < count; sample++) {
          samples[offset + sample] += y * amplitude * Math.min(1, sample / (rate * 0.008));
          const next = x * cos - y * sin;
          y = y * cos + x * sin;
          x = next;
          amplitude *= decay;
        }
      });
    });
    const bytes = new Uint8Array(44 + samples.length * 2);
    const header = new DataView(bytes.buffer);
    const word = (offset, value) => header.setUint16(offset, value, true);
    const long = (offset, value) => header.setUint32(offset, value, true);
    const four = (offset, value) => bytes.set(Array.from(value, (letter) => letter.charCodeAt(0)), offset);
    four(0, "RIFF"); long(4, bytes.length - 8); four(8, "WAVE"); four(12, "fmt "); long(16, 16);
    word(20, 1); word(22, 1); long(24, rate); long(28, rate * 2); word(32, 2); word(34, 16);
    four(36, "data"); long(40, samples.length * 2);
    samples.forEach((value, index) => header.setInt16(44 + index * 2,
      Math.round(32767 * Math.max(-1, Math.min(1, value))), true));
    return new Blob([bytes], { type: "audio/wav" });
  }

  function schedule(notes, interval, startsAt) {
    // AudioContext startup can miss the planned start. Preserve the opening cue and the rhythm.
    const offset = startsAt === undefined ? 0 : Math.max(0, (startsAt - performance.now()) / 1000);
    return notes.map((note, index) => ({ ...note, at: offset + (note.at ?? index * interval) }))
      .sort((a, b) => a.at - b.at);
  }

  async function playMedia(notes, next, interval, startsAt, level) {
    try {
      const element = document.createElement("audio");
      if (!element.canPlayType("audio/wav")) return false;
      const scheduled = schedule(notes, interval, startsAt);
      if (!scheduled.length) return false;
      const url = URL.createObjectURL(wav(scheduled, interval, level));
      media = { element, url };
      element.src = url;
      element.addEventListener("ended", () => { if (media?.element === element) clearMedia(); }, { once: true });
      await element.play();
      return true;
    } catch {
      if (next !== sequence) return true;
      clearMedia();
      return false;
    }
  }

  async function play(notes, interval = spacing, { startsAt, level = 1 } = {}) {
    stop();
    if (window.any?.soundMuted?.()) return true;
    const next = sequence;
    const Audio = window.AudioContext ?? window.webkitAudioContext;
    if (!Audio) return playMedia(notes, next, interval, startsAt, level);
    try {
      context ??= new Audio();
      if (context.state !== "running") await context.resume();
      if (next !== sequence || context.state !== "running") return next !== sequence;
      const scheduled = schedule(notes, interval, startsAt);
      if (!scheduled.length) return false;
      const first = context.currentTime + 0.014;
      scheduled.forEach(({ hz, string, at: offset }) => {
        let wave = waves.get(string);
        if (!wave) {
          const harmonics = partials(string);
          wave = context.createPeriodicWave(new Float32Array(harmonics.length), harmonics);
          waves.set(string, wave);
        }
        const oscillator = context.createOscillator();
        const filter = context.createBiquadFilter();
        const gain = context.createGain();
        const at = first + offset;
        oscillator.setPeriodicWave(wave);
        oscillator.frequency.setValueAtTime(hz, at);
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(Math.min(5000, hz * 13 * brightness(string)), at);
        filter.frequency.exponentialRampToValueAtTime(Math.min(2000, hz * 3 * brightness(string)), at + 0.4);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.17 * level, at + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.024 * level, at + 0.16);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.56);
        oscillator.connect(filter).connect(gain).connect(context.destination);
        const voice = { oscillator, gain };
        oscillator.onended = () => {
          oscillator.disconnect();
          filter.disconnect();
          gain.disconnect();
          voices = voices.filter((entry) => entry !== voice);
        };
        oscillator.start(at);
        voices.push(voice);
        oscillator.stop(at + duration);
      });
      return true;
    } catch {
      stop();
      return false;
    }
  }

  document.addEventListener("vulkan-mute", stop);
  function dispose() {
    document.removeEventListener("vulkan-mute", stop);
    stop();
    if (context && context.state !== "closed") void context.close().catch(() => {});
  }
  return { play, stop, dispose, spacingMs: spacing * 1000 };
}
