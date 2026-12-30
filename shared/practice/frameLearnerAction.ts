// The live tutor receives only this vocabulary and control positions. It does
// not receive labels, drafts, editor buffers, answers or saved state.
const actions = {
  choice: "Chose option", unchecked: "Cleared option", item: "Used item", tab: "Opened tab",
  node: "Selected node", link: "Used connector on node", piece: "Selected piece", cell: "Selected cell",
  array: "Selected array index", card: "Flipped a flashcard", group: "Grouped by column", phrase: "Used phrase piece",
  row: "Selected row", point: "Inspected chart point", line: "Inspected line", note: "Played note",
  write: "Edited response", code: "Edited code", number: "Edited number", adjust: "Adjusted control",
  play: "Played demonstration", pause: "Paused demonstration", next: "Advanced a step", previous: "Went back a step",
  reveal: "Revealed an example", hint: "Requested a hint", run: "Ran code", undo: "Undid an edit",
  drag: "Moved item", canvas: "Used drawing surface", scene: "Inspected scene", move: "Manipulated scene", check: "Checked answer",
};

export function describeLearnerAction(data: unknown, previous?: string | null) {
  if (!Array.isArray(data) || data.length !== 2) return;
  const [action, position] = data;
  if (typeof action !== "string" || !Object.hasOwn(actions, action) ||
      !Number.isInteger(position) || position < 0 || position > 999) return;
  const label = actions[action as keyof typeof actions];
  if (action === "check" && previous) return previous;
  if (action === "array" && position) return label + " " + (position - 1);
  return label + (position ? " " + position : "");
}

// Serialized by practiceDocument. Observe deliberate controls, never mouse
// movement, arbitrary text, focus changes or the initial replay of saved work.
export function installLearnerActions(send: (kind: string, data: unknown) => void, dictation: {inserting: boolean}) {
  type Action = keyof typeof actions;
  const hidden = '[hidden],[inert],[disabled],[aria-hidden=true],[aria-disabled=true],[readonly]';
  const node = "[data-canvas-piece],[data-vertex],[data-node],.net-board [data-move]";
  const edit = "textarea,input:not([type]),input[type=text],input[type=number],[contenteditable=true]";
  const controls = 'button,[role=button],[role=option],[role=tab],[role=radio],[role=checkbox],summary';
  let previous = "";
  let timer = 0;
  function record(action: Action, position = 0, defer = false) {
    clearTimeout(timer);
    const key = action + position;
    if (previous === key) return;
    const publish = () => {
      previous = key;
      send("learner-action", [action, position]);
    };
    if (defer) timer = window.setTimeout(publish, 120);
    else publish();
  }
  function position(el: Element, selector: string) {
    const peers = el.parentElement?.querySelectorAll(":scope > :is(" + selector + ")");
    return peers && peers.length > 1 && peers.length < 1000 ? Array.prototype.indexOf.call(peers, el) + 1 : 0;
  }
  function change(event: Event) {
    if ((!event.isTrusted && !dictation.inserting) || !(event.target instanceof Element)) return;
    const el = event.target;
    if (el.closest(hidden)) return;
    if (el instanceof HTMLSelectElement) {
      if (el.selectedIndex >= 0 && el.selectedIndex < 999) record("choice", el.selectedIndex + 1);
    } else if (el instanceof HTMLInputElement && /^(radio|checkbox)$/.test(el.type)) {
      const field = el.closest("label") ?? el;
      record(el.checked ? "choice" : "unchecked", position(field, "label,input"));
    } else if (el instanceof HTMLInputElement && el.type === "range") {
      record("adjust", position(el, "input"), event.type === "input");
    } else if (el.matches(edit)) {
      if (el.matches('[autocomplete]:not([autocomplete=off])') || /password|secret|credential|token|api[-_ ]?key/i.test(el.id + " " + el.getAttribute("name"))) return;
      const code = el.closest('.cm-editor,pre,[data-scene-kind="code"]') || /code|source/i.test(el.id);
      record(code ? "code" : el.matches('input[type=number]') ? "number" : "write", position(el, edit));
    }
  }
  document.addEventListener("input", change, true);
  document.addEventListener("change", change, true);
  // The scene renderer clears its drag flag on pointerup. Observe the final
  // gesture once, before that handler runs, without streaming coordinates.
  document.addEventListener("pointerup", event => {
    if (!event.isTrusted || event.button !== 0 || !(event.target instanceof Element) || event.target.closest(controls)) return;
    const stage = event.target.closest(".vk-scene-stage");
    if (stage) record(stage.hasAttribute("data-dragging") ? "move" : "scene");
  }, true);
  document.addEventListener("click", event => {
    if (!event.isTrusted || !(event.target instanceof Element) || event.target.closest("input,textarea,[contenteditable=true],select")) return;
    const target = event.target;
    const button = target.closest(controls);
    if ((button ?? target).closest(hidden)) return;
    const action = button?.getAttribute("data-activity-action");
    if (action === "reset" || action === "retry") {
      clearTimeout(timer);
      previous = "";
      if (action === "retry") send("learner-action", null);
      return;
    }
    if (action === "check" || button?.hasAttribute("data-ai-review")) return record("check");
    const label = button?.getAttribute("aria-label") ?? button?.getAttribute("title") ?? "";
    if (button?.hasAttribute("data-header-hint") || /^(get a |show )?hint$/i.test(label)) return record("hint");
    if (/^(show|see|reveal) (a |an )?(sample|example|solution|answer)/i.test(label)) return record("reveal");
    if (/^next\b/i.test(label) || action === "next") return record("next");
    if (/^previous\b/i.test(label)) return record("previous");
    if (/^undo\b/i.test(label)) return record("undo");
    if (/^run (code|tests)/i.test(label)) return record("run");
    if (action === "transport") return record(/^pause/i.test(label) ? "pause" : "play");
    if (button?.id === "deck-card") return record("card");
    if (button?.closest(".chart-choices")) return record("point", position(button, controls));
    if (button?.closest(".compose-bank")) return record("phrase", position(button, controls));
    const item = target.closest(".array-board > li");
    if (item) return record("array", position(item, "li"));
    const object = target.closest(node);
    if (object) return record(target.closest("[data-side]") ? "link" : "node", position(object, node));
    const row = target.closest("tr,[role=row],[data-row]");
    const cell = target.closest("td,th,[role=gridcell],[data-cell]");
    if (cell && button?.id.startsWith("table-group-")) return record("group", position(cell, "th,td"));
    if (row) return record("row", position(row, "tr,[role=row],[data-row]"));
    if (cell) return record("cell", position(cell, "[role=gridcell],[data-cell]"));
    const point = target.closest("[data-chart-point],[data-line],[data-score-note],[data-move]");
    if (point) {
      const type = point.hasAttribute("data-line") ? "line" : point.hasAttribute("data-score-note") ? "note" :
        point.hasAttribute("data-chart-point") ? "point" : "piece";
      return record(type, position(point, "[data-chart-point],[data-line],[data-score-note],[data-move]"));
    }
    if (button) {
      const index = position(button, controls);
      record(button.matches('[role=tab]') ? "tab" : index && !action ? "choice" : "item", index);
    } else if (target.closest("canvas") && !target.closest(".vk-scene-stage")) record("canvas");
  }, true);
  document.addEventListener("drop", event => { if (event.isTrusted) record("drag"); }, true);
}
