import { lessonRole } from "../practice/lessonRole.mjs";
import { inferCourseSubject } from "../../../shared/practice/courseSubject.ts";
import { detectSubjectModule } from "../../../shared/subjectModules/registry.ts";
import { liveBoardDirections } from "../../../shared/contracts/liveBoard.ts";
import { isInteractionAvailable } from "../practice/interactionAvailability.mjs";
import { openingRecipeKinds } from "../practice/recipePrompt.mjs";
import { recipeRegistry } from "../practice/recipeRegistry.mjs";
import { inspectSceneRecipeLine } from "../practice/recipeInput.mjs";
import { compileSceneRecipe } from "../practice/recipe.mjs";
import { checkTeachingScene } from "../practice/artifact.mjs";

// A named operation beats a broad subject match (e.g. binary search in
// Python). The regular course selector supplies the rest of the shortlist.
const operations = [
  [/binary search/i,"binary-search"], [/\b(insertion|selection) sort/i,"algorithm-sort"],
  [/sliding window|contiguous subarray/i,"window-lab"], [/dynamic programming/i,"grid-lab"],
  [/system design|connect .*services|architecture diagram/i,"canvas"],
  [/\b(queues?|fifo|ring buffer)\b/i,"buffer-trace"], [/\barrays?\b/i,"array-lab"],
  [/data ?frames?|pivot table|group by|aggregate/i,"table-lab"],
  [/\b(precision and recall|attention|tokeniz\w*|neural net\w*|shortest path|matrix product|backpropagation|decision tree|vector search|mcp)\b/i,"computing-workbench"],
  [/present perfect|past perfect|past simple|simple past|verb tense/i,"tense-timeline"],
  [/passive voice|active voice/i,"voice-shift"], [/\b(collocation|match)\w*\b/i,"match-lab"],
  [/fill (in )?(the )?(gaps?|blanks?)/i,"gap-lab"], [/\b(vocabulary|words to learn|flashcards?)\b/i,"flashcards"],
  [/\b(ielts )?reading headings\b/i,"reading-headings"], [/reading (evidence|comprehension)|ielts reading/i,"reading-evidence"],
  [/\b(ielts listening|listen and)\b/i,"listening-set"], [/writing task 2|conversation|ielts speaking/i,"language-lab"],
  [/guitar (score|tab)|tablature/i,"guitar-score"], [/guitar|fretboard/i,"fretboard"],
  [/vanishing point|perspective draw|perspective sketch|curb.*horizon/i,"composed-scene"],
  [/refraction|snell.s law/i,"refraction"], [/\borbits?\b/i,"orbit"],
  [/\b(3d|spatial|cross.section)\b/i,"composed-scene"],
];

const experiments = [
  [/shortest|dijkstra|hops/i, "shortest-path"], [/decision tree/i, "decision-path"],
  [/state machine|finite autom/i, "transition-trace"], [/binary|matrix|bits/i, "binary-grid"],
  [/token|attention|decod/i, "token-trace"], [/neural|backprop/i, "network-parameter"],
  [/neuron|temperature/i, "neuron-parameter"], [/retrieval|vector|rag\b/i, "retrieval-experiment"],
  [/precision|recall|threshold/i, "evaluation-experiment"], [/grounding/i, "grounding-experiment"],
  [/training|gradient/i, "training-trace"], [/\bmcp\b/i, "mcp-experiment"],
];

function description(kind, focus) {
  const full = recipeRegistry.get(kind).describe(focus);
  if (kind === "computing-workbench") {
    const [header,...models] = full.split("\n");
    const type = experiments.find(([re]) => re.test(focus))?.[1] ?? "state-trace";
    const selected = models.find(line => line.includes('type:"'+type+'"'));
    return header + " model: " + (selected ?? models[0]).trim();
  }
  if (kind === "composed-scene" && /perspective|vanishing|horizon/i.test(focus)) return 'Draw the actual edges in view:"flat",extent:10. marks:[{id,shape:"path",points:[[x,y,0],[x,y,0]],color:"teal"},...], a sphere of size [0.4,0.4,0.4] at the vanishing point. Use colours only teal, amber or slate, one range control {type:"range",id:"aim",label,min,max,start,step} that moves one path endpoint along the horizon (use "aim" in its x coordinate). Supply prompt, goal:{when,success,hint},readings:[{label,value:"aim"}],tests:[{control:"aim",action:"value",value:target,reading:0,expect:target,passes:true}]. Start away from the target. Use simple numeric world coordinates.';
  if (kind === "composed-scene") return 'prompt≤175, view:"flat"|"3d", extent:10, controls:[{id,type:"range",label,min,max,start,step}], marks:[{id,shape:"box"|"sphere"|"cylinder",at:[x,y,z],size:[x,y,z],color:"teal"|"amber",label?}], readings:[{label,value,unit?}], tests:[{control:id,action:"max",reading:0,expect:number}]. Use short numeric expressions referencing the range id in a mark and reading. The test MUST change both.';
  if (kind === "canvas") return 'intent:"exercise",mode:"flow",task≤115,connect:true,nodes:[[label,shape,x,y]] (2–6, shape:client|server|api|database|queue|cache, x16–84 y13–87),links:[[from,to,"flow"]],goal:{rules:[{op:"link",from,to}],success,hint,solution:[{op:"link",from,to}]}. Zero-based. Leave the required connection out of links.';
  if (kind === "language-lab" && !/task 2/i.test(focus)) return full.split("For a typed conversation")[0] + " For writing include patterns (1–3 forms ≤48), for retrieve include accept (1–4 equivalents ≤80).";
  if (kind === "writing" && !/task 1/i.test(focus)) return full.split("For a writing workshop")[0] + " Single sentence, example ≤220.";
  return full;
}

// The learner's latest concrete action takes precedence over subject keywords
// from the lesson, even when the previous exercise used the same tool.
const requestedActions = [
  [/\b(?:fill(?:ing)? (?:in )?(?:the )?(?:gaps?|blanks?)|missing words?|cloze)\b/i, "gap-lab"],
  [/\b(?:insert|delete|append)\b.*\b(?:an? )?array\b/i, "array-lab"],
  [/\b(?:draw|connect|wire)\b.*\b(?:services|nodes|servers)\b/i, "canvas"],
  [/\b(?:flash ?cards?)\b/i, "flashcards"],
  [/\bfretboard\b/i, "fretboard"],
];

export function liveToolDirections(focus, previous, quiz = false, request = focus, independent = false) {
  const subject = inferCourseSubject(focus);
  const words = focus.toLowerCase().split(/[^a-z0-9-]+/u);
  const named = words.find(kind => recipeRegistry.has(kind) && (kind.includes("-") || words.length === 1 ||
    !["code","word","focus","writing","worked"].includes(kind)));
  const explicit = requestedActions.find(([pattern,kind]) => pattern.test(request) && isInteractionAvailable(kind))?.[1];
  const options = [named, ...operations.filter(([pattern])=>pattern.test(focus)).map(([,kind])=>kind),
    ...openingRecipeKinds(subject, focus, detectSubjectModule(focus))];
  const usable = kind => !independent || lessonRole({kind}) !== "demonstration" || ["composed-scene","canvas","plot-lab","inspect-lab","decision-lab","fretboard","phase-lab"].includes(kind);
  const choices = [...new Set(options.filter(kind => kind && isInteractionAvailable(kind) && usable(kind)))];
  const first = quiz && isInteractionAvailable("quiz") ? "quiz" : (explicit && usable(explicit) ? explicit : undefined) ?? choices.find(kind=>kind!==previous) ?? choices[0];
  if (!first) return liveBoardDirections;
  const details = [first + " — " + description(first,focus)];
  const other = !quiz && !explicit && choices.find(kind => kind !== first && kind !== previous && details[0].length + kind.length + description(kind,focus).length < 940);
  if (other) details.push(other + " — " + description(other,focus));
  const native = subject === "language" ? ["reading","sequence"] : ["ai","computing"].includes(subject) ? ["code","data","diagram"] :
    ["data","sequence","physics","scene"];
  const fallback = liveBoardDirections.split("\n").filter((line,i) => i===0 || native.includes(line.split(":")[0])).join("\n");
  return [explicit || quiz ? "Use the requested " + first + " activity. Keep its exact kind and schema." : fallback,
    'Prefer a built-in when it lets the learner manipulate or test THIS idea. board:{"kind":"activity","title":"…","prompt":"…","recipe":{"kind":"…",…}}. Fill recipe fields below, including prompt if specified. No HTML, learner state or invented results. Use the smallest useful example.',
    ...details].join("\n");
}

// Reuse the course parser's normalizations. Discard all model-authored
// progress fields before this board enters the learner's history.
export function readActivity(board) {
  const source = board.recipe;
  if (!isInteractionAvailable(source?.kind)) return;
  const title = board.title || source.title;
  const prompt = board.prompt || source.prompt || source.task || source.question;
  const schema = recipeRegistry.get(source.kind).schema;
  const data = {title, ...(schema.shape?.prompt && {prompt}), ...source, v:1,lang:source.lang === "fa" ? "fa" : "en"};
  const {recipe} = inspectSceneRecipeLine(":::scene "+JSON.stringify(data));
  if (!recipe) return;
  checkTeachingScene(compileSceneRecipe(recipe));
  return {kind:"activity",title,prompt,recipe};
}
