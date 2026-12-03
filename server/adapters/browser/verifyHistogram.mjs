import { maxHistogramBins } from "../../../shared/contracts/sceneSpec.ts";
import { createSceneState } from "../../../shared/practice/scene/state.ts";

const timeout = 3500;
const paint = locator => locator.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const snapshot = root => root.evaluate(node => node.getSceneState?.());
const close = (actual, expected, tolerance = 1e-8) => Number.isFinite(actual) && Number.isFinite(expected) &&
  Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(actual), Math.abs(expected));

function expectation(spec, chart, state) {
  const { histogram, xDomain: [low, high] } = chart;
  const width = typeof histogram.binWidth === "string" ? state.values[histogram.binWidth] : histogram.binWidth;
  const span = (high - low) / width;
  const count = close(span, Math.round(span), 1e-13) ? Math.round(span) : Math.ceil(span);
  if (!Number.isFinite(width) || width <= 0 || count < 1 || count > maxHistogramBins) {
    throw new Error("Choose histogram bin widths that give a readable number of real intervals.");
  }
  const bins = Array.from({ length: count }, (_, index) => ({
    lower: low + width * index,
    upper: index === count - 1 ? high : low + width * (index + 1),
    final: index === count - 1,
  }));
  const engine = createSceneState(spec, state);
  const median = values => (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) / 2;
  const groups = histogram.groups.map(group => {
    const values = group.values.map(source => engine.evaluate(source)).filter(Number.isFinite).sort((a, b) => a - b);
    const members = bins.map(() => []);
    let outside = 0;
    for (const value of values) {
      if (value < low || value > high) { outside++; continue; }
      const position = (value - low) / width;
      const index = close(position, Math.round(position), 1e-13) ? Math.round(position) : Math.floor(position);
      members[Math.min(count - 1, index)].push(value);
    }
    const lower = values.slice(0, Math.floor(values.length / 2));
    const upper = values.slice(Math.ceil(values.length / 2));
    const stats = {
      mean: values.length ? values.reduce((total, value) => total + value, 0) / values.length : null,
      median: values.length ? median(values) : null,
      range: values.length ? values.at(-1) - values[0] : null,
      iqr: lower.length ? median(upper) - median(lower) : null,
    };
    return { id: group.id, label: group.label, members, stats, outside, unavailable: group.values.length - values.length };
  });
  const maximum = Math.max(chart.yDomain[1], ...groups.flatMap(group => group.members.map(bin => bin.length)));
  return { bins, groups, low, high, maximum };
}

async function verifyBars(plot, chart, expected) {
  const figure = await plot.evaluate(element => {
    const frame = element.parentElement.querySelector(`rect[data-histogram-bounds="${element.dataset.sceneHistogram}"]`);
    const bounds = node => ({ x: node.x.baseVal.value, width: node.width.baseVal.value, height: node.height.baseVal.value });
    return { axis: frame && { ...bounds(frame), ...frame.dataset },
      groups: [...element.querySelectorAll("[data-histogram-group]")].map(group => ({
        id: group.dataset.histogramGroup,
        bars: [...group.querySelectorAll("rect[data-histogram-bin]")].map(bar => {
          const style = getComputedStyle(bar);
          const rect = bar.getBoundingClientRect();
          return { ...bounds(bar), ...bar.dataset, final: bar.hasAttribute("data-bin-final"),
            painted: rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && Number(style.opacity) > 0 };
        }),
      })) };
  });
  const { axis, groups } = figure;
  const { bins, low, high, maximum } = expected;
  if (!(axis?.width > 0) || !(axis.height > 0) || !close(Number(axis.xMin), low) || !close(Number(axis.xMax), high) ||
      !close(Number(axis.yMin), 0) || !close(Number(axis.yMax), maximum) || groups.length !== expected.groups.length) {
    throw new Error(`Show ${chart.id} on continuous interval and count axes with room for its observations.`);
  }
  for (const { id, members } of expected.groups) {
    const bars = groups.find(group => group.id === id)?.bars;
    if (bars?.length !== bins.length) throw new Error(`Draw each interval for the histogram group ${id}.`);
    for (const [index, { lower, upper, final }] of bins.entries()) {
      const bar = bars[index];
      const count = members[index].length;
      if (bar.histogramBin !== String(index) || !close(Number(bar.binLower), lower) || !close(Number(bar.binUpper), upper) ||
          bar.binCount !== String(count) || final !== bar.final) {
        throw new Error(`Histogram group ${id} must use the true intervals and counts, including the final upper endpoint.`);
      }
      if (!close((bar.x - axis.x) / axis.width, (lower - low) / (high - low), 1e-6) ||
          !close(bar.width / axis.width, (upper - lower) / (high - low), 1e-6) ||
          (count ? !bar.painted || !close(bar.height / axis.height, count / maximum, 1e-6) : bar.height > 1e-7)) {
        throw new Error(`The rendered bars in ${id} must meet at their interval boundaries and have heights proportional to counts.`);
      }
    }
  }
}

async function verifyInspection(panel, expected, index, { summary, unit }, formats) {
  const reportsMissing = expected.groups.some(group => group.outside || group.unavailable);
  const inspection = await panel.evaluate((element, { summary, reportsMissing }) => {
    const plot = element.closest("[data-vulkan-scene]").querySelector(
      `[data-scene-histogram="${CSS.escape(element.dataset.histogramInspector)}"]`);
    const active = plot?.querySelector("[data-histogram-hit][data-histogram-active]");
    const bounds = active?.getBoundingClientRect();
    const style = active && getComputedStyle(active);
    const select = element.querySelector("select");
    return {
      current: element.dataset.histogramSelection,
      selected: [...(plot?.querySelectorAll("rect[data-histogram-bin][data-chart-current]") ?? [])].map(bar => bar.dataset.histogramBin),
      highlight: bounds?.width > 0 && bounds.height > 0 && style.visibility !== "hidden" && Number(style.fillOpacity) > 0 ?
        active.dataset.histogramHit : null,
      value: select?.value,
      choices: Array.from(select?.options ?? [], option => ({ value: option.value, text: option.textContent.trim() })),
      readings: [...element.querySelectorAll("[data-histogram-reading]")].map(row => ({
        id: row.dataset.histogramReading, count: row.dataset.histogramCount, visible: row.getClientRects().length > 0,
        text: row.querySelector("p span")?.textContent?.trim(),
        values: [...row.querySelectorAll("[data-histogram-value]")].map(chip => ({ value: Number(chip.dataset.histogramValue),
          visible: chip.getClientRects().length > 0, text: chip.textContent.trim() })),
      })),
      summaryRows: summary && [...element.querySelectorAll("[data-histogram-summary]")].map(row => ({
        id: row.dataset.histogramSummary,
        values: Object.fromEntries([...row.querySelectorAll("[data-histogram-stat]")].map(item => [item.dataset.histogramStat, {
          value: item.dataset.value, visible: item.getClientRects().length > 0, text: item.textContent.trim(),
        }])),
      })),
      notice: reportsMissing ? element.innerText : "",
    };
  }, { summary, reportsMissing });
  const { current, selected, highlight, value, choices, readings, summaryRows, notice } = inspection;
  if (!Number.isInteger(index) || !expected.bins[index] || current !== String(index) ||
      value !== current || highlight !== current || !selected.length || selected.some(value => value !== current)) {
    throw new Error("Selecting an interval must highlight it on the histogram and update the inspection panel.");
  }
  if (choices.length !== expected.bins.length || expected.bins.some(({ lower, upper, final }, index) => {
    const interval = `[${formats.observation.format(lower)}, ${formats.observation.format(upper)}${final ? "]" : ")"}`;
    return choices[index].value !== String(index) || !choices[index].text.startsWith(interval);
  })) throw new Error("Make each histogram interval available in the selector with its exact endpoint notation.");
  if (readings.length !== expected.groups.length) throw new Error("Show the inspected count and contributing observations for each histogram group.");
  for (const { id, label, members, stats, outside, unavailable } of expected.groups) {
    const row = readings.find(reading => reading.id === id);
    const values = row?.values.sort((a, b) => a.value - b.value);
    const count = members[index].length;
    if (!row?.visible || row.count !== String(count) || row.text !== `${count} ${count === 1 ? "reading" : "readings"}` ||
        values.length !== count || values.some(({ value, visible, text }, position) => !visible ||
          !close(value, members[index][position]) || text !== formats.observation.format(members[index][position]))) {
      throw new Error(`Inspecting a bin in ${id} must show its count and every contributing value, including duplicates.`);
    }
    if ((outside && !notice.includes(`${label}: ${outside} outside the chart's range.`)) ||
        (unavailable && !notice.includes(`${label}: ${unavailable} unavailable.`))) {
      throw new Error(`Explain which observations in ${id} could not be plotted.`);
    }
    if (summary) {
      const row = summaryRows.find(row => row.id === id);
      const missing = Object.entries(stats).some(([stat, value]) => {
        const displayed = row?.values[stat];
        if (!displayed?.visible) return true;
        if (value === null) return displayed.value !== undefined || displayed.text !== "—";
        const text = `${formats.summary.format(value)}${unit ? ` ${unit}` : ""}`;
        return displayed.text !== text || displayed.value === undefined || !close(Number(displayed.value), value);
      });
      if (missing) {
        throw new Error(`Report the actual mean, median, range and interquartile range for histogram group ${id}.`);
      }
    }
  }
}

export async function verifyHistogram(scene, spec, chart, signal) {
  signal.throwIfAborted();
  // Reuse the mounted frame across the chart's pointer, keyboard, and DOM checks.
  const handle = await scene.elementHandle({ timeout });
  const frame = await handle.ownerFrame();
  await handle.dispose();
  if (!frame) throw new Error("The histogram's browser frame is unavailable.");
  const root = frame.locator("#vulkan-scene-root");
  const { id, histogram } = chart;
  const plot = root.locator(`[data-scene-histogram="${id}"]`);
  const panel = root.locator(`[data-histogram-inspector="${id}"]`);
  const select = panel.locator(`#scene-histogram-${id}`);
  if (!await plot.isVisible() || !await panel.isVisible() || !await select.isVisible() || !await select.isEnabled({ timeout })) {
    throw new Error(`Keep the histogram ${id} and its interval selector visible and available.`);
  }
  const before = await snapshot(root);
  const expected = expectation(spec, chart, before);
  const locale = await panel.evaluate(() => new Intl.NumberFormat().resolvedOptions().locale);
  const formats = {
    observation: new Intl.NumberFormat(locale, { maximumSignificantDigits: 12 }),
    // The compact summary rounds the display. The numeric value is checked independently above.
    summary: new Intl.NumberFormat(locale, { maximumSignificantDigits: 6 }),
  };
  await verifyBars(plot, chart, expected);
  async function inspectOption(index, bins = expected) {
    await select.selectOption(String(index), { timeout });
    await paint(plot);
    await verifyInspection(panel, bins, index, histogram, formats);
  }
  const populated = expected.bins.flatMap((_, index) => expected.groups.some(group => group.members[index].length) ? [index] : []);
  if (!populated.length) throw new Error(`Show at least one contributing observation in histogram ${id}.`);
  const current = Number(await select.inputValue({ timeout }));
  const target = populated.find(index => index !== current) ?? populated[0];
  if (target === current && expected.bins.length > 1) await inspectOption(target === 0 ? expected.bins.length - 1 : 0);
  const bar = plot.locator(`rect[data-histogram-bin="${target}"]:not([data-bin-count="0"])`).last();
  await bar.scrollIntoViewIfNeeded({ timeout });
  const box = await bar.boundingBox({ timeout });
  if (!box || !box.width || !box.height) throw new Error(`Make the populated histogram intervals in ${id} directly clickable.`);
  await root.page().mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await paint(plot);
  await verifyInspection(panel, expected, target, histogram, formats);
  await inspectOption(target === 0 ? expected.bins.length - 1 : 0);

  if (typeof histogram.binWidth !== "string") return null;
  const parameter = histogram.binWidth;
  const knob = root.locator(`#scene-parameter-${parameter}`);
  if (!await knob.isVisible() || !await knob.isEnabled({ timeout })) throw new Error(`Expose the width control for histogram ${id}.`);
  for (const key of ["Home", "End"]) {
    signal.throwIfAborted();
    await knob.press(key, { timeout });
    const updated = await snapshot(root);
    if (updated.values[parameter] === before.values[parameter]) continue;
    await paint(plot);
    const rebinned = expectation(spec, chart, updated);
    if (JSON.stringify(rebinned.bins) === JSON.stringify(expected.bins)) continue;
    await verifyBars(plot, chart, rebinned);
    await inspectOption(rebinned.bins.length - 1, rebinned);
    await root.locator("#scene-reset").click({ timeout });
    await paint(plot);
    await verifyBars(plot, chart, expected);
    return parameter;
  }
  throw new Error(`Changing ${parameter} must actually rebuild the histogram intervals in ${id}.`);
}
