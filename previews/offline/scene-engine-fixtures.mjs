import { breadboardConductors, breadboardSocket } from "../../shared/contracts/breadboard.ts";

export const graphScene = {
  v: 1, title: "Shape a parabola",
  description: "Edit the equation or drag the aqua handle at x = 2 to change the curve.",
  presentation: { mode: "2d", theme: "technical", viewBox: [-6, -4, 12, 8] },
  nodes: [
    { id: "curve", kind: "graph", expression: "a*x^2+b", position: [0, 0, 0], size: [10, 5.8, 1],
      xDomain: [-5, 5], yDomain: [-6, 6], xLabel: "x", yLabel: "y", color: "#64dfcb" },
    { id: "control-point", kind: "sphere", position: [2, "(4*a+b)*0.4833333333", 0], size: [.28, .28, 1],
      label: "Curve handle", color: "#a7ffeb", drag: { parameter: "a", axis: "y", scale: .5172413793, offset: "-b/4" } },
  ],
  parameters: [
    { id: "a", label: "Curvature", initial: .35, min: -1, max: 1, step: .05 },
    { id: "b", label: "Vertical offset", initial: 0, min: -2, max: 2, step: .1 },
  ],
  controls: [{ kind: "range", parameter: "a" }, { kind: "number", parameter: "b" }, { kind: "formula", graph: "curve", label: "Equation" }],
};

export const linkedSolidScene = {
  v: 1, title: "Edge length and volume of a cube",
  description: "Drag the point to compare the edge length with the enclosed volume at a fixed scale.",
  presentation: { mode: "3d", view: "three-quarter", cameraInteraction: "fixed" },
  parameters: [{ id: "edge", label: "Edge length", min: 1, max: 4, initial: 2, step: .25, unit: "cm" }],
  derived: [{ id: "volume", expression: "edge^3" }],
  measurements: [{ id: "edge", label: "Edge length", value: "edge", unit: "cm" },
    { id: "volume", label: "Volume", value: "volume", unit: "cm³", decimals: 2 }],
  controls: [{ kind: "range", parameter: "edge" }],
  nodes: [
    { id: "platform", kind: "box", position: [0, -2.13, 0], size: [5.8, .26, 5.2], bevel: .05, color: "#2c405c" },
    { id: "solid", kind: "box", position: [0, "edge/2-2", 0], size: ["edge", "edge", "edge"], bevel: .02, color: "#257fb6", material: "metal" },
    { id: "curve", kind: "graph", binding: { value: "volume", input: "edge" }, cursor: { parameter: "edge", draggable: true },
      label: "Cube volume by edge length", xDomain: [1, 4], yDomain: [0, 70], xLabel: "Edge (cm)", yLabel: "Volume (cm³)", color: "#267da5" },
  ],
};

export const calibrationScene = {
  v: 1, title: "Calibrate a sensor",
  description: "Adjust the gain so an input of 4 produces an output of 8.",
  presentation: { mode: "2d", theme: "technical", viewBox: [-6, -4, 12, 8] },
  nodes: [
    { id: "response", kind: "graph", expression: "gain*x", position: [0, 0, 0], size: [10, 5.8, 1],
      xDomain: [0, 6], yDomain: [0, 12], xLabel: "Input", yLabel: "Output", color: "#64dfcb" },
    { id: "target", kind: "sphere", position: [1.667, .967, 0], size: [.25, .25, 1], label: "Target", color: "#ffcd8b" },
  ],
  parameters: [{ id: "gain", label: "Gain", initial: 1, min: 0.5, max: 3, step: 0.25 }],
  controls: [{ kind: "range", parameter: "gain" }],
  goal: { prompt: "Set the gain, then check the response.", when: "gain === 2", success: "An input of 4 now produces 8.", hint: "Multiply 4 by the gain and compare the result with 8." },
};

const profile = (id, x, height, radius, slope, color, label, material, description) => {
  const ripple = "(1+0.07*sin(5*u)+0.04*cos(9*u))";
  const vertical = `${height}*(1-v)^${slope} - max(0,0.17-v)*${height}*1.9 + 0.06*v*(1-v)*sin(11*u)`;
  return {
    id, kind: "surface", position: [x, -.98, 0], label, description, material, color, selectable: true,
    uDomain: [0, Math.PI * 2], vDomain: [0, 1], segments: [60, 34],
    sample: [`${radius}*v*cos(u)*${ripple}`, vertical, `${radius}*v*sin(u)*${ripple}`],
  };
};

export const terrainScene = {
  v: 1, title: "Compare two volcanic profiles",
  description: "Orbit two schematic volumes to compare height and footprint. Both shapes use the same scene scale.",
  presentation: { mode: "3d", theme: "glass", cameraInteraction: "orbit", fallback: "projection",
    camera: { position: [6.8, 5.8, 10.1], target: [0, .35, 0] } },
  nodes: [
    { id: "ground", kind: "box", position: [0, -1.09, 0], size: [10, .2, 5.4], color: "#153943", material: "metal" },
    profile("wide", -2.26, 2.4, 2.05, 2.65, "#54dbc9", "Wide profile", "glass", "A broad footprint with gentler sides. This is a geometric model."),
    profile("narrow", 2.28, 1.94, 1.11, 1.27, "#e5aa54", "Narrow profile", "metal", "A smaller base with steeper sides. This is a geometric model."),
    { id: "edge", kind: "light", position: [-3, 5, 4], color: "#b8faed", intensity: 3 },
  ],
};

export const hingeScene = {
  v: 1, title: "Inspect the parts of a hinge",
  description: "Orbit the assembly and select the base, moving leaf or pivot pin.",
  presentation: { mode: "3d", theme: "technical", cameraInteraction: "orbit", fallback: "none",
    camera: { position: [3.1, 2.6, 4.1], target: [0, .2, 0] } },
  assets: [{ id: "hinge-assembly", kind: "model" }],
  nodes: [{ id: "assembly", kind: "model", asset: "hinge-assembly", label: "Hinge assembly", selectable: true,
    parts: [{ id: "base", name: "Base", label: "Base" }, { id: "leaf", name: "Leaf", label: "Moving leaf" },
      { id: "pin", name: "Pivot", label: "Pivot pin" }] }],
  timeline: [
    { title: "Start at the base", description: "The base attaches to a fixed support.", actions: [{ type: "select", node: "base" }] },
    { title: "Find the pivot", description: "The cylindrical pin defines the axis of rotation.", actions: [{ type: "select", node: "pin" }] },
    { title: "Inspect the leaf", description: "The leaf moves around the pivot.", actions: [{ type: "select", node: "leaf" }] },
  ],
};

export const atlasScene = {
  v: 1, title: "Inspect color in The Bedroom",
  description: "Select a painted region to compare the warm furniture with the cooler walls.",
  presentation: { mode: "2d", theme: "technical", viewBox: [-5.95, -4.25, 11.9, 8.5] },
  assets: [{ id: "bedroom", kind: "image" }],
  nodes: [
    { id: "picture", kind: "image", asset: "bedroom", size: [11.4, 8.12, 1] },
    { id: "wall", kind: "sphere", position: [-3.35, 2.36, 0], size: [.39, .39, 1], label: "Wall", color: "#a4ddff",
      selectable: true, description: "Cool lavender-blue fills the wall." },
    { id: "blanket", kind: "sphere", position: [3.2, -.57, 0], size: [.39, .39, 1], label: "Blanket", color: "#fd9c88",
      selectable: true, description: "A warm red patch stands out against the pale pillow and blue walls." },
    { id: "wood", kind: "sphere", position: [2.72, -2.43, 0], size: [.39, .39, 1], label: "Wood", color: "#f7ca72",
      selectable: true, description: "The bed frame uses a warm yellow-orange." },
  ],
};

const pin = anchor => ({ node: "board", anchor });
const terminal = anchor => ({ node: "supply", anchor });
const link = (from, to) => ({ from, to });
const supplyLead = link(terminal("positive"), pin("tp3"));
const feed = link(pin("tp8"), pin("a5"));
const ground = link(pin("j12"), pin("bn14"));
const returnLead = link(terminal("return"), pin("bn2"));
const holes = ["tp3", "tp8", "a5", "b5", "c5", "a6", "b12", "e12", "f12", "j12", "bn2", "bn14"];
const at = (socket, y) => [breadboardSocket(socket).position[0], y, breadboardSocket(socket).position[2]];
const mid = (a, b, y) => [(at(a, y)[0] + at(b, y)[0]) / 2, y, (at(a, y)[2] + at(b, y)[2]) / 2];

export const circuitScene = {
  v: 1, title: "Wire an LED on a breadboard",
  description: "Follow the 5 V supply through the rails, a 330 Ω resistor and the LED. The board has continuous rails and separate five-hole strips on either side of the center gap.",
  presentation: { mode: "3d", theme: "technical", connectionStyle: "wire", fallback: "none", camera: { position: [.82, 5.85, 5.38], target: [-.66, .05, 0] } },
  interactions: { connect: true },
  assets: [{ id: "breadboard-18", kind: "model" }],
  nodes: [
    { id: "board", kind: "model", asset: "breadboard-18", anchors: holes.map(id => ({ id, position: at(id, .14) })) },
    ...[[-1.74, "#3b7ea9"], [-1.18, "#c74742"], [1.18, "#c74742"], [1.74, "#3b7ea9"]].map(([z, color], i) => ({
      id: "rail-mark-" + i, kind: "path", points: [[-2.57, .146, z], [2.57, .146, z]], color, lineWidth: 2,
    })),
    ...[1, 5, 10, 15, 18].map(column => ({
      id: "column-" + column, kind: "text", position: [at("a" + column, .16)[0], .16, 1.11], text: String(column), color: "#302d28",
    })),
    { id: "supply", kind: "box", position: [-3.95, .15, .12], size: [1.72, .66, 1.96], color: "#384550", selectable: true,
      label: "DC bench supply", showLabel: false, description: "Red supplies +5 V. Blue is the return terminal.",
      anchors: [{ id: "positive", position: [.6, .355, -.48] }, { id: "return", position: [.6, .355, .48] }] },
    { id: "display", kind: "box", position: [-4.18, .49, -.23], size: [.95, .035, .66], color: "#091b26" },
    { id: "voltage", kind: "text", position: [-4.18, .56, -.23], text: "5.00 V", color: "#bcf4ed" },
    { id: "positive-jack", kind: "cylinder", position: [-3.35, .49, -.36], size: [.27, .065, .27], color: "#c33f38" },
    { id: "return-jack", kind: "cylinder", position: [-3.35, .49, .6], size: [.27, .065, .27], color: "#427f9c" },
    { id: "resistor-leads", kind: "path", points: [at("b5", .14), at("b5", .36), at("b12", .36), at("b12", .14)], color: "#a49e90", lineWidth: 2 },
    { id: "resistor", kind: "cylinder", position: mid("b5", "b12", .36), size: [.2, .78, .2], rotation: [0, 0, 90],
      color: "#d7b175", selectable: true, label: "330 Ω resistor", showLabel: false, description: "One lead enters the upper strip at column 5. The other enters the upper strip at column 12." },
    ...["#ed793e", "#ed793e", "#69472f", "#c79a48"].map((color, i) => ({
      id: "resistor-band-" + i, kind: "cylinder", position: [mid("b5", "b12", .36)[0] + (i - 1.5) * .145, .36, at("b5", .36)[2]],
      size: [.205, .055, .205], rotation: [0, 0, 90], color,
    })),
    { id: "led-anode-leg", kind: "path", points: [at("e12", .14), at("e12", .4), mid("e12", "f12", .43)], color: "#acaba5", lineWidth: 2 },
    { id: "led-cathode-leg", kind: "path", points: [at("f12", .14), at("f12", .36), mid("f12", "e12", .41)], color: "#acaba5", lineWidth: 2 },
    { id: "diode", kind: "sphere", position: mid("e12", "f12", .53), size: [.43, .47, .43], material: "glass", color: "#b83538",
      selectable: true, label: "Red LED", showLabel: false, description: "The anode is in the upper strip at E12. The cathode is on the other side of the gap at F12." },
    { id: "glow", kind: "sphere", position: mid("e12", "f12", .55), size: [.35, .37, .35], material: "emissive", color: "#ff5142", visible: "lit" },
    { id: "glow-light", kind: "light", position: mid("e12", "f12", .56), color: "#ff5142", intensity: "lit*2.7" },
  ],
  conductorGroups: breadboardConductors("board", holes),
  allowedConnections: [supplyLead, feed, ground, returnLead, link(pin("tp8"), pin("c5")), link(pin("tp8"), pin("a6")), link(pin("tp8"), pin("bn14"))],
  connectionSignals: [
    { id: "inputLive", edges: [link(terminal("positive"), pin("b5"))] },
    { id: "diodeFed", edges: [link(pin("b12"), pin("e12"))] },
    { id: "hasReturn", edges: [link(pin("f12"), terminal("return"))] },
    { id: "shorted", edges: [link(terminal("positive"), terminal("return"))] },
  ],
  derived: [{ id: "lit", expression: "inputLive && diodeFed && hasReturn && !shorted" }],
  timeline: [
    { title: "Power the rails", description: "Connect the two supply terminals to separate rails.", actions: [{ type: "connect", ...supplyLead }, { type: "connect", ...returnLead }] },
    { title: "Feed the resistor", description: "A5 and B5 share a conductive strip. The resistor feeds the anode through the strip at column 12.", actions: [{ type: "connect", ...feed }] },
    { title: "Close the return", description: "J12 and F12 share the lower strip. Returning that strip to the negative rail completes the circuit.", actions: [{ type: "connect", ...ground }] },
  ],
};
