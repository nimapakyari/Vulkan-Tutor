const copy = {
  lightness: {
      title: "Gray on two grounds", prompt: "Which square looks lighter? Take a guess before you match the backgrounds.",
      lesson: [
        "Put a gray label down on the poster where it will actually sit. **A surround can change how light a color appears.** Look at the two centers below. Swap the surrounds and see whether the impression follows the surround or stays on the same side.",
        "On the matched surrounds you can inspect the two centers and read their shared sRGB code. For a fresh poster design, decide whether you'd first put that gray beside navy or beside ivory if you want it to feel lighter.",
      ],
  },
  hue: {
      title: "Gray beside warm and cool colors", prompt: "Which center looks cooler? Swap the surrounds and see what happens to that impression.",
      lesson: [
        "The surroundings of a swatch are part of what your eyes see. Compare the two centers before you change anything. **A warm or cool surround can shift the cast you notice.** Swing the difference toward zero, then swap the surrounds to see if the impression follows them.",
        "On a shared background, the swatches have the same sRGB code. For a magazine cover, suppose a gray label beside green looks pinker than it did in your palette. What single change would you make to check whether the green is affecting its appearance?",
      ],
  },
};

export function demoColorContextRecipe(request, lang) {
  const mode = /warm|cool|\bhue\b/iu.test(request) ? "hue" : "lightness";
  const { title, prompt } = copy[mode];
  return { v: 1, kind: "color-context", lang, mode, title, prompt };
}

export function demoColorContextLesson(lang, mode) {
  return copy[mode].lesson;
}
