const vocabulary = [
  ["ticket", "proof you paid for a trip", ["I need a ticket to York.", "ticket"], ["Please show your ticket.", "person"]],
  ["fare", "the price of the ride", ["What is the fare to York?", "ticket"], ["Is there a student fare?", "person"]],
  ["return", "a trip back", ["I'd like a return ticket.", "ticket"], ["We return on Monday.", "clock"]],
  ["platform", "where passengers wait beside the track", ["Which platform is the train on?", "pin"], ["Wait on platform six.", "train"]],
  ["timetable", "the list of planned times", ["Check the timetable for Sunday.", "book"], ["The timetable shows a train at noon.", "clock"]],
  ["depart", "to leave", ["What time does the train depart?", "train"], ["We depart in two minutes.", "clock"]],
  ["delay", "a wait beyond the planned time", ["There is a delay of ten minutes.", "clock"], ["What caused the delay?", "person"]],
  ["cancel", "to call off something planned", ["Can I cancel my reservation?", "ticket"], ["They may cancel the last train.", "train"]],
  ["announce", "to make information public", ["They will announce the platform soon.", "person"], ["Did they announce the delay?", "clock"]],
  ["schedule", "a plan of times", ["The train is on schedule.", "train"], ["Is this the new schedule?", "book"]],
  ["board", "to get onto a vehicle", ["You can board the train now.", "door"], ["We board in five minutes.", "clock"]],
  ["seat", "a place to sit", ["My seat is number twelve.", "seat"], ["Can I have a window seat?", "train"]],
  ["aisle", "the passage between seats", ["I'd like an aisle seat.", "seat"], ["Keep the aisle clear.", "door"]],
  ["luggage", "bags you bring while traveling", ["Put your luggage above your seat.", "bag"], ["I left my luggage on the train.", "train"]],
  ["conductor", "a train crew member working with passengers", ["The conductor checked our tickets.", "ticket"], ["Ask the conductor where to change trains.", "person"]],
  ["transfer", "to change from one service to another", ["We transfer to the local train here.", "train"], ["Do we have time to transfer?", "clock"]],
  ["connection", "the next service in a linked journey", ["Our connection leaves at noon.", "train"], ["Will we miss our connection?", "clock"]],
  ["destination", "the place you are going to", ["Choose your destination on the screen.", "pin"], ["York is our final destination.", "train"]],
  ["exit", "a way out", ["Where is the exit to Bridge Street?", "door"], ["Do not block the emergency exit.", "pin"]],
  ["receipt", "a record of a payment", ["May I have a receipt?", "ticket"], ["Keep the receipt for your expenses.", "book"]],
];

const groups = [["Before departure", "Find your ticket and check where to wait."], ["A change of plan", "Watch what happens when the schedule shifts."],
    ["On the train", "Board, find a seat, and stow your bags."], ["The rest of the journey", "Change services and find your way out."]];

export const demoWords = vocabulary.map(([term]) => term);

export function demoWordLesson(position, lang, planned) {

  const count = planned?.count ?? demoWords.length;
  const words = vocabulary.slice(0, count);
  const body = words.flatMap((_, index) => {
    const heading = groups[Math.floor(index / 5)];
    return [...(index % 5 === 0 ? ["### " + heading[0], heading[1]] : []), `<!-- any:practice ${index + 1} -->`];
  });
  const last = "**Remember a word with the situation where you need it.** Pick three words and tell a friend why you missed your next train.";
  const scenes = words.map(([term, definition, ...examples], index) => {
    const recipe = { v: 1, kind: "word", lang, exampleLang: "en", title: term, term, examples: examples.map(([line, icon], position) => ({
      cue: (position === 0 ? "First situation" : "Second situation"), line, gloss: definition, icon,
    })) };
    return `:::scene ${index + 1} ${JSON.stringify(recipe)}`;
  });
  return [`:::lesson ${position}`, [...body, last].join("\n\n"), ...scenes, ":::end"].join("\n");
}
