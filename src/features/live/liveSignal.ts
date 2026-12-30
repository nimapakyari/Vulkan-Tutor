// Each block covers 20 ms. Keep the start of quiet syllables, but leave
// long pauses and room noise on the device.
const preRoll = 12;
const maxFrames = 45 * 50;

export function detectUtterances(start: () => void, finish: (frames: Float32Array[]) => void) {
  let frames: Float32Array[] = [];
  let floor = .001;
  let level = 0;
  let attack = 0;
  let active = false;
  let quiet = 0;

  function flush() {
    if (!active) return;
    const captured = frames.slice(0, frames.length - Math.max(0, quiet - 6));
    frames = [];
    active = false;
    attack = quiet = 0;
    finish(captured);
  }

  return {
    flush,
    get level() { return active ? level : 0; },
    push(frame: Float32Array, speaking: boolean, practice: boolean) {
      let energy = 0;
      for (let i = 0; i < frame.length; i++) energy += frame[i] * frame[i];
      const rms = Math.sqrt(energy / frame.length);
      level = Math.min(1, Math.max(level * .7, (rms - floor) * 10));
      frames.push(frame);
      if (active) {
        quiet = rms < Math.max(.004, floor * 1.8) ? quiet + 1 : 0;
        if (quiet >= (practice ? 58 : 24) || frames.length >= maxFrames) flush();
        return;
      }

      if (frames.length > preRoll) frames.shift();
      if (rms > Math.max(speaking ? .023 : .009, floor * 3)) {
        // Require a little more evidence while the tutor is audible.
        if (++attack >= (speaking ? 4 : 3)) {
          active = true;
          start();
        }
      } else {
        attack = 0;
        if (!speaking) floor += .06 * (rms - floor);
      }
    },
  };
}

// A 16 kHz, mono PCM WAV is understood by local Whisper servers and avoids
// container/codec differences between browsers. Only voiced turns get encoded.
export function encodeUtterance(frames: Float32Array[], rate: number) {
  const size = frames[0].length;
  const outputRate = Math.min(16000, rate);
  const ratio = rate / outputRate;
  const count = Math.floor(frames.length * size / ratio);
  const buffer = new ArrayBuffer(44 + count * 2);
  const view = new DataView(buffer);
  const write = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, buffer.byteLength - 8, true);
  write(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, outputRate, true);
  view.setUint32(28, outputRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, count * 2, true);
  let sample = 0;
  for (let i = 0; i < count; i++) {
    const begin = sample;
    const end = Math.round((i + 1) * ratio);
    let sum = 0;
    for (; sample < end; sample++) sum += frames[Math.floor(sample / size)][sample % size];
    const value = Math.max(-1, Math.min(1, sum / (end - begin)));
    view.setInt16(44 + i * 2, value * (value < 0 ? 32768 : 32767), true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}
