import { maxHistogramBins, type SceneExpression, type SceneNode } from "../../contracts/sceneSpec.ts";

type DataChart = Extract<SceneNode, { kind: "data-chart" }>;
type Histogram = NonNullable<DataChart["histogram"]>;
type Evaluate = (value: SceneExpression) => number;

function snapInteger(value: number) {
  const nearest = Math.round(value);
  return Math.abs(value - nearest) <= Number.EPSILON * 8 * Math.max(1, Math.abs(value)) ? nearest : value;
}

function median(sorted: readonly number[]) {
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function histogramSummary(values: readonly number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  // Quartiles are the medians of the two halves, excluding the middle observation for odd sample sizes.
  const lower = sorted.slice(0, middle);
  const upper = sorted.slice(middle + sorted.length % 2);
  return {
    mean: sorted.reduce((sum, value) => sum + value, 0) / sorted.length,
    median: median(sorted),
    range: sorted.at(-1)! - sorted[0],
    iqr: lower.length ? median(upper) - median(lower) : null,
  };
}

export function histogramData(config: Histogram, [min, max]: DataChart["xDomain"], evaluate: Evaluate) {
  const width = evaluate(config.binWidth);
  const count = Math.ceil(snapInteger((max - min) / width));
  if (!Number.isFinite(width) || width <= 0 || count < 1 || count > maxHistogramBins) return null;
  const bins = Array.from({ length: count }, (_, index) => ({
    lower: min + index * width,
    upper: index === count - 1 ? max : min + (index + 1) * width,
    final: index === count - 1,
  }));
  let maxCount = 0;
  const groups = config.groups.map(({ id, label, color, values }) => {
    const readings = values.map(evaluate).filter(Number.isFinite);
    const members = bins.map((): number[] => []);
    let outside = 0;
    for (const value of readings) {
      if (value < min || value > max) {
        outside++;
        continue;
      }
      const bin = Math.min(count - 1, Math.floor(snapInteger((value - min) / width)));
      const readingsInBin = members[bin];
      readingsInBin.push(value);
      maxCount = Math.max(maxCount, readingsInBin.length);
    }
    return {
      id, label, color, members, outside, unavailable: values.length - readings.length,
      summary: config.summary ? histogramSummary(readings) : null,
    };
  });
  return { bins, groups, maxCount };
}

const numeric = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 12 });
export const histogramNumber = (value: number) => numeric.format(value);

export function histogramInterval({ lower, upper, final }: { lower: number; upper: number; final: boolean }, unit?: string) {
  return `[${histogramNumber(lower)}, ${histogramNumber(upper)}${final ? "]" : ")"}${unit ? ` ${unit}` : ""}`;
}
