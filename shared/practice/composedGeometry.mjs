import { angleBetween, applyDerived, evaluateExpression, isSceneNumber, jointFrame,
  readCurve, readPose, rotateByQuaternion } from "./composedMath.mjs";
import { resolveScale } from "./composedScales.mjs";

const origin = [0, 0, 0];
const radians = Math.PI / 180;
const axes = { x: 0, y: 1, z: 2 };

export function toWorld(transform, coordinate) {
  if (!transform) return coordinate;
  const [rx, ry, rz] = transform.rotate.map(angle => angle * radians);
  const [x0, y0, z0] = coordinate.map((n, i) => n * transform.size[i]);
  const x1 = x0 * Math.cos(rz) - y0 * Math.sin(rz), y1 = x0 * Math.sin(rz) + y0 * Math.cos(rz);
  const x2 = x1 * Math.cos(ry) + z0 * Math.sin(ry), z1 = -x1 * Math.sin(ry) + z0 * Math.cos(ry);
  const y2 = y1 * Math.cos(rx) - z1 * Math.sin(rx), z2 = y1 * Math.sin(rx) + z1 * Math.cos(rx);
  const local = [x2, y2, z2];
  const point = transform.alignment ? rotateByQuaternion(local, transform.alignment) : local;
  return toWorld(transform.parent, point.map((value, axis) => value + transform.at[axis]));
}

function resolveMarks(marks, person, values, material) {
  const shapes = new Map();
  const read = expression => evaluateExpression(expression, values);
  const vector = items => items.map(read);
  for (const mark of marks) {
    const parent = shapes.get(mark.parent);
    const joint = mark.along && person ? jointFrame(...mark.along.map(name => person.joints[name])) : undefined;
    const offset = joint?.offset ?? (mark.joint ? person?.joints[mark.joint] : undefined) ?? origin;
    const local = vector(mark.at);
    const at = (joint ? rotateByQuaternion(local, joint.quaternion) : local).map((value, i) => value + offset[i]);
    const rotate = vector(mark.rotate), size = vector(mark.size);
    const scale = mark.scale && resolveScale(mark.scale, read);
    const points = scale ? scale.ticks.map(tick => tick.point) : mark.curve ? readCurve(mark.curve, values) : mark.points?.map(vector);
    const visible = read(mark.show), radius = read(mark.radius ?? 1);
    const endRadius = read(mark.endRadius ?? 1), depth = read(mark.depth ?? 1);
    const opacity = mark.opacity === undefined ? undefined : read(mark.opacity);
    const textScale = mark.textScale === undefined ? undefined : read(mark.textScale);
    const available = (!mark.joint || Boolean(person)) && (!mark.along || Boolean(joint));
    const valid = [visible, radius, endRadius, depth, ...at, ...rotate, ...size, opacity ?? 1, textScale ?? 1].every(isSceneNumber) &&
      (!mark.scale || Boolean(scale)) && (!points || points.every(point => point.every(isSceneNumber)));
    const solid = mark.shape === "tube" ? radius > 0 && endRadius > 0
      : mark.shape === "extrude" ? depth > 0 : mark.shape !== "lathe" || points.every(([r]) => r >= 0);
    const show = valid && solid && available && Boolean(visible) && parent?.show !== false;
    shapes.set(mark.id, { ...mark, material: mark.material ?? parent?.material ?? material,
      alignment: joint?.quaternion, parent, at, rotate, size, points, scale, show, valid,
      available: valid && solid && available && parent?.available !== false, radius, endRadius, depth, opacity, textScale });
  }
  return shapes;
}

const length = (a, b) => Math.hypot(...b.map((value, i) => value - a[i]));

function pathLength(points) {
  return points.slice(1).reduce((total, point, index) => total + length(points[index], point), 0);
}

function cross([x, y, z], [a, b, c]) {
  return [y * c - z * b, z * a - x * c, x * b - y * a];
}

function intersects(a, b, c, d) {
  const tolerance = 1e-10;
  const side = ([x, y], [u, v], [i, j]) => {
    const turn = (u - x) * (j - y) - (v - y) * (i - x);
    return Math.abs(turn) <= tolerance ? 0 : Math.sign(turn);
  };
  const touches = (p, q, r) => p.every((n, i) => r[i] >= Math.min(n, q[i]) - tolerance && r[i] <= Math.max(n, q[i]) + tolerance);
  const ac = side(a, b, c), ad = side(a, b, d), ca = side(c, d, a), cb = side(c, d, b);
  return ac * ad < 0 && ca * cb < 0 ||
    ac === 0 && touches(a, b, c) || ad === 0 && touches(a, b, d) ||
    ca === 0 && touches(c, d, a) || cb === 0 && touches(c, d, b);
}

function polygonArea(points) {
  const offsets = points.map(point => point.map((n, i) => n - points[0][i]));
  if (offsets.at(-1).every(n => n === 0)) offsets.pop();
  const span = Math.max(...offsets.map(point => Math.hypot(...point)));
  if (span === 0) return 0;
  const relative = offsets.map(point => point.map(value => value / span));
  const normal = [0, 0, 0];
  for (let i = 2; i < relative.length; i++) {
    cross(relative[i - 1], relative[i]).forEach((value, i) => { normal[i] += value; });
  }
  const magnitude = Math.hypot(...normal);
  // A crossing can cancel the signed area without collapsing the outline to a line.
  if (magnitude < 1e-10) {
    const baseline = relative.find(point => Math.hypot(...point) > 1e-10);
    return relative.some(point => Math.hypot(...cross(baseline, point)) > 1e-10) ? NaN : 0;
  }
  const axis = normal.reduce((best, value, i) => Math.abs(value) > Math.abs(normal[best]) ? i : best, 0);
  const projected = relative.map(point => point.filter((_, i) => i !== axis));
  for (let i = 0; i < projected.length; i++) {
    for (let j = i + 2; j < projected.length; j++) {
      if (i === 0 && j === projected.length - 1) continue;
      if (intersects(projected[i], projected[i + 1], projected[j], projected[(j + 1) % projected.length])) return NaN;
    }
  }
  return magnitude * span ** 2 / 2;
}

function readAnchor(shapes, anchor, values) {
  const mark = shapes.get(typeof anchor === "string" ? anchor : anchor[0]);
  if (!mark?.available) return {};
  let point = origin;
  if (Array.isArray(anchor)) {
    if (anchor.length === 2) {
      const index = evaluateExpression(anchor[1], values);
      if (!Number.isInteger(index)) return {};
      point = mark.points?.[index];
    } else point = anchor.slice(1);
  }
  return { point: point && toWorld(mark, point), show: mark.show };
}

function planarAngle([a, vertex, c], axis) {
  const i = (axis + 1) % 3, j = (axis + 2) % 3;
  const x = a[i] - vertex[i], y = a[j] - vertex[j];
  const u = c[i] - vertex[i], v = c[j] - vertex[j];
  if (Math.hypot(x, y) * Math.hypot(u, v) <= 1e-8) return NaN;
  return (Math.atan2(x * v - y * u, x * u + y * v) / radians + 360) % 360;
}

function angleArc([a, vertex, c], axis, degrees) {
  const first = a.map((n, i) => n - vertex[i]), second = c.map((n, i) => n - vertex[i]);
  const normal = axis === undefined ? cross(first, second) : origin.map((_, i) => Number(i === axis));
  const depth = Math.hypot(...normal), length = Math.hypot(...first);
  if (depth < 1e-8 || degrees < .1) return [];
  const along = first.map(n => n / length), across = cross(normal.map(n => n / depth), along);
  const radius = Math.min(length, Math.hypot(...second)) * .28;
  const count = Math.max(2, Math.ceil(degrees / 12));
  return Array.from({ length: count + 1 }, (_, step) => {
    const theta = degrees * radians * step / count;
    return vertex.map((n, i) => n + radius * (along[i] * Math.cos(theta) + across[i] * Math.sin(theta)));
  });
}

function applyMeasurements(measures, shapes, values) {
  const guides = [];
  for (const measure of measures) {
    let value = NaN;
    if (measure.mark) {
      const mark = shapes.get(measure.mark);
      if (mark?.available) {
        const points = mark.points.map(point => toWorld(mark, point));
        value = measure.kind === "area" ? polygonArea(points) : pathLength(points);
      }
    } else {
      const anchors = measure.anchors.map(anchor => readAnchor(shapes, anchor, values));
      const points = anchors.map(({ point }) => point);
      if (points.every(point => point?.every(isSceneNumber))) {
        const [a, b, c] = points;
        const axis = axes[measure.axis];
        if (measure.kind === "angle") {
          if (axis !== undefined) {
            for (const index of [0, 2]) points[index] = points[index].map((n, i) => i === axis ? b[axis] : n);
          }
          value = axis === undefined ? angleBetween(a, b, c) : planarAngle(points, axis);
        } else if (measure.kind === "distance") value = length(a, b);
        else {
          value = b[axis] - a[axis];
          points[1] = a.map((coordinate, i) => i === axis ? b[i] : coordinate);
        }
        if (measure.guide && isSceneNumber(value) && anchors.every(({ show }) => show)) {
          guides.push({ id: measure.id, points, arc: measure.kind === "angle" ? angleArc(points, axis, value) : [] });
        }
      }
    }
    values[measure.id] = value;
  }
  return guides;
}

// Drawings, readings and answer checks all resolve against the same physical state.
export function resolveSceneGeometry({ derived, rig, marks, measures = [], material }, values, draw = true) {
  applyDerived(values, derived);
  const person = readPose(rig, values);
  if (!draw && !measures.length) return;
  const shapes = resolveMarks(marks, person, values, material);
  const guides = applyMeasurements(measures, shapes, values);
  return { figures: [...shapes.values()], person, guides };
}
