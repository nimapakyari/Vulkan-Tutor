// Illustrative geometry. The air gap is measured between the two facing surfaces.
const heatSink = {
  v: 1, kind: "composed-scene", lang: "en", title: "Inside a heat sink", view: "3d", extent: 5,
  prompt: "Lift the fins at least 1.5 mm. Select the part that touched their base.",
  controls: [
    { type: "range", id: "gap", label: "Lift (mm)", min: 0, max: 1.8, step: .05, start: 0,
      handle: { mark: "fins", anchor: [0, .85, 0],
        detail: "The two flat surfaces touch. This is where heat crosses into the metal.",
        stops: [
          { at: .05, note: "The first sliver of air breaks direct contact." },
          { at: 1.5, note: "Look under the plate. Which surface sat against it?" },
        ] } },
    { type: "choice", id: "inspect", label: "Inspect", options: [
      { label: "Board", value: 0, target: "board" },
      { label: "Chip", value: 1, target: "processor", note: "The chip generates heat as it runs." },
    ] },
  ],
  marks: [
    { id: "board", shape: "group", at: [0, -.8, 0] },
    { id: "pcb", parent: "board", shape: "box", size: [9, .18, 4.5], color: "teal" },
    ...[-1, 1].flatMap(sign => [-1, 1].map(side => ({
      id: "post" + (sign > 0 ? "R" : "L") + (side > 0 ? "F" : "B"), parent: "board",
      shape: "cylinder", at: [sign * 4.05, .17, side * 1.81], size: [.35, .25, .35], color: "amber", finish: "gloss",
    }))),
    ...[-1, 1].flatMap(sign => [-1, 0, 1].map((row, i) => ({
      id: "trace" + (sign > 0 ? "R" : "L") + i, parent: "board", shape: "path", color: "amber",
      points: [[sign, .1, row * .45], [sign * 2.4, .1, row * .45], [sign * 3, .1, row * .98], [sign * 4, .1, row * .98]],
    }))),
    { id: "processor", shape: "box", at: [0, -.42, 0], size: [3.4, .58, 2.15], color: "violet" },
    { id: "fins", shape: "group", at: [0, "gap + .02", 0] },
    { id: "spread", shape: "box", parent: "fins", size: [4.4, .3, 2.45], color: "amber", finish: "gloss" },
    ...Array.from({ length: 9 }, (_, i) => ({
      id: "fin" + i, shape: "box", parent: "fins", at: [(i - 4) * .5, .57, 0],
      size: [.2, .84, 2.45], color: "amber", finish: "gloss",
    })),
  ],
  measures: [
    { id: "height", kind: "delta", axis: "y", anchors: [["processor", 0, .5, 0], ["spread", 0, -.5, 0]], guide: true },
  ],
  readings: [{ label: "Air gap", value: "height", unit: "mm", precision: 2 }],
  goal: {
    when: "height >= 1.49999 && inspect == 1",
    success: "The base touches the chip. Heat spreads through the plate to the fins, which expose more surface to the air.",
    hint: "Check the clearance first. Look for the raised surface directly below the plate.",
  },
  tests: [
    { control: "gap", action: "max", reading: 0, expect: 1.8, passes: false },
    { control: "inspect", action: "option", option: 1, reading: 0, expect: 1.8, passes: true },
    { control: "gap", action: "min", reading: 0, expect: 0, passes: false },
  ],
};

const lever = {
  v: 1, kind: "composed-scene", lang: "en", title: "A rotating lever", view: "flat", extent: 4,
  prompt: "Drag the handle until its tip rises 1.50 m. How far did the lever turn?",
  controls: [
    { type: "range", id: "angle", label: "Angle (°)", min: 0, max: 90, step: 1, start: 0,
      handle: { mark: "arm", anchor: [3, 0, 0], detail: "The pivot stays fixed. The tip traces a circle.",
        stops: [{ at: 45, note: "Half the turn already lifts the tip more than half the length of the lever." }] } },
  ],
  marks: [
    { id: "baseline", shape: "path", points: [[0, 0, 0], [3, 0, 0]], color: "slate" },
    { id: "guide", shape: "path", points: [[0, 1.5, 0], [3, 1.5, 0]], color: "teal", opacity: .6 },
    { id: "arc", shape: "path", color: "slate", opacity: .5,
      curve: { parameter: "t", from: 0, to: 90, at: ["3*cos(t*pi/180)", "3*sin(t*pi/180)", 0] } },
    { id: "arm", shape: "group", rotate: [0, 0, "angle"] },
    { id: "rod", shape: "plane", parent: "arm", size: [3, .15, .1], at: [1.5, 0, 0], color: "amber", material: "solid" },
    { id: "joint", shape: "sphere", size: [.32, .32, .32], color: "teal" },
    { id: "tip", shape: "sphere", parent: "arm", at: [3, 0, 0], size: [.38, .38, .38], color: "violet" },
    { id: "foot", shape: "group", at: ["3*cos(angle*pi/180)", 0, 0] },
  ],
  measures: [{ id: "rise", kind: "delta", axis: "y", anchors: ["foot", "tip"], guide: true }],
  readings: [{ label: "Tip height", value: "rise", unit: "m", precision: 2 }],
  goal: {
    when: "abs(rise - 1.5) < .005",
    success: "At 30°, the vertical rise is half the lever’s length. Half the height takes just one third of the turn.",
    hint: "Match the tip to the horizontal guide. Use the arrow keys to fine-tune the angle.",
  },
  tests: [
    { control: "angle", action: "value", value: 30, reading: 0, expect: 1.5, passes: true },
    { control: "angle", action: "max", reading: 0, expect: 3, passes: false },
  ],
};

export const composedExamples = [heatSink, lever];
