export function demoVoiceShift(lang) {

  return { v: 1, kind: "voice-shift", lang, title: "Move the focus of the sentence",
    situation: "The manager asks who did the work. A resident wants to know what happened to the lift.",
    agent: "the technician", receiver: "the lift", activeVerb: "repaired", be: "was", participle: "repaired",
    activeWhy: "The manager wants to identify the doer, so lead with the technician.",
    passiveWhy: "Lead with the lift to stay on the resident’s topic. Was repaired keeps the event in the past.",
    task: "Tell the residents that the corridor was cleaned. They do not need the cleaner’s name.",
    sample: "The corridor was cleaned.",
  };
}

export function demoVoiceShiftLesson(lang) {
  return [
    "Someone asks what happened to a bicycle. **The bike was repaired** keeps the conversation on the bicycle. In `was repaired`, `was` carries the past tense. Change what comes first in the building example.",
    "Try a fresh update. Several people arranged the hall chairs last night, and the listener asks about the chairs. Write one English sentence. Explain which form of `be` you chose.",
  ];
}
