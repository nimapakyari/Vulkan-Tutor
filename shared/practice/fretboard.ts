export const standardTuning = [64, 59, 55, 50, 45, 40] as const;
const notes = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"] as const;

export function guitarPitch(midi: number) {
  return { midi, note: notes[midi % 12] + (Math.floor(midi / 12) - 1),
    hz: 440 * 2 ** ((midi - 69) / 12) };
}

export function guitarPositions(firstFret: number) {
  const frets = [0, ...Array.from({ length: 5 }, (_, offset) => firstFret + offset)];
  return standardTuning.flatMap((open, row) => frets.map((fret, column) => ({
    string: row + 1, fret, row, column, ...guitarPitch(open + fret),
  })));
}
