import { activityIconPaths, filledActivityIcon } from "../../../shared/practice/activityIcons.ts";

export const html = (value) => String(value).replace(/[&<>"']/g, (character) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

export const recipeDirection = language => /^(?:ar|ckb|dv|fa|he|ps|sd|ug|ur|yi)(?:-|$)/i.test(language) ? "rtl" : "ltr";

export function svg(label, content, extra = "") {
  return `<svg class="scene-svg ${extra}" id="scene-visual" viewBox="0 0 480 232" dir="ltr" role="img" aria-label="${html(label)}">${content}</svg>`;
}

export function playbackButton(id, label) {
  return `<button id="${id}" type="button" class="scene-transport" aria-label="${html(label)}" title="${html(label)}" data-action="play"
    data-activity-action="transport" data-activity-icon>
    <svg viewBox="0 0 24 24" aria-hidden="true">${["play", "pause", "stop", "replay", "step"].map(icon =>
      `<path data-icon="${icon}" fill="${filledActivityIcon(icon) ? "currentColor" : "none"}" d="${activityIconPaths[icon]}"/>`).join("")}</svg></button>`;
}

export function actionIcon(name) {
  return `<svg class="scene-action-icon" viewBox="0 0 24 24" fill="${filledActivityIcon(name) ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${activityIconPaths[name]}"/></svg>`;
}

export function actionButton(id, label, icon, { primary, hidden, iconOnly = icon === "reset" } = {}) {
  const action = ["play", "pause", "replay", "stop"].includes(icon) ? "transport" : icon;
  return `<button id="${id}" type="button" class="scene-action${iconOnly ? " scene-action-icon-only" : ""}"
    ${iconOnly ? `aria-label="${html(label)}" title="${html(label)}" data-activity-icon` : ""} data-activity-action="${action}"${primary ? " data-any-primary" : ""}${icon === "check" ? " data-practice-check" : ""}${hidden ? " hidden" : ""}>
    ${actionIcon(icon)}${iconOnly ? "" : `<span>${html(label)}</span>`}</button>`;
}

const round = (value) => Math.round(value * 100) / 100;

export function chartGapPath(x, first, second) {
  return first === second ? "" : "M" + x + " " + first + "h6V" + second + "h-6";
}

function chartScale(values, bars) {
  const top = Math.max(...values);
  const bottom = Math.min(...values);
  const pad = bars || top !== bottom ? 0 : Math.max(Math.abs(top) * 0.1, top ? Number.MIN_VALUE : 1);
  const min = bars ? Math.min(0, bottom) : bottom - pad;
  const max = bars ? Math.max(0, top) : top + pad;
  const target = (max - min) / 4 || (max === min ? 0.25 : Number.MIN_VALUE);
  const power = 10 ** Math.floor(Math.log10(target)) || Number.MIN_VALUE;
  const factor = [1, 2, 2.5, 5, 10].find((step) => step >= target / power) ?? 10;
  const step = factor * power;
  const first = Math.floor(min / step);
  const last = Math.ceil(max / step) || (first ? 0 : 4);
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
  return { min: ticks[0], max: ticks.at(-1), ticks };
}

export function chartVisual(graph, interactive = false, { tableLabel = graph.unit, locale } = {}) {
  const { labels, series, unit } = graph;
  const numerals = locale && new Intl.NumberFormat(locale, { maximumSignificantDigits: 15 });
  const axisNumerals = locale && new Intl.NumberFormat(locale, { notation: "compact", maximumSignificantDigits: 4 });
  const bars = graph.type === "bar";
  const offset = bars ? 0.5 : 0;
  const spacing = 370 / (bars ? labels.length : labels.length - 1);
  const xs = labels.map((_, i) => round(62 + (i + offset) * spacing));
  const { min, max, ticks: scaleTicks } = chartScale(series.flatMap(({ values }) => values), bars);
  const scaleY = (value) => round(192 - (value - min) / (max - min) * 154);
  const ys = series.map(({ values }) => values.map(scaleY));
  const axis = scaleTicks.map((value) => {
    const y = scaleY(value);
    const tick = Number(value.toPrecision(4));
    const zero = bars && value === 0;
    return `<path class="${zero ? "chart-zero" : "scene-grid"}" ${zero ? 'id="chart-zero"' : ""} d="M62 ${y}H432"/>
      <text class="scene-axis" x="53" y="${y + 4}" text-anchor="end" font-size="12" direction="ltr">${html(axisNumerals ? axisNumerals.format(tick) : tick)}</text>`;
  }).join("");
  const ticks = labels.map((label, index) => {
    if (labels.length > 5 && index % 2 && index !== labels.length - 1) return "";
    const shortened = labels.length > 4 && label.length > 9;
    const displayed = shortened ? label.slice(0, 8) + "…" : label;
    return `<text class="scene-axis" x="${xs[index]}" y="213" text-anchor="middle" font-size="${displayed.length > 12 ? 11 : 13}"
      direction="auto">${html(displayed)}${shortened ? `<title>${html(label)}</title>` : ""}</text>`;
  }).join("");
  const tones = ["active", "compare", "third"];
  const lines = () => series.map((_, index) => {
    const tone = tones[index];
    const points = xs.map((x, position) => x + "," + ys[index][position]).join(" ");
    return `<polyline class="scene-path scene-${tone}" points="${points}" ${index === 2 ? 'stroke-dasharray="2 6"' : index ? 'stroke-dasharray="8 5"' : ""}/>` +
      xs.map((x, position) => `<circle class="scene-fill scene-${tone}" cx="${x}" cy="${ys[index][position]}" r="3"/>`).join("") +
      (interactive ? `<circle id="scene-dot-${index}" class="scene-fill scene-${tone}" cx="${xs[0]}" cy="${ys[index][0]}" r="8"/>` : "");
  }).join("");
  const columns = () => {
    const zero = scaleY(0);
    const width = Math.min(54, (spacing - 10) / series.length);
    return xs.map((x, group) => `<g class="chart-group" data-chart-index="${group}"${interactive && group === 0 ? ' data-chart-active=""' : ""}>
      ${interactive ? `<rect class="chart-band" x="${round(x - spacing / 2 + 3)}" y="27" width="${round(spacing - 6)}" height="171" rx="10"/>` : ""}
      ${series.map((_, index) => {
        const value = ys[index][group];
        const left = round(x + (index - series.length / 2) * width + 2);
        const tone = tones[index];
        if (value === zero) return `<path class="scene-path scene-${tone}" d="M${left} ${zero}h${round(width - 4)}"/>`;
        return `<rect class="scene-fill scene-${tone}" x="${left}" y="${Math.min(zero, value)}" width="${round(width - 4)}"
          height="${round(Math.abs(zero - value))}" rx="${Math.min(4, round(Math.abs(zero - value) / 2))}"/>`;
      }).join("")}
      ${interactive && series.length === 2 ? `<path class="chart-gap-marker"
        d="${chartGapPath(round(x + width + 4), ys[0][group], ys[1][group])}"/>` : ""}
    </g>`).join("");
  };
  const cursor = !bars && interactive ? `<path class="scene-grid" id="scene-cursor" d="M${xs[0]} 28V192" style="stroke:#8697ab;stroke-width:2" />` : "";
  const gap = !bars && interactive && series.length === 2 ? `<path class="chart-gap-marker" id="chart-gap-marker"
    d="${chartGapPath(xs[0] + 11, ys[0][0], ys[1][0])}"/>` : "";
  const barPattern = bars && series.length >= 2 ? `<defs><pattern id="chart-stripes" width="6" height="6" patternUnits="userSpaceOnUse">
    <rect width="6" height="6" style="fill:var(--lab-compare)"/>
    <path d="M-1 1L1 -1M0 6L6 0M5 7L7 5" class="chart-stripe"/>
  </pattern><pattern id="chart-dots" width="5" height="5" patternUnits="userSpaceOnUse">
    <rect width="5" height="5" style="fill:var(--lab-third)"/><circle cx="2" cy="2" r="1" style="fill:var(--paper)"/>
  </pattern></defs>` : "";
  const legend = series.map(({ name }, index) =>
    `<span class="chart-legend-item" style="color:var(--lab-${tones[index]})">
      ${bars ? `<span class="chart-key${index === 2 ? " chart-key-dots" : index ? " chart-key-striped" : ""}" aria-hidden="true"></span>` :
        `<span aria-hidden="true">${index === 2 ? "┈" : index ? "╍" : "━"}</span>`} <bdi>${html(name)}</bdi></span>`).join("　");
  const legendTag = interactive ? "figcaption" : "div";
  const graphic = svg(unit + " · " + series.map(({ name }) => name).join(", "),
    `${barPattern}<text class="scene-axis" x="62" y="20" direction="auto">${html(unit)}</text>${axis}${ticks}${cursor}${bars ? columns() : lines()}${gap}`,
    `scene-chart${bars ? " scene-chart-bars" : ""}${interactive ? " scene-selectable" : ""}`) +
    `<${legendTag} class="chart-legend" dir="ltr">${legend}</${legendTag}>`;
  const table = interactive ? "" : `<details class="chart-data"><summary>${html(tableLabel)}</summary><table aria-label="${html(unit)}">
    <thead><tr><td></td>${series.map(({ name }) => `<th scope="col">${html(name)}</th>`).join("")}</tr></thead>
    <tbody>${labels.map((label, index) => `<tr><th scope="row">${html(label)}</th>${series.map((item) =>
      `<td>${html(numerals ? numerals.format(item.values[index]) : item.values[index])}</td>`).join("")}</tr>`).join("")}</tbody></table></details>`;
  return { graphic: graphic + table, xs, ys };
}

export function diagramLayers(states) {
  const x = (value) => 38 + value * 4.04;
  const y = (value) => 20 + value * 1.92;
  return states.map(({ objects }, index) => `<g id="diagram-frame-${index}" ${index ? "hidden" : ""}>` +
    objects.map((object) => {
      const [a, b] = object.at ?? object.from;
      const cx = x(a);
      const cy = y(b);
      const tone = "scene-" + object.tone;
      if (object.shape === "arrow") {
        const endX = x(object.to[0]);
        const endY = y(object.to[1]);
        const angle = Math.atan2(endY - cy, endX - cx) * 180 / Math.PI;
        return `<g class="${tone}"><path class="scene-path" d="M${cx} ${cy}L${endX} ${endY}"/>
          <path class="scene-fill" d="M0 0L-10 -5L-10 5Z" transform="translate(${endX} ${endY}) rotate(${angle})"/>
          ${object.label ? `<text x="${(cx + endX) / 2}" y="${(cy + endY) / 2 - 9}" text-anchor="middle">${html(object.label)}</text>` : ""}</g>`;
      }
      return `<g class="${tone}">${object.shape === "circle"
        ? `<circle class="scene-shape" cx="${cx}" cy="${cy}" r="${object.radius * 2}" />`
        : `<rect class="scene-shape" x="${cx - object.size[0] * 2}" y="${cy - object.size[1]}" width="${object.size[0] * 4}" height="${object.size[1] * 2}" rx="9"/>`}
        ${object.label ? `<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central">${html(object.label)}</text>` : ""}</g>`;
    }).join("") + "</g>").join("");
}

// Coordinates use an upward incident half-plane. Angles are measured from its normal.
export function traceLight(degrees, incomingIndex, outgoingIndex) {
  const radians = degrees * Math.PI / 180;
  const sine = incomingIndex / outgoingIndex * Math.sin(radians);
  const reflected = sine > 1 + 1e-10;
  const outgoing = reflected ? radians : Math.asin(Math.min(1, sine));
  const endpoint = (angle, right, down) => {
    const x = Math.sin(angle);
    const y = Math.cos(angle);
    const length = Math.min(176 / Math.max(x, 1e-8), 92 / Math.max(y, 1e-8));
    return [Math.round(240 + (right ? 1 : -1) * length * x), Math.round(116 + (down ? 1 : -1) * length * y)];
  };
  const entry = endpoint(radians, false, false);
  const exit = endpoint(outgoing, true, !reflected);
  const arc = (angle, radius, right, down) => {
    const dx = (right ? 1 : -1) * radius * Math.sin(angle);
    const dy = (down ? 1 : -1) * radius * Math.cos(angle);
    return "M240 " + (116 + (down ? radius : -radius)) + "A" + radius + " " + radius +
      " 0 0 " + (right !== down ? 1 : 0) + " " + (240 + dx) + " " + (116 + dy);
  };
  return {
    entry, incoming: "M" + entry.join(" ") + "L240 116", outgoing: "M240 116L" + exit.join(" "),
    result: reflected ? null : Math.round(outgoing * 180 / Math.PI * 10) / 10,
    incidentArc: arc(radians, 30, false, false),
    exitArc: arc(outgoing, 38, true, !reflected),
  };
}

export function circularOrbitRadius(index) {
  const radius = 0.5 + index * 0.25;
  return { radius, period: Math.sqrt(radius ** 3), pixels: radius * 48 };
}

export function sceneSelect(id, label, options) {
  return '<select data-scene-step-picker id="' + id + '" aria-label="' + html(label) + '">' +
    options.map((option, index) => '<option value="' + index + '">' + html(option) + '</option>').join("") + '</select>';
}
