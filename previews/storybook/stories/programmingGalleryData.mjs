import { compileSceneRecipe } from "../../../server/modules/practice/recipe.mjs";
import { arrayChapterLessons } from "../../../server/modules/subjects/programming/arrayChapter.mjs";

const operations = [{ op: "add", value: "A" }, { op: "add", value: "B" }, { op: "take" }, { op: "add", value: "C" }, { op: "take" }];
const code = "const requests = 4;\nconsole.log(requests * 3);";

export const computingGallery = [
  { kind: "algorithm-sort", title: "Step through insertion sort", algorithm: "insertion", values: [7, 2, 8, -1, 5, 2] },
  { kind: "binary-search", title: "Trace a binary search", prompt: "Find 23, then search for the missing value 20.",
    values: [2, 5, 9, 14, 18, 23, 31, 42], targets: [23, 20] },
  { kind: "buffer-trace", title: "Step through a queue", mode: "queue", operations },
  { kind: "buffer-trace", title: "Step through a stack", mode: "stack", operations },
  { kind: "canvas", title: "Connect a background worker", mode: "flow",
    task: "Connect the job queue to the worker. Then connect the worker to mail.",
    nodes: [["Booking API", "server", 21, 33, "iris"], ["Reservations", "database", 76, 25, "mint"],
      ["Receipt queue", "queue", 21, 73, "stone"], ["Worker", "code", 50, 73, "peach"], ["Mail", "cloud", 78, 71, "sky"]],
    links: [[0, 1], [0, 2]], tools: ["queue", "cloud", "database", "server"] },
  { kind: "classifier", title: "Tune a classifier threshold", prompt: "Move the threshold and compare precision and recall.",
    positiveLabel: "Urgent", samples: [{ label: "Daily report", score: 10, actual: false },
      { label: "Late delivery", score: 44, actual: true }, { label: "Budget update", score: 58, actual: false },
      { label: "Service outage", score: 79, actual: true }, { label: "Customer outage", score: 98, actual: true }] },
  { kind: "event-lab", title: "Replay an event safely", prompt: "Send an event twice, then compare what changes with the duplicate guard.",
    register: "Processed bookings", events: [{ key: "seat-a", label: "Book seat A" }, { key: "seat-b", label: "Book seat B" }] },
  { kind: "code-trace", title: "Find the branch a program takes", codeLanguage: "JavaScript",
    source: 'const command = input.trim();\nif (command === "q") {\n  console.log("quit");\n} else {\n  console.log("help");\n}',
    prompt: "Predict the branch after trimming whitespace.", watch: ["command"], cases: [
      { name: "Quit command", input: 'input = " q "', steps: [
        { line: 1, values: ['"q"'], result: "No output yet", why: "Trimming removes the surrounding whitespace." },
        { line: 3, values: ['"q"'], result: "quit", why: "The trimmed command matches the if condition." },
      ] },
      { name: "Empty input", input: 'input = " "', steps: [
        { line: 1, values: ['""'], result: "No output yet", why: "Trimming an all-space string produces an empty string." },
        { line: 5, values: ['""'], result: "help", why: "The empty command takes the else branch." },
      ] },
    ] },
  { kind: "code", title: "Edit and run JavaScript", prompt: "Change the number of requests and run the calculation.",
    run: "Run code", output: "Output", error: "The code could not run.", source: code, sample: code.replace("= 4", "= 6") },
  { kind: "chart", title: "Compare growth in work", control: "Choose an input size", graph: {
    type: "line", labels: ["4", "8", "16", "32"], unit: "operations",
    series: [{ name: "Linear", values: [4, 8, 16, 32] }, { name: "Quadratic", values: [16, 64, 256, 1024] }],
  } },
].map(recipe => compileSceneRecipe({ v: 1, lang: "en", ...recipe }));

export function arrayGallery(language) {
  return arrayChapterLessons(language).lessons.map(({ title, recipes }) => ({
    title,
    activities: recipes.map(recipe => compileSceneRecipe(recipe)),
  }));
}
