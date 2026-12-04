import { actionButton, html } from "./recipeVisuals.mjs";

function mountDeck({ cards, termLanguage }) {
  const get = id => document.getElementById(id);
  const card = get("deck-card");
  const previous = get("deck-previous");
  const next = get("deck-next");
  const mark = get("deck-mark");
  const review = get("deck-review");
  const indexPanel = get("deck-index");
  const search = get("deck-search");
  const saved = window.any.initialState;
  const indices = cards.map((_, index) => index);
  const valid = value => Number.isInteger(value) && indices.includes(value);
  const marked = new Set(Array.isArray(saved?.marked) ? saved.marked.filter(valid) : []);
  let index = valid(saved?.index) ? saved.index : 0;
  let shown = saved?.shown === true;
  let reviewing = saved?.reviewing === true && marked.has(index);
  const cycle = () => reviewing ? indices.filter(item => marked.has(item)) : indices;
  const save = () => window.any.saveState({ index, shown, marked: [...marked], reviewing });
  const label = (button, value) => {
    button.setAttribute("aria-label", value);
    button.title = value;
  };

  function show() {
    const { term, meaning, example, exampleMeaning, usage } = cards[index];
    get("deck-term").textContent = term;
    get("deck-back-term").textContent = term;
    get("deck-meaning").textContent = meaning;
    for (const [id, value] of [["deck-usage", usage], ["deck-example", example], ["deck-example-meaning", exampleMeaning]]) {
      const field = get(id);
      field.textContent = value ?? "";
      field.hidden = !value;
    }
    card.dataset.face = shown ? "meaning" : "term";
    const announcement = shown ? [term, meaning, example, exampleMeaning].filter(Boolean).join(". ") : term;
    card.setAttribute("aria-label", shown ? `${announcement}. Show word.` : `${term}. Reveal meaning.`);
    const live = get("deck-announcement");
    if (live.textContent !== announcement) live.textContent = announcement;
    get("deck-front").setAttribute("aria-hidden", String(shown));
    get("deck-back").setAttribute("aria-hidden", String(!shown));
    const order = cycle();
    const step = order.indexOf(index);
    get("deck-progress").textContent = `${reviewing ? "Review " : ""}${step + 1} / ${order.length}`;
    if ((step === 0 && document.activeElement === previous) || (step === order.length - 1 && document.activeElement === next)) {
      card.focus({ preventScroll: true });
    }
    previous.disabled = step <= 0;
    next.disabled = step >= order.length - 1;
    const needsReview = marked.has(index);
    mark.setAttribute("aria-pressed", String(needsReview));
    label(mark, needsReview ? "Remove review mark" : "Mark for review");
    review.hidden = !marked.size;
    label(review, reviewing ? "Show all cards" : `Review marked cards (${marked.size})`);
  }

  function open(target, answer = false) {
    index = target;
    shown = answer;
    delete card.dataset.flipMotion;
    show();
    save();
  }

  function move(offset) {
    const order = cycle();
    const target = order[order.indexOf(index) + offset];
    if (target !== undefined) open(target);
  }

  card.addEventListener("click", event => {
    card.toggleAttribute("data-flip-motion", event.detail > 0);
    shown = !shown;
    show();
    save();
  });
  previous.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  card.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    move(event.key === "ArrowLeft" ? -1 : 1);
  });
  get("deck-listen").addEventListener("click", () => window.any.speak(cards[index].term, termLanguage));
  mark.addEventListener("click", () => {
    const step = cycle().indexOf(index);
    if (marked.has(index)) marked.delete(index);
    else marked.add(index);
    if (reviewing && !marked.has(index)) {
      if (!marked.size) reviewing = false;
      const order = cycle();
      open(reviewing ? order[Math.min(step, order.length - 1)] : index);
    } else { show(); save(); }
  });
  review.addEventListener("click", () => {
    reviewing = !reviewing;
    open(cycle()[0]);
    card.focus({ preventScroll: true });
  });

  const normalize = value => value.normalize("NFKC").trim().toLowerCase();
  const rows = cards.map(({ term, meaning }, i) => {
    const row = document.createElement("li");
    const pick = document.createElement("button");
    pick.type = "button";
    pick.id = `deck-entry-${i}`;
    pick.dataset.term = term;
    const title = document.createElement("strong");
    title.lang = termLanguage;
    title.dir = "auto";
    title.textContent = term;
    const detail = document.createElement("span");
    detail.lang = get("deck-meaning").lang;
    detail.dir = "auto";
    detail.textContent = meaning;
    pick.append(title, detail);
    row.append(pick);
    get("deck-list").append(row);
    pick.addEventListener("click", () => {
      if (reviewing && !marked.has(i)) reviewing = false;
      indexPanel.open = false;
      open(i, true);
      card.focus({ preventScroll: true });
    });
    return { row, value: normalize(term + " " + meaning) };
  });
  search.addEventListener("input", () => {
    const query = normalize(search.value);
    let matches = 0;
    for (const { row, value } of rows) {
      row.hidden = !value.includes(query);
      if (!row.hidden) matches++;
    }
    get("deck-no-matches").hidden = matches > 0;
  });
  show();
}

export function flashcards({ cards, termLanguage, meaningLanguage = "en" }) {
  const [first, second] = cards;
  const term = `lang="${html(termLanguage)}" dir="auto"`;
  const meaning = `lang="${html(meaningLanguage)}" dir="auto"`;
  const action = (id, label, icon, hidden = false) => actionButton(id, label, icon, { iconOnly: true, hidden });
  return {
    figure: `<div class="deck-stage" data-any-object>
      <button class="deck-card" id="deck-card" type="button" data-face="term" aria-label="${html(first.term)}. Reveal meaning.">
        <span class="deck-faces">
          <span class="deck-face deck-front" id="deck-front"><strong id="deck-term" ${term}>${html(first.term)}</strong><small>Reveal meaning</small></span>
          <span class="deck-face deck-back" id="deck-back" aria-hidden="true"><span id="deck-back-term" ${term}></span>
            <strong id="deck-meaning" ${meaning}></strong><small id="deck-usage" ${meaning}></small>
            <span class="deck-example" id="deck-example" ${term}></span><small id="deck-example-meaning" ${meaning}></small></span>
        </span>
      </button>
    </div>`,
    controls: `<div class="deck-toolbar" data-deck-control-layout="review" role="group" aria-label="Flashcard controls">
      <div class="deck-tools">${action("deck-listen", "Hear word", "listen")}${action("deck-mark", "Mark for review", "clock")}
      ${action("deck-review", "Review marked cards", "reset", true)}</div>
      <div class="deck-navigation">${action("deck-previous", "Previous card", "previous")}<span id="deck-progress">1 / ${cards.length}</span>
      ${action("deck-next", "Next card", "next")}</div>
    </div><details class="deck-index" id="deck-index"><summary id="deck-index-toggle">Word list</summary>
      <label for="deck-search" class="deck-visually-hidden">Find a word</label><input id="deck-search" type="search" placeholder="Find a word" autocomplete="off">
      <ul id="deck-list"></ul><p id="deck-no-matches" hidden>No matching words.</p></details>`,
    result: '<span id="deck-announcement"></span>', data: { cards, termLanguage }, mount: mountDeck, style, sharedStyle: false,
    steps: [
      { action: "click", control: "deck-card", verify: [{ target: "deck-card", attribute: "data-face", expected: "meaning" }, { target: "deck-meaning", expected: first.meaning }] },
      { action: "click", control: "deck-next", verify: [{ target: "deck-term", expected: second.term }, { target: "deck-card", attribute: "data-face", expected: "term" }] },
      { action: "click", control: "deck-index-toggle", verify: [{ target: "deck-entry-0", attribute: "data-term", expected: first.term }] },
      { action: "click", control: "deck-entry-0", verify: [{ target: "deck-card", attribute: "data-face", expected: "meaning" }, { target: "deck-meaning", expected: first.meaning }] },
    ],
  };
}

const style = `
.recipe[data-scene-kind=flashcards] { gap:0; color:var(--ink); }
.recipe[data-scene-kind=flashcards] > :is([data-any-figure],[data-any-controls]) { padding:0; border:0; background:transparent; min-inline-size:0; }
.recipe[data-scene-kind=flashcards] > [data-any-controls] { display:grid; grid-template-columns:minmax(0,1fr); gap:0; }
.recipe[data-scene-kind=flashcards] > [data-any-result], .deck-visually-hidden { position:absolute; inline-size:1px; min-block-size:0;
  block-size:1px; overflow:hidden; clip-path:inset(50%); padding:0; border:0; }
.deck-stage { position:relative; isolation:isolate; display:grid; padding:.28rem .28rem .7rem; }
.deck-stage::before { content:""; position:absolute; z-index:-1; inset:.28rem .65rem .25rem; border-radius:1.05rem;
  background:#174c56; box-shadow:0 .22rem 0 #b5c5b9, 0 .45rem .9rem #12372d29; }
.recipe .deck-card { display:block; min-inline-size:0; min-block-size:0; padding:0; border:0; border-radius:1.05rem;
  background:transparent; text-align:start; box-shadow:none; perspective:850px; }
.recipe .deck-card:hover { background:transparent; }
.deck-faces { display:grid; transform-style:preserve-3d; }
.deck-face { display:grid; grid-area:1/1; align-content:center; min-block-size:12rem; min-inline-size:0; gap:.3rem; padding:clamp(.95rem,4vw,2.25rem);
  border:1px solid #ffffff36; border-radius:1.05rem; backface-visibility:hidden; overflow-wrap:anywhere; }
.deck-front { justify-items:start; background:radial-gradient(ellipse at 86% 16%,#316d70,#123844 77%); color:#f8fffb;
  box-shadow:inset 0 1px 0 #ffffff42; }
.deck-front strong { font-family:var(--activity-heading-font,serif); font-size:clamp(1.75rem,6.6vw,2.85rem); line-height:1.16; }
.deck-front small { margin-block-start:.4rem; color:#c2e0d9; font-size:.84rem; }
.deck-back { transform:rotateY(180deg); justify-items:start; background:linear-gradient(145deg,#f9f3dd,#d9eee2); color:#203e40;
  border-color:#758e8055; }
.deck-back > span:first-child { font-size:.82rem; color:#476562; }
.deck-back strong { font-size:clamp(1.24rem,4.7vw,1.8rem); line-height:1.25; }
.deck-back small { font-size:.85rem; color:#405c57; }
.deck-example { font-size:.94rem; margin-block-start:.18rem; }
.deck-card[data-face=meaning] .deck-faces { transform:rotateY(180deg); }
@media (prefers-reduced-motion:no-preference) and (hover:hover) and (pointer:fine) {
  .deck-card[data-flip-motion] .deck-faces { transition:transform var(--disclosure-duration) var(--ease-out); }
}
.deck-toolbar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.4rem; }
.deck-tools,.deck-navigation { display:flex; align-items:center; gap:.25rem; }
.deck-navigation > span { min-inline-size:3.25rem; color:var(--muted); font-variant-numeric:tabular-nums; text-align:center; font-size:.85rem; }
.recipe .deck-toolbar .scene-action { display:grid; place-items:center; inline-size:var(--control-size,44px); min-block-size:var(--control-size,44px); padding:0; }
.recipe .deck-toolbar .scene-action[aria-pressed=true] { border-color:var(--accent-line); color:var(--on-accent); background:var(--accent); }
.deck-toolbar svg { inline-size:19px; block-size:19px; }
.deck-index { border-block-start:1px solid var(--soft-line); margin-block-start:.45rem; color:var(--ink); }
.deck-index summary { min-block-size:44px; align-content:center; cursor:pointer; padding-inline:.25rem; font-size:.86rem; }
.deck-index input { inline-size:100%; min-block-size:44px; color:var(--ink); background:var(--paper); padding:.3rem .6rem; font-size:1rem; }
.deck-index ul { list-style:none; margin:0; padding:0; max-block-size:17rem; overflow-y:auto; overscroll-behavior:contain; }
.recipe .deck-index button { display:grid; justify-items:start; align-content:center; text-align:start; inline-size:100%; min-block-size:44px;
  padding:.25rem .4rem; color:var(--ink); background:transparent; border:0; border-block-end:1px solid var(--soft-line); }
.recipe .deck-index button span { color:var(--muted); font-size:.83rem; }
`;
