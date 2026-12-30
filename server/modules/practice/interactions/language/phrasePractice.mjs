import { requiresLiteralEdit } from "../../../../../shared/contracts/scene.ts";
import { actionButton, html } from "../../recipeVisuals.mjs";
import { recallFeedback } from "./recallFeedback.mjs";

// Both decks use the host's checked-answer, memory, motion and audio channels.
// Only a learner's responses travel in the saved state, never markup or keys.
function mount({ items, exampleLang, labels, lang }, diagnose) {
  const get = id => document.getElementById("phrase-" + id);
  const editing = Boolean(items[0].chunks);
  const sentence = get("sentence");
  const input = get("input");
  const note = get("note");
  const check = get("check");
  const next = get("next");
  const hint = get("hint");
  const reveal = get("reveal");
  const listen = get("listen");
  const count = editing ? items.length : items.length * 2;
  const saved = window.any.initialState;
  const entries = Array.from({ length: count }, (_, i) => {
    const old = saved?.entries?.[i];
    return {
      text: typeof old?.text === "string" ? old.text.slice(0, 60) : "",
      found: Boolean(old?.found), checked: Boolean(old?.checked),
      help: ["hint", "solution"].includes(old?.help) ? old.help : "",
      misses: Number.isInteger(old?.misses) ? old.misses : 0,
    };
  });
  let index = Number.isInteger(saved?.index) && entries[saved.index] ? saved.index : 0;
  // First pass in lesson order. Bring difficult items back sooner, waiting
  // at least one intervening prompt. Old drafts retain their original order.
  const natural = items.map((_, i) => i);
  const savedOrder = saved?.order;
  let order = Array.isArray(savedOrder) && savedOrder.length === items.length &&
    natural.every(i => savedOrder.includes(i)) ? savedOrder : natural;
  const slot = i => i < items.length ? i : order[i - items.length];
  const item = () => items[slot(index)];
  const question = () => editing ? item().chunks.join(" ") : index < items.length ? item().cue : item().transfer;
  const save = () => window.any.saveState({ index, entries, order,
    bookmark: matches(entries[index], index) ? slot(index) : -1 });
  const normalize = (text, prompt) => {
    const value = text.normalize("NFKC").replace(/[‘’]/gu, "'").trim().replace(/\s+/gu, " ");
    return prompt.literal ? value : value.toLocaleLowerCase(exampleLang).replace(/[.!?。！]+$/u, "").trim();
  };
  const clean = text => normalize(text, item());
  const matches = (entry, i) => {
    const prompt = items[slot(i)];
    return entry.checked && prompt.accept.some(a => normalize(a, prompt) === normalize(entry.text, prompt));
  };
  function prepareRecall() {
    const difficulty = i => entries[i].misses + (entries[i].help === "solution" ? 2 : Number(Boolean(entries[i].help)));
    order = [...natural].sort((a, b) => difficulty(b) - difficulty(a));
    if (order[0] === items.length - 1) [order[0], order[1]] = [order[1], order[0]];
  }
  function animate(node, distance) {
    if (window.any.motion.matches) return;
    node.getAnimations().forEach(a => a.cancel());
    node.animate([{ opacity:.32, translate:distance + "px 3px" }, { opacity:1, translate:"0 0" }],
      { duration:220, easing:"cubic-bezier(.18,.8,.2,1)" });
  }
  function update() {
    const state = entries[index];
    const right = matches(state, index);
    const located = !editing || state.found;
    const done = right && index === count - 1;
    input.readOnly = right;
    input.style.inlineSize = Math.min(32, Math.max(9, [...input.value].length + 2)) + "ch";
    input.setAttribute("aria-invalid", String(state.checked && !right));
    check.hidden = right || !located;
    check.disabled = !clean(input.value) || state.checked;
    next.hidden = !right || done;
    hint.hidden = right || Boolean(state.help);
    reveal.hidden = right || !located || state.misses < 2 || state.help === "solution";
    listen.hidden = !right || !window.any.speechAvailable;
    get("again").hidden = !done;
    const diagnosis = state.checked && !right && diagnose(clean(state.text), item().accept.map(clean), lang);
    const text = right ? item().why : state.help === "solution" ? item().accept[0] + " · " + item().why :
      diagnosis || (state.checked || state.help ? item().hint : "");
    if (note.textContent !== text) note.textContent = text;
    note.parentElement.dataset.tone = right ? "success" : "hint";
    const number = index + Number(right);
    get("count").textContent = (index + 1) + " / " + count;
    get("count").hidden = count === 1;
    get("fill").parentElement.hidden = count === 1;
    get("fill").style.transform = "scaleX(" + number / count + ")";
    get("instruction").textContent = editing ? located ? labels.replace : labels.find :
      index < items.length ? labels.first : labels.fresh;
  }
  function render() {
    const state = entries[index];
    input.value = state.text;
    if (editing) {
      const { chunks, error } = item();
      const parts = chunks.map((text, i) => {
        if (state.found && i === error) return input;
        if (state.found) return document.createTextNode(text);
        const button = document.createElement("button");
        button.id = "phrase-part-" + i;
        button.textContent = text;
        button.onclick = () => {
          if (i !== error) {
            state.help = "hint";
            window.any.markHelp("hint");
            update();
            button.dataset.keep = "";
            animate(button, 3);
          } else {
            state.found = true;
            render();
            input.focus({ preventScroll:true });
            animate(input, 0);
          }
          save();
        };
        return button;
      });
      sentence.replaceChildren(...parts.flatMap((part, i) => i ? [" ", part] : [part]));
      get("original").hidden = !state.found;
      get("original").textContent = state.found ? chunks[error] : "";
    } else {
      const [start, end] = question().split("___");
      sentence.replaceChildren(start, input, end);
    }
    update();
  }
  input.oninput = () => {
    const state = entries[index];
    state.checked = false;
    state.text = input.value;
    update();
    save();
  };
  input.onkeydown = event => {
    if (event.key === "Enter" && !event.isComposing && !check.hidden && !check.disabled) {
      event.preventDefault();
      check.click();
    }
  };
  check.onclick = () => {
    const state = entries[index];
    if (state.checked || !clean(state.text) || (editing && !state.found)) return;
    if (state.help) window.any.markHelp(state.help);
    const { correct } = window.any.check({ question:question(), answer:clean(state.text),
      expected:item().accept.map(clean), mode:item().literal ? "exact" : "words", misconception:item().hint });
    state.checked = true;
    if (!correct) {
      state.misses++;
      state.help ||= "hint";
    }
    update();
    save();
    if (correct) {
      animate(input, 0);
      if (entries.every(matches)) window.any.complete({ outcome:"correct" });
      (next.hidden ? get("again") : next).focus({ preventScroll:true });
    } else {
      input.focus({ preventScroll:true });
      input.select();
    }
  };
  function help(level) {
    entries[index].help = level;
    window.any.markHelp(level);
    update();
    save();
    animate(note, 0);
    (sentence.querySelector("input,button"))?.focus({ preventScroll:true });
  }
  hint.onclick = () => help("hint");
  reveal.onclick = () => help("solution");
  listen.onclick = () => window.any.speak(editing ?
    item().chunks.map((part, i) => i === item().error ? input.value : part).join(" ") :
    question().replace("___", () => input.value), exampleLang);
  function move() {
    render();
    save();
    animate(sentence, 12);
    sentence.querySelector("input,button")?.focus({ preventScroll:true });
  }
  next.onclick = () => {
    if (index + 1 >= count || !matches(entries[index], index)) return;
    if (!editing && index + 1 === items.length) prepareRecall();
    index++;
    move();
  };
  get("again").onclick = () => {
    entries.forEach(e => Object.assign(e, { text:"", checked:false, help:"", misses:0, found:false }));
    order = natural;
    index = 0;
    move();
  };
  render();
}

export function phrasePractice({ items, lang, exampleLang }) {
  const labels = lang === "fa" ? {
    find:"بخش نادرست را انتخاب کن", replace:"همان بخش را اصلاح کن", first:"عبارت جاافتاده را بنویس",
    fresh:"در جمله‌ای تازه از حافظه بنویس", field:"عبارت", check:"بررسی پاسخ", hint:"راهنمایی",
    reveal:"نمایش پاسخ", next:"جمله بعدی", listen:"شنیدن جمله", again:"از اول",
  } : {
    find:"Find the part that needs fixing", replace:"Replace the crossed-out words", first:"Complete the sentence",
    fresh:"Recall the phrase in a new context", field:"Missing phrase", check:"Check answer", hint:"Hint",
    reveal:"Reveal answer", next:"Next sentence", listen:"Listen to the sentence", again:"Start over",
  };
  const first = items[0];
  return {
    figure: `<div class="phrase-top"><strong id="phrase-instruction"></strong><span id="phrase-count" dir="ltr"></span></div>
      <div class="phrase-track"><i id="phrase-fill"></i></div>
      <s id="phrase-original" dir="auto" hidden></s>
      <div id="phrase-sentence" data-any-object lang="${html(exampleLang)}" dir="auto"><input type="text" id="phrase-input"
        aria-label="${labels.field}" aria-describedby="phrase-instruction" maxlength="60" spellcheck="false" autocomplete="off" autocapitalize="off"></div>`,
    controls: '<div class="scene-actions scene-actions--end">' +
      '<button type="button" id="phrase-hint">' + labels.hint + '</button><button type="button" id="phrase-reveal" hidden>' + labels.reveal + '</button>' +
      actionButton("phrase-listen", labels.listen, "listen", { hidden:true, iconOnly:true }) +
      actionButton("phrase-check", labels.check, "check", { primary:true }) +
      actionButton("phrase-next", labels.next, "next", { hidden:true, primary:true }) +
      actionButton("phrase-again", labels.again, "reset", { hidden:true }) + "</div>",
    result: '<span id="phrase-note"></span>',
    style: `
      .recipe:has(#phrase-sentence) > [data-any-figure] { display:grid; gap:.8rem; padding:0; background:transparent; border:0; }
      .phrase-top { display:flex; align-items:baseline; justify-content:space-between; gap:1rem; }
      #phrase-count { color:var(--muted); font-size:.82rem; white-space:nowrap; font-variant-numeric:tabular-nums; }
      .phrase-track { height:3px; border-radius:5px; background:var(--soft-line); overflow:hidden; }
      #phrase-fill { display:block; block-size:100%; background:var(--primary); transform-origin:left; transition:transform .32s var(--ease-out); }
      [dir=rtl] #phrase-fill { transform-origin:right; }
      #phrase-original { color:var(--muted); overflow-wrap:anywhere; text-decoration-color:var(--primary); }
      #phrase-sentence { overflow-wrap:anywhere; font-size:clamp(1.08rem, 4.1vw, 1.42rem); line-height:2; padding-block:.5rem; }
      #phrase-sentence button { font:inherit; line-height:1.45; padding:.18em .24em; margin:.13em 0; min-height:44px; max-width:100%;
        color:inherit; background:transparent; border:0; border-bottom:2px dotted var(--soft-line); border-radius:.3em; }
      #phrase-sentence button:is(:hover,:focus-visible), #phrase-sentence button[data-keep] { background:var(--stage); }
      #phrase-input { display:inline-block; max-width:100%; min-width:0; padding:0 .15em; height:2.1em; font:inherit; font-weight:680;
        text-align:center; color:var(--primary); background:transparent; border:0; border-radius:0; border-bottom:2px solid currentColor; }
      #phrase-input:read-only { color:var(--success-ink); border-bottom-color:transparent; }
      @media(prefers-reduced-motion:reduce){ #phrase-fill {transition:none} }
      html[data-practice-motion=reduced] #phrase-fill {transition:none}
    `,
    mount, helper:recallFeedback, data: { exampleLang, labels, lang,
      items: items.map(item => item.chunks && requiresLiteralEdit(item.chunks[item.error], item.accept)
        ? { ...item, literal:true } : item) },
    steps: [
      ...(first.chunks ? [{ action:"click", control:"phrase-part-" + first.error,
        verify:[{ target:"phrase-original", expected:first.chunks[first.error] }] }] : []),
      { action:"input", control:"phrase-input", value:first.accept[0], verify:[{ target:"phrase-input", attribute:"value", expected:first.accept[0] }] },
      { action:"click", control:"phrase-check", verify:[{ target:"phrase-note", expected:first.why }] },
    ],
  };
}
