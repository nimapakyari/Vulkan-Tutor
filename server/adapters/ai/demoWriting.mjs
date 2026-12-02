
const englishLesson = {
  title: "Report a change in library visits",
  exampleLang: "en",
  prompt: "In one sentence, give both the drop and the final figure.",
  reveal: "Compare with a sample",
  tip: "Read the last point, then subtract to find the size of the drop.",
  checks: ["Is the smaller figure the end point?", "Did you say how much visits fell?"],
  example: "Library visits fell by 7,000 to 25,000.",
  reason: "By introduces the size of the change, while to introduces the final figure.",
  graph: { type: "line", labels: ["2023", "2024"], unit: "thousand visits", series: [{ name: "Library", values: [32, 25] }] },
};

export function demoWritingRecipe(lang, task1 = false) {
  if (task1) {

    return {
      v: 1, kind: "writing", lang, format: "task1", exampleLang: "en",
      title: "Report changes in city travel",
      prompt: "Summarize the chart in an English report of at least 150 words.",
      reveal: "Compare with a model",
      tip: "Write an overview before choosing numbers that support it.",
      checks: ["Does the overview cover both modes?", "Do the figures support defined comparisons?", "Did you keep the report within what the chart shows?"],
      drills: [
        { pattern: "overtook … / remained below …", task: "Write a number-free overview. Say which mode moved ahead.", sample: "Overall, tram travel overtook bus travel, while bus trips fell slightly.", reason: "The overview names the reversal. The figures come later." },
        { pattern: "stood at …, compared with …", task: "Compare bus and tram trips in 2021 in one sentence.", sample: "Bus trips stood at 48,000 in 2021, compared with 26,000 tram trips.", reason: "Use the same year and unit for a fair comparison." },
        { pattern: "rose from … to … / rose by …", task: "Report the size of the tram increase and the final figure.", sample: "Tram trips rose by 26,000 to 52,000 over the period.", reason: "By gives the size of the increase. To gives the final figure." },
      ],
      graph: { type: "line", labels: ["2021", "2022", "2023", "2024"], unit: "Thousands of trips",
        series: [{ name: "Bus", values: [48, 46, 44, 45] }, { name: "Tram", values: [26, 33, 45, 52] }] },
      example: "The chart compares the number of trips made by bus and tram in a city between 2021 and 2024. Figures are given in thousands of trips.\n\nOverall, tram travel grew steadily and overtook bus travel. Bus trips fell slightly across the period, despite a small recovery in the final year. The gap between the two modes therefore reversed, with buses ahead at the beginning and trams ahead at the end.\n\nIn 2021, passengers made 48,000 bus trips, compared with 26,000 tram trips. A year later, the bus figure had fallen to 46,000, while tram trips had risen to 33,000. The difference between the two modes more than halved between 2021 and 2023, when the figures stood at 44,000 for buses and 45,000 for trams.\n\nBy 2024, tram trips had grown to 52,000, exactly double their starting figure. Bus trips recovered by 1,000 to 45,000 that year, leaving trams ahead by 7,000 trips.",
      reason: "The overview names the reversal. Selected figures in the body show when it happened and how large it was.",
    };
  }
  return { v: 1, kind: "writing", lang, ...(englishLesson) };
}

export function demoWritingLesson(lang, format) {
  if (format === "task1") return [
    "When two lines exchange positions, **the reversal** belongs in the overview.\n\n### Three jobs for your sentences\n\n- *Overtook* describes a change of lead. *Remained below* applies when the order never changes. **Cycling overtook walking in June.**\n- Use *stood at* for a figure on one date and *compared with* for a second figure in the same unit: **Walking stood at 18,000 trips, compared with 20,000 cycle trips.**\n- *Rose from … to …* gives both ends. *Rose by* gives the difference. *Fell slightly* fits a modest decrease. **Cycling rose by 5,000 to 20,000 trips.**",
    "Try a new dataset. Library visits rise from 20,000 to 26,000. Museum visits fall from 31,000 to 24,000. Write an overview and one comparison that supports it.",
  ];
  return [
    "Gallery visits fell from 14,000 to 11,000. Write: Visits fell by 3,000 to 11,000. Now try the library figures.",
    "A local museum went from 48,000 to 40,000 visits. Say by how much its visits fell and where they ended. Explain which part of your sentence names the final figure.",
  ];
}
