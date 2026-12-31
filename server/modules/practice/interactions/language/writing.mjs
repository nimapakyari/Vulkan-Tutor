import { chartVisual, diagramLayers, html, svg } from "../../recipeVisuals.mjs";

function mountWriting({ reveal, hide, wordLabel, drills }) {
  const get = (id) => document.getElementById(id);
  const draft = get("scene-draft");
  const trigger = get("scene-reveal");
  const comparison = get("writing-comparison");
  const firstPanel = get("writing-first-panel");
  const firstText = get("writing-first");
  const revise = get("writing-revise");
  const checklist = get("writing-checklist");
  const count = get("writing-count");
  const focused = document.documentElement.hasAttribute("data-language-practice");
  const embedded = document.documentElement.hasAttribute("data-any-embedded");
  const dataSummary = document.querySelector(".writing-evidence .chart-data summary");
  if (focused && dataSummary) dataSummary.textContent = "Data table";
  const patternPractice = get("writing-drills-toggle")?.parentElement;
  const join = get("writing-join");
  if (focused && patternPractice && !join) get("writing-comparison").parentElement.after(patternPractice);
  const locale = draft.lang.split("-")[0];
  const continuous = /^(?:ja|zh|yue|th|lo|km|my)$/u.test(locale);
  const separator = continuous ? "" : " ";
  const segmenter = (count || continuous) && Intl.Segmenter && new Intl.Segmenter(locale, { granularity: "word" });
  const parts = text => continuous && segmenter ? Array.from(segmenter.segment(text), part => part.segment) : text.split(/(\s+)/u);
  const hasText = text => (continuous || text.trim().length >= 5) && /[\p{L}\p{N}]/u.test(text);
  const checks = checklist ? [...checklist.querySelectorAll("input")] : [];
  const saved = window.any.initialState;
  let drill = Number.isInteger(saved?.drill) && drills[saved.drill] ? saved.drill : 0;
  const attempts = drills.map((_, index) => ({
    text: typeof saved?.attempts?.[index]?.text === "string" ? saved.attempts[index].text.slice(0, 360) : "",
    compared: saved?.attempts?.[index]?.compared === true,
  }));
  let original = typeof saved?.original === "string" ? saved.original.slice(0, draft.maxLength) : null;
  let shown = original !== null && saved?.shown === true;
  if (typeof saved?.draft === "string") draft.value = saved.draft.slice(0, draft.maxLength);
  checks.forEach((box, index) => { box.checked = saved?.checks?.[index] === true; });
  if (checklist && checks.some((box) => box.checked)) checklist.open = true;

  function showRevision() {
    if (!shown || !original) return;
    const before = parts(original);
    const now = parts(draft.value.trim());
    let from = 0;
    let end = before.length;
    let tail = now.length;
    while (from < end && before[from] === now[from]) from++;
    while (end > from && tail > from && before[end - 1] === now[tail - 1]) { end--; tail--; }
    if (end <= from || (from === 0 && end === before.length)) {
      firstText.textContent = original;
      return;
    }
    const changed = document.createElement("mark");
    changed.textContent = before.slice(from, end).join("");
    firstText.replaceChildren(before.slice(0, from).join(""), changed, before.slice(end).join(""));
  }
  function render() {
    comparison.hidden = !shown;
    firstPanel.hidden = !original;
    revise.hidden = !original;
    firstText.textContent = original ?? "";
    showRevision();
    trigger.setAttribute("aria-expanded", String(shown));
    trigger.textContent = shown ? hide : focused ? "Sample" : reveal;
  }
  function offerAssembly() {
    if (!join) return;
    join.hidden = Boolean(draft.value.trim()) || attempts.some(attempt => !attempt.text.trim());
    // The guide is optional. Opening it preserves the main editor and its draft.
  }
  function updateDraft() {
    const value = draft.value.trim();
    offerAssembly();
    if ((focused || embedded) && checklist) checklist.hidden = !value && !shown;
    if (focused || embedded) trigger.hidden = !shown && !value;
    trigger.disabled = Boolean(count || drills.length) && !shown && !value;
    if (!count) return;
    const words = segmenter ? [...segmenter.segment(value)].filter(({ isWordLike }) => isWordLike).length :
      value.split(/\s+/).filter(Boolean).length;
    count.textContent = words + " / 150 " + wordLabel;
    count.toggleAttribute("data-word-goal", words >= 150);
  }
  const save = () => window.any.saveState({ draft: draft.value, original, shown, checks: checks.map((box) => box.checked), drill, attempts });
  if (drills.length) {
    const input = get("writing-drill-draft");
    const compare = get("writing-drill-compare");
    const previous = get("writing-drill-previous");
    const next = get("writing-drill-next");
    if (join) {
      patternPractice.addEventListener("toggle", offerAssembly);
      join.onclick = () => {
        if (draft.value.trim() || attempts.some(attempt => !attempt.text.trim())) return;
        draft.value = attempts.map(attempt => attempt.text.trim()).join(separator);
        patternPractice.open = false;
        draft.dispatchEvent(new Event("input", { bubbles:true }));
        draft.focus();
        if (!window.any.motion.matches) draft.animate([
          { opacity:.55, translate:"0 -8px" }, { opacity:1, translate:"0 1px", offset:.8 }, { translate:"0 0" },
        ], { duration:280, easing:"ease-out" });
      };
    }
    function updateDrillFeedback() {
      const state = attempts[drill];
      compare.hidden = state.compared;
      compare.disabled = !state.text.trim();
      offerAssembly();
      next.toggleAttribute("data-any-primary", join ? Boolean(state.text.trim()) : state.compared);
      if (join) compare.toggleAttribute("data-any-primary", false);
      get("writing-drill-feedback").hidden = !state.compared;
      get("writing-drill-sample").textContent = state.compared ? drills[drill].sample : "";
      get("writing-drill-reason").textContent = state.compared ? drills[drill].reason : "";
    }
    function showDrill() {
      get("writing-drill-step").textContent = (drill + 1) + " / " + drills.length;
      get("writing-drill-pattern").textContent = drills[drill].pattern;
      get("writing-drill-task").textContent = drills[drill].task;
      if (join) {
        const paragraph = get("writing-so-far");
        paragraph.replaceChildren();
        attempts.slice(0, drill).forEach((item, index) => {
          const text = item.text.trim();
          if (!text) return;
          const sentence = document.createElement("button");
          sentence.type = "button";
          sentence.title = "Revise sentence " + (index + 1);
          sentence.setAttribute("aria-label", sentence.title + ". " + text);
          sentence.textContent = text;
          sentence.onclick = () => move(index - drill);
          if (paragraph.hasChildNodes() && separator) paragraph.append(separator);
          paragraph.append(sentence);
        });
      }
      input.value = attempts[drill].text;
      previous.hidden = previous.disabled = drill === 0;
      next.hidden = next.disabled = drill === drills.length - 1;
      updateDrillFeedback();
    }
    function move(offset) {
      if (!drills[drill + offset]) return;
      drill += offset;
      showDrill();
      if (!window.any.motion.matches) {
        get("writing-drill-pattern").animate([{ translate:(Math.sign(offset) * 10) + "px 0", opacity:.25 }, { translate:"0 0", opacity:1 }],
          { duration:180, easing:"ease-out" });
      }
      input.focus({ preventScroll: true });
      save();
    }
    input.addEventListener("input", () => {
      attempts[drill].text = input.value;
      attempts[drill].compared = false;
      updateDrillFeedback();
      save();
    });
    if (join) input.addEventListener("keydown", event => {
      if (event.key !== "Enter" || event.isComposing || event.shiftKey || event.altKey || !input.value.trim()) return;
      event.preventDefault();
      if (!next.hidden) move(1);
      else if (!join.hidden) join.click();
    });
    compare.addEventListener("click", () => {
      attempts[drill].compared = true;
      window.any.markHelp("solution");
      updateDrillFeedback();
      get("writing-drill-feedback").focus({ preventScroll: true });
      save();
      if (!join && attempts.every(attempt => attempt.compared && hasText(attempt.text))) window.any.complete?.({ outcome: "finished" });
    });
    previous.addEventListener("click", () => move(-1));
    next.addEventListener("click", () => move(1));
    showDrill();
  }
  draft.addEventListener("input", () => { updateDraft(); save(); });
  draft.addEventListener("blur", showRevision);
  checklist?.addEventListener("change", save);
  revise.addEventListener("click", () => {
    draft.focus();
    draft.setSelectionRange(draft.value.length, draft.value.length);
  });
  trigger.addEventListener("click", () => {
    if (original === null) original = draft.value.trim();
    shown = !shown;
    if (shown) window.any.markHelp("solution");
    render();
    updateDraft();
    save();
    if (shown && hasText(draft.value)) window.any.complete?.({ outcome: "finished" });
  });
  render();
  updateDraft();
}

const style = `
  .recipe details.writing-drills:not([open]) > :not(summary) { display:none; }
  .writing-drills summary { cursor:pointer; min-height:44px; align-content:center; }
  .writing-drill-body { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:var(--space-3); padding-block-start:var(--space-2); }
  .writing-drill-body > * { grid-column:1 / -1; }
  .recipe #writing-so-far { margin:0; color:var(--body-ink); overflow-wrap:anywhere; line-height:1.55; }
  .recipe #writing-so-far:empty { display:none; }
  .recipe #writing-so-far button {
    display:inline; min-inline-size:0; min-block-size:0; padding:0; border:0; border-radius:0;
    background:transparent; color:inherit; font:inherit; text-align:start; white-space:normal;
    text-decoration:underline dotted var(--soft-line); text-underline-offset:.19em;
  }
  .recipe #writing-so-far button:is(:hover,:focus-visible) { color:var(--primary); text-decoration-color:currentColor; }
  .writing-drill-body .writing-drill-head { grid-column:2; grid-row:1; }
  .writing-drill-body .writing-drill-pattern { grid-column:1; grid-row:1; overflow-wrap:anywhere; }
  .recipe[data-scene-kind=writing] { row-gap:0; }
  .recipe[data-scene-kind=writing] > [data-any-figure] { display:grid; gap:.75rem; }
  .recipe .writing-evidence,.recipe .writing-workbench { min-inline-size:0; }
  .recipe .writing-evidence .scene-svg { display:block; max-inline-size:440px; margin-inline:auto; }
  .recipe .writing-evidence .scene-axis { font-size:14px; }
  .recipe .writing-reference { min-inline-size:0; color:var(--ink); }
  .recipe .writing-reference summary { color:var(--primary); cursor:pointer; font-weight:650; }
  .recipe .writing-reference pre { max-inline-size:100%; overflow:auto; white-space:pre; margin:.6rem 0 0;
    background:var(--stage); color:var(--ink); border-radius:var(--radius-control); padding:.75rem; font: .85rem/1.5 monospace; }
  .recipe[data-scene-kind=writing] > [data-any-figure] .chart-legend { margin:0; }
  .recipe .writing-editor textarea { min-block-size:4.5rem; font-size:1rem; text-align:start; }
  .recipe .writing-tip { display:block; color:var(--lab-muted); font-size:.82rem; }
  .recipe .writing-count { display:block; justify-self:end; color:var(--lab-muted); font-size:.81rem; font-variant-numeric:tabular-nums; }
  .recipe .writing-count[data-word-goal] { color:var(--success-ink); }
  @media (min-width:800px) {
    .recipe[data-scene-kind=writing] > [data-any-figure]:has(.writing-evidence) {
      grid-template-columns:minmax(0,.94fr) minmax(0,1.06fr); gap:1.05rem; align-items:start;
    }
    .recipe .writing-evidence + .writing-workbench .writing-editor { padding-block-start:0; }
  }
  .recipe :is(.writing-checklist,.chart-data) { inline-size:100%; color:var(--lab-ink); font-size:.86rem; }
  .recipe :is(.writing-checklist,.chart-data) summary { cursor:pointer; min-block-size:44px; align-content:center; padding-inline:.12rem; font-weight:700; }
  .recipe .writing-checklist label {
    display:flex; align-items:center; gap:.52rem; min-block-size:44px; padding:.18rem .12rem; cursor:pointer;
    border:0; border-block-end:1px solid var(--lab-grid); border-radius:0; background:transparent;
  }
  .recipe .writing-checklist input { appearance:auto; flex:none; margin:0; inline-size:1.15rem; block-size:1.15rem; accent-color:var(--line); }
  .recipe .chart-data table { border-collapse:collapse; inline-size:100%; table-layout:fixed; text-align:start; font-variant-numeric:tabular-nums; }
  .recipe .chart-data :is(td,th) { text-align:start; border-block-end:1px solid var(--lab-grid); padding:.33rem .4rem; overflow-wrap:anywhere; }
  .recipe[data-scene-kind=writing] > [data-any-controls] { margin-block-start:.62rem; }
  .recipe[data-scene-kind=writing] > [data-any-result] { padding:0; border:0; border-radius:0; background:transparent; min-block-size:0; }
  .recipe .writing-comparison { display:grid; gap:.66rem; padding-block:.66rem .3rem; }
  @media (prefers-reduced-motion:no-preference) {
    html:not([data-practice-motion=reduced]) .recipe :is(.writing-version,.writing-drill-feedback,.writing-count[data-word-goal]) {
      animation:writing-arrival var(--disclosure-duration) var(--ease-out) backwards;
    }
    html:not([data-practice-motion=reduced]) .recipe .writing-model { animation-delay:45ms; }
    @keyframes writing-arrival { from { opacity:.35; translate:0 5px; } }
  }
  .recipe #writing-first mark {color:var(--on-accent); background:var(--accent); border-radius:.18em;}
  .recipe .writing-pair { display:grid; gap:.8rem; grid-template-columns:minmax(0,1fr); }
  @media (min-width:480px) {
    .recipe .writing-pair:has(.writing-first-panel:not([hidden])) { grid-template-columns:repeat(2,minmax(0,1fr)); }
  }
  .recipe .writing-version { display:grid; align-content:start; gap:.26rem; padding:var(--space-3); border-radius:var(--radius-control); background:var(--accent); }
  .recipe .writing-model { background:var(--notice-fill); }
  .recipe .writing-version > strong { color:var(--primary); font-size:.79rem; }
  .recipe .writing-model > strong { color:var(--notice-ink); }
  .recipe .writing-version > span { display:block; text-align:start; white-space:pre-wrap; overflow-wrap:anywhere; line-height:1.55; }
  .recipe .writing-reason { display:block; color:var(--muted); font-size:.86rem; }
  .recipe #writing-revise { justify-self:start; min-block-size:var(--control-size); }
  .recipe .writing-drills { display:grid; gap:.5rem; min-inline-size:0; }
  .writing-drill-head, .writing-drill-actions { display:flex; align-items:center; gap:.45rem .6rem; flex-wrap:wrap; }
  .writing-drill-head small { margin-inline-start:auto; color:var(--muted); font-variant-numeric:tabular-nums; }
  .writing-drill-pattern { justify-self:start; color:var(--on-accent); background:var(--accent); padding:.26rem .55rem; border-radius:7px; }
  .writing-drills label { color:var(--body-ink); font-size:.88rem; }
  .writing-drills textarea { min-block-size:3rem; background:var(--paper); color:var(--ink); border-radius:10px; padding:.5rem .64rem; }
  .writing-drill-actions button { min-block-size:44px; padding-inline:.58rem; border-radius:10px; }
  .writing-drill-actions { justify-content:flex-end; }
  .writing-drill-actions button[data-any-primary] { background:var(--primary); color:var(--on-primary); border-color:var(--primary); }
  .writing-drill-actions button:not([data-any-primary]) { background:transparent; border-color:transparent; color:var(--muted); }
  .writing-drill-actions svg { inline-size:18px; block-size:18px; }
  .writing-drill-actions:dir(rtl) svg { transform:scaleX(-1); }
  .writing-drill-feedback { display:grid; gap:.25rem; padding:var(--space-3); border-radius:var(--radius-control); background:var(--success-fill); color:var(--body-ink); font-size:.84rem; }
  html[data-any-embedded] .recipe[data-scene-kind=writing] > [data-any-figure] { background:transparent; padding:0; border-radius:0; color:var(--lab-ink); }
`;

const rightToLeft = /^(?:ar|ckb|dv|fa|he|ps|sd|ug|ur|yi)(?:-|$)/i;

export function writing({ lang, exampleLang, format, prompt, reveal, example, tip, checks = [], reason, graph, illustration, diagramText, drills = [], joinDrills }) {

  const task1 = format === "task1";
  const paragraph = format === "paragraph";
  const labels = {
    data: "View chart data", checks: task1 ? "Check my report" : paragraph ? "Check my paragraph" : "Check my sentence", first: "Your first version",
    sample: task1 ? "Sample report" : paragraph ? "Sample paragraph" : "Sample sentence", hide: "Hide sample", words: "words",
  };
  const language = 'lang="' + html(exampleLang ?? lang) + '" dir="' + (exampleLang ? (rightToLeft.test(exampleLang) ? "rtl" : "ltr") : "auto") + '"';
  const visual = graph ? chartVisual(graph, false, { tableLabel: labels.data, locale: "en" }).graphic :
    illustration ? svg(illustration.description, diagramLayers([illustration])) : "";
  const reference = diagramText ? '<details class="writing-reference"><summary>' +
    (lang === "fa" ? "نمایش اطلاعات سؤال" : "View task source") + '</summary><pre dir="ltr" tabindex="0">' +
    html(diagramText) + '</pre></details>' : "";
  const checklist = checks.length ? '<details class="writing-checklist" id="writing-checklist"><summary>' + labels.checks + '</summary>' +
    checks.map((check) => '<label><input type="checkbox"><span>' + html(check) + '</span></label>').join("") + '</details>' : "";
  const sampleCheck = format ? { target: "writing-sample-label", expected: labels.sample } : { target: "writing-sample", expected: example };
  const drillTitle = joinDrills ? "Sentence guide" : "Practise sentence patterns";
  const drillsMarkup = drills.length ? `<details class="writing-drills"><summary id="writing-drills-toggle">${drillTitle}</summary><div class="writing-drill-body">
    <div class="writing-drill-head"><small id="writing-drill-step" dir="ltr"></small></div>
    <strong class="writing-drill-pattern" id="writing-drill-pattern" ${language}></strong>
    ${joinDrills ? '<p id="writing-so-far" ' + language + '></p>' : ''}
    <label id="writing-drill-task" for="writing-drill-draft"></label>
    <textarea id="writing-drill-draft" rows="2" maxlength="360" ${language}></textarea>
    <div class="writing-drill-actions">
      ${joinDrills ? '<button id="writing-join" data-any-primary type="button" hidden>Use my sentences</button>' : ''}
      <button id="writing-drill-previous" type="button" title="Previous" aria-label="Previous"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>
      <button id="writing-drill-compare" data-any-primary type="button">Compare sentence</button>
      <button id="writing-drill-next" type="button" title="Next exercise" aria-label="Next exercise"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>
    </div>
    <div id="writing-drill-feedback" class="writing-drill-feedback" role="status" tabindex="-1" hidden>
      <strong id="writing-drill-sample" ${language}></strong><span id="writing-drill-reason"></span>
    </div></div></details>` : "";
  return {
    style,
    figure: (visual ? '<div class="writing-evidence">' + visual + '</div>' : reference) +
      '<div class="writing-workbench" data-writing-layout="in-context">' + drillsMarkup + '<div data-any-object class="scene-editor writing-editor"><label for="scene-draft">' + html(prompt) + '</label>' +
      '<span class="writing-tip" id="writing-tip">' + html(tip) + '</span>' +
      '<textarea id="scene-draft" rows="' + (task1 ? 6 : paragraph ? 4 : 2) + '" maxlength="' + (task1 ? 2800 : 1200) +
      '" aria-describedby="writing-tip' + (task1 ? ' writing-count' : '') + '" ' + language + '></textarea>' +
      (task1 ? '<bdi class="writing-count" id="writing-count" dir="ltr"></bdi>' : '') +
      '</div>' + checklist + '</div>',
    controls: '<button type="button" id="scene-reveal" data-any-primary aria-expanded="false" aria-controls="writing-comparison">' + html(reveal) + '</button>',
    result: '<span class="writing-comparison" id="writing-comparison" hidden><span class="writing-pair">' +
      '<span class="writing-version writing-first-panel" id="writing-first-panel" hidden><strong>' + labels.first +
      '</strong><span id="writing-first" ' + language + '></span></span>' +
      '<span class="writing-version writing-model"><strong id="writing-sample-label">' + labels.sample +
      '</strong><span id="writing-sample" ' + language + '>' + html(example) + '</span></span></span>' +
      (reason ? '<span class="writing-reason" id="writing-reason">' + html(reason) + '</span>' : "") +
      '<button id="writing-revise" type="button" aria-controls="scene-draft" hidden>Revise your draft</button></span>',
    steps: [
      ...(drills.length ? [
        { action: "click", control: "writing-drills-toggle", verify: [{ target: "writing-drill-step", expected: "1 / " + drills.length }] },
        { action: "input", control: "writing-drill-draft", value: "✎", verify: [{ target: "writing-drill-draft", expected: "✎", attribute: "value" }] },
        { action: "click", control: "writing-drill-compare", verify: [{ target: "writing-drill-sample", expected: drills[0].sample }] },
        { action: "click", control: "writing-drill-next", verify: [{ target: "writing-drill-pattern", expected: drills[1].pattern }] },
      ] : []),
      ...(joinDrills ? [{ action: "click", control: "writing-drills-toggle",
        verify: [{ target: "writing-tip", expected: tip }] }] : []),
      { action: "input", control: "scene-draft", value: "✎", verify: [{ target: "scene-draft", expected: "✎", attribute: "value" }] },
      { action: "click", control: "scene-reveal", verify: [{ target: "writing-first", expected: "✎" }, sampleCheck] },
      { action: "input", control: "scene-draft", value: "✎✓", verify: [{ target: "scene-draft", expected: "✎✓", attribute: "value" },
        { target: "writing-first", expected: "✎" }] },
    ],
    mount: mountWriting, data: { reveal, hide: labels.hide, wordLabel: labels.words, drills },
  };
}
