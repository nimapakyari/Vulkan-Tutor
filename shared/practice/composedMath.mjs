export function evaluateExpression(code, state) {
  if (typeof code === "number") return code;
  const [op, a, b, c] = code;
  if (op === "read") return state[a];
  const x = evaluateExpression(a, state);
  if (op === "if") return evaluateExpression(x ? b : c, state);
  if (op === "&&") return x ? evaluateExpression(b, state) : x;
  if (op === "||") return x || evaluateExpression(b, state);
  if (op === "neg") return -x;
  if (op === "!") return Number(!x);
  if (op === "sin") return Math.sin(x);
  if (op === "cos") return Math.cos(x);
  if (op === "abs") return Math.abs(x);
  if (op === "sqrt") return Math.sqrt(x);
  if (op === "round") return Math.round(x);
  if (op === "floor") return Math.floor(x);
  if (op === "ceil") return Math.ceil(x);
  const y = evaluateExpression(b, state);
  switch (op) {
    case "+": return x + y;
    case "-": return x - y;
    case "*": return x * y;
    case "/": return x / y;
    case "%": return x % y;
    case "**": return x ** y;
    case "<": return Number(x < y);
    case "<=": return Number(x <= y);
    case ">": return Number(x > y);
    case ">=": return Number(x >= y);
    case "===": return Number(x === y);
    case "!==": return Number(x !== y);
    case "min": return Math.min(x, y);
    case "max": return Math.max(x, y);
    case "hypot": return Math.hypot(x, y);
    case "atan2": return Math.atan2(x, y);
    case "clamp": return Math.min(Math.max(x, y), evaluateExpression(c, state));
    case "mix": return x + (y - x) * evaluateExpression(c, state);
    default: throw new Error("Unknown scene operation.");
  }
}

export function initialState(controls, initial = []) {
  const values = Object.assign(Object.create(null), Object.fromEntries(initial));
  const trails = new Map();
  for (const control of controls) {
    if (control.type === "action") continue;
    if (control.type === "pad") {
      values[control.id + "X"] = control.start[0];
      values[control.id + "Y"] = control.start[1];
      values[control.id + "Steps"] = 0;
      values[control.id + "Length"] = 0;
      trails.set(control.id, [control.start]);
    } else {
      values[control.id] = control.type === "choice" ? control.options[control.start].value : control.start;
    }
  }
  return { values, trails };
}

export function movePad(scene, control, x, y, extent) {
  const bound = Math.floor((extent + 1e-8) / control.step);
  const snap = n => Number((Math.min(bound, Math.max(-bound, Math.round(n / control.step))) * control.step).toFixed(4));
  const next = [snap(x), snap(y)];
  const { values, trails } = scene;
  const old = [values[control.id + "X"], values[control.id + "Y"]];
  if (next.every((n, i) => n === old[i])) return;
  const trail = trails.get(control.id);
  if (control.trace && trail.length >= 65) return;
  values[control.id + "X"] = next[0];
  values[control.id + "Y"] = next[1];
  if (!control.trace) return;
  trail.push(next);
  values[control.id + "Steps"] += 1;
  values[control.id + "Length"] += Math.hypot(next[0] - old[0], next[1] - old[1]);
}

export function applyAction(values, assignments) {
  const result = assignments.map(([name, expression]) => [name, evaluateExpression(expression, values)]);
  if (result.some(([, value]) => !Number.isFinite(value) || Math.abs(value) > 1e7)) return false;
  for (const [name, value] of result) values[name] = value;
  return true;
}

export const padDirection = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] };

export function applyDerived(values, derived) {
  for (const [key, expression] of derived) values[key] = evaluateExpression(expression, values);
}

export function readPose(rig, values) {
  if (!rig) return;
  const position = rig.drive ? values[rig.drive] : 0;
  const frame = Number.isFinite(position) ? Math.min(rig.frames.length - 1, Math.max(0, position)) : 0;
  const base = Math.floor(frame);
  const fraction = frame - base;
  const next = rig.frames[Math.min(base + 1, rig.frames.length - 1)];
  const read = expression => evaluateExpression(expression, values);
  const offset = rig.at.map(read);
  const joints = Object.fromEntries(Object.entries(rig.frames[base]).map(([name, point]) => {
    const first = point.map(read), end = next[name].map(read);
    return [name, first.map((n, i) => (n + (end[i] - n) * fraction) * rig.scale + offset[i])];
  }));
  if (Object.values(joints).some(point => point.some(value => !Number.isFinite(value) || Math.abs(value) > 1e7))) {
    for (const measure of rig.measures) values[measure.id] = NaN;
    return;
  }
  for (const measure of rig.measures) {
    const [a, b, c] = measure.joints.map(name => joints[name]);
    const towardA = a.map((n, i) => n - b[i]);
    if (!c) { values[measure.id] = Math.hypot(...towardA); continue; }
    const towardC = c.map((n, i) => n - b[i]);
    const denominator = Math.hypot(...towardA) * Math.hypot(...towardC);
    values[measure.id] = denominator > 1e-8
      ? Math.acos(Math.min(1, Math.max(-1, towardA.reduce((dot, n, i) => dot + n * towardC[i], 0) / denominator))) * 180 / Math.PI
      : NaN;
  }
  return { ...rig, joints };
}


export function readCurve(curve, values) {
  const local = Object.assign(Object.create(null), values);
  return Array.from({ length: curve.samples }, (_, index) => {
    local[curve.parameter] = curve.from + (curve.to - curve.from) * index / (curve.samples - 1);
    return curve.at.map(code => evaluateExpression(code, local));
  });
}
