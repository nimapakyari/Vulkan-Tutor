export const editorialScenePlan = {
  form: "compare", count: 3, items: ["Equal weights", "Compare two methods", "Apply the rule"],
  action: "Predict the result, then compare both means in the chart.",
  observation: "The larger group pulls the combined mean toward its own mean.",
};

const scene = (kind, title, fields) => ({ v: 1, kind, lang: "en", title, ...fields });
const activities = [
  scene("quiz", "Choose a method", {
    question: "Two classes have the same size. Do you need their exact sizes to find the combined mean?",
    choices: [
      { label: "No, the weights are equal", feedback: "With equal group sizes, the average of the two means is the combined mean." },
      { label: "Yes, always", feedback: "Equal weights cancel in the numerator and denominator." },
    ], correct: 0,
  }),
  scene("chart", "Compare the results", {
    control: "Calculation method", graph: { type: "bar", labels: ["Simple", "Weighted"], unit: "points",
      series: [{ name: "Mean", values: [15, 18] }] },
  }),
  scene("quiz", "Which group has more influence?", {
    question: "If the smaller group averages 20 and the larger group averages 10, which value is the overall mean closer to?",
    choices: [
      { label: "Closer to 20", feedback: "Fewer people scored 20, so their group contributes less." },
      { label: "Closer to 10", feedback: "The larger group contributes more scores." },
    ], correct: 1,
  }),
];

const body = [
  "## Give each person one vote",
  "",
  "Two groups average 10 and 20 points. The first group has one person and the second has four. For the combined mean, **count each person once.**",
  "",
  "<!-- any:columns -->",
  "### Simple mean",
  "",
  "With ==blue|equal== weights, divide the sum of the values by their count.",
  "",
  "$$",
  "\\bar{x}=\\frac{x_1+x_2}{2}",
  "$$",
  "<!-- any:column -->",
  "### Weighted mean",
  "",
  "With ==mint|unequal== weights, multiply each value by its weight before adding.",
  "",
  "$$",
  "\\bar{x}_w=\\frac{w_1x_1+w_2x_2}{w_1+w_2}",
  "$$",
  "<!-- /any:columns -->",
  "",
  "Think about the difference between two groups and five people before calculating.",
  "",
  "<!-- any:practice 1 compact -->",
  "",
  "Here 20 counts four times. Divide the total by five.",
  "",
  "## One exercise, two steps",
  "",
  "Compare both answers, then predict the effect of exchanging the two group sizes.",
  "",
  "<!-- any:practice 2 -->",
  "<!-- any:practice 3 compact -->",
].join("\n");

export function demoEditorialLesson(position, hasScenes) {
  const markdown = hasScenes ? body : body.replace(/^<!-- any:practice[^\n]*\n?/gm, "");
  const recipes = hasScenes ? activities.map((activity, index) =>
    "\n:::scene " + (index + 1) + " " + JSON.stringify(activity)).join("") : "";
  return ":::" + "lesson " + position + "\n" + markdown + recipes + "\n:::end\n";
}
