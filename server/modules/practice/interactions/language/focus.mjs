import { html } from "../../recipeVisuals.mjs";

const drawing = {
  person: `<path d="M8 47c1-9 7-15 16-15h8c9 0 15 6 16 15" fill="var(--soft)"/>
    <path d="M15 25v-5c0-8 5-13 13-13s13 5 13 13v5c0 8-5 14-13 14s-13-6-13-14Z" fill="#fff0d7"/>
    <path d="M15 21v-2c0-8 5-13 13-13 6 0 10 3 12 8-6 1-12 0-16-2-2 5-5 8-9 9Z" fill="var(--soft)"/>
    <path d="M23 25h.2m9.6 0h.2m-8 6c1.2 1 3.8 1 5 0" stroke-width="2.5"/>`,
  bike: `<circle cx="13" cy="37" r="9" fill="#fcfbf3"/><circle cx="43" cy="37" r="9" fill="#fcfbf3"/>
    <path d="m13 37 10-16 6 16H13m16 0 10-17 4 17M23 21h16l-2-5 6-3m-24 5h7" stroke-width="2.7"/>
    <circle cx="29" cy="37" r="2.4" fill="currentColor" stroke="none"/>`,
  book: `<path d="M28 16c-5-6-13-8-22-6v29c9-2 17 0 22 7 5-7 13-9 22-7V10c-9-2-17 0-22 6Z" fill="var(--soft)"/>
    <path d="M28 16v30m-16-25c5-.4 9 1 11 3m-11 5c5-.4 9 1 11 3m10-8c3-2 7-3.4 11-3m-11 11c3-2 7-3.4 11-3"/>`,
  cup: `<path d="M41 22h4a5 5 0 0 1 0 10h-6M10 39h34M15 20h25v7c0 7-4 12-12 12s-13-5-13-12Z" fill="var(--soft)"/>
    <path d="M21 14c-3-4 2-6 1-9m8 9c-3-4 2-6 1-9"/>`,
  clock: `<circle cx="28" cy="29" r="19" fill="var(--soft)"/><path d="M28 17v12l7 4M28 10V6m-5 0h10"/>`,
  pin: `<path d="M28 47c-4-4-15-14-15-24a15 15 0 1 1 30 0c0 10-11 20-15 24Z" fill="var(--soft)"/>
    <circle cx="28" cy="23" r="5" fill="#fff8e9"/>`,
  gift: `<rect x="11" y="22" width="34" height="25" rx="4" fill="var(--soft)"/><path d="M8 17h40v8H8z" fill="#fff8e9"/>
    <path d="M28 17v30m0-30c-9 1-15-2-12-7 3-4 9 1 12 7Zm0 0c9 1 15-2 12-7-3-4-9 1-12 7Z"/>`,
  ticket: `<path d="m7 17 39-4 2 10a4.7 4.7 0 0 0 1 9l1 8-39 4-1-9a4.7 4.7 0 0 0-1-9Z" fill="var(--soft)"/>
    <path d="m34 18 2 19" stroke-dasharray="2 4"/><path d="m16 24 11-1m-10 7 7-1"/>`,
  train: `<rect x="12" y="8" width="32" height="34" rx="8" fill="var(--soft)"/>
    <path d="M17 15h22v13H17zm4 27-6 8m20-8 6 8M20 48h16" fill="#fff7df"/>
    <circle cx="20" cy="35" r="2.5" fill="currentColor"/><circle cx="36" cy="35" r="2.5" fill="currentColor"/>`,
  bag: `<path d="M18 18v-4a5 5 0 0 1 5-5h10a5 5 0 0 1 5 5v4"/>
    <rect x="9" y="17" width="38" height="29" rx="6" fill="var(--soft)"/><path d="M18 18v27m20-27v27M15 47v3m26-3v3"/>`,
  door: `<path d="M10 49h37M15 49V10h25v39"/><path d="m15 10 18 6v34l-18-2Z" fill="var(--soft)"/>
    <circle cx="28" cy="33" r="1.8" fill="currentColor"/>`,
  seat: `<path d="M15 34V13c0-4 3-5 6-5s6 3 6 7v18h15a5 5 0 0 1 0 10H19c-3 0-4-4-4-9Z" fill="var(--soft)"/>
    <path d="M20 43v7m22-7v7"/>`,
};

export const sceneGlyph = (name, size = 48) => `<svg viewBox="0 0 56 56" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${drawing[name]}</svg>`;

const ui = {
    tip: (word) => `Drag “${word}” or tap a phrase.`, before: (word, phrase) => `Place ${word} before ${phrase}`,
    excluded: "Ruled out in this reading",
  };

const titleCase = (text) => text.replace(/^\p{L}/u, (letter) => letter.toUpperCase());
const positionLabel = (item, alternative = false) => `<span class="focus-item${alternative ? " focus-alternative" : ""}" data-color="${item.color}">
    ${sceneGlyph(item.icon)}
    <bdi>${html(item.label)}</bdi></span>`;

function mountFocus({ views, word }) {
  const get = (id) => document.getElementById(id);
  const root = get("focus-subject");
  const chip = get("focus-word");
  const ghost = get("focus-ghost");
  const meaning = get("focus-meaning");
  const spoken = get("focus-spoken");
  const segment = get("focus-part-0");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let active = 0;
  let drag;
  let suppressPointerClick = false;
  let glide;

  const button = (index) => get("focus-slot-" + index);
  function reflect(index, selected) {
    const card = get("focus-card-" + index);
    card.toggleAttribute("data-emphasis", selected);
    get("focus-alt-" + index).setAttribute("aria-hidden", String(!selected));
    button(index).setAttribute("aria-pressed", String(selected));
  }

  function select(index, animate = false, from) {
    if (index === active) return;
    const old = from ?? chip.getBoundingClientRect();
    glide?.cancel();
    reflect(active, false);
    active = index;
    const view = views[index];
    reflect(index, true);
    root.dataset.position = String(view.at);
    button(index).prepend(chip);
    chip.textContent = view.word;
    segment.textContent = view.first;
    spoken.textContent = view.sentence;
    meaning.textContent = view.meaning;
    window.any.complete?.({ outcome: "finished" });
    if (animate && !reduced.matches && document.documentElement.dataset.practiceMotion !== "reduced") {
      const next = chip.getBoundingClientRect();
      glide = chip.animate([{ transform: `translate(${old.left - next.left}px,${old.top - next.top}px)` },
        { transform: "none" }], { duration: 160, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  }

  root.addEventListener("pointerdown", () => { suppressPointerClick = false; }, true);
  views.forEach((_, index) => button(index).addEventListener("click", (event) => {
    if (event.detail && suppressPointerClick) {
      suppressPointerClick = false;
      return;
    }
    select(index, event.detail > 0);
  }));

  chip.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag) return;
    glide?.cancel();
    const box = chip.getBoundingClientRect();
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY,
      dx: event.clientX - box.left, dy: event.clientY - box.top, target: null, moving: false };
    chip.setPointerCapture(event.pointerId);
  });

  chip.addEventListener("pointermove", (event) => {
    if (drag?.pointer !== event.pointerId) return;
    if (!drag.moving && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
    if (!drag.moving) {
      drag.moving = true;
      ghost.textContent = word;
      ghost.hidden = false;
      root.dataset.moving = "";
    }
    ghost.style.transform = `translate(${event.clientX - drag.dx}px,${event.clientY - drag.dy}px)`;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest(".focus-slot");
    if (target !== drag.target) {
      drag.target?.removeAttribute("data-drop");
      target?.setAttribute("data-drop", "");
      drag.target = target;
    }
  });

  function finish(event) {
    if (drag?.pointer !== event.pointerId) return;
    const { moving, target } = drag;
    const from = ghost.getBoundingClientRect();
    drag = undefined;
    ghost.hidden = true;
    delete root.dataset.moving;
    target?.removeAttribute("data-drop");
    if (moving) suppressPointerClick = true;
    if (moving && target && event.type === "pointerup") {
      select(Number(target.dataset.index), true, from);
      target.focus({ preventScroll: true });
    }
  }
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) chip.addEventListener(event, finish);
}

export function focus({ lang, exampleLang, word, parts, placements }) {
  const direction = /^(ar|fa|he|ur|ps|ckb)(?:-|$)/.test(exampleLang) ? "rtl" : "ltr";
  const punctuation = /[.!?。]$/u.test(parts.at(-1)) ? "" : ".";
  const views = placements.map(({ at, meaning }) => {
    const chunk = at === 0 ? word : parts[0];
    const text = [...parts];
    text.splice(at, 0, word);
    return { at, meaning, first: at ? titleCase(chunk) : parts[0], word: at ? word : titleCase(chunk),
      sentence: titleCase(text.join(" ")) + punctuation };
  });
  const first = views[0];
  const sentence = parts.map((part, position) => {
    const index = views.findIndex(({ at }) => at === position);
    const end = position === parts.length - 1 ? punctuation : "";
    const segment = `<span id="focus-part-${position}" lang="${exampleLang}">${html(position ? part : first.first)}${end}</span>`;
    if (index < 0) return `<span class="focus-plain">${segment}</span>`;
    const chip = index === 0 ? `<span id="focus-word" class="focus-word">${html(first.word)}</span>` : "";
    return `<button class="focus-slot" type="button" id="focus-slot-${index}" data-index="${index}" aria-pressed="${index === 0}"
      aria-describedby="focus-action-${index}">${chip} ${segment}</button>`;
  }).join("");
  const figures = placements.map(({ included, excluded }, index) => `<div id="focus-card-${index}" class="focus-card"${index ? "" : " data-emphasis"}>
    ${positionLabel(included)}
    <div id="focus-alt-${index}" class="focus-other" aria-hidden="${Boolean(index)}">
      <span class="focus-sr">${html(ui.excluded)}</span><span aria-hidden="true" class="focus-cross">×</span>${positionLabel(excluded, true)}
    </div></div>`).join("");
  const actions = placements.map(({ at }, index) => `<span class="focus-sr" lang="${lang}" id="focus-action-${index}">${html(ui.before(word, parts[at]))}</span>`).join("");
  const check = (index) => [{ target: "focus-subject", attribute: "data-position", expected: String(views[index].at) },
    { target: "focus-meaning", expected: views[index].meaning }, { target: "focus-slot-" + index, attribute: "aria-pressed", expected: "true" }];
  return {
    figure: `<div id="focus-subject" data-any-object data-position="${first.at}">
      <p class="focus-tip">${html(ui.tip(word))}</p>
      <div class="focus-sentence" lang="${exampleLang}" dir="${direction}">${sentence}</div>
      <div class="focus-cards" dir="${direction}"${placements.length === 2 ? ' data-two=""' : ""}>${figures}</div>
      ${actions}
      <span id="focus-spoken" class="focus-sr" lang="${exampleLang}" dir="${direction}">${html(first.sentence)}</span>
      <span dir="${direction}" lang="${exampleLang}" class="focus-word focus-ghost" id="focus-ghost" aria-hidden="true" hidden></span></div>`,
    controls: "", result: `<span id="focus-meaning">${html(first.meaning)}</span>`,
    steps: [{ action: "drag", control: "focus-word", to: "focus-slot-1", keyboard: { control: "focus-slot-1", key: "Enter" }, verify: check(1) },
      { action: "click", control: "focus-slot-0", verify: check(0) }],
    data: { views, word }, mount: mountFocus, style: focusStyle,
  };
}

const focusStyle = `
  .recipe[data-scene-kind=focus] > [data-any-controls]:empty { display:none; }
  .recipe #focus-subject { display:grid; gap:.65rem; min-inline-size:0; }
  .recipe .focus-tip { margin:0; color:#455e6e; font-size:.82rem; }
  .recipe .focus-sentence {
    color-scheme:light; display:flex; flex-wrap:wrap; align-items:center; gap:.14rem .28rem; min-inline-size:0;
    font-size:clamp(.94rem,3.4vw,1.1rem); font-weight:690; color:#22324b;
  }
  .recipe .focus-plain { display:inline-flex; align-items:center; padding-inline:.06rem; min-block-size:44px; }
  .recipe .focus-slot {
    display:inline-flex; flex-wrap:wrap; align-items:center; gap:.34rem; min-block-size:44px; max-inline-size:100%;
    background:#fdfbf2; color:#22324b; border:1px dashed #778e96; border-radius:9px; padding:.22rem .38rem; box-shadow:none;
  }
  .recipe .focus-slot:hover, .recipe .focus-slot[data-drop] { background:#e1efe7; border:1px solid #1e6c60; color:#174c43; }
  .recipe .focus-slot[aria-pressed=true] { border:1px solid #1e6c60; background:#e1efe7; color:#19453e; }
  .recipe .focus-slot:active { scale:1; }
  .recipe .focus-slot:focus-visible { border-color:transparent; outline-color:#176d61; outline-offset:2px; }
  .recipe .focus-word {
    background:#156d60; color:#fffcf3; font-weight:760; border-radius:7px; padding:.16rem .38rem;
    display:inline-flex; align-items:center; gap:.24rem; touch-action:none; user-select:none; cursor:grab;
  }
  .recipe .focus-word::before {
    content:""; inline-size:7px; block-size:11px; background:radial-gradient(currentColor 1px,transparent 1.4px) 0 0 / 3.5px 3.6px; opacity:.8;
  }
  .recipe [data-moving] #focus-word { opacity:.32; }
  .recipe .focus-ghost { position:fixed; top:0; left:0; z-index:2; pointer-events:none; box-shadow:0 3px 8px #152d3150; }
  .recipe .focus-cards { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.36rem; }
  .recipe .focus-cards[data-two] { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .recipe .focus-card {
    border:1px solid #d1dcd1; border-radius:12px; background:#edf0e6; min-inline-size:0; text-align:center; padding:.34rem .22rem;
    display:grid; grid-template-rows:1fr auto; gap:.26rem; align-items:center;
  }
  .recipe .focus-card[data-emphasis] { border-color:#317569; background:#e0eee2; }
  .recipe .focus-item { --soft:#e0d3ef; color:#503d7b; font-size:.82rem; font-weight:700; display:grid; justify-items:center; line-height:1.28; }
  .recipe .focus-item[data-color=blue] { color:#294f79; --soft:#cedfee; }
  .recipe .focus-item[data-color=green] { color:#245e51; --soft:#c4e2d1; }
  .recipe .focus-item[data-color=red] { color:#953b34; --soft:#f3d5c8; }
  .recipe .focus-item[data-color=amber] { color:#804b1f; --soft:#f1dfb6; }
  .recipe .focus-item svg { display:block; inline-size:clamp(35px,11vw,54px); block-size:auto; }
  .recipe .focus-other {
    display:flex; justify-content:center; align-items:center; gap:.22rem; min-block-size:2rem; padding:.14rem;
    border-block-start:1px solid #b8d5c9;
  }
  .recipe .focus-other[aria-hidden=true] { visibility:hidden; }
  .recipe .focus-alternative { display:flex; flex-wrap:wrap; align-items:center; justify-content:center; gap:.12rem; font-size:.74rem; }
  .recipe .focus-alternative bdi { text-decoration:line-through 1px #8f756b; }
  .recipe .focus-alternative svg { inline-size:19px; }
  .recipe .focus-cross { font-size:.95rem; color:#8d3b25; line-height:1; flex:none; }
  .recipe .focus-sr { position:absolute; inline-size:1px; block-size:1px; margin:-1px; clip-path:inset(50%); overflow:hidden; white-space:nowrap; }
  .recipe #focus-meaning { font-weight:620; }
`;
