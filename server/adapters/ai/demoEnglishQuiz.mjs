const market = {
  title: "How a covered market earns its place",
  paragraphs: [
    { id: "A", text: "The council opened the covered market in 2014 on a site beside the railway. At first, it expected that a roof and a convenient location would attract enough visitors. Neither feature explained who arrived or how long they stayed. The market was busiest around lunchtime, but traders said the morning behaved like a different business. During the first pilot, eighteen stalls opened on Saturdays. The council let each trader decide whether to use the shared cold room, which was included in the rent. Early feedback described the space as good for buying produce but less useful for anyone who wanted to spend time there." },
    { id: "B", text: "In the second year, volunteers recorded footfall at all three entrances. They counted movements through a gate, including return visits, so the resulting figures were not counts of individual visitors. One volunteer also asked a small sample of visitors where they were going next. That separate survey suggested that some people came straight from the station, while others treated the market as one stop in a trip to the library or the park. The figures did not establish which route was most common, because the interviewers worked on only two Saturdays and mostly at the station entrance." },
    { id: "C", text: "A later project placed benches by the western gate and added a water refill station next to the bread stall. Rather than moving all the traders, the council tested a single change that could be reversed easily. Some tenants expected the benches to obstruct shopping, but the follow-up interviews described them as a place to wait for friends. Before the new seating arrived, the median stay in the area was eight minutes. A month after installation it was eleven. The figures cover different groups of visitors, so the change is consistent with the effect of seating without proving that seating was the only cause." },
    { id: "D", text: "The example makes me wary of reports that announce success with a single rising total. Publishing a footfall total on its own can mislead readers about the number of people reached. I would keep the count because it still tells the market which entrance needs staff, but I would publish it next to the method, the sample size and a short account of how visitors used the space. With these distinctions in view, a small improvement in the market can be investigated further without making a claim the evidence cannot support." },
  ],
};

const facts = ["True", "False", "Not Given"];
const claims = ["Yes", "No", "Not Given"];
function choice(prompt, answer, reason, kind, paragraph, quote, options) {
  return { type: "choice", prompt, answer, reason, options, reading: { kind, paragraph, quote } };
}
function completion(prompt, answer, reason, paragraph, quote, words, number) {
  return { type: "fill", prompt, accepted: [answer], reason,
    reading: { kind: "completion", paragraph, quote, words, ...(number && { number: true }) } };
}
const reading = [
  completion("The council opened the covered market in ____.", "2014", "The opening date is given in paragraph A.", "A",
    "The council opened the covered market in 2014 on a site beside the railway.", 1, true),
  choice("The volunteers’ entrance count measured unique visitors.", 1, "The volunteers counted each movement, including repeat visits.", "facts", "B",
    "They counted movements through a gate, including return visits, so the resulting figures were not counts of individual visitors.", facts),
  choice("The author supports reporting the counting method alongside footfall.", 0, "The author specifically wants the counting method published next to the count.", "claims", "D",
    "I would keep the count because it still tells the market which entrance needs staff, but I would publish it next to the method, the sample size and a short account of how visitors used the space.", claims),
  choice("Which result was observed after the seating change?", 1, "The median went from eight to eleven minutes, a rise of three minutes.", "multiple-choice", "C",
    "Before the new seating arrived, the median stay in the area was eight minutes. A month after installation it was eleven.",
    ["Visits doubled", "The median stay rose by three minutes", "Footfall fell by half", "Every visitor used a bench"]),
  choice("The traders all paid an extra fee to use the shared cold room.", 1, "The shared cold room was included in the rent.", "facts", "A",
    "The council let each trader decide whether to use the shared cold room, which was included in the rent.", facts),
  completion("The refill station was next to the ____.", "bread stall", "The passage places it beside the bread stall.", "C",
    "A later project placed benches by the western gate and added a water refill station next to the bread stall.", 2),
  choice("The original traders were all local residents.", 2, "The market section states how many stalls opened but does not state where their traders lived.", "facts", "A",
    "During the first pilot, eighteen stalls opened on Saturdays.", facts),
  choice("The author believes visitor counts are useless for planning staff schedules.", 1, "The author gives staffing as a reason to keep the count.", "claims", "D",
    "I would keep the count because it still tells the market which entrance needs staff, but I would publish it next to the method, the sample size and a short account of how visitors used the space.", claims),
  choice("Why could researchers not identify the most common route?", 2, "The interviews took place on just two Saturdays and were concentrated on one entrance.", "multiple-choice", "B",
    "The figures did not establish which route was most common, because the interviewers worked on only two Saturdays and mostly at the station entrance.",
    ["There was no station", "Volunteers made no notes", "The interviews covered a limited timespan and area", "The park had closed"]),
  completion("The median stay before the seat installation was ____ minutes.", "eight", "Eight minutes is the baseline.", "C",
    "Before the new seating arrived, the median stay in the area was eight minutes.", 1),
];

const marketHeadings = ["Promising location, uneven early use", "What the entrance counts really measured",
  "A small experiment with seating", "Reporting the numbers with context", "Replacing a market that lost its customers"];
const marketParagraphs = market.paragraphs.map(({ id }) => id);
const matchingHeadings = [
  choice("Which heading best fits paragraph B?", 1, "This paragraph describes how entries were counted and why the figures cannot represent individuals.",
    "matching-headings", "B", "They counted movements through a gate, including return visits, so the resulting figures were not counts of individual visitors.", marketHeadings),
  choice("Which heading best fits paragraph C?", 2, "Seating is introduced as a small change that the council could easily reverse.",
    "matching-headings", "C", "Rather than moving all the traders, the council tested a single change that could be reversed easily.", marketHeadings),
];
const matchingInformation = [
  choice("A restriction on where and when researchers collected directions from visitors.", 1,
    "The paragraph explains that the interviews were limited to two Saturdays and mostly one entrance.", "matching-information", "B",
    "The figures did not establish which route was most common, because the interviewers worked on only two Saturdays and mostly at the station entrance.", marketParagraphs),
  choice("A suggestion for using entrance totals to make a staffing decision.", 3,
    "The author says the count can show which entrance needs staff.", "matching-information", "D",
    "I would keep the count because it still tells the market which entrance needs staff, but I would publish it next to the method, the sample size and a short account of how visitors used the space.", marketParagraphs),
];

const charts = [
  { title: "weekly library visits", unit: "Visits per week", labels: ["May", "June", "July", "August"], series: [{ name: "East library", values: [180, 210, 230, 260] }, { name: "West library", values: [260, 240, 230, 220] }] },
  { title: "weekday journeys to campus", unit: "Journeys per day", labels: ["Monday", "Tuesday", "Wednesday", "Thursday"], series: [{ name: "Bus", values: [400, 420, 470, 450] }, { name: "Cycle", values: [160, 180, 180, 200] }] },
  { title: "demand for repair bookings", unit: "Bookings", labels: ["2022", "2023", "2024", "2025"], series: [{ name: "Appliances", values: [32, 54, 80, 96] }, { name: "Bicycles", values: [87, 81, 75, 70] }] },
  { title: "park entrances counted by season", unit: "Entrances (thousands)", labels: ["Winter", "Spring", "Summer", "Autumn"], series: [{ name: "Riverside", values: [18, 30, 42, 30] }, { name: "Hillside", values: [12, 21, 33, 22] }] },
  { title: "attendance at community courses", unit: "People", labels: ["Week 1", "Week 2", "Week 3", "Week 4"], series: [{ name: "Morning", values: [20, 33, 40, 35] }, { name: "Evening", values: [36, 36, 34, 41] }] },
];
const essayTopics = [
  "Some towns require covered public markets to stay open in the evening. What are the benefits and drawbacks, and what policy would you support?",
  "Some employers offer time during the working week for staff training. Discuss both possible benefits and costs, and give your position.",
  "Some people think free public transport is the best way to reduce congestion. To what extent do you agree?",
  "Should libraries devote more space to group workshops or quiet study? Discuss both uses and support a clear recommendation.",
  "How can cities make public parks welcoming to both regular visitors and newcomers? Discuss one challenge and suggest an effective response.",
];
const practicalTopics = ["ask a colleague to reschedule a meeting", "explain an unexpected delay to a client", "request clarification about a deadline",
  "suggest a calmer opening for a difficult group discussion", "recommend a change to an event schedule", "ask a venue about access",
  "describe a service issue to a support team", "confirm a decision in one clear paragraph", "ask a tutor for focused feedback", "invite colleagues to try a small experiment"];

const speaking = [
  { part: 1, prompt: "Where do you like to spend time in your town, and what makes that place useful to you?" },
  { part: 2, prompt: "Describe a place where people from your community can spend time together.",
    cues: ["Where the place is", "Who uses it", "What people do there", "Why you think it matters"] },
  { part: 3, prompt: "How can local governments make shared public spaces work for different generations?" },
  { part: 1, prompt: "Would you rather work alone in a library or with a group in a public study space? Why?" },
  { part: 1, prompt: "How has the way you travel through your town changed recently?" },
  { part: 2, prompt: "Describe a day when you tried a new way to travel around your area.",
    cues: ["Where you were going", "What made you try it", "What was different", "Whether you would repeat it"] },
  { part: 3, prompt: "Why do public travel schemes sometimes change people’s choices more than campaigns do?" },
  { part: 3, prompt: "What information should planners collect before changing local bus routes?" },
  { part: 1, prompt: "What do you look for when choosing a small local shop?" },
  { part: 3, prompt: "How can a town find out whether residents benefit from its public facilities?" },
];

export function demoEnglishQuizSettings(prompt) {
  const match = /English practice track: (general|ielts-academic)\. Skill: (mixed|reading|writing|speaking)\./.exec(prompt);
  const focus = /^Requested focus: (.*)$/m.exec(prompt)?.[1] ?? "";
  return match && { track: match[1], skill: match[2],
    headings: /matching[- ]headings|تطبیق عنوان/i.test(focus), information: /matching[- ]information|تطبیق اطلاعات/i.test(focus) };
}

export function demoEnglishQuizSet({ track, skill, headings, information }, count) {
  if (skill === "reading") {
    const bank = [...(headings ? matchingHeadings : []), ...(information ? matchingInformation : []), ...reading];
    return { passage: market, questions: bank.slice(0, count) };
  }
  if (skill === "speaking") return { questions: speaking.slice(0, count).map(({ prompt, ...detail }) => ({
    type: "explain", prompt, response: { kind: "typed-speaking", ...detail },
    criteria: "Answer the question directly, link the ideas naturally and add a concrete detail or explanation.",
    reason: "One approach is to give a focused answer, illustrate it with an example, then explain why that example matters.",
  })) };
  if (skill === "writing") return { questions: Array.from({ length: count }, (_, index) => {
    if (track !== "ielts-academic") return { type: "explain", prompt: `Write a short message to ${practicalTopics[index]}.`,
      response: { kind: "writing" }, criteria: "State your purpose, add a relevant detail and use a register suited to the reader.",
      reason: "Make your request clear early, give the reader enough context, and close with the action you need." };
    if (index % 2) return { type: "explain", prompt: essayTopics[(index - 1) / 2], response: { kind: "task2" },
      criteria: "Take a clear position, address each part, develop your reasons and link each example to your argument.",
      reason: "A focused essay states its position early and supports each main idea with a relevant reason or example." };
    const { title, ...chart } = charts[index / 2];
    return { type: "explain", prompt: `Summarise the data on ${title}. Select the main features and make relevant comparisons.`,
      response: { kind: "task1", chart: { type: index % 4 ? "bar" : "line", ...chart } },
      criteria: "Give an overview, highlight the most important similarities or differences, and use the exact units and values.",
      reason: "An effective overview groups the broad patterns before adding a few figures to support the comparison." };
  }) };
}
