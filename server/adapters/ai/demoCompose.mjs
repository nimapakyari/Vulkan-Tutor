export function demoComposeRecipe(lang) {
  return { v: 1, kind: "compose", lang, title: "Ask for a hand", exampleLang: "en", icon: "bag", incoming: "Need a hand?",
    prompt: "Ask your companion to hold your bag.", hint: "Who will hold it?", end: "?",
    tiles: ["hold my bag", "Could I", "for a second", "Could you", "Can you"],
    answers: [{ order: [3, 0, 2], reply: "Sure. I’ll hold it while you get settled.", note: "You asked your companion to help." },
      { order: [4, 0, 2], reply: "Of course. Hand it over.", note: "Can you also makes a friendly request." }],
    repair: { order: [1, 0, 2], reply: "Oh, you want to hold it yourself?", note: "Could I asks for permission. Change the subject to ask for help." } };
}

export function demoComposeLesson(lang) {
  return [
    "Could I open the window? asks for permission. Could you open the window? asks someone to do it. Try asking a companion for help.",
    "Ask a colleague to send a file. Then change the subject and explain how the request changes.",
  ];
}
