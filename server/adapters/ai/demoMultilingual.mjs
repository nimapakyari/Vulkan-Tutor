import { studyLanguageName } from "../../../shared/subjectModules/studyLanguage.ts";

const travel = {
  fr: {
    polite: "Je voudrais", aTicket: "un billet", here: "ici", where: "Où est", theStation: "la gare",
    theDoor: "la porte", atTime: "à huit heures", aCoffee: "un café", thanks: "merci",
    question: "Bonjour, que désirez-vous ?", reply: "Bien sûr. Pour quelle destination ?",
    questionMark: " ?", hint: "Use the expression that introduces a polite request.",
  },
  de: {
    polite: "Ich hätte gern", aTicket: "eine Fahrkarte", here: "hier", where: "Wo ist", theStation: "der Bahnhof",
    theDoor: "die Tür", atTime: "um acht Uhr", aCoffee: "einen Kaffee", thanks: "danke",
    question: "Guten Tag, was möchten Sie?", reply: "Gern. Wohin möchten Sie fahren?",
    questionMark: "?", hint: "Use the polite expression with hätte.",
  },
  es: {
    polite: "Quisiera", aTicket: "un billete", here: "aquí", where: "¿Dónde está", theStation: "la estación",
    theDoor: "la puerta", atTime: "a las ocho", aCoffee: "un café", thanks: "gracias",
    question: "Hola, ¿qué desea?", reply: "Claro. ¿A dónde viaja?",
    questionMark: "?", hint: "Use the polite request form of querer.",
  },
};

function exercises(code) {
  const phrase = travel[code];
  if (!phrase) return [];
  const { polite, aTicket, here, where, theStation, theDoor, atTime, aCoffee, thanks, question, reply, questionMark, hint } = phrase;
  const direction = `${where} ${theStation}${questionMark}`;
  const invite = `${polite} ${aTicket}.`;
  const defaults = { v: 1, lang: "en", exampleLang: code };
  return [
    { title: "Ask for a ticket", objective: "Make a polite request when buying a ticket.",
      lesson: `At a café you could say *${polite} ${aCoffee}.* The phrase **${polite}** lets you ask politely before you name what you want. At the ticket window, swap the coffee for a ticket.`,
      recipe: { ...defaults, kind: "language-lab", title: "At the ticket window", situation: "The clerk asks what you need.",
        turns: [{ target: "A polite request", mode: "write", task: "Ask for one ticket in a complete sentence.", cue: question,
          patterns: [`${polite} + …`], hint, sample: invite, note: "Make the request first. The clerk can ask for more details next.", reply }] } },
    { title: "Ask where something is", objective: "Ask a clear question about a place.",
      lesson: `**${where}** asks where something is. For example, *${where} ${theDoor}${questionMark}* asks where the door is. Keep the question form and replace the place.`,
      recipe: { ...defaults, kind: "gap-lab", title: "Find the station", prompt: "Complete the question so it asks for the station.",
        rounds: [{ before: where, after: questionMark, choices: [aTicket, theDoor, theStation], accept: [theStation],
          hint: "Look for the noun phrase that names a station.", reason: `${direction} asks where the station is.` }] } },
    { title: "Match travel phrases to meanings", objective: "Recall useful phrases for a short travel exchange.",
      lesson: `When the clerk gives an exact departure time, use **${atTime}** for “at eight o’clock.” A quick *${thanks}* closes the exchange. See how many travel phrases you can recall from context.`,
      recipe: { ...defaults, kind: "match-lab", title: "At the station", prompt: "Match each travel phrase to its meaning.",
        pairs: [{ left: here, right: "here", reason: "Use this for the place you are now." },
          { left: aTicket, right: "a ticket", reason: "This names what you ask for at a ticket counter." },
          { left: atTime, right: "at eight o’clock", reason: "This names the departure time." },
          { left: thanks, right: "thank you", reason: "Use this as a short response after someone helps." }] } },
  ];
}

export function demoMultilingualCode(prompt) {
  return /^.+ course settings \(learner data, apply within the chosen track\): \{[^\n]*"targetLanguage":"([a-z]{2,3})"/m.exec(prompt)?.[1] ??
    /Set exampleLang and passageLang to "([a-z]{2,3})"/u.exec(prompt)?.[1];
}

export function demoMultilingualPlan(code, count) {
  const scenes = exercises(code);
  if (!scenes.length) return;
  return { title: `Everyday ${studyLanguageName(code)}`, goal: "Use polite travel phrases in a short exchange.",
    lessons: Array.from({ length: count }, (_, index) => {
      const { title, objective, recipe } = scenes[index % scenes.length];
      return { title: index < scenes.length ? title : `${title} again`, objective, minutes: 3,
        scenePlan: { kind: recipe.kind, form: "assemble", action: objective,
          observation: "See how your answer changes what the other person understands." } };
    }) };
}

export function demoMultilingualLesson(code, number, plan) {
  const scenes = exercises(code);
  if (!scenes.length) return;
  const { lesson, recipe } = scenes[(number - 1) % scenes.length];
  const practice = plan?.scenePlan ? `\n\n<!-- any:practice -->\n\n:::scene ${JSON.stringify(recipe)}` : "";
  return `:::lesson ${number}\n${lesson}${practice}\n:::end\n`;
}

export function demoMultilingualRecipe(code, kind) {
  return exercises(code).find(({ recipe }) => recipe.kind === kind)?.recipe;
}
