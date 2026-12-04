import { actionButton, actionIcon, html } from "../../recipeVisuals.mjs";

function mountEvents({ events, labels }) {
  const get = id => document.getElementById(id);
  const guard = get("event-guard");
  const register = get("event-register");
  const attempts = get("event-attempts");
  let writes = 0;
  const seen = new Set();
  let count = 0;
  function codeToken(value) {
    const token = document.createElement("bdi");
    token.dir = "ltr";
    token.textContent = value;
    return token;
  }
  function record({ key, label }) {
    count++;
    const repeated = seen.has(key);
    const accepted = !guard.checked || !repeated;
    if (accepted) {
      writes++;
      const row = document.createElement("li");
      row.append(codeToken(key), " · ", label);
      row.toggleAttribute("data-duplicate", repeated);
      register.append(row);
    }
    const attempt = document.createElement("li");
    attempt.append(codeToken("#" + count), " · ", codeToken(key), accepted ? labels.committed : labels.skipped);
    attempts.prepend(attempt);
    if (attempts.children.length > 4) attempts.lastElementChild.remove();
    if (register.children.length > 6) register.firstElementChild.remove();
    seen.add(key);
    get("event-last").textContent = accepted ? repeated ? labels.duplicate : labels.written : labels.rejected;
    get("event-count").textContent = String(writes);
    get("scene-result").dataset.tone = repeated ? accepted ? "hint" : "success" : "";
  }
  events.forEach((event, index) => {
    get("event-send-" + index).onclick = () => record(event);
  });
  get("event-reset").onclick = () => {
    writes = 0;
    seen.clear();
    count = 0;
    register.replaceChildren();
    attempts.replaceChildren();
    get("event-count").textContent = "0";
    get("event-last").textContent = "";
    get("scene-result").removeAttribute("data-tone");
  };
}

export function eventLab({ lang, prompt, register, events }) {
  const labels = lang === "fa"
    ? { requests: "درخواست‌ها", empty: "خالی", sendGroup: "ارسال درخواست", send: "ارسال", guard: "رد کلید تکراری",
      reset: "بازنشانی", committed: " · ثبت شد", skipped: " · رد شد", duplicate: "یک رکورد تکراری ثبت شد.",
      written: "یک رکورد تازه ثبت شد.", rejected: "کلید تکراری است. رکورد تازه‌ای ثبت نشد." }
    : { requests: "Requests", empty: "Empty", sendGroup: "Send a request", send: "Send", guard: "Reject repeated keys",
      reset: "Reset", committed: " → committed", skipped: " → skipped", duplicate: "A duplicate was written.",
      written: "One new entry was written.", rejected: "Same key. No new entry." };
  const expectCount = (control, expected) => ({ action: "click", control, verify: [{ target: "event-count", expected }] });
  return {
    figure: `<figcaption>${html(prompt)}</figcaption><div class="event-flow" data-any-object>
      <section><h3>${labels.requests}</h3><ol id="event-attempts" data-empty="${labels.empty}"></ol></section>
      <div class="event-connector" aria-hidden="true">→</div>
      <section><h3>${html(register)} <strong id="event-count" dir="ltr">0</strong></h3><ol id="event-register" data-empty="${labels.empty}"></ol></section></div>`,
    controls: `<div class="event-controls"><div class="event-sends" role="group" aria-label="${labels.sendGroup}">
      ${events.map(({ label, key }, index) => `<button id="event-send-${index}" type="button" aria-label="${labels.send} ${html(label)}" class="scene-action">
        ${actionIcon("send")}<span>${html(label)} <small><bdi dir="ltr">${html(key)}</bdi></small></span></button>`).join("")}</div>
      <div class="scene-actions event-settings">
        <label class="event-rule"><input id="event-guard" type="checkbox"> ${labels.guard}</label>
        ${actionButton("event-reset", labels.reset, "reset", { iconOnly: lang === "fa" })}
      </div></div>`,
    result: '<span id="event-last"></span>',
    style: eventStyle,
    mount: mountEvents,
    data: { events, labels },
    steps: [expectCount("event-send-0", "1"), expectCount("event-send-0", "2"),
      { action: "key", control: "event-guard", key: "Space", verify: [{ target: "event-count", expected: "2" }] },
      expectCount("event-send-0", "2"), expectCount("event-send-1", "3")],
  };
}

const eventStyle = `
  .recipe[data-scene-kind=event-lab] [data-any-figure] {
    display:grid; gap:var(--space-2); padding:0; background:none; overflow:visible; border-radius:0;
  }
  .recipe[data-scene-kind=event-lab] figcaption { margin:0; color:var(--body-ink); font-size:.875rem }
  .recipe .event-flow { display:grid; gap:var(--space-3); min-inline-size:0 }
  .recipe .event-flow { grid-template-columns:minmax(0,1fr) auto minmax(0,1fr); align-items:center }
  .recipe .event-flow section { min-inline-size:0; min-block-size:9rem; align-self:stretch; background:var(--stage); border-radius:var(--radius-control); padding:var(--space-2) }
  .recipe .event-flow h3 { display:flex; align-items:center; justify-content:space-between; gap:.25rem; margin:.1rem 0 .45rem; font-size:.84rem; overflow-wrap:anywhere }
  .recipe .event-flow ol { display:grid; gap:.25rem; margin:0; padding:0; list-style:none }
  .recipe .event-flow ol:empty::after { content:attr(data-empty); color:var(--muted); font-size:.79rem }
  .recipe .event-flow li { border-inline-start:2px solid var(--canvas-blue); padding:.3rem; overflow-wrap:anywhere; background:var(--paper); border-radius:4px; font-size:.78rem; font-variant-numeric:tabular-nums }
  .recipe .event-flow [data-duplicate] { border-inline-start-color:var(--notice-ink); background:var(--notice-fill) }
  .recipe .event-connector { color:var(--muted); font-size:1.2rem }
  .recipe[dir=rtl] .event-connector { transform:scaleX(-1); }
  .recipe .event-rule { display:flex; align-items:center; gap:var(--space-2); min-block-size:var(--control-size); font-size:.86rem }
  .recipe .event-rule input { inline-size:1.1rem; block-size:1.1rem; accent-color:var(--focus) }
  .recipe .event-controls { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:start; gap:var(--space-2) var(--space-3); inline-size:100% }
  .recipe .event-sends { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,8.6rem),1fr)); gap:var(--scene-control-gap); min-inline-size:0 }
  .recipe .event-sends button { justify-content:flex-start; text-align:start; min-inline-size:0; padding:.45rem .6rem }
  .recipe .event-sends small { display:block; opacity:.85; line-height:1 }
  .recipe .event-settings { justify-content:space-between }
  .recipe[data-scene-kind=event-lab] [data-any-result]:has(span:empty) { display:none }
  @media(max-width:360px) { .recipe .event-flow { gap:var(--space-2) } }
  @media(max-width:560px) {
    .recipe .event-controls { grid-template-columns:1fr }
    .recipe .event-sends { grid-template-columns:repeat(2,minmax(0,1fr)) }
  }
`;
