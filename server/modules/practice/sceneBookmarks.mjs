export function sceneBookmarks(recipe) {
  if (recipe?.kind === "recall-lab") return recipe.items.map(({ accept, cue, transfer, why }) => ({
    term: accept[0], note: [cue, transfer].map(line => line.replace("___", () => accept[0])).join("\n") + "\n" + why,
  }));
  if (recipe?.kind === "edit-lab") return recipe.items.map(({ accept, chunks, error, why }) => ({
    term: accept[0], note: chunks.map((part, index) => index === error ? accept[0] : part).join(" ") + "\n" + why,
  }));
  if (recipe?.kind === "word") return [{
    term: recipe.term,
    note: recipe.examples.map(({ line, gloss }) => line + "\n" + gloss).join("\n\n"),
  }];
  if (recipe?.kind === "flashcards") return recipe.cards.map(({ term, meaning, example, exampleMeaning }) => ({
    term, note: [meaning, example, exampleMeaning].filter(Boolean).join("\n"),
  }));
  if (recipe?.kind === "language-lab") return recipe.turns.map(({ target, mode, sample }) =>
    mode === "essay" ? null : { term: target, note: sample });
}
