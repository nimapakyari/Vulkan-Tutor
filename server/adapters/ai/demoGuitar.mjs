export function demoGuitarRecipe(lang) {
  return { v: 1, kind: "fretboard", lang, firstFret: 1, ...({
    title: "Find the same B on two strings", prompt: "Hear open B, then find that exact pitch on the G string.",
    reference: { string: 2, fret: 0 },
  }) };
}

export function demoGuitarLesson(lang) {
  return [
    "Each fret raises a note by one semitone. Fret zero is the open string. On the A string, the fifth fret is D3, the same pitch as the open D string. **Compare the whole note name, including its octave number.** The same letter can occur at different pitches.",
    "The two B3 positions have the same pitch and a slightly different tone. For a fresh test, pin the open high E string. Predict which fret of the B string will sound at that same pitch, then try it.",
  ];
}
