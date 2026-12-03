export function sceneBookmarks(recipe) {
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
