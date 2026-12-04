import { html } from "../../recipeVisuals.mjs";

const roman = ["i", "ii", "iii", "iv", "v", "vi"];
const letters = ["A", "B", "C", "D"];

function mountHeadings({ paragraphs, headings, labels, letters }) {
  const get = (id) => document.getElementById("headings-" + id);
  const tabs = [...get("tabs").querySelectorAll("button")];
  const options = [...get("options").querySelectorAll("button")];
  const showChoices = get("show");
  const panels = paragraphs.map((_, index) => get("paragraph-" + index));
  const draft = get("draft");
  const check = get("check");
  const next = get("next");
  const feedback = get("feedback");
  const saved = window.any.initialState;
  const focused = document.documentElement.hasAttribute("data-language-practice");
  const claimed = new Set();
  const entries = paragraphs.map((_, index) => {
    const entry = saved?.entries?.[index];
    const candidate = entry?.choice;
    const choice = Number.isInteger(candidate) && headings[candidate] && !claimed.has(candidate) ? candidate : null;
    if (choice !== null) claimed.add(choice);
    return { choice, draft: typeof entry?.draft === "string" ? entry.draft.slice(0, 150) : "",
      checked: choice !== null && entry?.checked === true };
  });
  let active = Number.isInteger(saved?.active) && entries[saved.active] ? saved.active : 0;
  let bankOpen = focused || saved?.bankOpen === true || entries.some(({ choice }) => choice !== null);
  if (focused) draft.closest(".headings-gist").hidden = true;

  function render() {
    const paragraph = paragraphs[active];
    const entry = entries[active];
    const correct = entry.checked && entry.choice === paragraph.heading;
    const assigned = new Map(entries.map(({ choice }, index) => [choice, index]));
    get("options").setAttribute("aria-hidden", String(!bankOpen));
    showChoices.hidden = bankOpen;
    tabs.forEach((button, index) => {
      const current = index === active;
      button.setAttribute("aria-pressed", String(current));
      button.toggleAttribute("data-done", entries[index].checked && entries[index].choice === paragraphs[index].heading);
      panels[index].hidden = !current;
    });
    options.forEach((button, index) => {
      const owner = assigned.get(index);
      const elsewhere = owner !== undefined && owner !== active;
      const reserved = elsewhere && entries[owner].checked && paragraphs[owner].heading === index;
      button.disabled = correct || reserved;
      button.setAttribute("aria-pressed", String(index === entry.choice));
      button.toggleAttribute("data-fit", correct && index === entry.choice);
      get("used-" + index).textContent = elsewhere ? letters[owner] : "";
      get("used-" + index).setAttribute("aria-label", elsewhere ? labels.paragraph + " " + letters[owner] : "");
    });
    panels[active].querySelectorAll("[data-line]").forEach((line, index) => {
      line.toggleAttribute("data-clue", entry.checked && index === paragraph.clue);
    });
    if (draft.value !== entry.draft) draft.value = entry.draft;
    check.disabled = entry.choice === null || entry.checked;
    next.hidden = !entry.checked || active === entries.length - 1;
    feedback.hidden = !entry.checked;
    if (entry.checked) {
      feedback.dataset.fit = correct ? "yes" : "no";
      get("outcome").textContent = correct ? labels.yes : labels.tryAgain;
      get("key").textContent = headings[paragraph.heading];
      get("reason").textContent = paragraph.reason;
      get("distractor").textContent = headings[paragraph.distractor];
      get("contrast").textContent = paragraph.contrast;
    }
  }

  function save() { window.any.saveState({ active, entries, bankOpen, completed: entries.every(entry => entry.checked) }); }
  function show(index) {
    if (!entries[index]) return;
    active = index;
    render();
    panels[index].focus({ preventScroll: true });
    save();
  }

  tabs.forEach((button, index) => button.addEventListener("click", () => show(index)));
  showChoices.addEventListener("click", () => {
    bankOpen = true;
    render();
    options.find((button) => !button.disabled)?.focus({ preventScroll: true });
    save();
  });
  options.forEach((button, index) => button.addEventListener("click", () => {
    const entry = entries[active];
    const previous = entries.find((candidate, position) => position !== active && candidate.choice === index);
    if (previous) { previous.choice = null; previous.checked = false; }
    entry.choice = entry.choice === index ? null : index;
    entry.checked = false;
    render();
    save();
  }));
  draft.addEventListener("input", () => { entries[active].draft = draft.value; save(); });
  check.addEventListener("click", () => {
    const entry = entries[active];
    const paragraph = paragraphs[active];
    if (entry.choice === null) return;
    const correct = entry.choice === paragraph.heading;
    window.any.answer({ question: `Choose a heading for paragraph ${active + 1}`, answer: headings[entry.choice],
      expected: headings[paragraph.heading], correct });
    entry.checked = true;
    if (entries.every(value => value.checked)) {
      window.any.complete?.({ outcome: paragraphs.every(({ heading }, slot) => entries[slot].choice === heading) ? "correct" : "incorrect" });
    }
    if (!correct) window.any.markHelp("hint");
    render();
    feedback.focus({ preventScroll: true });
    save();
  });
  next.addEventListener("click", () => show(active + 1));
  render();
}

const style = `
  .recipe[data-scene-kind=reading-headings] { gap:.7rem; }
  .recipe[data-scene-kind=reading-headings] > [data-any-figure] {
    display:grid; grid-template-columns:minmax(0,1.18fr) minmax(0,1fr); align-items:start; gap:1.15rem;
    margin:0; padding:0; min-height:0; color:var(--ink); background:transparent; overflow:visible;
  }
  .recipe .headings-read, .recipe .headings-bank { min-inline-size:0; }
  .recipe .headings-kicker { margin:0 0 .45rem; color:var(--muted); font-size:.76rem; font-weight:730; }
  .recipe .headings-tabs { display:flex; gap:.4rem; margin-block-end:.52rem; }
  .recipe .headings-tab {
    min-inline-size:44px; min-block-size:44px; padding:.3rem .5rem; border:1px solid var(--soft-line);
    border-radius:12px; font:inherit; font-weight:750; color:var(--ink); background:var(--paper);
  }
  .recipe .headings-tab[aria-pressed=true] { color:var(--on-accent); background:var(--accent); border-color:var(--accent-line); }
  .recipe .headings-tab[data-done]::after {
    display:inline-block; content:""; inline-size:.3rem; block-size:.3rem; border-radius:50%;
    margin-inline-start:.24rem; vertical-align:middle; background:var(--success-ink);
  }
  .recipe .headings-panel {
    margin:0; padding:.08rem 0 .12rem .75rem; border-left:2px solid var(--accent-line);
    color:var(--ink); font-size:1rem; line-height:1.68; text-align:start; overflow-wrap:anywhere;
  }
  .recipe .headings-panel[dir=rtl] { border-left:0; border-right:2px solid var(--accent-line); padding-inline:.75rem 0; }
  .recipe .headings-panel [data-clue] {
    background:var(--accent); color:var(--on-accent); box-decoration-break:clone; -webkit-box-decoration-break:clone;
    border-radius:3px; box-shadow:inset 0 -1px var(--accent-line); transition:background .16s ease;
  }
  .recipe .headings-gist { display:grid; gap:.22rem; margin-block-start:.74rem; }
  .recipe .headings-gist label { color:var(--muted); font-size:.76rem; font-weight:710; }
  .recipe .headings-gist input {
    min-inline-size:0; min-block-size:44px; padding:.45rem .64rem; border:1px solid var(--soft-line); border-radius:var(--radius-control);
    box-sizing:border-box; color:var(--ink); background:var(--paper); font:inherit; font-size:16px;
  }
  .recipe .headings-options { display:grid; gap:.34rem; }
  .recipe .headings-options[aria-hidden=true] { display:none; }
  .recipe :is(.headings-option,.headings-show) {
    display:grid; grid-template-columns:auto minmax(0,1fr) auto; align-items:center; gap:.48rem; inline-size:100%; min-block-size:44px;
    padding:.35rem .48rem; border:1px solid var(--soft-line); border-radius:12px; color:var(--ink); background:var(--paper);
    font:inherit; font-size:.86rem; line-height:1.3; text-align:start; overflow-wrap:anywhere;
    transition:background .16s ease,border-color .16s ease;
  }
  .recipe .headings-show { display:flex; justify-content:center; color:var(--on-accent); background:var(--accent); border-color:var(--accent-line); font-weight:750; }
  .recipe .headings-index, .recipe .headings-used:not(:empty) {
    display:grid; place-items:center; min-inline-size:1.48rem; block-size:1.48rem; padding-inline:.12rem;
    border-radius:7px; color:var(--muted); background:var(--stage); font-size:.73rem; font-weight:750; line-height:1;
  }
  .recipe .headings-option[aria-pressed=true] { border-color:var(--accent-line); color:var(--on-accent); background:var(--accent); }
  .recipe .headings-option[data-fit], .recipe .headings-option[data-fit] .headings-index {
    color:var(--success-ink); background:color-mix(in srgb,var(--success-ink) 10%,var(--paper));
  }
  .recipe .headings-option:disabled { cursor:default; }
  .recipe .headings-option:disabled:not([data-fit]) { color:var(--muted); background:transparent; }
  @media (hover:hover) and (pointer:fine) {
    .recipe :is(.headings-tab,.headings-option,.headings-show):hover:not(:disabled) { border-color:var(--accent-line); }
  }
  .recipe :is(.headings-option,.headings-tab,.headings-show,.headings-gist input):focus-visible {
    outline:2px solid var(--primary); outline-offset:2px;
  }
  html .recipe[data-scene-kind=reading-headings] > [data-any-result] {
    display:block; padding:0; min-height:0; border:0; background:transparent;
  }
  .recipe .headings-feedback {
    display:grid; gap:.18rem; padding:.2rem .7rem; border-inline-start:2px solid var(--accent-line);
    font-size:.88rem; line-height:1.6; overflow-wrap:anywhere;
  }
  .recipe .headings-feedback[data-fit=yes] { border-color:var(--success-ink); }
  .recipe .headings-feedback span { display:block; }
  .recipe .headings-feedback strong { font-weight:740; }
  .recipe .headings-contrast { margin-block-start:.2rem; color:var(--muted); }
  .recipe [hidden] { display:none !important; }
  @media (max-width:555px) {
    .recipe[data-scene-kind=reading-headings] > [data-any-figure] { grid-template-columns:minmax(0,1fr); gap:.85rem; }
  }
  @media (prefers-reduced-motion:reduce) {
    .recipe :is(.headings-option,.headings-panel [data-clue]) { transition:none; }
  }
`;

export function readingHeadings({ lang, passageLang, headings, paragraphs }) {

  const labels = {
    paragraph: "Paragraph", read: "Read a paragraph", pick: "Pick a heading for the whole paragraph",
    gist: "Main idea in your own words (optional)", placeholder: "What does this paragraph say about its topic?",
    show: "Show headings", check: "Check heading", next: "Next paragraph", yes: "This heading fits the whole paragraph.", tryAgain: "Best fit for the main idea",
  };
  const dir = /^(ar|fa|he|ur|ps|ckb)(?:-|$)/i.test(passageLang) ? "rtl" : "ltr";
  const tabs = paragraphs.map((_, index) => '<button class="headings-tab" type="button" id="headings-tab-' + index +
    '" aria-pressed="' + (index === 0) + '" aria-controls="headings-paragraph-' + index + '" aria-label="' + labels.paragraph +
    ' ' + letters[index] + '"><bdi dir="ltr">' + letters[index] + '</bdi></button>').join("");
  const panels = paragraphs.map(({ sentences }, index) => '<p class="headings-panel" id="headings-paragraph-' + index +
    '" dir="' + dir + '" lang="' + passageLang + '" tabindex="-1"' + (index ? " hidden" : "") + '>' +
    sentences.map((sentence, line) => '<span id="headings-line-' + index + '-' + line + '" data-line>' + html(sentence) + '</span>').join(" ") + '</p>').join("");
  const options = headings.map((heading, index) => '<button type="button" class="headings-option" id="headings-option-' + index +
    '" aria-pressed="false"><bdi class="headings-index" dir="ltr" aria-hidden="true">' + roman[index] + '</bdi><span>' +
    html(heading) + '</span><bdi class="headings-used" dir="ltr" id="headings-used-' + index + '"></bdi></button>').join("");
  const step = (control, target, expected, attribute) => ({ action: "click", control: "headings-" + control,
    verify: [{ target: "headings-" + target, expected, attribute }] });
  const first = paragraphs[0];
  return {
    figure: '<div class="headings-read"><p class="headings-kicker" id="headings-read">' + labels.read + '</p>' +
      '<div id="headings-tabs" class="headings-tabs" role="group" aria-labelledby="headings-read">' + tabs + '</div>' +
      '<div data-any-object>' + panels + '</div><div class="headings-gist"><label for="headings-draft">' + labels.gist +
      '</label><input id="headings-draft" type="text" dir="auto" maxlength="150" autocomplete="off" placeholder="' + labels.placeholder + '"></div></div>' +
      '<div class="headings-bank"><p class="headings-kicker" id="headings-pick">' + labels.pick + '</p>' +
      '<button class="headings-show" id="headings-show" type="button" aria-controls="headings-options">' + labels.show + '</button>' +
      '<div id="headings-options" class="headings-options" aria-hidden="true" dir="' + dir + '" lang="' + passageLang +
      '" role="group" aria-labelledby="headings-pick">' + options + '</div></div>',
    controls: '<button id="headings-check" type="button" data-any-primary disabled>' + labels.check +
      '</button><button id="headings-next" type="button" hidden>' + labels.next + '</button>',
    result: '<span id="headings-feedback" class="headings-feedback" tabindex="-1" hidden><span id="headings-outcome"></span>' +
      '<strong id="headings-key" lang="' + passageLang + '" dir="auto"></strong><span id="headings-reason"></span>' +
      '<span class="headings-contrast"><strong id="headings-distractor" lang="' + passageLang + '" dir="auto"></strong>' +
      '<span id="headings-contrast"></span></span></span>',
    steps: [step("show", "options", "false", "aria-hidden"),
      step("option-" + first.heading, "option-" + first.heading, "true", "aria-pressed"),
      step("check", "reason", first.reason),
      step("next", "line-1-0", paragraphs[1].sentences[0])],
    mount: mountHeadings, data: { paragraphs, headings, labels, letters }, style,
  };
}
