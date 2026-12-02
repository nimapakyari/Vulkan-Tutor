const example = { word: "only", parts: ["Mina", "lent", "the blue bike", "to Reza"], positions: [0, 2, 3],
    newSentence: "Nora showed the train ticket to Sam", ticket: "Nora showed only the train ticket to Sam.",
    person: "Only Nora showed the train ticket to Sam.", recipient: "Nora showed the train ticket only to Sam." };

const descriptions = [
    ["Mina", "Sara", "Mina lent the blue bike to Reza. Sara didn’t."],
    ["Blue bike", "Red bike", "Mina lent Reza the blue bike. The red bike wasn’t part of the loan."],
    ["Reza", "Omid", "Mina lent the blue bike to Reza. Omid wasn’t a recipient."],
  ];

export function demoFocusRecipe(lang) {
  const exampleLang = "en";
  const { word, parts, positions } = example;
  const art = [["person", "violet", "amber"], ["bike", "blue", "red"], ["person", "green", "blue"]];
  return { v: 1, kind: "focus", lang, exampleLang, word, parts,
    title: "Move the word",
    placements: descriptions.map(([chosen, other, meaning], index) => {
      const [icon, color, contrast] = art[index];
      return { at: positions[index], included: { label: chosen, icon, color }, excluded: { label: other, icon, color: contrast }, meaning };
    }),
  };
}

export function demoFocusLesson() {
  const { word } = example;
  return [
    `Mina lent the blue bike to Reza. You want to clarify that she didn’t lend him the red one. Predict where to put *${word}*, then move it in the sentence.`,
    `**In these examples, placing *${word}* directly before a phrase makes the contrast clear.** Before the bike, it singles out which bike. Before Reza, it singles out who received it. Now write a sentence saying that only Nora came to the meeting.`,
  ];
}
