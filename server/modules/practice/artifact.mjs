import { learningInteractionSchema, practiceVerificationSchema } from "../../../shared/contracts/study.ts";
import { parseFragment } from "parse5";
import { parse } from "acorn";
import { activityLibraries, isActivityLibrary } from "../../../shared/practice/libraries.ts";

const libraryGuide = Object.entries(activityLibraries).filter(([key]) => key !== "composed").map(([key, item]) =>
  key + " → " + item.global + " (" + item.use + ")").join("; ");

export const practiceInstructions = `
## Output
Start each activity with :::activity {"title":"short title","skill":"specific skill","interaction":{"steps":[...]}} on its own line. Write one HTML fragment with inline <style> and a classic <script> after the markup. End on a line containing :::end. Write instructions, controls, feedback and accessible names in English. Reuse the skill identifier when reviewing it.

## Visual and interaction hierarchy
Pick one focal task based on the lesson, such as a graph to inspect, a trace to step through, or a decision with consequences. Start with the situation and the learner's next action. The host displays the activity title. Let the activity use the available inline width and start figures, tables and controls at the same leading edge. Center labels only when that expresses the structure of the model. Use --practice-control-radius for control corners. Within each step, put the visual or prompt first, then the inputs and primary action, then feedback next to the action. Keep hints, reset and worked solutions subordinate. Emphasize a single primary action using data-any-primary or --primary and --on-primary. Show progress only when there are multiple meaningful steps.
Use one short instruction near the action. Keep the model and its live chart or readout together when they describe the same state. Give the main visual enough room to read its axes and labels. Stack related parts on narrow screens in reading order. Let the figure size follow its contents and use text at a readable size at 320px. Reserve callouts for a new finding or a result the learner needs to act on.
Use spacing and a clear type hierarchy to group related controls. Keep the root transparent and use --stage for one meaningful visual or result area. Use --paper for inputs and quiet buttons, --soft-line for borders, --accent and --on-accent for selection, and --success-fill/--success-ink or --notice-fill/--notice-ink for feedback. Leave the lesson background visible. Use --scene-active and --scene-compare for data marks, with at least 3:1 contrast against the figure surface. Reserve custom colors for meaningful marks inside the model or diagram. Maintain 4.5:1 text contrast across states. Use a labelled native select only for meaningful choices. Avoid decorative cards, gradients that weaken readability, and copy that repeats a label.
Make the first task reachable at 540px. At 286px, keep the reading order, stack dense rows, allow labels to wrap, and preserve a 44px primary tap target. Use a responsive SVG viewBox, minmax(0,1fr) for grid columns, and content-based height. Keep axes, labels, states and controls readable without horizontal page scrolling. Reserve motion for a meaningful change in a system. Offer Step or Pause for continuous motion and respect reduced motion. Provide visible keyboard focus and make each control actionable with the keyboard.
For Hint, update a nearby persistent region below the action row and keep the trigger and answer DOM nodes mounted. Preserve focus, answer text and scroll position. Reserve room for short feedback and hints. Avoid smooth scrolling, viewport-based heights, and transitions on layout properties. Use a brief opacity change for a hint only if it helps; keep it instant with reduced motion.

## Runtime
Use sliders for continuously adjustable quantities such as time or speed. For named states, recorded data points, fixed presets or an ordered sequence, show each available value as a labeled button with aria-pressed, or use a native select for a longer list. This applies when the values are numbers such as sampled angles or measured years. If Previous and Next already navigate the sequence, add a jump control only when it serves a longer sequence. Start audio only in response to a learner action inside the activity.
Prefer a minimal, readable 2D model. Keep fixed landmarks fixed as the learner edits. Use a single viewBox with clear margins; ensure hit targets remain reachable in overlapping layers. For direct manipulation capture the pointer and convert client coordinates with the inverse screen transform. Provide a keyboard alternative. Use an actual equation, dated evidence or tuned pitches when the subject requires them. Label a schematic or simplified model and its assumptions. Verify an initial and a changed result against an independently computed example. HTML, CSS, SVG, Canvas and Web Audio are available. Optional local libraries: ${libraryGuide}. Declare requested IDs in the activity metadata as "libraries": ["d3"]. Use their documented globals. Provide a non-WebGL fallback if using Three.js. Keep assets local and avoid remote calls or links.
If an activity includes an optional check, use native forms or a type="button" Check control. Keep the answer visible. Show feedback in a nearby live region for blank, wrong and correct answers. Grade locally using window.any.check({question,answer,expected,mode,hint,misconception}); accepted values may be a string or an array. Mark hint or solution use with window.any.markHelp.
For an open response use one button labelled "Review my answer" marked data-ai-review. Keep hints or extra tools in a secondary disclosure when controls crowd the task. On review explicitly invoke window.any.coach({prompt,answer,rubric}), show checking state and let the lesson tutor display the submission and its feedback. Allow a retry on failure. Restore controls on failure. Use window.any.speak(text) for optional audio, window.any.initialState and window.any.saveState(state) for meaningful progress, and window.any.download({filename,text}) for an explicit learner download of text, Markdown, CSV or JSON.
Check every control and verify the script against its markup. Use getElementById or querySelector for a stable activity root. Output only activity blocks and use no tools.
`;

const activityMarker = /^:::activity[ \t]+([^\n]+)\n/gm;

function checkRootSelector(script, expression) {
  if (!expression || typeof expression !== "object") return;
  const call = expression.type === "CallExpression" ? expression.callee : null;
  const source = call?.object;
  const selector = expression.arguments?.[0]?.value;
  if (call?.property?.name === "closest" && source?.object?.name === "document" &&
      source.property?.name === "currentScript" && typeof selector === "string" &&
      /^[.#]?[a-z][a-z0-9-]*$/i.test(selector)) {
    let parent = script;
    while (parent) {
      const attributes = parent.attrs ?? [];
      const matches = selector.startsWith(".")
        ? attributes.find((attribute) => attribute.name === "class")?.value.split(/\s+/).includes(selector.slice(1))
        : selector.startsWith("#")
          ? attributes.some((attribute) => attribute.name === "id" && attribute.value === selector.slice(1))
          : parent.tagName === selector.toLowerCase();
      if (matches) break;
      parent = parent.parentNode;
    }
    if (!parent) throw new Error("The script searches for an ancestor that does not exist: " + selector);
  }
  for (const value of Object.values(expression)) {
    if (Array.isArray(value)) value.forEach((item) => checkRootSelector(script, item));
    else if (value && typeof value === "object" && "type" in value) checkRootSelector(script, value);
  }
}

function checkScripts(node) {
  if (node.tagName === "script") {
    const type = node.attrs?.find((attribute) => attribute.name === "type")?.value ?? "";
    if (node.attrs?.some((attribute) => attribute.name === "src")) throw new Error("Only inline scripts are supported.");
    if (!type || /^(?:module|(?:text|application)\/(?:java|ecma)script)$/i.test(type)) {
      const script = node.childNodes?.map((child) => child.value ?? "").join("") ?? "";
      const syntax = parse(script, { ecmaVersion: "latest", sourceType: type === "module" ? "module" : "script" });
      checkRootSelector(node, syntax);
    }
  }
  for (const child of node.childNodes ?? []) checkScripts(child);
}

function parseActivity(metadata, html) {
  const { title, skill, libraries, verification, interaction } = JSON.parse(metadata);
  const verified = verification === undefined ? null : practiceVerificationSchema.safeParse(verification);
  const interactive = interaction === undefined ? null : learningInteractionSchema.safeParse(interaction);
  if ((verified && !verified.success) || (interactive && !interactive.success)) return null;
  if (libraries !== undefined && (!Array.isArray(libraries) || libraries.length > 4 || !libraries.every(isActivityLibrary))) return null;
  if (typeof title !== "string" || !title.trim() || title.length > 90 ||
      typeof skill !== "string" || !skill.trim() || skill.length > 130 ||
      !html.startsWith("<") || html.length > 180_000) return null;
  checkScripts(parseFragment(html));
  return { title: title.trim(), skill: skill.trim(), html,
    libraries: libraries?.length ? [...new Set(libraries)] : undefined, verification: verified?.data, interaction: interactive?.data };
}

export function checkTeachingScene(activity) {
  const roots = [];
  function collectRoots(node) {
    if (node.attrs?.some(({ name }) => name === "data-any-scene")) roots.push(node);
    for (const child of node.childNodes ?? []) collectRoots(child);
  }
  collectRoots(parseFragment(activity.html));
  if (roots.length !== 1 || roots[0].tagName !== "main") throw new Error("Use one main element marked data-any-scene.");
  const root = roots[0];
  const role = (name) => root.childNodes.filter((node) => node.attrs?.some((attribute) => attribute.name === name));
  const figures = role("data-any-figure");
  const controls = role("data-any-controls");
  const results = role("data-any-result");
  if (figures.length !== 1 || figures[0].tagName !== "figure" || controls.length !== 1 ||
      results.length !== 1 || results[0].tagName !== "output") {
    throw new Error("Use one figure, controls group and output directly inside the teaching scene.");
  }
  const visualNodes = new Set();
  const measuredIds = new Set();
  const normalize = (text) => text.trim().replace(/\s+/g, " ").toLowerCase();
  const sceneTitle = normalize(activity.title ?? "");
  const typedControls = activity.recipe?.kind === "composed-scene";
  const visibleText = (node) => node.nodeName === "#text" ? node.value :
    (node.childNodes ?? []).map(visibleText).join("");
  function inspect(node, insideFigure = false, insideResult = false) {
    // The recipe bounds each label and the renderer groups them into responsive controls.
    if (typedControls && node === controls[0]) return "";
    const figure = insideFigure || node === figures[0];
    const result = insideResult || node === results[0];
    if (figure && (["svg", "canvas", "img", "video"].includes(node.tagName) ||
        node.attrs?.some(({ name }) => name === "data-any-object"))) visualNodes.add(node);
    const id = node.attrs?.find(({ name }) => name === "id")?.value;
    if ((figure || result) && id) measuredIds.add(id);
    if (["style", "script", "code", "pre", "textarea"].includes(node.tagName) ||
        node.attrs?.some(({ name }) => name === "hidden")) return "";
    if (!activity.recipe?.kind && sceneTitle && /^h[1-6]$/.test(node.tagName) && normalize(visibleText(node)) === sceneTitle) {
      throw new Error("The lesson already displays the activity title. Keep one short instruction near the action.");
    }
    if (node.tagName === "select" && !node.attrs?.some(({ name }) => name === "multiple" || name === "size")) {
      const options = (node.childNodes ?? []).flatMap(child => child.tagName === "optgroup" ? child.childNodes : [child])
        .filter(child => child.tagName === "option");
      const shown = options.find(option => option.attrs?.some(({ name }) => name === "selected")) ?? options[0];
      return shown ? inspect(shown, figure, result) : "";
    }
    if (node.nodeName === "#text") return figure ? "" : node.value;
    return (node.childNodes ?? []).map((child) => inspect(child, figure, result)).join(" ");
  }
  const words = inspect(root).match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}\u200c-]*/gu) ?? [];
  if (!visualNodes.size) throw new Error("The figure must teach through a visible object, diagram or image.");
  if (words.length > 36) throw new Error("Keep visible copy outside the figure and code within 36 words.");
  if (!activity.interaction?.steps.length) throw new Error('Include "interaction":{"steps":[...]} on the :::activity line with a reachable action and expected result.');
  if (!activity.interaction.steps.some((step) => step.verify.some(({ target }) => measuredIds.has(target)))) {
    throw new Error("Verify a visual or result inside the scene after the learner acts.");
  }
}

export function readPractice(text) {
  const activities = [];
  let failed = 0;
  for (const match of text.matchAll(activityMarker)) {
    const tail = text.slice(match.index + match[0].length);
    const end = tail.search(/(?:^|\n):::end(?:[ \t]*\n|[ \t]*$)/);
    const html = end < 0 ? "" : tail.slice(0, end).trim();
    try {
      const activity = html && !/\n:::activity\b/.test(html) && parseActivity(match[1], html);
      if (activity) activities.push(activity);
      else failed++;
    } catch {
      failed++;
    }
    if (activities.length === 10) break;
  }
  return { activities, failed };
}
