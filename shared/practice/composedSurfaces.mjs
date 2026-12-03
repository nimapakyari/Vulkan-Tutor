const turn = Math.PI * 2;

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function unit(point) {
  const magnitude = Math.hypot(...point);
  return magnitude > 1e-8 ? point.map(value => value / magnitude) : [0, 0, 0];
}


export function polygonPlane(points) {
  const relative = points.map(point => point.map((value, axis) => value - points[0][axis]));
  const normal = relative.reduce((accumulator, point, index) => {
    const next = relative[(index + 1) % relative.length];
    const face = cross(point, next);
    return accumulator.map((value, axis) => value + face[axis]);
  }, [0, 0, 0]);
  const normalized = unit(normal);
  if (!Math.hypot(...normalized)) return { planar: true, coordinates: [] };
  const major = normalized.reduce((best, value, axis) => Math.abs(value) > Math.abs(normalized[best]) ? axis : best, 0);
  const span = Math.max(1, ...relative.map(point => Math.hypot(...point)));
  return {
    planar: relative.every(point => Math.abs(point.reduce((sum, value, axis) => sum + value * normalized[axis], 0)) <= span * 1e-6),
    coordinates: relative.map(point => point.filter((_, axis) => axis !== major)),
  };
}

export const solidShapes = new Set(["lathe", "extrude", "tube"]);

export function surfaceRings(mark, resolution = 24) {
  const { points, radius, endRadius, depth } = mark;
  if (mark.shape === "extrude") {
    return { rings: [-depth / 2, depth / 2].map(z => points.map(([x, y]) => [x, y, z])), cap: true };
  }
  if (mark.shape === "lathe") {
    return { rings: points.map(([r, y]) =>
      Array.from({ length: resolution }, (_, i) => [r * Math.cos(turn * i / resolution), y, r * Math.sin(turn * i / resolution)])) };
  }

  let previousTangent, previousNormal;
  const rings = points.map((point, index) => {
    const before = points[Math.max(0, index - 1)];
    const after = points[Math.min(points.length - 1, index + 1)];
    let tangent = unit(after.map((value, axis) => value - before[axis]));
    if (!Math.hypot(...tangent)) tangent = previousTangent ?? [0, 1, 0];
    const alignment = previousNormal?.reduce((dot, n, axis) => dot + n * tangent[axis], 0);
    const stable = Math.abs(tangent[0]) < .8 ? [1, 0, 0] : [0, 1, 0];
    const normal = previousNormal && Math.abs(alignment) < .98
      ? unit(previousNormal.map((value, axis) => value - alignment * tangent[axis]))
      : unit(cross(stable, tangent));
    previousTangent = tangent;
    previousNormal = normal;
    const binormal = cross(tangent, normal);
    const thickness = radius + (endRadius - radius) * index / (points.length - 1);
    return Array.from({ length: resolution }, (_, i) => {
      const angle = turn * i / resolution;
      return point.map((value, axis) => value + thickness * (Math.cos(angle) * normal[axis] + Math.sin(angle) * binormal[axis]));
    });
  });
  return { rings, cap: true };
}

export function surfaceSides(rings) {
  const count = rings[0].length;
  return rings.slice(1).flatMap((ring, row) => ring.map((_, column) => {
    const next = (column + 1) % count;
    return [row * count + column, (row + 1) * count + column, (row + 1) * count + next, row * count + next];
  }));
}
