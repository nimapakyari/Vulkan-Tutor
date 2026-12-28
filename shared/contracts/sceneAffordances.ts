import { z } from "zod";
import { isScenePlot, maxHistogramBins, sceneDragParameter } from "./sceneParameters.ts";
import type { SceneSpec } from "./sceneSpec.ts";

type View = SceneSpec["presentation"]["mode"];
type ExploreField = "interactions" | "parameters" | "derived" | "distances";

type Affordance<Rule extends z.ZodType> = {
  schema: Rule;
  plan: string;
  author?: string;
  modes?: readonly View[];
  exploreFields?: readonly ExploreField[];
  missing: (spec: SceneSpec, value: z.output<Rule>) => string[];
};

const flag = z.literal(true).optional();
const inputNames = z.array(z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,30}$/)).min(1).max(6)
  .transform(items => [...new Set(items)]).optional().catch(undefined);

function capability(required: string, supports: (spec: SceneSpec) => boolean,
  guidance: Pick<Affordance<typeof flag>, "plan" | "author" | "modes" | "exploreFields">): Affordance<typeof flag> {
  return { schema: flag, ...guidance, missing: (spec, value) => value && !supports(spec) ? [required] : [] };
}

const histograms = (spec: SceneSpec) => spec.nodes.flatMap(node =>
  node.kind === "data-chart" && node.histogram ? [node.histogram] : []);

const inputs: Affordance<typeof inputNames> = {
  schema: inputNames,
  plan: "Name each adjustable quantity with a stable parameter ID using letters, numbers or underscores. Reuse an identical ID for the same quantity across lessons.",
  author: "Supply each named input as a parameter with the exact ID, available through a range or number control or direct drag.",
  missing: (spec, names) => {
    if (!names) return [];
    const inputs = new Set([
      ...spec.controls.flatMap(control => "parameter" in control ? [control.parameter] : []),
      ...spec.nodes.map(sceneDragParameter).filter(Boolean),
    ]);
    return names.filter(input => !inputs.has(input)).map(input => `adjustable parameter ${input}`);
  },
};

export const sceneAffordanceCatalog = {
  inputs,
  inspect: capability("selectable parts or chart readings to inspect", spec => spec.nodes.some(node =>
    node.selectable || ("parts" in node && node.parts?.length) || (node.kind === "data-chart" && (node.inspection || node.histogram))), {
    plan: "Name this when readers must inspect a visible part or sample.",
    author: "Give selectable parts names and useful observations. For exact chart samples use data-chart.inspection {label,unit,notes?:[{at,text}]} with interpretations grounded in the data.",
  }),
  drag: capability("an object the learner can drag", spec => spec.nodes.some(sceneDragParameter), {
    plan: "Name this when the learner must move something directly.",
    author: 'For a draggable node, use its drag.parameter in the position component on drag.axis, for example position:["position",0,0] on x. Use a view that shows movement along that axis.',
  }),
  connect: capability("manual connection between endpoints", spec =>
    spec.interactions?.connect !== false && spec.nodes.flatMap(node => node.anchors ?? []).length >= 2, {
    plan: "Name this for learner wiring or joining endpoints.",
    author: "Set interactions.connect to true for manual connection only when the learner should connect endpoints. For an illustrative diagram or automatically animated connection leave it off. List allowedConnections when only specific anchors can connect. Bind a visual change to the needed edges with connectionSignals.",
  }),
  formula: capability("an editable formula", spec => spec.controls.some(control => control.kind === "formula"), {
    plan: "Name this when the learner has to change the equation itself.",
    author: "Use a formula control linked to the graph when the learner edits its equation. Use the reserved variable x only in graph expressions.",
  }),
  companionPlot: capability("a plot linked to the 3D view", spec => spec.presentation.mode === "3d" && spec.nodes.some(isScenePlot), {
    modes: ["3d"],
    plan: "Compare a 3D change to a trend in a plot that shares the state. Keep one view when it teaches the relationship by itself.",
    author: "Graphs and data charts sit beside the 3D model. Omit spatial position, size, parenting, anchors and selection for companion plots. For a reading calculated by the model, define it in derived and use graph.binding {value:derived_id,input:parameter_id} instead of expression. The graph varies the input along x with other settings fixed. Use graph.cursor {parameter,draggable:true} to mark the current x value and let the learner drag it when useful. Omit draggable for observation or playback. Fit the full range of that input in the plot's x-axis.",
  }),
  measurements: capability("numeric measurements with labels and units where applicable", spec => Boolean(spec.measurements?.length), {
    exploreFields: ["parameters", "derived", "distances"],
    plan: "Name this for a live numerical readout that explains the mechanism.",
    author: "Use measurements [{id,label,value,unit,decimals}] for the few numerical results that explain the mechanism. Read the same model values that drive the exhibit.",
  }),
  ruler: capability("a ruler for measuring between two learner-selected points", spec => Boolean(spec.interactions?.ruler), {
    exploreFields: ["interactions"],
    plan: "Name this when learners choose two points and measure their geometric distance.",
    author: "Use interactions.ruler {unit,scale,decimals} when the learner chooses two points in SVG scene coordinates or on visible native 3D surfaces. Scale converts one scene unit to the displayed unit. For a scaled drawing with each scene unit equal to 10 cm, use unit cm and scale 10. For illustrative geometry use scene units. Chart inspection already provides values in data units.",
  }),
  calibration: capability("a known distance for the learner to calibrate the ruler", spec => spec.interactions?.ruler?.calibration !== undefined, {
    exploreFields: ["interactions"],
    plan: "Use a known reference in the ruler, then measure something else.",
    author: "For calibration set interactions.ruler.calibration to the known real distance in unit. Mark or name the two reference points so learners measure them, calibrate, and measure another segment.",
  }),
  prediction: capability("a sketch area that reveals a result after the learner draws", spec => Boolean(spec.interactions?.prediction), {
    modes: ["2d"],
    plan: "Learners sketch a path and compare it with a revealed result.",
    author: "Use interactions.prediction {prompt,reference,result} for a drawn prediction. Reference is a path of [x,y] pairs on the visual from 0 to 1 measured from the top left. Show axes or reference marks as scene nodes. Place the answer only in prediction.reference and prediction.result so learners first draw their own path.",
  }),
  compare: capability("a draggable boundary between the two aligned views", spec => Boolean(spec.interactions?.compare), {
    modes: ["2d"], exploreFields: ["interactions"], plan: "Give learners a draggable before/after boundary on aligned views.",
    author: "Use interactions.compare with labeled before and after groups of node IDs that share the same viewport and scale.",
  }),
  layers: capability("independent visibility controls for the layers", spec => Boolean(spec.interactions?.layers?.length), {
    modes: ["2d"], exploreFields: ["interactions"], plan: "Let learners toggle aligned layers independently.",
    author: "Use interactions.layers to toggle named groups independently.",
  }),
  magnifier: capability("a movable detail lens", spec => Boolean(spec.interactions?.magnifier), {
    modes: ["2d"], exploreFields: ["interactions"], plan: "Let learners enlarge a local detail without losing the whole view.",
    author: "Use interactions.magnifier for a local lens that keeps the whole drawing visible.",
  }),
  crossSection: capability("a movable cutting plane in the native 3D view", spec => Boolean(spec.interactions?.crossSection), {
    modes: ["3d"], plan: "Move a cutting plane through actual 3D geometry to expose its interior.",
    author: "Use interactions.crossSection {parameter,axis,targets,keep,color}. Add a named range control for the cut coordinate and choose endpoints that traverse the selected geometry. A separate interior mesh can remain visible as the outer shell is cut.",
  }),
  unfold: capability("a 3D solid that unfolds along its hinges", spec => spec.nodes.some(node => node.kind === "unfold-box"), {
    modes: ["3d"], plan: "Let learners transform a rectangular solid into its net while retaining each face's identity.",
    author: "Use an unfold-box node, size [width,height,depth] and a range parameter from 0 to 1. Optional faceColors are ordered bottom, near, right, far, left, top. Use orbit when spatial orientation matters and let the learner compare the closed solid to the hinged net.",
  }),
  trials: capability("repeatable trials with numeric records", spec => Boolean(spec.interactions?.trials), {
    plan: "Use manipulate to collect repeated observations.",
    author: "Use interactions.trials {label,value,unit,sample,limit}. value is the reading the engine records. An optional hidden integer sample input with step 1 advances each run to drive repeatable variation in the model.",
  }),
  moments: capability("time-stamped marks on the timeline", spec => Boolean(spec.interactions?.moments), {
    plan: "Use demonstrate for a visible event learners can mark and revisit at a particular time.",
    author: "Use interactions.moments to mark visible events and revisit those points in time. Specify durationMs only when the actual interval helps the learner mark the event.",
  }),
  allocation: capability("a control that redistributes a fixed total", spec => Boolean(spec.interactions?.allocation), {
    plan: "Use manipulate to reallocate a fixed total across two parts.",
    author: "Use interactions.allocation {parameter,total,labels,unit}, one slider from 0 to total for the first share, and use total minus that parameter in the diagram for the other share.",
  }),
  branches: capability("parallel model readings that isolate the effect of one decision", spec => Boolean(spec.interactions?.branches), {
    plan: "Use manipulate to compare two outcomes while changing one decision and sharing every other input.",
    author: "Use interactions.branches {parameter,labels,outcomes}. Provide one range control for the decision that differs and up to three meaningful outcomes of the form {label,value,unit} from the model that drives the scene. The learner can pin a reference decision, and both sets of readings update under the same context.",
  }),
  chartRange: capability("a chart interval the learner can adjust to inspect summary values", spec =>
    spec.nodes.some(node => node.kind === "data-chart" && node.brush), {
    plan: "Let learners select a data interval and inspect its statistics.",
    author: "Use data-chart.brush {label,unit,initial:[start,end]} when learners compare interval counts, averages and ranges. On a daily series they can compare weekends with the whole week by dragging across the chart or choosing endpoint dates.",
  }),
  histogram: capability("a histogram that calculates each bin from the actual observations", spec => Boolean(histograms(spec).length), {
    plan: "Plan a general chart for bin counts or comparisons of distributions by bins. Use raw observations from the lesson.",
    author: 'Use a data-chart with mark "bar" and histogram:{binWidth,groups:[{id,label,values:[observations]}],unit?,summary?}. Copy observations including repeats. If the lesson gives only illustrative counts, use examples reproducing each count and label them illustrative. The bins cannot determine raw observations. For measured data, preserve published counts and do not invent samples. Omit series, categories, brush and inspection. Use xDomain as the full sample range or planned bin endpoints and include every possible value. The inspector shows each bin’s count and contributing observations. Start yDomain at zero on a shared count scale. With unequal group sizes, use counts only if it answers the lesson question.',
  }),
  histogramWidth: capability("a bin-width control that recomputes observation counts", spec =>
    histograms(spec).some(histogram => typeof histogram.binWidth === "string"), {
    plan: "Add this to a histogram and use manipulate when changing bin size is the lesson action.",
    author: `Set histogram.binWidth to the ID of a positive range parameter when width should change. Use widths with at most ${maxHistogramBins} bins. The final interval includes the rightmost endpoint.`,
  }),
  histogramSummary: capability("live mean, median, range and interquartile range derived from the observations", spec =>
    histograms(spec).some(histogram => histogram.summary), {
    plan: "Add this when comparing mean, median, range and interquartile range.",
    author: "Set histogram.summary:true to compare statistics. Bind an individual observation to an adjustable parameter when it is the one the learner changes. Keep the others fixed.",
  }),
} as const;

// Counterexamples and diagnosis compose ordinary controls, readings and goals.
const applicationPatterns = [
  { plan: "Use direct input and a truthful condition readout to find a counterexample.",
    author: "When finding a counterexample, make the condition visible and supply valid and invalid states through the same controls." },
  { plan: "To diagnose a fault, start with a visible wrong state and use a reachable, verified goal about the corrected behavior.",
    author: "For a diagnosis exercise, derive success from the corrected behavior of the scene and start with the faulty state visible." },
];

type Catalog = typeof sceneAffordanceCatalog;
type AffordanceKey = keyof Catalog;
const affordanceKeys = Object.keys(sceneAffordanceCatalog) as AffordanceKey[];
const affordanceShape = Object.fromEntries(affordanceKeys.map(key => [key, sceneAffordanceCatalog[key].schema])) as {
  [Key in AffordanceKey]: Catalog[Key]["schema"];
};

export const sceneAffordancesSchema = z.object(affordanceShape);
export type SceneAffordances = z.infer<typeof sceneAffordancesSchema>;

export function missingSceneAffordances(spec: SceneSpec, requires?: SceneAffordances) {
  if (!requires) return [];
  return affordanceKeys.flatMap(key => key === "inputs" ? sceneAffordanceCatalog.inputs.missing(spec, requires.inputs) :
    sceneAffordanceCatalog[key].missing(spec, requires[key]));
}

export function exploreAffordanceFields(requires?: SceneAffordances) {
  return [...new Set(affordanceKeys.flatMap(key => requires?.[key] ? sceneAffordanceCatalog[key].exploreFields ?? [] : []))];
}

export function sceneAffordancePlanningDirections() {
  return [...affordanceKeys.map(key => `${key === "inputs" ? "inputs:[parameter IDs]" : `${key}:true`}${
    sceneAffordanceCatalog[key].modes ? ` (${sceneAffordanceCatalog[key].modes?.join(" or ")})` : ""}. ${sceneAffordanceCatalog[key].plan}`),
  ...applicationPatterns.map(pattern => pattern.plan)].join("\n");
}

export function sceneAffordanceAuthoringDirections(mode: View) {
  return [...affordanceKeys.flatMap(key => {
    const { modes, author } = sceneAffordanceCatalog[key];
    return author && (!modes || modes.includes(mode)) ? [author] : [];
  }), ...applicationPatterns.map(pattern => pattern.author)].join("\n");
}
