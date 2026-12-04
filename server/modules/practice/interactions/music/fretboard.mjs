import { guitarPositions } from "../../../../../shared/practice/fretboard.ts";
import { createPluckPlayer } from "../../../../../shared/practice/pluckPlayer.mjs";
import { html } from "../../recipeVisuals.mjs";

function mountFretboard({ positions, start, labels, locale }, createPlayer) {
  const get = (id) => document.getElementById(id);
  const board = get("guitar-board");
  const keys = [...board.querySelectorAll("button")];
  const [pin, both, sound] = ["guitar-pin", "guitar-both", "guitar-sound"].map(get);
  const result = get("guitar-relationship");
  const audioStatus = get("guitar-audio-status");
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const player = createPlayer();
  const reducedMotion = window.any?.motion ?? matchMedia("(prefers-reduced-motion: reduce)");
  const saved = window.any.initialState;
  const valid = (index) => Number.isInteger(index) && index >= 0 && index < positions.length;
  let selected = valid(saved?.selected) ? saved.selected : -1;
  let reference = valid(saved?.reference) ? saved.reference : start;
  let keyFocus = selected >= 0 ? selected : reference >= 0 ? reference : positions.length - 6;
  let audible = saved?.sound !== false;
  let animationTimer;
  let request = 0;

  function readout(region, index) {
    const pitch = positions[index];
    const note = get("guitar-" + region + "-note");
    note.textContent = pitch?.note ?? "—";
    const frequency = get("guitar-" + region + "-hz");
    frequency.textContent = pitch ? format.format(pitch.hz) + " " + labels.hz : "";
    frequency.dataset.hz = pitch ? String(pitch.hz) : "";
  }
  function render() {
    keys.forEach((button, index) => {
      button.tabIndex = keyFocus === index ? 0 : -1;
      button.setAttribute("aria-pressed", String(selected === index));
      button.toggleAttribute("data-reference", reference === index);
      button.setAttribute("aria-label", button.dataset.place + (reference === index ? " · " + labels.reference : ""));
    });
    readout("reference", reference);
    readout("current", selected);
    const paired = selected >= 0 && reference >= 0 && selected !== reference;
    pin.disabled = selected < 0 || selected === reference;
    both.disabled = !paired || !audible;
    sound.setAttribute("aria-pressed", String(audible));
    const distance = paired ? positions[selected].midi - positions[reference].midi : null;
    const comparison = distance === null ? "" : distance === 0 ? "unison" : distance % 12 === 0 ? "octave" : "different";
    result.dataset.comparison = comparison;
    result.textContent = comparison === "different" ? labels[distance > 0 ? "higher" : "lower"] : labels[comparison] ?? "";
  }
  function save() { window.any.saveState({ selected, reference, sound: audible }); }
  function pulse(index) {
    if (reducedMotion.matches) return;
    keys[index].firstElementChild.animate([
      { transform: "scale(.72)", opacity: 0.7 },
      { transform: "scale(1.27)", opacity: 1, offset: 0.34 },
      { transform: "scale(1)", opacity: 1 },
    ], { duration: 285, easing: "cubic-bezier(.2,.8,.25,1)" });
  }
  function play(indices, event) {
    clearTimeout(animationTimer);
    pulse(indices[0]);
    if (indices.length === 2) animationTimer = setTimeout(() => pulse(indices[1]), player.spacingMs);
    if (!event.isTrusted || !audible) return;
    const current = ++request;
    void player.play(indices.map((index) => positions[index])).then((available) => {
      if (current === request) audioStatus.textContent = available ? "" : labels.unavailable;
    });
  }
  board.addEventListener("click", (event) => {
    const key = event.target.closest("button[data-position]");
    if (!key) return;
    selected = keyFocus = Number(key.dataset.position);
    render();
    play([selected], event);
    save();
  });
  board.addEventListener("keydown", (event) => {
    const moves = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
    const key = event.target.closest("button[data-position]");
    if (!key || !Object.hasOwn(moves, event.key)) return;
    event.preventDefault();
    const { row, column } = positions[Number(key.dataset.position)];
    const [rowStep, columnStep] = moves[event.key];
    const limit = (value) => Math.max(0, Math.min(5, value));
    keys[keyFocus].tabIndex = -1;
    keyFocus = limit(row + rowStep) * 6 + limit(column + columnStep);
    keys[keyFocus].tabIndex = 0;
    keys[keyFocus].focus({ preventScroll: true });
  });
  pin.addEventListener("click", () => {
    reference = selected;
    render();
    keys[keyFocus].focus({ preventScroll: true });
    save();
  });
  both.addEventListener("click", (event) => play([reference, selected], event));
  sound.addEventListener("click", () => {
    audible = !audible;
    if (!audible) {
      request++;
      player.stop();
      audioStatus.textContent = "";
      clearTimeout(animationTimer);
    }
    render();
    save();
  });
  window.addEventListener("pagehide", () => { clearTimeout(animationTimer); player.stop(); });
  render();
  for (const key of keys) key.disabled = false;
}

const style = `
  .recipe[data-scene-kind=fretboard] {
    --guitar-ref:#ffce8c; --guitar-now:#b5ead8; --guitar-rule:#526471;
    gap:var(--interaction-row-gap,var(--space-3));
  }
  .recipe[data-scene-kind=fretboard] > [data-any-figure] { background:transparent; color:var(--interaction-ink,var(--ink)); border:0; padding:0; }
  .recipe .guitar-prompt { margin:0 0 var(--space-3); font-weight:680; font-size:var(--interaction-body-size,1rem); }
  .recipe .guitar-model { display:block; margin:0 auto; width:min(100%,44rem); }
  .recipe .guitar-board {
    width:100%; table-layout:fixed; border-collapse:separate; border-spacing:0; font-variant-numeric:tabular-nums;
    text-align:center; color:#eee4d8; --string:#c9bda7;
  }
  .recipe .guitar-board caption,.recipe .guitar-keyboard {
    position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap;
  }
  .recipe .guitar-board th { text-align:center; padding:0 .15rem; font-size:.75rem; font-weight:720; color:#d1d8dc; }
  .recipe .guitar-board thead th { padding-block:.21rem .36rem; }
  .recipe .guitar-board :is(thead th:first-child,tbody th) { width:clamp(2.5rem,8vw,3.9rem); }
  .recipe .guitar-board tbody th { color:#dfd6c9; font-size:.72rem; padding-inline-end:.2rem; }
  .recipe .guitar-board tbody th small { display:block; color:#abbcc4; font-size:.69rem; }
  .recipe .guitar-board td { position:relative; padding:0; background:#423132; }
  .recipe .guitar-board td.fret-open { background:#29313a; }
  .recipe .guitar-board td.fret-nut { box-shadow:inset 3px 0 #e3c9a7; }
  .recipe .guitar-board td.fret-jump { border-inline-start:2px dashed #f0cbaa; }
  .recipe .guitar-board td:not(.fret-open,.fret-nut,.fret-jump) { border-inline-start:1.5px solid #a48a76; }
  .recipe .guitar-board td.fret-end { border-inline-end:1.5px solid #a48a76; }
  .recipe .guitar-board tbody tr:first-child td.fret-open { border-start-start-radius:8px; }
  .recipe .guitar-board tbody tr:last-child td.fret-open { border-end-start-radius:8px; }
  .recipe .guitar-board tbody tr:first-child td.fret-end { border-start-end-radius:9px; }
  .recipe .guitar-board tbody tr:last-child td.fret-end { border-end-end-radius:9px; }
  .recipe .guitar-board tbody tr:first-child td { border-block-start:1px solid #917368; }
  .recipe .guitar-board tbody tr:last-child td { border-block-end:1px solid #917368; }
  .recipe .guitar-board td::before {
    position:absolute; content:""; inset-inline:0; inset-block-start:50%; block-size:var(--wire);
    transform:translateY(-50%); background:var(--string); opacity:.63; pointer-events:none;
  }
  .recipe .guitar-board td.fret-inlay { background:#4c3836; }
  .recipe .guitar-board tbody tr:nth-child(3) td.fret-inlay::after {
    content:""; position:absolute; inset-block-end:-.17rem; inset-inline-start:calc(50% - .17rem);
    inline-size:.34rem; aspect-ratio:1; border-radius:50%; background:#c9a37e; opacity:.74; pointer-events:none; z-index:1;
  }
  .recipe .guitar-board button {
    touch-action:manipulation; position:relative; display:grid; place-items:center; width:100%; height:clamp(39px, 9.8vw, 47px);
    min-block-size:0; margin:0; padding:0; border-radius:4px; border:0; color:inherit; background:transparent; box-shadow:none;
  }
  .recipe .guitar-board button:focus-visible { outline:2px solid var(--disabled-fill); outline-offset:-4px; z-index:1; }
  .recipe .guitar-finger {
    display:grid; place-items:center; width:clamp(1.3rem,4.7vw,1.68rem); aspect-ratio:1; border:1px solid transparent;
    border-radius:50%; position:relative; pointer-events:none;
  }
  .recipe .guitar-finger::after { content:""; width:.31rem; aspect-ratio:1; border-radius:50%; background:transparent; }
  .recipe .guitar-board button:is(:hover,:focus-visible) .guitar-finger { border-color:var(--notice-line); background:var(--ink); }
  .recipe .guitar-board button[data-reference] .guitar-finger { border:2px solid var(--guitar-ref); background:var(--body-ink); }
  .recipe .guitar-board button[aria-pressed=true] .guitar-finger { background:var(--guitar-now); border-color:var(--guitar-now); }
  .recipe .guitar-board button[aria-pressed=true] .guitar-finger::after { background:var(--body-ink); }
  .recipe .guitar-board button[data-reference][aria-pressed=true] .guitar-finger { box-shadow:0 0 0 2px var(--guitar-ref); }
  .recipe[data-scene-kind=fretboard] > [data-any-controls] { justify-content:flex-start; }
  .recipe[data-scene-kind=fretboard] > [data-any-controls] .guitar-audible[aria-pressed=true] {
    background:var(--body-ink); border-color:var(--success-line); color:var(--success-fill);
  }
  .recipe .guitar-audio-status:not(:empty) { color:var(--notice-fill); font-size:.8rem; }
  .recipe[data-scene-kind=fretboard] > [data-any-result] { padding:.5rem 0 .1rem; border:0; background:transparent; }
  .recipe .guitar-readouts { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.7rem; }
  .recipe .guitar-readout { display:grid; gap:.19rem; border-inline-start:2px solid var(--guitar-ref); padding-inline-start:.6rem; min-width:0; }
  .recipe .guitar-readout:last-child { border-inline-start-color:var(--guitar-now); }
  .recipe .guitar-readout bdi { font-size:1.1rem; font-weight:800; }
  .recipe .guitar-readout :is(small,span) { color:var(--interaction-muted,var(--muted)); font-size:var(--interaction-label-size,.875rem); }
  .recipe #guitar-relationship:not(:empty) { display:block; margin-block-start:.55rem; font-size:.87rem; color:#d9e5e8; }
  .recipe #guitar-relationship[data-comparison=unison] { color:#bbebd6; }
`;

export function fretboard({ lang, prompt, firstFret, reference }) {

  const locale = "en";
  const labels = {
    board: "Guitar fretboard in standard tuning", open: "Open", fret: "fret", string: "String", reference: "Reference", current: "Your note",
    pin: "Set reference", both: "Hear both", sound: "Sound", hz: "Hz",
    keyboard: "Use the arrow keys to move. Press Enter or Space to pluck.",
    unison: "Same pitch, different position", octave: "Same note name, different octave",
    higher: "Your note is higher than the reference.", lower: "Your note is lower than the reference.",
    unavailable: "Audio is unavailable in this browser.",
  };
  const number = new Intl.NumberFormat(locale);
  const positions = guitarPositions(firstFret);
  const start = reference ? positions.findIndex(({ string, fret }) => reference.string === string && reference.fret === fret) : -1;
  const rows = Array.from({ length: 6 }, (_, row) => {
    const items = positions.slice(row * 6, row * 6 + 6);
    const open = items[0];
    return '<tr style="--wire:' + (1 + row * 0.33) + 'px"><th scope="row"><small>' + number.format(open.string) +
      '</small><bdi>' + open.note + '</bdi></th>' + items.map(({ column, row, string, fret }) => {
      const index = row * 6 + column;
      const location = labels.string + " " + number.format(string) + " · " + (fret ? labels.fret + " " + number.format(fret) : labels.open);
      const first = firstFret === 1 ? "fret-nut" : "fret-jump";
      const classes = [column === 0 ? "fret-open" : column === 1 ? first : "", column === 5 ? "fret-end" : "",
        [3, 5, 7, 9, 12].includes(fret) ? "fret-inlay" : ""].join(" ");
      return '<td class="' + classes + '"><button type="button" id="guitar-position-' + index +
        '" data-position="' + index + '" data-place="' + html(location) + '" aria-label="' + html(location) + '" disabled>' +
        '<span class="guitar-finger" aria-hidden="true"></span></button></td>';
    }).join("") + "</tr>";
  }).join("");
  const readout = (region) => '<span class="guitar-readout"><small>' + labels[region] + '</small><bdi id="guitar-' + region +
    '-note" lang="en" dir="ltr">—</bdi><span id="guitar-' + region + '-hz"></span></span>';
  const witness = start >= 0 ? positions.findIndex(({ midi }, index) => index !== start && midi === positions[start].midi) : 30;
  const expected = positions[witness];
  const steps = [{ action: "click", control: "guitar-position-" + witness, verify: [
    { target: "guitar-current-note", expected: expected.note },
    { target: "guitar-current-hz", attribute: "data-hz", expected: String(expected.hz) },
    ...(start < 0 ? [] : [{ target: "guitar-relationship", expected: labels.unison }]),
  ] }];
  if (start < 0) steps.push({ action: "click", control: "guitar-pin", verify: [{ target: "guitar-reference-note", expected: expected.note }] });
  return {
    figure: '<p class="guitar-prompt">' + html(prompt) + '</p><div data-any-object class="guitar-model" dir="ltr">' +
      '<p class="guitar-keyboard" id="guitar-keyboard" dir="auto">' + labels.keyboard + '</p>' +
      '<table id="guitar-board" class="guitar-board" aria-describedby="guitar-keyboard"><caption>' + labels.board + '</caption><thead><tr>' +
      '<th scope="col">' + labels.string + '</th>' + positions.slice(0, 6).map(({ fret }) =>
        '<th scope="col">' + (fret ? number.format(fret) : labels.open) + '</th>').join("") +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>',
    controls: '<button type="button" id="guitar-both" data-any-primary>' + labels.both + '</button>' +
      '<button type="button" id="guitar-pin">' + labels.pin + '</button>' +
      '<button type="button" id="guitar-sound" class="guitar-audible" aria-pressed="true">' + labels.sound + '</button>' +
      '<span class="guitar-audio-status" id="guitar-audio-status" aria-live="polite"></span>',
    result: '<span class="guitar-readouts">' + readout("reference") + readout("current") + '</span><span id="guitar-relationship"></span>',
    steps, mount: mountFretboard, helper: createPluckPlayer, data: { positions, start, labels, locale }, style, sharedStyle:false,
  };
}
