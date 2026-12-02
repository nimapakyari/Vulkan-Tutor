const members = (entries) => entries.map(([name, matches]) => ({ name, matches }));

export function demoClauseScope(lang) {

  return {
    v: 1, kind: "clause-scope", lang, icon: "person",
    title: "Which people does the notice name?",
    guided: {
      group: "The riders", clause: "who brought helmets", action: "will leave first",
      task: "Look at the roster. Whom does the notice name when you add commas?",
      property: ["Has a helmet", "No helmet"],
      members: members([["Maya", true], ["Leo", false], ["Nora", true]]),
    },
    transfer: {
      group: "The photographers", clause: "who brought tripods", action: "can use the front platform",
      task: "Address the whole known group of photographers. Mention their tripods as an extra detail.",
      property: ["Has a tripod", "No tripod"],
      members: members([["Sana", true], ["Eli", true], ["Alex", true]]), intent: "add",
    },
  };
}

export function demoClauseScopeLesson(lang) {
  return [
    "Picture two parcels, only one of which got wet. In *The parcels which got wet go on the shelf*, the clause picks the parcels to move. With a whole group already identified, commas make the detail an aside. Try both versions below.",
    "Now imagine three guests and only two have tickets. Write a note that names the guests with tickets and explain which people your clause picks out.",
  ];
}
