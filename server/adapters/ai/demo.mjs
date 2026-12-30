import { demoEnglishQuizSet, demoEnglishQuizSettings } from "./demoEnglishQuiz.mjs";
import { demoSceneInteraction, demoSceneMarkup, demoSceneScript, demoSceneStyle, demoTeachingGrowth } from "./demoScene.mjs";
import { demoArtScene } from "./demoArtScene.mjs";
import { demoRecipe, demoRecipeLesson } from "./demoRecipes.mjs";
import { demoGroupedLanguage, demoLanguageGroups, demoListening, demoPresentSimple } from "./demoLanguage.mjs";
import { demoMultilingualCode, demoMultilingualLesson, demoMultilingualPlan, demoMultilingualRecipe } from "./demoMultilingual.mjs";
import { demoWordLesson, demoWords } from "./demoWords.mjs";
import { demoEditorialLesson, editorialScenePlan } from "./demoEditorial.mjs";
import { demoStudioLesson, demoStudioPlan } from "./demoStudio.mjs";

const grammarLessons = [
  ["Word classes", "A word can do different jobs. In *the light is on*, `light` names an object. In *light a candle*, it tells you what to do. Look at its job in the sentence."],
  ["Basic sentence patterns", "In *Mina baked bread*, `Mina` is the subject, `baked` the verb, and `bread` the object. In *Mina seems tired*, `tired` describes Mina rather than receiving an action."],
  ["Nouns and countability", "We buy *a loaf of bread* or *some bread*. Use a unit such as `loaf` when you need to count something English usually treats as a mass."],
  ["Articles and reference", "Say *I saw a cat* the first time and *the cat followed me* when your listener can identify which one. Try the same pair with a café."],
  ["Pronouns and reference", "In *Leila called Sara after she got home*, `she` could refer to either person. Replace it with the intended name when context leaves two possible referents."],
  ["Subject–verb agreement", "Say *the box of pencils is open*. The subject head `box` controls agreement even when `pencils` sits closer to the verb."],
  ["Present forms", "*I make tea at six* describes a routine. *I’m making tea* describes an activity underway. Ask whether the speaker is showing a pattern or a moment."],
  ["Past forms", "In *I was reading when she called*, `was reading` supplies the ongoing scene and `called` marks the event against it."],
  ["Perfect aspect", "*I finished at noon* locates the event in a finished past. *I’ve finished* presents the earlier event as relevant now. Notice what each speaker is trying to tell you."],
  ["Talking about the future", "*I’m meeting her Friday* suggests an arrangement. *I’ll call her now* often announces a decision. A future time can be expressed with several verb forms."],
  ["Questions and negatives", "*Where does Sara work?* already puts tense on `does`, so the main verb is `work`. Compare *Sara doesn’t work on Tuesdays*."],
  ["Modal verbs", "*You must be tired* expresses a strong inference. *You must leave* expresses a requirement. The words around the modal tell you which meaning fits."],
  ["Adjectives and adverbs", "*The test was surprisingly easy.* `Easy` describes the test and `surprisingly` tells you how to read `easy`. Try moving `surprisingly` and listen to the emphasis shift."],
  ["Prepositions", "Meet *at six*, *on Monday*, *in July*. Take your own calendar and describe one exact time, one day and one larger period."],
  ["Verb complements", "*I stopped to read* means I paused another activity in order to read. *I stopped reading* means the reading ended. The complement changes the event."],
  ["Relative clauses", "In *my cousins who live here*, the clause can select a subset. In *my cousins, who live here*, it gives an additional detail about the cousins already identified."],
  ["Conditionals", "*If I have time, I’ll help* leaves the possibility open. *If I had time, I’d help* treats it as hypothetical. Explain the difference without using the names of the tenses."],
  ["Passive voice and focus", "*My neighbour repaired the bicycle* starts with the person. *The bicycle was repaired* keeps the bicycle in focus and leaves the repairer unspecified."],
  ["Reported speech", "When you retell *I’ll call you tomorrow*, update people and time to match your viewpoint: *She said she’d call me the next day*. If you retell it the same day, `tomorrow` can still fit."],
  ["Editing for meaning", "Read *Walking into the room, the lights went out.* Which thing is walking? Put the walker in the main clause and compare the new meaning."],
];

const vocabulary = "For everyday travel, try *fare* (the price of a ride), *platform* (where you board a train), *delay* (a wait beyond the scheduled time), *transfer* (a change to another vehicle), *luggage* (your travel bags), *receipt* (proof of payment), *aisle* (the passage between seats), *destination* (where you’re going), *departure* (the start of a trip) and *return* (the trip back). At a station: *Is there a delay, and what’s the fare to my destination?* Tell a friend what went wrong on a trip using three of the words.";

function requestIn(prompt) {
  return prompt.split(/\n(?:Learner request|Request): /).at(-1).split("\nCurrent plan: ", 1)[0];
}

function topicFor(question) {
  if (/\b(?:HCI|UX design|interaction design|graphic design|Fitts)\b/iu.test(question)) return "studio";
  if (/\brelative clauses?\b/iu.test(question)) return "clause-scope";
  if (/matching headings|(?:pick|match|select|choose) (?:a |the )?(?:heading|headings)\b/iu.test(question)) return "reading-headings";
  if (/ielts[\s\S]{0,45}reading|\btrue\s*\/\s*false\s*\/\s*not given\b/iu.test(question)) return "reading-evidence";
  if (/ielts.{0,30}speaking|speaking.{0,25}ielts/iu.test(question)) return "ielts-speaking";
  if (/(?:ielts|آیلتس|ایلتس).{0,35}(?:listening|لیسنینگ)|(?:listening|لیسنینگ).{0,35}(?:ielts|آیلتس|ایلتس)/iu.test(question)) return "ielts-listening";
  if (/\btask\s*1\b/iu.test(question) && /full|150/iu.test(question)) return "ielts-task1";
  if (/\b(?:ielts.{0,35})?task\s*2\b/iu.test(question)) return "ielts-task2";
  if (/(?:\b20\b).{0,26}(?:structures|phrases|patterns)/iu.test(question)) return "language-pack";
  if (/simultaneous (?:color )?contrast|same gr[ae]y|color context/iu.test(question) &&
      !/van gogh|the bedroom/iu.test(question)) return "color-context";
  if (/(?:\bguitar\b|\bfretboard\b)/iu.test(question)) return "fretboard";
  if (/weighted mean|weighted average/i.test(question)) return "editorial";
  if (/(?:museum|library).{0,28}visits/iu.test(question) && /draft|rewrite/iu.test(question)) return "writing";
  if (/\b(?:plain cup|insulated cup)\b/iu.test(question)) return "chart";
  if (/(?:\b(?:20|twenty)\s+(?:(?:english|train|travel|essential)\s+){0,3}words\b)/iu.test(question)) return "word-list";
  if (/(?:build|assemble|compose)\s+(?:(?:a|the|your|an|one|short|polite|natural)\s+){0,3}reply/iu.test(question)) return "compose";
  if (/\bfocus particle\b|(?:placement|position|move).{0,22}\bonly\b/iu.test(question)) return "focus";
  if (/present perfect/iu.test(question) && /timeline|reporting window/iu.test(question)) return "tense-timeline";
  if (/\bpassive voice\b/iu.test(question)) return "voice-shift";
  if (/\brefraction\b|\blight bends\b/iu.test(question)) return "refraction";
  if (/\bpolite requests?\b/iu.test(question)) return "dialogue";
  if (/\borbital period\b|\bcircular orbit\b/iu.test(question)) return "orbit";
  if (/\bRC\b/iu.test(question)) return "rc";
  if (/\blinear equations?\b/iu.test(question)) return "worked";
  if (/\b(?:ten|10)\s+(?:\w+\s+){0,3}(?:words|vocabulary)\b/iu.test(question)) return "vocabulary";
  if (/\b(?:full|complete|all|comprehensive|entire)\b[^.\r\n]*\bgrammar\b|\bgrammar\b.{0,32}\b(?:full|complete|all|comprehensive|entire)\b/iu.test(question)) return "grammar";
  if (/\b(?:present simple|simple present)\b/iu.test(question)) return "present-simple";
  if (/\b(?:van gogh|the bedroom|painting|color theory|color contrast|palette)\b/iu.test(question)) return "art";
  return /ielts|chart/i.test(question) ? "ielts" : "rust";
}

function planFor(prompt) {
  const question = requestIn(prompt);
  const language = "en";
  const topic = topicFor(question);
  const recipe = demoRecipe(topic, question, language);
  const sceneLesson = recipe && demoRecipeLesson(recipe);
  const range = /(?:Choose|Plan) between (\d+) and (\d+) lessons/.exec(prompt);
  const exact = /Plan exactly (\d+) lessons?\b/.exec(prompt);
  const target = /Target (\d+) lessons?\b/.exec(prompt)?.[1];
  const requestedCount = /(?:exactly|in|to)\s+(\d+)\s+lessons?\b/i.exec(question)?.[1];
  const defaultCount = ["vocabulary", "word-list", "language-pack"].includes(topic) || recipe ? 1 : topic === "grammar" ? 20 : range ? 2 : 3;
  const preferred = Number(target ?? requestedCount) || defaultCount;
  const count = exact ? Number(exact[1]) : range ? Math.max(Number(range[1]), Math.min(Number(range[2]), preferred)) : preferred;
  const current = prompt.match(/^Current plan: (.+)$/m)?.[1];
  const refinement = prompt.match(/^Refinement: ([\s\S]+)$/m)?.[1]?.trim();
  if (current && refinement) {
    const plan = JSON.parse(current);
    const revise = (step) => {
      const skip = /(?:no|without|remove) (?:the )?(?:practice|interaction|scene)/i.test(refinement);
      return { ...step, objective: refinement.slice(0, 400), practiceBrief: skip ? "" : step.practiceBrief,
        scenePlan: skip ? undefined : step.scenePlan };
    };
    if (/^Revise only lesson numbers [\d, ]+\./m.test(prompt)) {
      return { title: plan.title, goal: plan.goal, lessons: plan.lessons.map(revise) };
    }
    const limit = /(?:in|to|exactly|only)\s+(\d+)\s+lessons\b/i.exec(refinement)?.[1];
    if (limit) {
      const lessons = plan.lessons.slice(0, Math.max(1, Number(limit)));
      if (lessons.length !== plan.lessons.length) delete plan.chapters;
      plan.lessons = lessons;
    }
    else plan.lessons[0] = revise(plan.lessons[0]);
    return plan;
  }
  const studyCode = demoMultilingualCode(prompt);
  if (studyCode && studyCode !== "en") {
    const sample = demoMultilingualPlan(studyCode, count);
    if (!sample) throw new Error("The demo has French, German and Spanish lessons. Select a connected model for other languages.");
    return sample;
  }
  if (topic === "studio") return demoStudioPlan(language, count);
  if (topic === "present-simple") return { title: "Present Simple", goal: "Use the present simple to talk about routines, facts and schedules.",
    lessons: Array.from({ length: count }, (_, index) => {
      const { title } = demoPresentSimple(index);
      return { title, objective: `${title} with the present simple in a new situation.`, topics: [title], minutes: 3,
        scenePlan: { kind: "gap-lab", form: "assemble", action: "Complete the sentence in natural English.",
          observation: "Check the form against the subject and the meaning." } };
    }) };
  if (topic === "ielts-listening") return { title: "IELTS Listening Practice", goal: "Follow changed plans and capture exact details in an IELTS-style excerpt.",
    lessons: Array.from({ length: count }, (_, index) => ({
      title: index < 3 ? demoListening(index).title : `Listening transfer ${index + 1}`,
      objective: "Identify a changed plan and other specific details from the recording.", topics: ["Listening for specific details"], minutes: 5,
      scenePlan: { kind: "listening-set", form: "inspect", action: "Listen and record the details before checking.",
        observation: "Compare your answers with the exact words in the recording." },
    })) };
  const [title, goal, topics] = {
    ielts: ["IELTS Writing Lab", "Write accurate comparisons and overviews.", ["Comparing figures", "Writing an overview", "Describing change"]],
    "reading-evidence": ["IELTS Reading with Evidence", "Check a claim against its passage.", ["What can you prove?"]],
    "reading-headings": ["IELTS Matching Headings", "Summarize a paragraph and choose its best heading.", ["From paragraph to heading"]],
    "clause-scope": ["English Relative Clauses", "Use commas to control which group your notice names.", ["Who does the notice describe?"]],
    "ielts-speaking": ["IELTS Speaking Practice", "Practice distinct answers for each part.", ["From a short answer to a discussion"]],
    "ielts-task2": ["IELTS Task 2 Argument", "Build and support a defensible position.", ["From a position to the full answer"]],
    "ielts-task1": ["IELTS Task 1 Report", "Write a complete report from a chart.", ["An overview and meaningful comparisons"]],
    "language-pack": ["Twenty Patterns in Use", "Use twenty patterns to accomplish real tasks.", ["Four situations for active English"]],
    rust: ["Rust Reasoning Lab", "Trace code and test predictions.", ["Reading state", "Tracing a loop", "Testing an edge case"]],
    vocabulary: ["Ten Travel Words", "Recognize ten everyday travel words and use them in a new situation.", ["Words for a trip"]],
    editorial: ["Weighted means", "Compare means for groups of different sizes.", ["When group sizes differ"]],
    chart: ["Two Cups Cooling", "Read temperature and the gap between cups at the same time.", ["How far apart are the readings?"]],
    "word-list": ["Twenty Words for a Train Trip", "Use everyday train vocabulary when booking, boarding, or changing trains.", ["From the ticket desk to the exit"]],
    grammar: ["English Grammar", "Explain key structures of English grammar and use them in fresh sentences.", grammarLessons.map(([name]) => name)],
    art: ["Color in a Painting", "Explain how neighboring colors change what stands out in a painting.", ["Warm and cool in The Bedroom", "A small palette", "Color contrast in your own scene"]],
    refraction: ["Light at the Boundary", "Explain how light bends between air and water.", ["From air to water"]],
    dialogue: ["Polite Requests", "Make polite requests in English.", ["The train window"]],
    compose: ["A Polite Request", "Ask someone for help and distinguish a request from a question about permission.", ["Ask a travel companion for help"]],
    writing: ["Writing from a Chart", "Report the drop and the final figure in English.", ["How much did visits fall?"]],
    fretboard: ["Guitar Fretboard", "Locate the same sounding note on a different string.", ["One pitch, two strings"]],
    "color-context": ["Color in Context", "Explain how the surround changes a color's appearance.", ["The swatch and its surround"]],
    focus: ["One Word, Three Readings", "Explain which alternative each placement rules out.", ["Which part of the sentence changes?"]],
    "tense-timeline": ["Grammar on a Timeline", "Write a report that matches the time window.", ["From a finished window to now"]],
    "voice-shift": ["Active and Passive Voice", "Change the focus of a sentence to suit the listener.", ["From doer to affected thing"]],
    orbit: ["A Planet’s Year", "Infer orbital period from the radius of an ideal circular orbit.", ["One trip around the Sun"]],
    rc: ["A Capacitor Under Load", "Predict how changing the load moves the final voltage and time constant.", ["Where the voltage settles"]],
    worked: ["Linear Equations", "Find the unknown in a simple linear equation.", ["Keep both sides balanced"]],
  }[topic];
  const followUps = topic === "ielts" ? [
    { title: "Describe a chart with an exception", goal: "Write an overview that distinguishes the overall trend from one series moving the other way." },
    { title: "Compare two charts together", goal: "Group related changes across two charts and write one accurate comparison that combines their evidence." },
  ] : undefined;
  return { title, goal, followUps, lessons: Array.from({ length: count }, (_, index) => {
    const name = topics[index] ?? "Application " + (index + 1);
    return { title: name, objective: `Apply ${name.toLowerCase()} in a fresh example.`, topics: [name], minutes: 8,
      practiceBrief: topic === "art" && index === 0 ? "Sample a warm area and a cool area in Van Gogh’s The Bedroom." :
        ["ielts", "rust"].includes(topic) ? "Change the starting quantity and compare the resulting change." : "",
      scenePlan: topic === "word-list" ? { kind: "word", count: demoWords.length, items: demoWords, form: "compare",
        action: "Compare two travel situations for each word.",
        observation: "See how each word works in context.",
      } : topic === "language-pack" ? { kind: "language-lab", count: demoLanguageGroups.length, groups: demoLanguageGroups, form: "assemble",
        action: "Say, write and revise responses in four situations.",
        observation: "Notice how each structure changes what the other person understands.",
      } : topic === "editorial" ? editorialScenePlan : recipe ? {
        kind: recipe.kind, form: ["refraction", "orbit", "rc"].includes(recipe.kind) ? "adjust" : ["focus", "compose"].includes(recipe.kind) ? "assemble" : "compare",
        action: sceneLesson[0].split(". ").at(-1).slice(0, 140),
        observation: sceneLesson[1].replaceAll("**", "").slice(0, 190),
      } : topic === "ielts" && prompt.includes("Plan the course outline only.") ? {
        form: "adjust", action: "Drag the end of the line.",
        observation: "The change and the final value update together, but they mean different things.",
      } : undefined,
      nextStep: "Explain the rule in your own words, then apply it to a different example.",
      learning: recipe ? {
        phase: index ? "guided" : "model", skill: name,
        transfer: sceneLesson[1].split(". ").at(-1).slice(0, 200),
        recallFrom: index > 0 ? index : undefined,
        languageTargets: topic === "ielts-task1" ? ["overtook", "remained below", "stood at", "compared with", "rose from … to …", "rose by", "fell slightly"] :
          topic === "ielts-task2" ? ["I would prioritize …", "fare revenue", "make … affordable", "remove a barrier to …", "although …", "that would apply only if …", "can widen access to …"] : undefined,
      } : undefined,
    };
  }) };
}

const ieltsLessons = [
  "If visits went from 30 to 50, they `rose by 20` and `rose to 50`. **By** introduces the size of the change. **To** introduces the final value. Try both sentences for a rise from 45 to 60.",
  "Identify the main trend in the overview. Save the exact values for the comparisons.",
  "Locate the turning point before choosing between ‘peaked at’ and ‘fell to’."
];
const rustLessons = [
  "A Vec owns its elements. Pass &values to read the length while keeping ownership in the caller.",
  "A mutable borrow is exclusive. End the last use of a shared borrow before changing the vector.",
  "Trace the last use of each reference. Move a read past a mutation and predict what the borrow checker will report."
];
const artLessons = [
  "Compare the blue wall with the red blanket. Sample both areas and describe the contrast.",
  "Choose a dominant color for a room, a supporting color and a small accent.",
  "Imagine the same object against a warm wall and a cool one. Explain which background draws your attention to it."
];
const section = (i, topic, reference, plan, question, preferred, actualPosition) => {
  const brief = plan?.practiceBrief;
  const language = "en";
  if (topic === "studio" || plan?.scenePlan?.kind === "studio") return demoStudioLesson(i, plan, language, actualPosition);
  if (topic === "word-list") return demoWordLesson(i, language, plan?.scenePlan);
  if (topic === "language-pack") {
    const scenes = demoLanguageGroups.map((_, index) => demoGroupedLanguage(index, language));
    const intro = "In each situation, respond in your own words first. For instance, *Could you send the slides?* makes the request specific.";
    const transfer = "For a new situation, write a specific request and a clarifying question to book a doctor's appointment.";
    return ":::lesson " + i + "\n" + intro + "\n\n" + scenes.map(({ title }, index) =>
      "## " + title + "\n\n<!-- any:practice " + (index + 1) + " -->").join("\n\n") + "\n\n" + transfer + "\n" +
      scenes.map((scene, index) => ":::scene " + (index + 1) + " " + JSON.stringify(scene)).join("\n") + "\n:::end\n";
  }
  if (topic === "editorial") return demoEditorialLesson(i, plan?.scenePlan);
  if (topic === "present-simple" || topic === "ielts-listening") {
    const { explanation, recipe } = topic === "present-simple" ? demoPresentSimple(i - 1) : {
      explanation: "Listen once for the overall situation. Then listen for when the speaker changes a plan, location or requirement.",
      recipe: demoListening(i - 1),
    };
    return `:::lesson ${i}\n${explanation}\n\n<!-- any:practice -->\n\n:::scene ${JSON.stringify(recipe)}\n:::end\n`;
  }
  const recipe = demoRecipe(topic, question, language);
  if (recipe) {
    const [setup, explanation] = demoRecipeLesson(recipe);
    const scene = plan?.scenePlan?.kind === recipe.kind;
    return `:::lesson ${i}\n${setup}\n\n${scene ? "<!-- any:practice -->\n\n" : ""}${explanation}\n` +
      (scene ? "\n:::scene " + JSON.stringify(recipe) + "\n" : "") +
      ":::end\n";
  }
  if (topic === "vocabulary" || topic === "grammar") {
    const grammar = grammarLessons;
    const [name, example] = topic === "grammar" ? grammar[(i - 1) % grammar.length] : ["Words for a trip", vocabulary];
    return `:::lesson ${i}\n## ${name}\n\n${example}\n${reference ? `\n[Read the course source](${reference})\n` : ""}:::end\n`;
  }
  if (topic === "art") {
    return `:::lesson ${i}\n## Follow the color\n\n${artLessons[(i - 1) % artLessons.length]}\n${brief ? "\n<!-- any:practice 1 -->\n" : ""}\n:::end\n`;
  }
  const isIelts = topic === "ielts";
  const lesson = (isIelts ? ieltsLessons : rustLessons)[(i - 1) % 3];
  return `:::lesson ${i}
## Work through an example

${lesson}
${brief ? "\n<!-- any:practice -->\n" : ""}

## Check your reasoning

${isIelts ? "Write one comparison for a new chart. Explain what you would leave out of the overview." :
    "Trace the last use of each reference. Predict how moving that line changes which borrow is allowed."}
${reference ? "\n[Read the course source](" + reference + ")\n" : ""}
:::end
`;
};
const verification = { control: "check", input: "answer", feedback: "feedback", question: "What is 12 + 18?",
  answer: "30", wrong: "15", mode: "exact", check: "arithmetic", numbers: [12,18], operation: "sum" };
const exercise = (isRust) => ':::activity ' + JSON.stringify({
  title: "Compare two values", skill: "absolute-change", verification,
  interaction: demoSceneInteraction, libraries: ["motion"],
}) + `
<main class="example">
<style>
.example{max-width:38rem}.example p{margin:0 0 1rem}.tracks{display:grid;gap:.5rem;margin:1.1rem 0}
.tracks div{display:grid;grid-template-columns:5rem minmax(0,1fr);gap:.55rem;align-items:center}
.track{padding:.35rem .5rem;width:var(--width);min-width:2.5rem;border-radius:4px;background:var(--accent);color:var(--on-accent)}
.track.gain{background:var(--primary);color:var(--on-primary)}.answer-row{display:flex;flex-wrap:wrap;gap:.5rem;margin:.4rem 0}
#answer{min-width:5rem;max-width:100%;width:8rem;background:var(--stage);border:1px solid var(--line);border-radius:7px;padding:.4rem .6rem;color:var(--ink)}
#feedback{min-height:1.5rem;color:var(--on-accent)}
${demoSceneStyle}
</style>
<p>${isRust ? "A Rust vector has 12 items. A function receives &amp;mut Vec&lt;i32&gt; and appends 18 items in place." :
  "A total starts with 12 units and gains 18 more."}</p>
${demoSceneMarkup}
<label for="answer">What is the new total?</label>
<div class="answer-row"><input id="answer" inputmode="numeric">
<button type="button" id="check">Check answer</button><button id="hint" type="button">Hint</button></div><p id="feedback" role="status"></p>
<script>
const answer = document.getElementById("answer");
const feedback = document.getElementById("feedback");
let question = "What is 12 + 18?";
let expected = "30";
${demoSceneScript}
function check() {
  const result = window.any.check({question,answer:answer.value,expected,hint:"Add the change to the starting amount.",misconception:"starting-value"});
  feedback.textContent = result.feedback;
}
document.getElementById("check").addEventListener("click",check);
document.getElementById("hint").addEventListener("click",()=>{window.any.markHelp?.("hint");feedback.textContent="Start at 12."});
answer.addEventListener("keydown",(event)=>{if(event.key==="Enter")check()});
</script></main>
:::end`;

function demoQuizSet(prompt) {
  const count = Number(prompt.match(/Write exactly (\d+) questions/)?.[1]) || 8;
  const lang = "en";
  const english = demoEnglishQuizSettings(prompt);
  const practice = english && demoEnglishQuizSet(english, count);
  if (practice) return ":::quiz " + JSON.stringify({ lang, ...practice });

  const selected = /Use only (choice|fill|multiple|order|match|numeric|explain) questions\./.exec(prompt)?.[1];
  const formats = ["fill", "choice", "order", "match", "multiple"];
  const questions = Array.from({ length: count }, (_, index) => {
    const total = 30 + index * 2;
    const type = selected ?? formats[index % formats.length];
    const reason = `Add ${total - 12} to 12 to get ${total}.`;
    const task = (index === 0 ? "What is the new total?" : `Starting at 12, what total does an increase of ${total - 12} give?`);
    if (type === "choice") {
      return { type: "choice", prompt: task, options: [total - 2, total + 1, total, total + 5].map(String), answer: 2, reason };
    }
    if (type === "order") return { type, prompt: `Order the steps for describing a rise from 12 to ${total}.`,
      options: ["Write the amount after by", "Identify the initial and final values", "Find the difference"], answer: [1, 2, 0],
      reason: "Identify the two values before you subtract. Then write the change after by." };
    if (type === "match") return { type, prompt: `For the rise from 12 to ${total}, match each description to its value.`,
      pairs: [["Initial value", "12"], ["Increase", String(total - 12)], ["Final value", String(total)]], reason };
    if (type === "multiple") return { type, prompt: `Which statements correctly describe a rise from 12 to ${total}?`,
      options: [`It went up by ${total - 12}.`, `It went up by ${total}.`, `It rose to ${total}.`, "It fell from 12."],
      answers: [0, 2], reason: "Use by for the amount of the change and to for the final value." };
    if (type === "numeric") return { type, prompt: `A runner goes from the 12 m mark to the ${total} m mark. How far did they run?`,
      calculation: { inputs: [["start", 12], ["end", total]], expression: "end - start" },
      unit: "m", reason: `Subtract the starting position of 12 m from the final position of ${total} m.` };
    if (type === "explain") return { type, prompt: `Why is “rose by ${total}” misleading if the total went from 12 to ${total}?`,
      criteria: "Distinguish the final value from the amount of the change, and use the figures in the explanation.",
      reason: `The value rose to ${total}. It rose by ${total - 12}, because the starting value was 12.` };
    return { type: "fill", prompt: task, accepted: [String(total)], reason };
  });
  return ":::quiz " + JSON.stringify({ lang, questions });
}

export function demoPracticeFixture(lesson) {
  if (lesson.scenePlan) return demoTeachingGrowth;
  if (topicFor(lesson.title ?? "") === "art") return demoArtScene;
  return exercise(/\bVec\b|Rust/i.test([lesson.title, lesson.question, lesson.body].filter(Boolean).join(" ")));
}

export async function runDemo(prompt, onUpdate, { cwd, signal }) {
  signal?.throwIfAborted();
  let result;
  const topic = topicFor(requestIn(prompt));
  const studyCode = demoMultilingualCode(prompt);
  const reference = prompt.match(/"link":"(\/api\/course\/[\w%.-]+\/sources\/[\w-]+\?page=\d+&part=\d+)"/)?.[1];
  if (prompt.startsWith("You are Vulkan, a live") && prompt.includes("Course teaching action: ")) {
    const action=/^Course teaching action: (.+)$/m.exec(prompt)?.[1];
    const scope=JSON.parse(/^Study context: (.+)$/m.exec(prompt)[1]);
    const message=JSON.parse(/^Learner: (.+)$/m.exec(prompt)[1]);
    const code=/python|missing values|sensor/i.test(scope.goal+" "+scope.lesson?.[0]);
    const alternative=action==="example";
    const start=action==="start" || alternative;
    const check=action==="check" || action==="predict";
    const correct=code ? /no|removed|false|drop/i.test(message) : /difference|change|15|fifteen/i.test(message);
    const say=start ? code ? "A free item has a price of zero. A missing price has no value yet. Watch which entries this condition keeps." :
      "You can describe a sale by its final value or by the distance it moved. Look at the two years." :
      action==="next" ? code ? "Checking explicitly for a missing value keeps the free item." : "Subtract the starting value to describe the change. Use the final value to describe the endpoint." :
      check ? correct ? "Yes. That identifies the change the condition or comparison makes." : "Look again at what is being compared with the starting value." :
      action==="help" ? "Look at the starting and ending values in your own attempt." :
      action==="replace" || action==="practice" ? "Try the same decision with a fresh pair of readings." : "Compare the change with the final reading. They answer different questions.";
    const step=start ? code ? {show:{kind:"code",language:"python",code:alternative ? "readings = [0, None, -2]\n[x for x in readings if x]" : "prices = [12, 0, None]\n[p for p in prices if p]",focus:alternative ? "if x" : "if p"},question:"Will zero stay?",choices:["Yes","No"]} :
      {show:{kind:"table",columns:["Year","Sales"],rows:alternative ? [["2022","25"],["2023","45"]] : [["2024","40"],["2025","60"]]},question:"What does by describe?",choices:["The final value","The difference"]} :
      {ready:true,show:code ? {kind:"code",language:"python",code:"[p for p in prices if p is not None]",focus:"is not None"} : {kind:"text",text:"Sales rose by 20 to 60.",focus:"by 20"}};
    result=say+"\n"+JSON.stringify(start || action==="next" ? {step} : check ? {result:correct ? "correct" : "retry"} :
      action==="replace" || action==="practice" ? {board:code ? {kind:"code",title:"Sensor readings",prompt:"Keep every recorded value, including zero.",language:"python",code:"def clean(values):\n    pass",
        cases:[{name:"Empty",check:"print(clean([]))",expected:"[]"},{name:"Mixed",check:"print(clean([0, -2, None]))",expected:"[0, -2]"}]} :
        {kind:"writing",title:"Sales report",text:"Last year: 75 units. This year: 60 units.",prompt:"Describe the decrease in one sentence."}} : {});
  } else if (prompt.startsWith("You are Vulkan, a live")) {
    const example = prompt.includes("Change the representation");
    const board = example
      ? {kind:"reading",title:"Spot the comparison",prompt:"Select the phrase that tells you how much changed.",text:"Sales rose by twelve units, reaching forty."}
      : {kind:"writing",title:"Compare two values",prompt:"Write a sentence comparing the two years.",text:"Sales in 2024 were 20 units. In 2025 they were 35 units."};
    result = "Last week we sold ten tickets. This week we sold sixteen. We can say, “Sales rose by six tickets.”\n" + JSON.stringify({
      next: "Describe the difference without looking at a model answer.",
      ...(!prompt.includes("Do not replace the board.") && { board, clue:"Try subtracting the smaller value first." }),
    });
  } else if (prompt.startsWith("Create five optional course setup questions")) {
    result = JSON.stringify({ questions: [
      { question: "What have you tried so far?", choices: ["Starting from scratch", "Read an introduction", "Followed a worked example", "Finished a small project"] },
      { question: "What do you want to do first?", choices: ["Explain the basics", "Solve everyday problems", "Build a project", "Prepare for a test"] },
      { question: "How much time can you spend?", choices: ["10 minutes a day", "30 minutes a day", "An hour a day", "Two hours each weekend"] },
      { question: "What usually gets in your way?", choices: ["Unfamiliar terms", "Deciding where to start", "Working without hints", "Help me find out"] },
      { question: "How would you like to check progress?", choices: ["Teach someone else", "Solve a new problem", "Improve my first attempt", "Take a timed test"] },
    ] });
  } else if (prompt.startsWith("Rewrite one course request")) {
    const { question } = JSON.parse(prompt.split("\n").at(-1));
    result = question + (/\p{Script=Arabic}/u.test(question)
      ? "\nیک مثال را مرحله به مرحله توضیح بده و سپس یک تمرین مشابه بده تا خودم حل کنم."
      : "\nWalk me through one example, then give me a similar problem to solve on my own.");
  } else if (prompt.startsWith("Create one optional follow-up practice")) {

    const { question } = JSON.parse(prompt.split("\n").at(-1));
    if (/^(thanks|thank you)[.!?\s]*$/iu.test(question)) {
      result = ":::skip " + JSON.stringify({ reason: "This exchange does not need separate practice." });
    } else if (studyCode && studyCode !== "en") {
      const recipe = demoMultilingualRecipe(studyCode, "gap-lab");
      result = recipe ? ":::scene " + JSON.stringify(recipe) :
        ":::skip " + JSON.stringify({ reason: "Open the saved lesson for practice." });
    } else {
      const question = "The total rose from 30 to 46. What number goes after by?";
      const reason = ["16 is the increase: subtract 30 from 46.", "46 is the final value, so it follows to.", "30 is the starting value, before the increase."];
      const choices = ["16", "46", "30"].map((label, index) => ({ label, feedback: reason[index] }));
      result = ":::scene " + JSON.stringify({ v: 1, kind: "quiz", lang: "en",
        title: "Change or final value?", question, choices, correct: 0 });
    }
  } else if (prompt.includes("Plan the course outline only.")) {
    result = ":::plan " + JSON.stringify(planFor(prompt)) + "\n";
  } else if (prompt.includes("Plan the course and write only")) {
    const plan = planFor(prompt);
    const lesson = demoMultilingualLesson(studyCode, 1, plan.lessons[0]) ?? section(1, topic, reference, plan.lessons[0], requestIn(prompt), "en");
    result = ":::plan " + JSON.stringify(plan) + "\n" + lesson;
  } else if (prompt.includes("Write only lessons")) {
    const match = /Write only lessons (\d+) through (\d+)/.exec(prompt);
    const lessons = JSON.parse(prompt.match(/^Lessons to write: (.+)$/m)?.[1] ?? "[]");
    const actualPosition = Number(/Its actual course position is (\d+)\./.exec(prompt)?.[1]) || undefined;
    const revisionTopic = actualPosition && topicFor(/for the saved course "([^"]+)"/.exec(prompt)?.[1] ?? "");
    result = Array.from({ length: Number(match[2]) - Number(match[1]) + 1 }, (_, index) =>
      demoMultilingualLesson(studyCode, Number(match[1]) + index, lessons[index]) ??
      section(Number(match[1]) + index, revisionTopic === "studio" ? "studio" : topic, reference, lessons[index], requestIn(prompt), "en", actualPosition)).join("\n");
  } else if (prompt.includes("Repair the lesson scene as data.")) {
    const lesson = JSON.parse(prompt.match(/^Lesson: (\{.+\})$/m)?.[1] ?? "{}");
    const recipe = demoMultilingualRecipe(studyCode, lesson.scenePlan?.kind) ??
      demoRecipe(lesson.scenePlan?.kind, lesson.body ?? "", lesson.scenePlan?.language);
    result = recipe ? ":::scene " + JSON.stringify(recipe) : "";
  } else if (prompt.includes("Return :::quiz")) {
    result = demoQuizSet(prompt);
  } else if (prompt.includes("Create original interactive practice")) {
    const lesson = JSON.parse(prompt.match(/^Lesson: (\{.+\})$/m)?.[1] ?? "{}");
    result = demoPracticeFixture({ ...lesson, question: prompt });
  } else if (prompt.includes("unscored")) {
    result = '{"verdict":"met","feedback":"The reasoning matches the rule.","hint":"Try the same rule on a new example."}';
  } else {
    const study = JSON.parse(prompt.match(/^Study context: (\{.+\})$/m)?.[1] ?? "{}");
    const question = prompt.match(/^Learner asks: (.*)$/m)?.[1] ?? "";
    const passage = study.lesson?.body?.split(/\n\s*\n/).find(part =>
      part.length >= 30 && !/^\s*(?:#|<!--|```|\|)/.test(part));
    const firstSentence = passage?.match(/^[\s\S]+?[.!?](?=\s|$)/u)?.[0] ?? passage;
    const reply = /difference|increase|decrease/i.test(question) ? "A difference measures how far apart two values are. Subtract the smaller value from the larger one to find the size of the gap." :
      question && firstSentence ? firstSentence.slice(0, 440) :
      passage ? passage.slice(0, 550) : "Try applying the lesson’s example with one value changed. What do you expect to happen?";
    result = reply + (reference ? "\n\n[Read the course source](" + reference + ")" : "");
  }
  if (process.env.ANY_DEMO_DELAY_MS) {
    const { setTimeout } = await import("node:timers/promises");
    await setTimeout(Number(process.env.ANY_DEMO_DELAY_MS), undefined, { signal });
  }
  onUpdate(result);
  return result;
}
