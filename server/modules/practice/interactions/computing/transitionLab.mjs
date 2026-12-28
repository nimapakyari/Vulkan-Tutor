import { actionButton, html } from "../../recipeVisuals.mjs";

function mount({ fields, start, events, labels }) {
  const get = id => document.getElementById("transition-" + id);
  const controls = fields.map((_, i) => get("field-" + i));
  const saved = window.any.initialState;
  let index = Number.isInteger(saved?.index) && events[saved.index] ? saved.index : 0;
  const before = () => events[index - 1]?.after ?? start;
  let values = fields.map(({ values }, i) => values.includes(saved?.values?.[i]) ? saved.values[i] : before()[i]);
  const wrong = () => fields.findIndex((_, i) => values[i] !== events[index].after[i]);
  let checked = saved?.checked === true;
  let assisted = saved?.assisted === true;
  const save = () => window.any.saveState({ index, values, checked, assisted });
  function settle(el) {
    if (window.any.motion.matches) return;
    el.getAnimations().forEach(animation => animation.cancel());
    el.animate([{ opacity:.35, translate:"0 -5px" }, { translate:"0 1px", offset:.74 }, { opacity:1, translate:"0 0" }],
      { duration:225, easing:"ease-out" });
  }
  function render() {
    const event = events[index];
    const miss = wrong();
    const solved = checked && miss === -1;
    const last = index === events.length - 1;
    get("step").textContent = (index + 1) + " / " + events.length;
    get("action").textContent = event.action;
    controls.forEach((button, i) => {
      get("before-" + i).textContent = before()[i];
      const value = get("value-" + i);
      if (value.textContent !== values[i]) {
        value.textContent = values[i];
        settle(value);
      }
      button.disabled = solved;
      button.toggleAttribute("data-edited", values[i] !== before()[i]);
      button.setAttribute("aria-invalid", String(checked && i === miss));
      button.setAttribute("aria-label", [fields[i].name, labels.before, before()[i], labels.after, values[i]].join(" · "));
    });
    get("feedback").textContent = solved ? event.why :
      checked ? labels.retry + " " + fields[miss].name : "";
    get("feedback").parentElement.dataset.tone = solved ? "success" : "hint";
    get("check").hidden = solved;
    get("check").disabled = checked;
    get("next").hidden = !solved || last;
    get("again").hidden = !solved || !last;
  }
  controls.forEach((button, i) => {
    function cycle(delta) {
      const options = fields[i].values;
      values[i] = options[(options.indexOf(values[i]) + delta + options.length) % options.length];
      checked = false;
      render();
      save();
    }
    button.onclick = () => cycle(1);
    button.onkeydown = e => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      cycle(e.key === "ArrowUp" ? -1 : 1);
    };
  });
  const describe = vector => fields.map(({ name }, i) => name + "=" + JSON.stringify(vector[i])).join(", ");
  get("check").onclick = () => {
    if (checked) return;
    const event = events[index];
    if (assisted) window.any.markHelp("hint");
    window.any.check({ question: describe(before()) + " → " + event.action,
      answer:describe(values), expected:describe(event.after) });
    checked = true;
    const miss = wrong();
    assisted ||= miss !== -1;
    render();
    save();
    if (miss !== -1) controls[miss].focus({ preventScroll:true });
    else {
      const last = index === events.length - 1;
      if (last) window.any.complete({ outcome:"correct" });
      get(last ? "again" : "next").focus({ preventScroll:true });
    }
  };
  function advance(step) {
    index = step;
    values = [...before()];
    assisted = checked = false;
    render();
    save();
    get("action").focus({ preventScroll:true });
    settle(get("action"));
    fields.forEach((_, i) => settle(get("before-" + i)));
  }
  get("next").onclick = () => { if (!get("next").hidden) advance(index + 1); };
  get("again").onclick = () => advance(0);
  render();
}

export function transitionLab({ fields, start, events, lang }) {
  const labels = lang === "fa" ? {
    before:"قبل", after:"بعد", prompt:"روی مقدارهای ستون بعد بزن تا نتیجه را بسازی.", retry:"دوباره بررسی کن", check:"بررسی پاسخ", next:"رویداد بعد", again:"از اول",
  } : {
    before:"Before", after:"After", prompt:"Tap a value under After to change it.", retry:"Check this field again ·", check:"Check answer", next:"Next event", again:"Start over",
  };
  const rows = fields.map(({ name }, i) =>
    `<bdi>${html(name)}</bdi><bdi id="transition-before-${i}"></bdi>
      <button type="button" id="transition-field-${i}"><bdi id="transition-value-${i}"></bdi></button>`).join("");
  const first = fields.findIndex((_, i) => start[i] !== events[0].after[i]);
  return {
    figure:`<div class="transition-head" data-any-object><strong id="transition-action" tabindex="-1"></strong><bdi id="transition-step"></bdi></div>
      <small>${labels.prompt}</small><div class="transition-grid"><span></span><small>${labels.before}</small><small>${labels.after}</small>${rows}</div>`,
    controls:'<div class="scene-actions scene-actions--end">' +
      actionButton("transition-check", labels.check, "check", { primary:true }) +
      actionButton("transition-next", labels.next, "next", { primary:true, hidden:true }) +
      actionButton("transition-again", labels.again, "reset", { hidden:true }) + '</div>',
    result:'<span id="transition-feedback"></span>',
    style:`
      .recipe[data-scene-kind=transition-lab] > [data-any-figure] { display:grid; gap:.5rem; padding:0; background:none; }
      .transition-head { display:flex; align-items:baseline; justify-content:space-between; gap:.8rem; }
      #transition-step { white-space:nowrap; font-variant-numeric:tabular-nums; }
      .recipe[data-scene-kind=transition-lab] small,#transition-step { color:var(--muted); font-size:.86rem; }
      .transition-grid { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,.85fr) minmax(0,1fr); gap:.45rem; align-items:center; margin-block-start:.5rem; }
      .transition-grid bdi,#transition-action { overflow-wrap:anywhere; min-width:0; }
      .transition-grid small,.transition-grid bdi[id] { text-align:center; }
      .transition-grid bdi[id] { display:block; font-variant-numeric:tabular-nums; }
      .recipe .transition-grid button { width:100%; min-width:0; padding:.35rem; min-height:44px; white-space:normal; }
      .recipe .transition-grid button[data-edited] { color:var(--primary); border-color:currentColor; background:color-mix(in srgb,currentColor 8%,transparent); }
      .recipe .transition-grid button[aria-invalid=true] { outline:2px dashed var(--error-ink); outline-offset:-3px; }
      .recipe .transition-grid button:disabled { opacity:1; border-color:transparent; color:var(--success-ink); }
    `,
    data:{ fields, start, events, labels }, mount,
    steps:[{ action:"click", control:"transition-field-" + first, verify:[{ target:"transition-value-" + first,
      expected:fields[first].values[(fields[first].values.indexOf(start[first]) + 1) % fields[first].values.length] }] }],
  };
}
