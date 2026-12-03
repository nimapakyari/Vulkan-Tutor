import { isSceneNumber } from "./composedMath.mjs";

const radians = Math.PI / 180;
const interpolate = (a, b, ratio) => a.map((n, i) => n + (b[i] - n) * ratio);
export const choiceTargetKey = target => Array.isArray(target) ? target.join(":") : target;
export const scaleValue = (scale, index) => Number((scale.from + (scale.to - scale.from) * index / scale.divisions).toFixed(6));

export function resolveScale(scale, read) {
  const { kind, divisions, count, major, tick, side, labels } = scale;
  let base, tickAt;
  if (kind === "linear") {
    const start = scale.start.map(read), end = scale.end.map(read);
    const x = end[0] - start[0], y = end[1] - start[1], length = Math.hypot(x, y);
    if (![...start, ...end].every(isSceneNumber) || length < 1e-8 || Math.abs(start[2] - end[2]) > 1e-8) return;
    base = [start, end];
    tickAt = (ratio, offset) => {
      const point = interpolate(start, end, ratio);
      return { point, tip: [point[0] - y * offset / length, point[1] + x * offset / length, point[2]] };
    };
  } else {
    const radius = read(scale.radius);
    if (!isSceneNumber(radius) || radius <= 0 || (side < 0 && tick >= radius)) return;
    const direction = ratio => {
      const angle = (scale.startAngle + scale.sweep * ratio) * radians;
      return [Math.cos(angle), Math.sin(angle), 0];
    };
    const along = (ratio, length) => direction(ratio).map(n => n * length);
    const segments = Math.ceil(Math.abs(scale.sweep) / 5);
    base = Array.from({ length: segments + 1 }, (_, index) => along(index / segments, radius));
    tickAt = (ratio, length) => ({ point: along(ratio, radius), tip: along(ratio, radius + length) });
  }
  const ticks = Array.from({ length: count }, (_, index) => {
    const prominent = index % major === 0;
    const ratio = index / divisions;
    return { ...tickAt(ratio, (prominent ? tick : tick * .6) * side), prominent,
      label: labels && prominent ? String(scaleValue(scale, index)) : undefined };
  });
  return { base, ticks, labelSide: scale.labelSide };
}
