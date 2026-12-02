export function demoTenseTimeline(lang) {

  return {
    v: 1, kind: "tense-timeline", lang, title: "Change the reporting window",
    situation: "It’s Thursday. You took two project photos yesterday, one earlier, and one today.",
    event: "photos", outsideBefore: 1,
    closed: {
      label: "Yesterday", task: "Tell your teammate how many photos you took yesterday.",
      sample: "I took two photos yesterday.",
      reason: "Yesterday ended before this conversation. Took reports the photos in that finished period.",
    },
    through: {
      label: "Since Monday", task: "Give the total from Monday up to now.",
      sample: "I’ve taken four photos since Monday.",
      reason: "The count starts on Monday and runs up to now. Have taken connects the earlier events to this running total.",
    },
  };
}

export function demoTenseTimelineLesson(lang) {
  return [
    "Suppose you got two calls yesterday and three so far this week. The count in **I got two calls yesterday** ends in the past. The count in **I’ve had three calls so far this week** reaches now. Change the reporting window for the photo project and write both reports in your own words.",
    "**The events stay put. The reporting window changes.** Yesterday ended before now. A count since Monday reaches now. Try a new case: you bought one book on Friday and three since the first of the month. Write both reports in English and explain which books each counts.",
  ];
}
