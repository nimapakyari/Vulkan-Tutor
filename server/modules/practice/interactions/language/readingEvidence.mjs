import { html } from "../../recipeVisuals.mjs";

function mountReading({ items, labels }) {
  const get = (id) => document.getElementById("reading-" + id);
  const passage = get("passage");
  const lines = [...passage.querySelectorAll("[data-line]")];
  const verdicts = [...get("verdicts").querySelectorAll("button")];
  const check = get("check");
  const reveal = get("jump-to-clue");
  const back = get("previous");
  const next = get("next");
  const result = get("feedback");
  const saved = window.any.initialState;
  const entries = items.map((_, index) => {
    const slot = saved?.entries?.[index];
    const marks = Array.isArray(slot?.marks) ? [...new Set(slot.marks)].filter((line) => Number.isInteger(line) && lines[line]).slice(0, 2) : [];
    const verdict = Object.hasOwn(labels.verdicts, slot?.verdict) ? slot.verdict : "";
    return { marks, verdict, checked: Boolean(verdict && slot?.checked) };
  });
  let index = Number.isInteger(saved?.index) && entries[saved.index] ? saved.index : 0;

  function render() {
    const item = items[index];
    const entry = entries[index];
    const agrees = item.verdict === entry.verdict;
    const exactEvidence = entry.marks.length === item.evidence.length && item.evidence.every(id => entry.marks.includes(id));
    const supported = agrees && exactEvidence;
    get("claim").textContent = item.claim;
    get("step").textContent = (index + 1) + " / " + items.length;
    lines.forEach((line, id) => {
      line.setAttribute("aria-pressed", String(entry.marks.includes(id)));
      line.toggleAttribute("data-evidence-key", entry.checked && item.evidence.includes(id));
    });
    verdicts.forEach((button) => button.setAttribute("aria-pressed", String(entry.verdict === button.dataset.verdict)));
    check.disabled = !entry.verdict || (!entry.marks.length && entry.verdict !== "not-given");
    check.setAttribute("aria-disabled", String(entry.checked && supported));
    result.hidden = !entry.checked;
    reveal.hidden = !entry.checked || !item.evidence.length;
    if (entry.checked) {
      get("outcome").textContent = supported ? labels.supported :
        agrees ? item.evidence.length ? labels.look : labels.noClue : labels.tryAgain;
      get("key").textContent = labels.verdicts[item.verdict];
      get("reason").textContent = item.reason;
      get("evidence-note").textContent = item.evidence.length ? labels.marked : labels.missing;
      result.dataset.readingState = supported ? "supported" : "review";
    }
    back.disabled = index === 0;
    next.disabled = index === items.length - 1;
  }
  function save() { window.any.saveState({ index, entries, completed: entries.every(entry => entry.checked) }); }
  function edit() { entries[index].checked = false; render(); save(); }
  function move(offset) {
    if (!entries[index + offset]) return;
    index += offset;
    render();
    if (!window.any.motion.matches) {
      const card = get("claim");
      card.getAnimations().forEach(animation => animation.cancel());
      card.animate([{ opacity:.35, translate:offset * 12 + "px 0" }, { opacity:1, translate:"0 0" }],
        { duration:220, easing:"cubic-bezier(.2,.85,.28,1)" });
    }
    get("claim").focus({ preventScroll: true });
    save();
  }
  function mark(line) {
    const id = Number(line.dataset.line);
    const entry = entries[index];
    if (entry.verdict === "not-given") entry.verdict = "";
    if (entry.marks.includes(id)) entry.marks = entry.marks.filter((mark) => mark !== id);
    else entry.marks = [...entry.marks.slice(-1), id];
    edit();
  }
  passage.addEventListener("click", (event) => {
    const line = event.target.closest("[data-line]");
    if (line) mark(line);
  });
  passage.addEventListener("keydown", (event) => {
    const line = event.target.closest("[data-line]");
    if (!line || (event.key !== " " && event.key !== "Enter")) return;
    event.preventDefault();
    if (!event.repeat) mark(line);
  });
  get("verdicts").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-verdict]");
    if (!button || entries[index].verdict === button.dataset.verdict) return;
    entries[index].verdict = button.dataset.verdict;
    if (button.dataset.verdict === "not-given") entries[index].marks = [];
    edit();
  });
  check.addEventListener("click", () => {
    if (check.getAttribute("aria-disabled") === "true") return;
    const item = items[index];
    const entry = entries[index];
    const correct = entry.verdict === item.verdict && entry.marks.length === item.evidence.length &&
      item.evidence.every(id => entry.marks.includes(id));
    window.any.answer({ question: item.claim, answer: JSON.stringify({ verdict: entry.verdict, marks: [...entry.marks].sort((a, b) => a - b) }),
      expected: labels.verdicts[item.verdict], correct });
    entry.checked = true;
    if (entries.every(value => value.checked)) {
      const supported = items.every(({ verdict, evidence }, slot) => verdict === entries[slot].verdict &&
        evidence.length === entries[slot].marks.length && evidence.every(id => entries[slot].marks.includes(id)));
      window.any.complete?.({ outcome: supported ? "correct" : "incorrect" });
    }
    if (!correct) window.any.markHelp("hint");
    render();
    save();
    result.focus({ preventScroll: true });
  });
  reveal.addEventListener("click", () => lines[items[index].evidence[0]]?.focus());
  back.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  render();
}

const style = `
  .recipe[data-scene-kind=reading-evidence] { gap:.66rem; }
  .recipe[data-scene-kind=reading-evidence] > [data-any-figure] {
    display:grid; gap:.65rem; padding:0; border-radius:0; background:transparent; color:#e2edf2; overflow:visible;
  }
  .recipe .reading-claim-row {
    display:flex; justify-content:space-between; gap:.6rem; align-items:flex-start; padding:.56rem .65rem;
    border-inline-start:2px solid #93bde4; background:#293541;
  }
  .recipe .reading-claim { margin:0; font-size:1rem; line-height:1.52; font-weight:720; }
  .recipe .reading-step { font-size:.76rem; color:#c5d6df; flex:none; }
  .recipe .reading-instructions { margin:0; font-size:.82rem; color:#bacbd5; }
  .recipe .reading-passage { font-size:1rem; line-height:1.95; overflow-wrap:anywhere; }
  .recipe .reading-passage p { margin:0; }
  .recipe .reading-passage p + p { margin-block-start:.66rem; }
  .recipe .reading-line {
    display:inline; font:inherit; line-height:inherit; text-align:start; color:inherit; background:none;
    padding:.14em 0; border:0; border-radius:3px; box-shadow:none; cursor:pointer; white-space:normal; overflow-wrap:anywhere;
    -webkit-box-decoration-break:clone; box-decoration-break:clone;
  }
  .recipe .reading-line:hover { background:#354459; }
  .recipe .reading-line:focus-visible { outline:2px solid #bdd9f5; outline-offset:2px; }
  .recipe .reading-line[aria-pressed=true] { color:#e1f0fc; background:#384f66; text-decoration:underline; text-underline-offset:4px; }
  .recipe .reading-line[data-evidence-key] { color:#d9f7eb; background:#315a4c; box-shadow:inset 0 -2px #90d8bc; }
  .recipe .reading-verdicts,.recipe .reading-nav { display:flex; gap:.35rem; flex-wrap:wrap; }
  .recipe .reading-nav { margin-inline-start:auto; }
  .recipe[data-scene-kind=reading-evidence] > [data-any-result] { padding:0; background:transparent; min-block-size:0; }
  .recipe .reading-feedback { display:grid; gap:.32rem; border-inline-start:2px solid var(--notice-line); padding:.48rem .62rem; }
  .recipe .reading-feedback[data-reading-state=supported] { border-color:var(--brand-ice); }
  .recipe .reading-answer { color:#d7f4e8; font-weight:750; }
  .recipe .reading-witness { font-size:.82rem; color:#c5d5df; }
  .recipe #reading-jump-to-clue { justify-self:start; min-block-size:var(--control-size); }
`;

export function readingEvidence({ lang, passageLang, passage, items }) {

  const labels = {
    verdicts: { true: "True", false: "False", "not-given": "Not Given" }, previous: "Previous", next: "Next", check: "Check the evidence",
    group: "Statement verdict", read: "Mark a sentence that bears on the claim, then choose your verdict.",
    supported: "Your verdict is supported.", look: "Your verdict fits. Mark only the highlighted evidence.", tryAgain: "Take another look at the passage.",
    noClue: "Your verdict fits. Clear the marks because the passage leaves this claim unanswered.",
    marked: "The clue is highlighted.", missing: "The passage neither confirms nor contradicts the claim.",
  };
  let line = 0;
  const paragraphs = passage.map((paragraph) => "<p>" + paragraph.map((sentence) => {
    const id = line++;
    return '<span class="reading-line" role="button" tabindex="0" id="reading-line-' + id + '" data-line="' + id + '" aria-pressed="false">' +
      html(sentence) + '</span>';
  }).join(" ") + "</p>").join("");
  const first = items[0];
  const button = (id, label, extra = "") => '<button id="reading-' + id + '" type="button" ' + extra + '>' + label + '</button>';
  const step = (control, target, expected, attribute) => ({ action: "click", control: "reading-" + control,
    verify: [{ target: "reading-" + target, expected, attribute }] });
  return {
    figure: '<div class="reading-claim-row"><p id="reading-claim" class="reading-claim" lang="' + passageLang +
      '" dir="auto" tabindex="-1">' + html(first.claim) + '</p><bdi class="reading-step" id="reading-step" dir="ltr">1 / ' + items.length +
      '</bdi></div><p class="reading-instructions">' + labels.read + '</p><div id="reading-passage" data-any-object class="reading-passage" lang="' +
      passageLang + '" dir="' + (/^(ar|fa|he|ur|ps|ckb)(?:-|$)/i.test(passageLang) ? "rtl" : "ltr") + '">' + paragraphs + '</div>',
    controls: '<div class="reading-verdicts" id="reading-verdicts" role="group" aria-label="' + labels.group + '">' +
      Object.entries(labels.verdicts).map(([id, label]) => button(id, label, 'data-verdict="' + id + '" aria-pressed="false"')).join("") +
      '</div>' + button("check", labels.check, "data-any-primary disabled") + '<span class="reading-nav">' +
      button("previous", labels.previous) + button("next", labels.next) + '</span>',
    result: '<span id="reading-feedback" class="reading-feedback" tabindex="-1" hidden><span id="reading-outcome"></span><strong class="reading-answer" id="reading-key"></strong>' +
      '<span id="reading-reason"></span><small class="reading-witness" id="reading-evidence-note"></small>' +
      button("jump-to-clue", "Go to passage clue", "hidden") + '</span>',
    steps: [step("line-" + (first.evidence[0] ?? 0), "line-" + (first.evidence[0] ?? 0), "true", "aria-pressed"),
      step(first.verdict, first.verdict, "true", "aria-pressed"), step("check", "reason", first.reason), step("next", "claim", items[1].claim)],
    mount: mountReading, data: { items, labels }, style, sharedStyle: false,
  };
}
