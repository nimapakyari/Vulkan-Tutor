import { deriveComputingWorkbench } from "../../../../../shared/contracts/computingWorkbench.ts";
import { actionButton, html } from "../../recipeVisuals.mjs";
import { computingExperiment } from "./experiments.mjs";

const copy = {
  en: {
    back: "Previous step", next: "Next step", undo: "Undo last node", check: "Check answer", path: "Selected path",
    graph: "Directed graph", edges: "Connections", step: "Step", of: "of", from: "From", to: "To", rule: "Weight or condition",
    correct: "Correct.", incorrect: "Try again.", graphCost: "You reached the destination. Can another route cost less?", graphRetry: "Check the direction and condition of each connection.",
    gridRetry: "Compare the operands and try again.", traceRetry: "Compare the current state with what changes in the next step.",
    predict: "Predict the next value for", reveal: "Reveal result", start: "Start", bit: "Bit", unset: "Unset", result: "Result",
    total: "Path weight", progress: "Trace progress",
    target: "Target range", measured: "Measured value", evidence: "Measured components", chooseParameter: "Choose a setting",
    trend: "Measurements across the steps shown",
  },
  fa: {
    back: "گام قبل", next: "گام بعد", undo: "برداشتن آخرین گره", check: "بررسی پاسخ", path: "مسیر انتخاب‌شده",
    graph: "گراف جهت‌دار", edges: "اتصال‌ها", step: "گام", of: "از", from: "مبدأ", to: "مقصد", rule: "وزن یا شرط",
    correct: "درست است.", incorrect: "دوباره امتحان کن.", graphCost: "به مقصد رسیدی. مسیر کم‌هزینه‌تری هم هست؟", graphRetry: "جهت و شرط هر اتصال را بررسی کن.",
    gridRetry: "عملوندها را مقایسه کن و دوباره امتحان کن.", traceRetry: "وضعیت فعلی را با تغییری که در گام بعد رخ می‌دهد مقایسه کن.",
    predict: "مقدار این مورد را در گام بعد پیش‌بینی کن", reveal: "نمایش نتیجه", start: "شروع", bit: "بیت", unset: "انتخاب‌نشده", result: "نتیجه",
    total: "وزن مسیر", progress: "پیشرفت ردگیری",
    target: "بازهٔ هدف", measured: "مقدار اندازه‌گیری‌شده", evidence: "مؤلفه‌های محاسبه", chooseParameter: "یک مقدار انتخاب کن",
    trend: "اندازه‌گیری‌ها در گام‌های نمایش‌داده‌شده",
  },
};

const next = (id, label) => actionButton(id, label, "next", { iconOnly: true });
const previous = (id, label) => actionButton(id, label, "previous", { iconOnly: true });
const check = labels => `<button type="button" class="scene-action" id="workbench-check" data-any-primary data-practice-check data-scene-local-check>${html(labels.check)}</button>`;
const status = (verdict) => ({ target: "workbench-status", attribute: "data-verdict", expected: verdict });
const click = (control, verify) => ({ action: "click", control, verify });
const reading = (target, expected, attribute) => ({ target, expected: String(expected), ...(attribute && { attribute }) });

function workbenchRuntime({ mode, labels, prompt }) {
  const get = id => document.getElementById("workbench-" + id);
  const saved = window.any?.initialState;
  const display = get("status");
  const board = get("view");
  const exercise = mode === "exercise";
  const setStatus = (verdict, message) => {
    display.dataset.verdict = verdict;
    display.textContent = message;
    const output = display.closest("output");
    if (verdict) output.dataset.tone = verdict === "correct" ? "success" : "hint";
    else delete output.dataset.tone;
  };
  const submit = (answer, expected, correct, message) => {
    setStatus(correct ? "correct" : "incorrect", message);
    window.any?.answer({ question: prompt, answer, expected, correct });
  };
  const preserve = (key, value) => window.any?.saveState({ v: 1, [key]: value });
  const button = (id, fn) => get(id)?.addEventListener("click", fn);
  const round = value => String(Math.round(value * 10_000) / 10_000);
  function drawMeasures(container, series, scale) {
    container.hidden = !series?.length;
    if (!series?.length) {
      container.replaceChildren();
      return;
    }
    while (container.children.length > series.length) container.lastElementChild.remove();
    series.forEach(({ label, value }, i) => {
      let row = container.children[i];
      if (!row) {
        row = document.createElement("li");
        const reading = document.createElement("bdi");
        reading.dir = "ltr";
        const bar = document.createElement("span");
        bar.setAttribute("aria-hidden", "true");
        row.append(document.createElement("bdi"), reading, bar);
        container.append(row);
      }
      const [name, reading, bar] = row.children;
      name.textContent = label;
      reading.textContent = round(value);
      bar.style.setProperty("--magnitude", Math.abs(value) / scale);
      bar.toggleAttribute("data-negative", value < 0);
    });
  }
  return { get, saved, board, exercise, setStatus, submit, preserve, button, round, drawMeasures };
}

function mountParameter(data, mount) {
  const { parameter, labels } = data;
  const { get, saved, board, exercise, setStatus, submit, preserve, button, round, drawMeasures } = mount(data);
  const buttons = Array.from(document.querySelectorAll("[data-workbench-parameter]"));
  const measures = get("measures");
  const scale = Math.max(0.0001, ...parameter.runs.flatMap(run => run.measures.map(entry => Math.abs(entry.value))));
  const values = Array.from(board.querySelectorAll("[data-node-reading]"));
  const valid = value => Number.isInteger(value) && value >= 0 && value < parameter.runs.length;
  let active = saved?.v === 1 && valid(saved.parameter) ? saved.parameter : (exercise ? -1 : 0);
  let exposed = !exercise;
  function render() {
    buttons.forEach((element, index) => element.setAttribute("aria-pressed", String(index === active)));
    get("check")?.setAttribute("aria-disabled", String(active === -1));
    const current = exposed && parameter.runs[active];
    get("measured").textContent = current ? round(current.reading) : "—";
    board.dataset.run = String(active);
    drawMeasures(measures, current?.measures, scale);
    values.forEach((element, index) => {
      element.textContent = current?.nodeValues?.[index] ?? "";
      element.hidden = !current?.nodeValues;
    });
    if (!current) return;
    get("reading-note").textContent = current.note;
  }
  buttons.forEach((element, index) => element.addEventListener("click", () => {
    active = index;
    exposed = !exercise;
    get("reading-note").textContent = "";
    setStatus("", "");
    render();
    preserve("parameter", active);
  }));
  button("check", () => {
    const current = parameter.runs[active];
    if (!current) return;
    exposed = true;
    render();
    const expected = parameter.runs.filter(run => run.allowed).map(run => round(run.value)).join(" · ");
    submit(round(current.value), expected, current.allowed, current.allowed ? labels.correct : labels.incorrect);
  });
  render();
}

function mountGraph(data, mount) {
  const { graph, labels } = data;
  const { get, saved, board, exercise, setStatus, submit, preserve, button } = mount(data);
  const graphNodes = Array.from(board.querySelectorAll("[data-vertex]"));
  const wires = [...board.querySelectorAll("[data-route-edge]")];
  const draft = board.querySelector("[data-route-draft]");
  const route = graph.paths[0];
  const valid = path => Array.isArray(path) && path[0] === graph.start && path.length <= graph.nodes.length &&
    new Set(path).size === path.length && path.slice(1).every((index, i) => graph.edges.some(edge => edge.from === path[i] && edge.to === index));
  let graphPath = exercise && saved?.v === 1 && valid(saved.path) ? saved.path : [graph.start];
  let position = !exercise && Number.isInteger(saved?.step) && saved.step >= 0 && saved.step < route.length ? saved.step : 0;
  const path = () => exercise ? graphPath : route.slice(0, position + 1);
  const routeName = nodes => nodes.map(index => graph.nodes[index][0]).join(" → ");
  function refresh() {
    const current = path();
    const last = current.at(-1);
    const available = graph.edges.filter(edge => edge.from === last && !current.includes(edge.to)).map(edge => edge.to);
    graphNodes.forEach((element, index) => {
      element.toggleAttribute("data-in-route", current.includes(index));
      if (exercise) {
        element.setAttribute("aria-pressed", String(current.includes(index)));
        element.setAttribute("aria-disabled", String(!available.includes(index)));
      }
      element.toggleAttribute("data-current", index === last);
    });
    const edges = graph.edges.filter(edge => current.some((node, at) => node === edge.from && current[at + 1] === edge.to));
    wires.forEach((line, index) => {
      const active = edges.includes(graph.edges[index]);
      const wire = line.firstElementChild;
      if (active && !line.hasAttribute("data-active") && board.dataset.position &&
          document.documentElement.dataset.practiceMotion !== "reduced" && !matchMedia("(prefers-reduced-motion:reduce)").matches) {
        const length = wire.getTotalLength();
        wire.animate([{ strokeDasharray: String(length), strokeDashoffset: String(length) },
          { strokeDasharray: String(length), strokeDashoffset: "0" }], { duration: 230, easing: "ease-out" });
      }
      line.toggleAttribute("data-active", active);
      line.removeAttribute("data-candidate");
    });
    get("path").textContent = routeName(current);
    if (get("cost")) get("cost").textContent = edges.reduce((total, edge) => total + edge.cost, 0);
    board.dataset.position = String(current.length);
    get("undo")?.setAttribute("aria-disabled", String(current.length === 1));
    get("previous")?.setAttribute("aria-disabled", String(position === 0));
    get("next")?.setAttribute("aria-disabled", String(position === route.length - 1));
  }
  if (exercise) {
    function choose(index) {
      const proposed = [...graphPath, index];
      if (!valid(proposed)) return;
      graphPath = proposed;
      setStatus("", "");
      refresh();
      preserve("path", graphPath);
    }
    function preview(index) {
      const last = graphPath.at(-1);
      graphNodes.forEach((node, i) => node.toggleAttribute("data-candidate", i === index));
      wires.forEach((line, i) => {
        const edge = graph.edges[i];
        line.toggleAttribute("data-candidate", edge.from === last && edge.to === index);
      });
    }
    let drag;
    function clearDrag() {
      drag = undefined;
      draft.removeAttribute("d");
      preview(-1);
    }
    function target(event) {
      const node = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-vertex]");
      return node?.getAttribute("aria-disabled") === "false" ? graphNodes.indexOf(node) : -1;
    }
    graphNodes.forEach((element, index) => {
      element.addEventListener("click", () => choose(index));
      for (const name of ["pointerenter", "focus", "pointerleave", "blur"]) {
        element.addEventListener(name, () => {
          if (!drag) preview((name === "pointerenter" || name === "focus") &&
            element.getAttribute("aria-disabled") === "false" ? index : -1);
        });
      }
      element.addEventListener("pointerdown", event => {
        if (index !== graphPath.at(-1) || !event.isPrimary || event.button !== 0) return;
        element.setPointerCapture(event.pointerId);
        drag = event.pointerId;
      });
      element.addEventListener("pointermove", event => {
        if (event.pointerId !== drag) return;
        const bounds = board.getBoundingClientRect();
        const [, x, y] = graph.nodes[index];
        const next = target(event);
        preview(next);
        const px = Math.min(100, Math.max(0, (event.clientX - bounds.left) * 100 / bounds.width));
        const py = Math.min(100, Math.max(0, (event.clientY - bounds.top) * 100 / bounds.height));
        draft.setAttribute("d", next < 0 ? "M" + x + "," + y + "L" + px + "," + py : "");
      });
      element.addEventListener("pointerup", event => {
        if (event.pointerId !== drag) return;
        const next = target(event);
        clearDrag();
        if (next >= 0) choose(next);
      });
      element.addEventListener("lostpointercapture", clearDrag);
    });
    button("undo", () => {
      if (graphPath.length === 1) return;
      graphPath = graphPath.slice(0, -1);
      setStatus("", "");
      refresh();
      preserve("path", graphPath);
    });
    button("check", () => {
      const pass = graph.paths.some(expected => expected.length === graphPath.length && expected.every((n, i) => graphPath[i] === n));
      const reached = graphPath.at(-1) === route.at(-1);
      const hint = reached && get("cost") ? labels.graphCost : labels.graphRetry;
      submit(routeName(graphPath), routeName(route), pass, pass ? labels.correct : hint);
    });
  } else {
    const step = offset => {
      position = Math.max(0, Math.min(route.length - 1, position + offset));
      refresh();
      preserve("step", position);
    };
    button("previous", () => step(-1));
    button("next", () => step(1));
  }
  refresh();
}

function mountTrace(data, mount) {
  const { trace, labels } = data;
  const { get, saved, board, setStatus, submit, preserve, button, drawMeasures } = mount(data);
  const prediction = trace.prediction;
  const frames = trace.frames;
  const measureScale = Math.max(0.0001, ...frames.flatMap(frame => (frame.series ?? []).map(entry => Math.abs(entry.value))));
  const target = prediction?.frame;
  const trend = get("trend");
  const matrix = get("trace-grid");
  const options = Array.from(document.querySelectorAll("[data-workbench-option]"));
  const savedTrace = saved?.v === 1 && saved.trace;
  let passed = Boolean(prediction && savedTrace?.passed);
  let frame = Number.isInteger(savedTrace?.frame) && savedTrace.frame >= 0 && savedTrace.frame < frames.length ? savedTrace.frame : 0;
  if (prediction && !passed) frame = Math.min(frame, target - 1);
  let selected = Number.isInteger(savedTrace?.selected) && options[savedTrace.selected] ? savedTrace.selected : -1;
  let chartFrame = -1;
  const store = () => preserve("trace", { frame, selected, passed });
  function render() {
    const current = frames[frame];
    const prior = frames[frame - 1];
    board.dataset.position = String(frame + 1);
    get("frame").textContent = current.label;
    get("note").textContent = current.note;
    const source = get("source");
    if (source && chartFrame !== frame) {
      source.hidden = !current.lines;
      source.replaceChildren(...(current.lines ?? []).map((line, index) => {
        const row = document.createElement("span");
        row.textContent = line;
        if (index === current.focusLine) row.setAttribute("aria-current", "step");
        return row;
      }));
    }
    const series = get("trace-series");
    if (series) drawMeasures(series, current.series, measureScale);
    if (trend && current.series && chartFrame !== frame) {
      const point = (index, seriesIndex) => {
        const x = 14 + index * 292 / (frames.length - 1);
        const y = 93 - frames[index].series[seriesIndex].value * 78 / measureScale;
        return [x, y];
      };
      trend.querySelectorAll("[data-trend-path]").forEach((line, seriesIndex) => {
        const points = frames.map((_, index) => (index ? "L" : "M") + point(Math.min(index, frame), seriesIndex).join(",")).join(" ");
        line.setAttribute("d", points);
        if (CSS.supports("d", 'path("M0,0 L1,1")')) line.style.d = 'path("' + points + '")';
        const marker = trend.querySelector('[data-trend-marker="' + seriesIndex + '"]');
        const [x, y] = point(frame, seriesIndex);
        marker.style.transform = "translate(" + x + "px," + y + "px)";
      });
    }
    if (matrix && chartFrame !== frame) {
      const disclosure = matrix.closest("[data-practice-disclosure]");
      disclosure.toggleAttribute("data-open", Boolean(current.matrix));
      disclosure.toggleAttribute("inert", !current.matrix);
      const renderTable = () => {
        const table = document.createElement("table");
        table.dir = "ltr";
        const caption = table.createCaption();
        caption.textContent = current.matrix.label;
        caption.dir = "auto";
        const body = table.createTBody();
        for (const [index, row] of current.matrix.rows.entries()) {
          const element = body.insertRow();
          element.dataset.motionKey = String(index);
          row.forEach(value => { element.insertCell().textContent = value; });
        }
        matrix.replaceChildren(table);
      };
      if (current.matrix && chartFrame >= 0 && window.any?.updateTable) window.any.updateTable(matrix, renderTable);
      else if (current.matrix) renderTable();
    }
    chartFrame = frame;
    current.values.forEach((value, i) => {
      const cell = get("value-" + i);
      cell.textContent = value;
      cell.parentElement.hidden = /^(?:—|–|not (?:run|compared|compiled) yet|awaiting prediction)$/i.test(value);
      cell.toggleAttribute("data-changed", Boolean(prior && prior.values[i] !== value));
    });
    get("progress").textContent = labels.step + " " + (frame + 1) + " " + labels.of + " " + frames.length;
    const gate = Boolean(prediction && !passed && frame === target - 1);
    if (prediction) {
      get("prediction").hidden = !gate;
      options.forEach((option, i) => option.setAttribute("aria-pressed", String(i === selected)));
      get("check").setAttribute("aria-disabled", String(selected < 0));
    }
    get("previous").setAttribute("aria-disabled", String(frame === 0));
    get("next").setAttribute("aria-disabled", String(gate || frame === frames.length - 1));
  }
  const step = offset => {
    if (offset > 0 && get("next").getAttribute("aria-disabled") === "true") return;
    frame = Math.max(0, Math.min(frames.length - 1, frame + offset));
    setStatus("", "");
    render();
    store();
  };
  button("previous", () => step(-1));
  button("next", () => step(1));
  options.forEach((option, i) => option.addEventListener("click", () => {
    selected = i;
    setStatus("", "");
    render();
    store();
  }));
  button("check", () => {
    if (selected < 0 || passed || frame !== target - 1) return;
    const expected = frames[target].values[prediction.field];
    const option = prediction.options[selected];
    passed = option === expected;
    if (passed) {
      frame = target;
      render();
      (get("next").getAttribute("aria-disabled") === "true" ? get("previous") : get("next")).focus({ preventScroll: true });
    }
    submit(option, expected, passed, passed ? labels.correct : labels.traceRetry);
    store();
  });
  render();
}

function mountGrid(data, mount) {
  const { grid, labels } = data;
  const { get, saved, board, setStatus, submit, preserve, button } = mount(data);
  const input = get("number");
  const result = get("result");
  function showResult(show) {
    result.hidden = !show;
    get("equation").textContent = show ? grid.equation : "";
    const note = get("reason");
    note.textContent = show ? grid.note ?? "" : "";
    note.hidden = !show || !grid.note;
  }
  const bits = Array.from(document.querySelectorAll("[data-workbench-bit]"));
  const validBits = value => Array.isArray(value) && value.length === bits.length && value.every(n => n === 0 || n === 1 || n === null);
  let entries = saved?.v === 1 && validBits(saved.bits) ? saved.bits : bits.map(() => null);
  if (input && saved?.v === 1 && /^-?\d{0,4}$/.test(saved.number ?? "")) input.value = saved.number ?? "";
  function renderBits() {
    bits.forEach((button, i) => {
      button.textContent = entries[i] ?? "–";
      button.setAttribute("aria-label", labels.bit + " " + (bits.length - i - 1) + ": " + (entries[i] ?? labels.unset));
      button.setAttribute("aria-pressed", String(entries[i] === 1));
    });
    board.dataset.answer = entries.map(n => n ?? "-").join("");
    get("check").setAttribute("aria-disabled", String(entries.includes(null)));
  }
  function setBit(index, value) {
    entries[index] = value;
    showResult(false);
    setStatus("", "");
    renderBits();
    preserve("bits", entries);
  }
  bits.forEach((element, index) => {
    element.addEventListener("click", () => setBit(index, entries[index] === 0 ? 1 : 0));
    element.addEventListener("keydown", event => {
      if (event.key === "0" || event.key === "1") {
        event.preventDefault();
        setBit(index, Number(event.key));
      }
      const adjacent = event.key === "ArrowLeft" ? bits[index - 1] : event.key === "ArrowRight" ? bits[index + 1] : null;
      if (adjacent) {
        event.preventDefault();
        adjacent.focus({ preventScroll: true });
      }
    });
  });
  function renderInput() {
    get("check")?.setAttribute("aria-disabled", String(!/^-?\d+$/.test(input.value)));
  }
  input?.addEventListener("input", () => {
    input.value = input.value.replace(/[۰-۹٠-٩]/gu, digit => String(digit.charCodeAt(0) & 15));
    showResult(false);
    setStatus("", "");
    renderInput();
    preserve("number", input.value);
  });
  button("check", () => {
    if (get("check").getAttribute("aria-disabled") === "true") return;
    const answer = input ? String(Number(input.value)) : entries.join("");
    const passed = answer === grid.answer;
    showResult(passed);
    submit(answer, grid.answer, passed, passed ? labels.correct : labels.gridRetry);
  });
  button("reveal", () => {
    showResult(true);
    get("reveal").setAttribute("aria-expanded", "true");
  });
  if (bits.length) renderBits();
  if (input) renderInput();
}

function graphFigure(model, exercise, labels, structureOnly = false) {
  function coordinates({ from, to }) {
    const [, ax, ay] = model.nodes[from];
    const [, bx, by] = model.nodes[to];
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const x = (bx - ax) / length;
    const y = (by - ay) / length;
    const reverse = model.edges.some(edge => edge.from === to && edge.to === from);
    const mx = (ax + bx) / 2 - (reverse ? y * 13 : 0);
    const my = (ay + by) / 2 + (reverse ? x * 13 : 0);
    return { path: `M${ax + x * 7},${ay + y * 10} ${reverse ? `Q${mx},${my} ` : "L"}${bx - x * 8},${by - y * 12}`,
      x: (ax + bx + 2 * mx) / 4, y: (ay + by + 2 * my) / 4 - 3 };
  }
  const nodeMarkup = model.nodes.map(([name, x, y], i) => {
    const attrs = `${structureOnly ? "" : `id="workbench-node-${i}" `}data-vertex style="--vertex-x:${x}%;--vertex-y:${y}%"`;
    const content = `<bdi>${html(name)}</bdi>${structureOnly ? '<bdi data-node-reading hidden></bdi>' : ""}`;
    return exercise ? `<button type="button" ${attrs}>${content}</button>` : `<span ${attrs}>${content}</span>`;
  }).join("");
  const edgesGeometry = model.edges.map(coordinates);
  const drawing = `<div ${structureOnly ? "" : 'id="workbench-view" data-any-object '}class="workbench-graph" role="group" aria-label="${html(labels.graph)}" dir="ltr">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><marker id="workbench-arrow" markerWidth="5" markerHeight="5" viewBox="0 0 6 6" refX="5" refY="3" orient="auto" markerUnits="userSpaceOnUse"><path d="M1 1L5 3L1 5Z"/></marker></defs>
        ${edgesGeometry.map(({ path }, i) => `<g data-route-edge="${i}"><path d="${path}" marker-end="url(#workbench-arrow)"/></g>`).join("")}<path data-route-draft/></svg>
        ${structureOnly ? "" : edgesGeometry.map(({ x, y }, i) => {
          const edge = model.edges[i];
          const label = edge.decision ? edge.label.split(" ").slice(-2).join("") : edge.label;
          return `<bdi dir="ltr" class="workbench-edge-label" aria-hidden="true" style="--edge-x:${x}%;--edge-y:${y}%">${html(label)}</bdi>`;
        }).join("")}${nodeMarkup}
    </div>`;
  const edges = model.edges.map(edge => `<tr><td>${html(model.nodes[edge.from][0])}</td><td>${html(model.nodes[edge.to][0])}</td><td dir="auto">${html(edge.label)}</td></tr>`).join("");
  const details = `<details class="workbench-edges"><summary>${html(labels.edges)}</summary><table>
      <thead><tr>${[labels.from, labels.to, labels.rule].map(label => `<th scope="col">${html(label)}</th>`).join("")}</tr></thead><tbody>${edges}</tbody></table>
    </details>`;
  if (structureOnly) return drawing + details;
  return `${model.featureLabel ? `<p class="workbench-feature"><bdi>${html(model.featureLabel)}</bdi></p>` : ""}
    ${drawing}
    <p class="workbench-readout"><span>${html(labels.path)}</span><bdi id="workbench-path" dir="ltr"></bdi>
      ${model.edges.some(edge => edge.cost) ? `<span>${html(labels.total)} <bdi id="workbench-cost" dir="ltr"></bdi></span>` : ""}</p>
    ${details}`;
}

function traceFigure(model, labels) {
  const chart = model.trend ? `<svg id="workbench-trend" class="workbench-trend" viewBox="0 0 320 105" role="img" aria-label="${html(labels.trend)}">
    <path d="M14 12V93H308"/><path class="workbench-trend-line" d="M14 54H308"/>
    ${model.fields.map((label, index) => `<path data-trend-path="${index}"><title>${html(label)}</title></path>`).join("")}
    ${model.fields.map((_, index) => `<circle data-trend-marker="${index}" cx="0" cy="0" r="3.5"/>`).join("")}</svg>` : "";
  return `<div id="workbench-view" data-any-object class="workbench-trace">
    <strong id="workbench-frame"></strong>
    ${model.frames.some(frame => frame.lines) ? '<code id="workbench-source" dir="ltr" hidden></code>' : ""}
    <dl>${model.fields.map((field, i) => `<div><dt>${html(field)}</dt><dd id="workbench-value-${i}" dir="auto"></dd></div>`).join("")}</dl>
    <p id="workbench-note" dir="auto"></p>
    ${model.frames.some(frame => frame.matrix) ? '<div data-practice-disclosure inert><div><div id="workbench-trace-grid" class="workbench-grids workbench-trace-grid"></div></div></div>' : ""}
    ${chart}
    ${model.frames.some(frame => frame.series) ? `<ul id="workbench-trace-series" class="workbench-series" aria-label="${html(labels.evidence)}" hidden></ul>` : ""}
  </div><span id="workbench-progress" aria-label="${html(labels.progress)}"></span>`;
}

function gridFigure(model, exercise) {
  const resultBits = exercise && model.bits ? `<tr class="workbench-bit-row" aria-label="${html(model.field)}">
    ${Array.from({ length: model.bits }, (_, i) =>
      `<td><button type="button" class="scene-action" id="workbench-bit-${i}" data-workbench-bit aria-keyshortcuts="0 1 ArrowLeft ArrowRight">–</button></td>`).join("")}</tr>` : "";
  const resultCell = exercise && !model.bits ?
    `<label class="workbench-number">${html(model.field)} <input id="workbench-number" inputmode="decimal" maxlength="5" dir="ltr"></label>` : "";
  return `<div id="workbench-view" data-any-object class="workbench-grids">${model.panels.map(({ label, rows }) =>
    `<table dir="ltr"><caption dir="auto">${html(label)}</caption><tbody>${rows.map(row =>
      `<tr>${row.map(value => `<td>${html(value)}</td>`).join("")}</tr>`).join("")}${resultBits}</tbody></table>`).join("")}${resultCell}</div>`;
}

const workbenchStyle = `
    .workbench-graph { position:relative; isolation:isolate; inline-size:100%; min-block-size:12rem; aspect-ratio:2.05;
      border-radius:var(--interaction-radius); background:var(--interaction-field); margin-block:var(--space-2); }
    .workbench-graph svg { position:absolute; inset:0; inline-size:100%; block-size:100%; pointer-events:none; overflow:visible; }
    .workbench-graph path { fill:none; stroke:var(--interaction-muted); stroke-width:1.5; vector-effect:non-scaling-stroke; }
    .workbench-graph marker path { fill:var(--interaction-muted); stroke:none; }
    .workbench-graph button[data-current] { cursor:grab; touch-action:none; }
    .workbench-graph button[data-current]:active { cursor:grabbing; }
    .workbench-graph [data-route-draft], .workbench-graph [data-candidate] path {
      stroke:var(--interaction-accent); stroke-width:2.5; stroke-dasharray:5 4; }
    .workbench-graph button[data-candidate] { border-color:var(--interaction-accent);
      box-shadow:0 0 0 4px color-mix(in srgb,var(--interaction-accent) 20%,transparent); }
    @media(prefers-reduced-motion:no-preference) {
      html:not([data-practice-motion=reduced]) .workbench-graph [data-current] { animation:workbench-arrive .27s var(--ease-out); }
      html:not([data-practice-motion=reduced]) .workbench-graph [data-candidate] path { animation:workbench-stream .7s linear infinite; }
    }
    @keyframes workbench-arrive { from {scale:.92} 65% {scale:1.055} to {scale:1} }
    @keyframes workbench-stream { to {stroke-dashoffset:-18} }
    .workbench-graph [data-active] path { stroke:var(--interaction-accent); stroke-width:2.7; }
    .workbench-edge-label { position:absolute; inset-inline-start:var(--edge-x); inset-block-start:var(--edge-y); translate:-50% -50%;
      pointer-events:none; padding-inline:var(--space-1); border-radius:var(--radius-control); font-size:var(--interaction-label-size);
      background:var(--interaction-field); color:var(--interaction-ink); font-variant-numeric:tabular-nums; }
    .workbench-graph [data-vertex] { position:absolute; inset-inline-start:var(--vertex-x); inset-block-start:var(--vertex-y); translate:-50% -50%;
      min-inline-size:var(--interaction-control-size); min-block-size:var(--interaction-control-size); max-inline-size:28%;
      display:grid; place-items:center; box-sizing:border-box; padding:var(--space-1); text-align:center; overflow-wrap:anywhere; line-height:1.15;
      border:1px solid var(--interaction-outline); border-radius:var(--interaction-radius); background:var(--interaction-surface);
      color:var(--interaction-ink); font-size:var(--interaction-label-size); }
    .workbench-graph [data-in-route] { border-color:var(--interaction-accent); background:var(--interaction-selection); }
    .workbench-graph [data-current] { outline:2px solid var(--interaction-accent); outline-offset:2px; }
    .workbench-graph button[aria-disabled=true]:not([data-in-route]) { cursor:default; }
    .workbench-readout { display:flex; flex-wrap:wrap; align-items:baseline; gap:var(--space-2); }
    .workbench-readout span, .workbench-feature, .workbench-edges, #workbench-progress { color:var(--interaction-muted); font-size:var(--interaction-label-size); }
    .workbench-readout bdi { color:var(--interaction-ink); font-weight:var(--weight-control); }
    .workbench-edges summary { cursor:pointer; padding-block:var(--space-2); min-block-size:var(--interaction-control-size); }
    .workbench-edges table, .workbench-grids table { border-collapse:collapse; font-variant-numeric:tabular-nums; }
    .workbench-edges :is(th,td) { text-align:start; padding:var(--space-1) var(--space-2); border-block-end:1px solid var(--interaction-outline); }
    .workbench-trace { display:grid; gap:var(--space-2); margin-block:var(--space-2); }
    #workbench-source:not([hidden]) { display:grid; text-align:start; padding:.45rem 0; background:var(--interaction-field);
      border-radius:var(--interaction-radius); font: .9rem/1.65 ui-monospace, monospace; }
    #workbench-source span { padding:.1rem .7rem; white-space:pre-wrap; overflow-wrap:anywhere; min-width:0; }
    #workbench-source [aria-current] { background:var(--interaction-selection); box-shadow:inset 3px 0 var(--interaction-accent); }
    @media (prefers-reduced-motion:no-preference) {
      html:not([data-practice-motion=reduced]) #workbench-source [aria-current] { animation:trace-focus 220ms ease-out; }
      @keyframes trace-focus { from { opacity:.55; transform:translateX(-4px); } }
    }
    .workbench-trace dl { display:grid; margin:0; gap:var(--space-2); grid-template-columns:repeat(auto-fit,minmax(min(100%,7rem),1fr)); }
    .workbench-trace dl div { min-inline-size:0; }
    .workbench-trace dl div[hidden], .workbench-trace dl:not(:has(div:not([hidden]))) { display:none; }
    #workbench-note { margin:0; line-height:1.5; color:var(--interaction-muted); }
    #workbench-progress { font-variant-numeric:tabular-nums; font-size:var(--interaction-label-size); color:var(--interaction-muted); }
    .workbench-trace dt { color:var(--interaction-muted); font-size:var(--interaction-label-size); }
    .workbench-trace dd { margin:0; padding-block:var(--space-1); font-weight:var(--weight-control); overflow-wrap:anywhere; font-variant-numeric:tabular-nums; }
    .workbench-trace dd[data-changed] { color:var(--interaction-accent); }
    @media(prefers-reduced-motion:no-preference) {
      html:not([data-practice-motion=reduced]) .workbench-trace dd[data-changed] {animation:trace-focus 220ms ease-out}
    }
    .workbench-grids { display:flex; flex-wrap:wrap; gap:var(--space-4); margin-block:var(--space-2); }
    .workbench-grids caption { color:var(--interaction-muted); text-align:start; margin-block-end:var(--space-1); font-size:var(--interaction-label-size); }
    .workbench-grids td { text-align:center; padding:var(--space-1) var(--space-2); border:1px solid var(--interaction-outline); background:var(--interaction-field); }
    .workbench-trace-grid { overflow-x:auto; min-inline-size:0; max-inline-size:100%; }
    .workbench-parameters { display:grid; gap:var(--space-3); }
    .workbench-parameters :is(ul,p) { margin:0; }
    .workbench-series { display:grid; gap:var(--space-2); margin:0; padding:0; list-style:none; }
    .workbench-series[hidden],.workbench-trace-grid[hidden],.workbench-graph [data-node-reading][hidden] { display:none; }
    .workbench-series li { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:var(--space-1) var(--space-3); align-items:baseline; }
    .workbench-series li span { grid-column:1/-1; inline-size:100%; block-size:.35rem; background:var(--canvas-blue); border-radius:var(--radius-control);
      transform:scaleX(var(--magnitude,0)); transform-origin:left; transition:transform var(--disclosure-duration) var(--ease-spring); }
    .recipe[dir=rtl] .workbench-series li span { transform-origin:right; }
    @starting-style { .workbench-series li span { transform:scaleX(0); } }
    html[data-practice-motion=reduced] .workbench-series li span { transition:none; }
    @media(prefers-reduced-motion:reduce) { .workbench-series li span { transition:none; } }
    .workbench-series li [data-negative] { background:var(--canvas-copper); }
    .workbench-trend { inline-size:100%; min-inline-size:0; max-block-size:12rem; }
    .workbench-trend path { stroke:var(--interaction-outline); fill:none; }
    .workbench-trend-line { stroke-dasharray:3 3; }
    .workbench-trend [data-trend-path] { stroke:var(--canvas-blue); stroke-width:2.5; stroke-linecap:round; fill:none; vector-effect:non-scaling-stroke;
      transition:d var(--disclosure-duration) var(--ease-out); }
    .workbench-trend [data-trend-path="1"] { stroke:var(--canvas-copper); stroke-dasharray:7 4; }
    .workbench-trend [data-trend-marker] { fill:var(--canvas-blue); transition:transform var(--disclosure-duration) var(--ease-out); }
    .workbench-trend [data-trend-marker="1"] { fill:var(--canvas-copper); }
    .workbench-option-set { display:flex; flex-wrap:wrap; align-items:center; gap:var(--space-2); min-inline-size:0; }
    .recipe #workbench-check:not([aria-disabled=true]) { background:var(--interaction-accent); color:var(--on-primary); border-color:var(--interaction-accent); }
    #workbench-result:not([hidden]) { display:grid; gap:var(--space-1); margin-block-start:var(--space-1); }
    .recipe .workbench-bit-row td { padding:0; background:var(--interaction-selection); }
    .recipe .workbench-bit-row button { inline-size:clamp(1.75rem,8vw,2.75rem); min-block-size:var(--interaction-control-size);
      border:0; background:none; padding:0; }
    .recipe .workbench-bit-row button:focus-visible { outline-offset:-3px; }
    .recipe .workbench-number { display:grid; gap:var(--space-1); align-content:end; }
    .recipe .workbench-number input { inline-size:6rem; }
    #workbench-prediction[hidden] { display:none; }
    #workbench-prediction { display:grid; inline-size:100%; gap:var(--space-2); }
    .recipe[dir=rtl] :is(#workbench-previous,#workbench-next) .scene-action-icon { transform:scaleX(-1); }
    @media(max-width:450px) { .workbench-graph { aspect-ratio:1.35; } }
`;

export function computingWorkbench(recipe) {
  const model = deriveComputingWorkbench(recipe.model, recipe.lang);
  if (model.view === "experiment") return computingExperiment(recipe, model);
  const labels = copy[recipe.lang];
  const exercise = recipe.mode === "exercise";
  const figure = markup => `<figcaption>${html(recipe.prompt)}</figcaption>${markup}`;
  const result = '<strong id="workbench-status" data-verdict=""></strong>' + (model.view === "grid" ?
    '<div id="workbench-result" hidden><bdi id="workbench-equation" dir="ltr"></bdi><p id="workbench-reason" dir="auto" hidden></p></div>' : "");
  const move = `<div class="scene-actions">${previous("workbench-previous", labels.back)}${next("workbench-next", labels.next)}</div>`;
  const data = { labels, mode: recipe.mode, prompt: recipe.prompt };
  const shared = { result, helper: workbenchRuntime, style: workbenchStyle };
  const position = n => reading("workbench-view", n, "data-position");
  if (model.view === "parameter") {
    const current = model.runs.findIndex(run => run.allowed);
    const wrong = model.runs.findIndex(run => !run.allowed);
    const choose = index => click("workbench-parameter-" + index, [reading("workbench-view", index, "data-run")]);
    return {
      figure: figure(`<div id="workbench-view" class="workbench-parameters" data-any-object>
        ${exercise ? `<p>${html(labels.target)} <bdi dir="ltr">${model.target.join(" – ")}</bdi></p>` : ""}
        ${model.structure ? graphFigure(model.structure, false, labels, true) : ""}
        <p>${html(model.metric)} <bdi id="workbench-measured" dir="ltr">—</bdi></p>
        <ul id="workbench-measures" class="workbench-series" aria-label="${html(labels.evidence)}" hidden></ul><p id="workbench-reading-note" dir="auto"></p></div>`),
      controls: `<div class="workbench-option-set" role="group" aria-label="${html(labels.chooseParameter + " · " + model.input)}">
        ${model.runs.map(({ value }, i) => `<button type="button" class="scene-action" id="workbench-parameter-${i}" data-workbench-parameter
          aria-label="${html(model.input + " " + value)}"><bdi dir="ltr">${value}</bdi></button>`).join("")}</div>${exercise ? check(labels) : ""}`,
      ...shared, steps: exercise ? [choose(wrong), click("workbench-check", [status("incorrect")]), choose(current), click("workbench-check", [status("correct")])] :
        [choose(1), choose(0)], data: { ...data, parameter: model }, mount: mountParameter,
    };
  }
  if (model.view === "graph") {
    const path = model.paths[0];
    const choose = route => route.slice(1).map((vertex, i) => click("workbench-node-" + vertex, [position(i + 2)]));
    const undo = route => route.slice(1).map((_, i) => click("workbench-undo", [position(route.length - i - 1)]));
    return { figure: figure(graphFigure(model, exercise, labels)), controls: exercise ?
      `<div class="scene-actions">${check(labels)}${actionButton("workbench-undo", labels.undo, "undo", { iconOnly: true })}</div>` : move,
      ...shared, steps: exercise ? [...choose(model.wrongPath), click("workbench-check", [status("incorrect")]), ...undo(model.wrongPath),
        ...choose(path), click("workbench-check", [status("correct")])] :
        [click("workbench-next", [position(2)]), click("workbench-previous", [position(1)])],
      data: { ...data, graph: model }, mount: mountGraph };
  }
  if (model.view === "trace") {
    const prediction = recipe.prediction;
    const options = prediction?.options.map((label, index) =>
      `<button type="button" class="scene-action" id="workbench-option-${index}" data-workbench-option><bdi>${html(label)}</bdi></button>`).join("");
    const controls = move + (prediction ? `<div id="workbench-prediction" hidden><span>${html(labels.predict)} <bdi>${html(model.fields[prediction.field])}</bdi></span>
      <div class="workbench-option-set">${options}</div>${check(labels)}</div>` : "");
    const steps = [];
    if (prediction) {
      for (let frame = 2; frame <= prediction.frame; frame++) steps.push(click("workbench-next", [position(frame)]));
      const answer = model.frames[prediction.frame].values[prediction.field];
      const correct = prediction.options.indexOf(answer);
      const wrong = correct === 0 ? 1 : 0;
      const choose = index => click("workbench-option-" + index, [reading("workbench-option-" + index, true, "aria-pressed")]);
      steps.push(choose(wrong), click("workbench-check", [status("incorrect")]), choose(correct),
        click("workbench-check", [position(prediction.frame + 1), status("correct")]));
    } else {
      steps.push(click("workbench-next", [position(2)]), click("workbench-previous", [position(1)]));
    }
    return { figure: figure(traceFigure(model, labels)), controls, ...shared, steps,
      data: { ...data, trace: { ...model, prediction } }, mount: mountTrace };
  }
  const reveal = `<button type="button" class="scene-action" id="workbench-reveal" data-any-primary aria-expanded="false" aria-controls="workbench-result">${html(labels.reveal)}</button>`;
  let controls = reveal;
  let steps = [click("workbench-reveal", [reading("workbench-equation", model.equation)])];
  if (exercise && model.bits) {
    controls = check(labels);
    const presses = [...model.answer].flatMap((bit, i) => (bit === "1" ? [0, 1] : [0]).map(value =>
      click("workbench-bit-" + i, [reading("workbench-bit-" + i, value)])));
    const flipped = model.answer[0] === "0" ? 1 : 0;
    steps = [...presses, click("workbench-bit-0", [reading("workbench-bit-0", flipped)]), click("workbench-check", [status("incorrect")]),
      click("workbench-bit-0", [reading("workbench-bit-0", model.answer[0])]), click("workbench-check", [status("correct")])];
  } else if (exercise) {
    controls = check(labels);
    const fill = value => ({ action: "input", control: "workbench-number", value: String(value), verify: [reading("workbench-number", value, "value")] });
    steps = [fill(Number(model.answer) + 1), click("workbench-check", [status("incorrect")]),
      fill(model.answer), click("workbench-check", [status("correct")])];
  }
  return { figure: figure(gridFigure(model, exercise)), controls, ...shared, steps, data: { ...data, grid: model }, mount: mountGrid };
}
