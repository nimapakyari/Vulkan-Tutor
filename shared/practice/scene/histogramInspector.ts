import type { SceneExpression, SceneNode } from "../../contracts/sceneSpec.ts";
import { histogramData, histogramInterval, histogramNumber } from "./histogram.ts";

type Chart = Extract<SceneNode, { kind: "data-chart" }>;
type Histogram = NonNullable<Chart["histogram"]>;
type Bin = NonNullable<ReturnType<typeof histogramData>>["bins"][number];
const statistics = [["mean", "Mean"], ["median", "Median"], ["range", "Range"], ["iqr", "IQR"]] as const;
const summaryNumber = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 6 });

export function mountHistogramInspector(
  node: Chart,
  config: Histogram,
  evaluate: (value: SceneExpression) => number,
  choose: (value: string) => void,
  signal: AbortSignal,
) {
  const element = document.createElement("div");
  element.className = "vk-scene-histogram-inspector";
  element.dataset.histogramInspector = node.id;
  const select = document.createElement("select");
  select.id = `scene-histogram-${node.id}`;
  const label = document.createElement("label");
  label.textContent = config.unit ? `Inspect bin (${config.unit})` : "Inspect bin";
  label.htmlFor = select.id;
  const control = document.createElement("div");
  control.className = "vk-scene-histogram-choice";
  control.append(label, select);
  const status = document.createElement("p");
  status.className = "screen-reader-only";
  status.setAttribute("role", "status");
  const notice = document.createElement("p");
  notice.className = "vk-scene-histogram-note";
  notice.hidden = true;
  const groups = document.createElement("div");
  groups.className = "vk-scene-histogram-groups";
  element.append(control, status, groups, notice);
  const rows = config.groups.map(group => {
    const row = document.createElement("div");
    row.className = "vk-scene-histogram-group";
    row.dataset.histogramReading = group.id;
    const heading = document.createElement("p");
    const name = document.createElement("strong");
    name.textContent = group.label;
    const count = document.createElement("span");
    heading.append(name, count);
    const values = document.createElement("ul");
    values.className = "vk-scene-histogram-values";
    values.dataset.histogramValues = group.id;
    values.setAttribute("aria-label", `Contributing readings for ${group.label}`);
    row.append(heading, values);
    const stats = new Map<(typeof statistics)[number][0], HTMLElement>();
    if (config.summary) {
      const summaryLabel = document.createElement("p");
      summaryLabel.className = "vk-scene-histogram-note";
      summaryLabel.textContent = "All readings";
      const summary = document.createElement("dl");
      summary.className = "vk-scene-histogram-summary";
      summary.dataset.histogramSummary = group.id;
      summary.setAttribute("aria-label", `Summary of all readings for ${group.label}`);
      for (const [id, text] of statistics) {
        const definition = document.createElement("div");
        const term = document.createElement("dt");
        term.textContent = text;
        const result = document.createElement("dd");
        result.dataset.histogramStat = id;
        definition.append(term, result);
        summary.append(definition);
        stats.set(id, result);
      }
      row.append(summaryLabel, summary);
    }
    groups.append(row);
    return { row, values, count, stats, lastValues: "" };
  });
  if (config.summary) {
    const explanation = document.createElement("p");
    explanation.className = "vk-scene-histogram-note";
    explanation.textContent = "For IQR, take the median of each half and leave out the middle reading when there is an odd count.";
    element.append(explanation);
  }

  let intervals = "";
  let previous: Bin | undefined;
  function read() {
    const data = histogramData(config, node.xDomain, evaluate);
    select.disabled = !data;
    groups.hidden = !data;
    notice.hidden = Boolean(data);
    if (!data) {
      notice.textContent = "Choose a bin width that fits this chart.";
      status.textContent = "";
      delete element.dataset.histogramSelection;
      choose("");
      return;
    }

    const key = JSON.stringify(data.bins);
    if (key !== intervals) {
      intervals = key;
      const midpoint = previous && (previous.lower + previous.upper) / 2;
      const nearest = midpoint === undefined ? -1 : data.bins.findIndex(bin =>
        midpoint >= bin.lower && (midpoint < bin.upper || (bin.final && midpoint === bin.upper)));
      const populated = data.bins.findIndex((_, index) => data.groups.some(group => group.members[index].length));
      const options = data.bins.map((bin, index) => {
        const option = document.createElement("option");
        option.value = String(index);
        option.textContent = histogramInterval(bin);
        return option;
      });
      select.replaceChildren(...options);
      select.value = String(nearest >= 0 ? nearest : Math.max(0, populated));
    }
    if (!select.value) select.value = "0";
    const index = Number(select.value);
    previous = data.bins[index];
    element.dataset.histogramSelection = select.value;
    choose(select.value);
    const binReadings: string[] = [];
    const notices: string[] = [];
    data.groups.forEach((group, groupIndex) => {
      const { row, count, values, stats } = rows[groupIndex];
      const selected = group.members[index];
      const countText = `${selected.length} ${selected.length === 1 ? "reading" : "readings"}`;
      row.dataset.histogramCount = String(selected.length);
      if (count.textContent !== countText) count.textContent = countText;
      binReadings.push(`${group.label}: ${countText}`);
      const valueKey = selected.join(",");
      if (valueKey !== rows[groupIndex].lastValues) {
        rows[groupIndex].lastValues = valueKey;
        values.replaceChildren(...selected.map(value => {
          const item = document.createElement("li");
          item.dataset.histogramValue = String(value);
          item.dataset.histogramContributes = "";
          item.textContent = histogramNumber(value);
          return item;
        }));
      }
      values.hidden = selected.length === 0;
      values.tabIndex = selected.length > 12 ? 0 : -1;
      for (const [stat, result] of stats) {
        const value = group.summary?.[stat];
        const text = value == null ? "—" : `${summaryNumber.format(value)}${config.unit ? ` ${config.unit}` : ""}`;
        if (result.textContent !== text) result.textContent = text;
        if (value == null) delete result.dataset.value;
        else result.dataset.value = String(value);
      }
      if (group.outside) notices.push(`${group.label}: ${group.outside} outside the chart's range.`);
      if (group.unavailable) notices.push(`${group.label}: ${group.unavailable} unavailable.`);
    });
    const text = `${histogramInterval(previous, config.unit)}. ${binReadings.join(". ")}.`;
    if (status.textContent !== text) status.textContent = text;
    const notification = notices.join(" ");
    if (notice.textContent !== notification) notice.textContent = notification;
    notice.hidden = !notification;
  }
  select.addEventListener("change", read, { signal });
  return { element, select, read };
}
