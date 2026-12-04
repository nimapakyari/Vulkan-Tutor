import { html } from "../../recipeVisuals.mjs";

// Positions are schematic. The days need only appear in the right order and within the right window.
const windows = [[35, 70], [4, 96]];
function spread(count, from, to) {
  return Array.from({ length: count }, (_, index) => from + (to - from) * (index + 1) / (count + 1));
}

function mountTimeline({ frames, labels, locale, event, points, ranges }) {
  const get = (id) => document.getElementById("tense-" + id);
  const diagram = get("rail");
  const markers = [...diagram.querySelectorAll("[data-event]")];
  const buttons = [...document.querySelectorAll("[data-window]")];
  const draft = get("draft");
  const reveal = get("reveal");
  const model = get("model");
  const numerals = new Intl.NumberFormat(locale);
  const saved = window.any.initialState;
  const entries = frames.map((_, index) => ({
    draft: typeof saved?.entries?.[index]?.draft === "string" ? saved.entries[index].draft.slice(0, 360) : "",
    shown: saved?.entries?.[index]?.shown === true,
  }));
  let index = saved?.index === 1 ? 1 : 0;

  function renderDraft() {
    const { shown } = entries[index];
    model.hidden = !shown;
    reveal.disabled = !shown && !draft.value.trim();
    reveal.setAttribute("aria-expanded", String(shown));
    reveal.textContent = shown ? labels.hide : labels.compare;
  }
  function renderWindow() {
    const [start, end] = ranges[index];
    let count = 0;
    markers.forEach((marker, position) => {
      const included = points[position] > start && points[position] < end;
      marker.toggleAttribute("data-in-window", included);
      count += Number(included);
    });
    diagram.dataset.windowMode = index ? "through" : "closed";
    diagram.style.setProperty("--window-start", start + "%");
    diagram.style.setProperty("--window-width", (end - start) + "%");
    buttons.forEach((button, position) => button.setAttribute("aria-pressed", String(position === index)));
    get("count").textContent = numerals.format(count) + " " + event;
    get("boundary").textContent = index ? labels.through : labels.closed;
    get("task").textContent = frames[index].task;
    get("sample").textContent = frames[index].sample;
    get("reason").textContent = frames[index].reason;
    draft.value = entries[index].draft;
    renderDraft();
  }
  const save = () => window.any.saveState({ index, entries });
  buttons.forEach((button, position) => button.addEventListener("click", () => {
    if (position === index) return;
    index = position;
    renderWindow();
    save();
  }));
  draft.addEventListener("input", () => {
    entries[index].draft = draft.value;
    renderDraft();
    save();
  });
  reveal.addEventListener("click", () => {
    entries[index].shown = !entries[index].shown;
    if (entries[index].shown) window.any.markHelp("solution");
    if (entries.every(entry => entry.shown && entry.draft.trim().length >= 5)) window.any.complete?.({ outcome: "finished" });
    renderDraft();
    save();
  });
  renderWindow();
}

const style = `
  .recipe[data-scene-kind=tense-timeline] { gap:.7rem; }
  .recipe[data-scene-kind=tense-timeline] > [data-any-figure] { display:grid; gap:.68rem; background:transparent; padding:0; border-radius:0; }
  .recipe .tense-context { font-size:.89rem; color:#c4d4df; margin:0; }
  .recipe .tense-windows { display:flex; flex-wrap:wrap; gap:.5rem; align-items:center; }
  .recipe .tense-windows button { min-block-size:44px; padding:.4rem .7rem; border:1px solid var(--disabled-ink); border-radius:8px; color:var(--divider); background:var(--ink); font-size:.86rem; font-weight:720; }
  .recipe .tense-windows button[aria-pressed=true] { background:var(--body-ink); border-color:var(--notice-line); color:var(--notice-fill); }
  .recipe .tense-windows button[data-window=through][aria-pressed=true] { background:var(--body-ink); border-color:var(--brand-ice); color:var(--success-fill); }
  .recipe .tense-scale { --window-ink:#ffc992; position:relative; margin-inline:.2rem; min-block-size:56px; margin-block:0 .08rem; }
  .recipe .tense-scale[data-window-mode=through] { --window-ink:#b0e7d6; }
  .recipe .tense-axis,.recipe .tense-band,.recipe .tense-event,.recipe .tense-now { position:absolute; }
  .recipe .tense-axis { top:28px; left:1%; right:4%; height:1px; background:#75858f; }
  .recipe .tense-band { top:13px; left:var(--window-start); width:var(--window-width); height:30px; border:2px solid var(--window-ink); border-radius:7px; background:color-mix(in srgb,var(--window-ink) 16%,#202429); }
  .recipe .tense-event { top:23px; left:var(--event); width:11px; height:11px; transform:translateX(-50%); border-radius:50%; border:2px solid #8b9cad; background:#222931; }
  .recipe .tense-event[data-in-window] { background:var(--window-ink); border-color:var(--window-ink); box-shadow:0 0 0 3px #222831; }
  .recipe .tense-now { top:6px; bottom:0; left:96%; border-inline-start:1px dashed #a7b8c6; }
  .recipe .tense-axis-labels,.recipe .tense-window-info { display:flex; justify-content:space-between; flex-wrap:wrap; gap:.3rem .8rem; align-items:center; }
  .recipe .tense-axis-labels { color:#b8c9d3; font-size:.75rem; }
  .recipe .tense-window-info { border-block-start:1px solid #45525d; padding-block-start:.47rem; font-size:.81rem; margin-block-start:.05rem; }
  .recipe #tense-count { color:#e6eff4; font-weight:730; }
  .recipe #tense-boundary { color:#bacbd5; }
  .recipe .tense-editor { display:grid; gap:.4rem; font-size:.9rem; }
  .recipe .tense-editor label { font-weight:730; }
  .recipe .tense-editor textarea { display:block; inline-size:100%; min-block-size:4.2rem; padding:.57rem .67rem; background:var(--ink); color:var(--disabled-fill); border:1px solid var(--success-line); border-radius:8px; text-align:start; }
  .recipe[data-scene-kind=tense-timeline] > [data-any-result] { background:transparent; border-radius:0; padding:0; min-block-size:0; }
  .recipe .tense-model { display:grid; gap:.35rem; padding:.42rem .63rem; border-inline-start:2px solid #acc9e4; }
  .recipe .tense-model strong { color:#c4dff1; font-size:.78rem; }
  .recipe #tense-sample { color:#f0f6f7; font-size:1rem; }
  .recipe #tense-reason { color:#c8d8de; font-size:.83rem; }
  @media (prefers-reduced-motion:no-preference) {
    .recipe .tense-band { transition:left 320ms cubic-bezier(.2,.8,.24,1), width 320ms cubic-bezier(.2,.8,.24,1), background-color 200ms ease; }
    .recipe .tense-event { transition:background-color 190ms ease,border-color 190ms ease; }
  }
`;

export function tenseTimeline({ lang, situation, event, closed, through, outsideBefore }) {

  const labels = {
    windows: "Reporting window", axis: "Event timeline", past: "Earlier", now: "Now", closed: "Window already ended", through: "Window reaches now",
    compare: "See a sample", hide: "Hide sample", example: "One possible response", draft: "Your English sentence",
  };
  const frames = [closed, through];
  const [[closedStart, closedEnd], [past, now]] = windows;
  const positions = [...spread(outsideBefore, past, closedStart), ...spread(2, closedStart, closedEnd), ...spread(2 - outsideBefore, closedEnd, now)];
  const points = positions.map((position) => '<i class="tense-event" data-event style="--event:' + position + '%"></i>').join("");
  const step = (control, target, expected, attribute) => ({ action: "click", control: "tense-" + control,
    verify: [{ target: "tense-" + target, expected, attribute }] });
  return {
    figure: '<p class="tense-context">' + html(situation) + '</p><div class="tense-windows" role="group" aria-label="' + labels.windows + '">' +
      frames.map((frame, index) => '<button type="button" data-window="' + (index ? 'through' : 'closed') + '" id="tense-window-' + index +
        '" aria-pressed="' + String(index === 0) + '" lang="en" dir="ltr">' + html(frame.label) + '</button>').join("") + '</div>' +
      '<div role="group" aria-label="' + labels.axis + '"><div class="tense-scale" id="tense-rail" data-any-object dir="ltr" aria-hidden="true">' +
      '<i class="tense-axis"></i><i class="tense-band"></i><i class="tense-now"></i>' + points + '</div>' +
      '<div class="tense-axis-labels" dir="ltr"><bdi>' + labels.past + '</bdi><bdi>' + labels.now + '</bdi></div></div>' +
      '<div class="tense-window-info" role="status"><span id="tense-count"></span><span id="tense-boundary"></span></div>' +
      '<div class="tense-editor"><label for="tense-draft" id="tense-task">' + html(closed.task) + '</label>' +
      '<textarea id="tense-draft" lang="en" dir="ltr" rows="2" maxlength="360" placeholder="' + labels.draft + '"></textarea></div>',
    controls: '<button type="button" id="tense-reveal" disabled aria-controls="tense-model" aria-expanded="false" data-any-primary>' + labels.compare + '</button>',
    result: '<span class="tense-model" id="tense-model" hidden><strong>' + labels.example +
      '</strong><span id="tense-sample" lang="en" dir="ltr"></span><span id="tense-reason"></span></span>',
    steps: [step("window-1", "rail", "through", "data-window-mode"),
      { action: "input", control: "tense-draft", value: "✎", verify: [{ target: "tense-draft", expected: "✎", attribute: "value" }] },
      step("reveal", "sample", through.sample), step("window-0", "rail", "closed", "data-window-mode")],
    mount: mountTimeline, data: { frames, labels, locale: "en", event, points: positions, ranges: windows }, style, sharedStyle: false,
  };
}
