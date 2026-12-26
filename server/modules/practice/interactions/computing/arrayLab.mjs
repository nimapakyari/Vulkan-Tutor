import { deriveArrayLab } from "../../../../../shared/contracts/arrayLab.ts";
import { actionButton, actionIcon, html, playbackButton } from "../../recipeVisuals.mjs";
import { arrayLabCopy, arrayQuestionMarkup } from "./arrayLabCopy.mjs";
import { arrayLabStyle } from "./arrayLabStyle.mjs";

const choiceId = (kind, token) => (kind === "cell" ? "array-cell-" : "array-choice-") + token;
const attribute = (target, attribute, expected) => ({ target, attribute, expected });
const click = (control, ...verify) => ({ action: "click", control, verify });

function mountArrayLab({ model, labels, notes, question, hint, topic, guided }) {
  const get = id => document.getElementById(id);
  const { answerKind, choices, expected, frames } = model;
  const board = get("array-board");
  const result = get("scene-result");
  const old = get("array-old");
  const trace = get("array-trace");
  const traceText = get("array-trace-text");
  const hintOutput = get("array-hint-text");
  const feedback = get("array-feedback");
  const hintButton = get("array-hint");
  const checkButton = get("array-check");
  const prev = get("array-back");
  const next = get("array-next");
  const play = get("array-play");
  const reset = get("array-reset");
  const transport = get("array-transport");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const buttons = new Map(choices.map(token => [token, get((answerKind === "cell" ? "array-cell-" : "array-choice-") + token)]));
  const cells = [...board.children].map(element => ({
    element, body: element.querySelector(".array-cell-body"), value: element.querySelector(".array-value"),
  }));
  const oldCells = [...get("array-old-board").children];
  const lengthOutput = get("array-length");
  const capacityOutput = get("array-capacity");
  const counters = {
    current: get("array-count"),
    comparison: get("array-count-label"),
  };
  const chart = get("array-cost");
  const bars = chart ? [...chart.querySelectorAll(".array-cost-row")].map(row => ({
    row, mark: row.querySelector("rect"), value: row.querySelector("b"),
  })) : [];
  const draft = window.any?.initialState;
  const restored = draft?.v === 1;
  let selected = restored && buttons.has(draft.selected) ? draft.selected : "";
  let submitted = restored && buttons.has(draft.submitted) ? draft.submitted : "";
  let help = restored && ["hint", "solution"].includes(draft.help) ? draft.help : "none";
  let hintShown = guided && restored && draft.hintShown === true;
  let position = restored && (guided || submitted) && Number.isInteger(draft.position)
    ? Math.max(0, Math.min(frames.length - 1, draft.position)) : 0;
  let timer = null;
  let motion = null;
  let visible = true;
  const noMotion = () => reduced.matches || document.documentElement.dataset.practiceMotion === "reduced";
  const accessible = (element, disabled) => element.setAttribute("aria-disabled", String(disabled));
  const disclose = (element, open) => {
    element.toggleAttribute("data-open", open);
    element.toggleAttribute("inert", !open);
  };
  const stepCount = get("array-step-text");
  const [currentStep, totalSteps] = stepCount.querySelectorAll("bdi");
  totalSteps.textContent = frames.length - 1;
  hintButton?.setAttribute("aria-controls", hintOutput.id);
  result.setAttribute("data-motion-managed", "");

  function persist() {
    window.any?.saveState({ v: 1, selected, submitted, position, help, hintShown });
  }

  function render() {
    const focused = document.activeElement;
    const frame = frames[position];
    const canTrace = guided || Boolean(submitted);
    const playing = timer !== null;
    const showMove = canTrace && position > 0;
    const verdict = !submitted || submitted !== selected ? "untried" : submitted === expected ? "correct" : "incorrect";
    board.dataset.arrayValues = frame.cells.map(value => value ?? "_").join(",");
    board.dataset.arrayStep = String(position);
    board.dataset.arrayEvent = frame.event;
    board.hidden = frame.cells.length === 0;
    get("array-empty").hidden = !board.hidden;
    disclose(old, Boolean(frame.old));
    oldCells.forEach((element, index) => {
      element.textContent = frame.old?.[index] ?? "";
      element.toggleAttribute("data-moving", frame.from === index && frame.event === "copy");
    });
    cells.forEach(({ element, body, value }, index) => {
      const current = frame.cells[index];
      element.hidden = index >= frame.cells.length;
      value.textContent = current ?? "–";
      element.toggleAttribute("data-vacant", current == null);
      element.toggleAttribute("data-active", frame.active === index);
      element.toggleAttribute("data-source", frame.from === index && frame.event !== "copy");
      if (body instanceof HTMLButtonElement) {
        body.setAttribute("aria-label", labels.slot + " " + index + ", " + (current ?? labels.unused));
      }
    });
    buttons.forEach((button, token) => button.setAttribute("aria-pressed", String(token === selected)));
    lengthOutput.textContent = frame.length;
    capacityOutput.textContent = frame.cells.length;
    counters.current.hidden = frame.count === undefined || topic === "cost";
    counters.current.lastElementChild.textContent = frame.count ?? "";
    counters.comparison.textContent = ["compare", "match", "miss"].includes(frame.event) ? labels.comparisons : labels.shifts;
    counters.current.hidden ||= !["compare", "match", "miss", "shift", "remove", "larger"].includes(frame.event)
      && !["insert", "delete", "cost"].includes(topic);
    if (chart) {
      chart.hidden = !showMove;
      const amounts = [frame.pastCount ?? frame.count ?? 0, frame.pastCount === undefined ? undefined : frame.count];
      bars.forEach(({ row, mark, value }, i) => {
        row.hidden = amounts[i] === undefined;
        mark.setAttribute("width", String(amounts[i] ?? 0));
        value.textContent = amounts[i] ?? "";
      });
    }
    result.dataset.arrayVerdict = verdict;
    if (verdict !== "untried") {
      feedback.dataset.tone = verdict === "correct" ? "success" : "hint";
      const message = verdict === "correct" ? labels.correct : labels.incorrect;
      const copy = feedback.querySelector(".array-feedback-copy");
      if (copy.textContent !== message) copy.textContent = message;
    }
    disclose(feedback, verdict !== "untried");
    disclose(trace, showMove);
    if (showMove && traceText.textContent !== notes[position]) traceText.textContent = notes[position];
    disclose(hintOutput, hintShown);
    hintButton?.setAttribute("aria-expanded", String(hintShown));
    currentStep.textContent = position;
    accessible(checkButton, !selected || selected === submitted);
    transport.hidden = !canTrace;
    accessible(prev, position === 0);
    accessible(next, position === frames.length - 1);
    play.hidden = noMotion();
    reset.hidden = !position && !submitted && !hintShown;
    play.dataset.action = playing ? "pause" : "play";
    const playLabel = playing ? labels.pause : labels.play;
    play.setAttribute("aria-label", playLabel);
    play.title = playLabel;
    result.setAttribute("aria-live", playing ? "off" : "polite");
    if (focused?.closest("[data-any-controls]") && !focused.getClientRects().length) {
      const replacement = [next, prev, checkButton, hintButton, play, reset].find(control =>
        control?.getClientRects().length && control.getAttribute("aria-disabled") !== "true");
      (replacement ?? checkButton).focus({ preventScroll: true });
    }
  }

  function stop() {
    clearInterval(timer);
    timer = null;
  }

  function move(change) {
    if ((!guided && !submitted) || position + change < 0 || position + change >= frames.length) return false;
    const previous = frames[position];
    if (submitted !== expected) help = "solution";
    position += change;
    render();
    motion?.cancel();
    motion = null;
    const frame = frames[position];
    const index = change > 0 ? frame.active : frame.cells.findIndex((value, i) => value !== previous.cells[i]);
    if (noMotion() || !visible || document.hidden || index === undefined || index < 0) return true;
    const destination = cells[index];
    const source = change < 0 ? undefined : frame.event === "copy" ? oldCells[frame.from] : cells[frame.from]?.element;
    const bounds = destination.value.getBoundingClientRect();
    const origin = source?.getBoundingClientRect();
    const x = origin ? origin.left + origin.width / 2 - (bounds.left + bounds.width / 2) : 0;
    const y = origin ? origin.top + origin.height / 2 - (bounds.top + bounds.height / 2) : -4;
    motion = destination.value.animate([
      { transform: "translate(" + x + "px," + y + "px)", opacity: .46 },
      { transform: "translate(0,0)", opacity: 1 },
    ], { duration: origin ? 250 : 150, easing: "cubic-bezier(.2,.8,.2,1)" });
    return true;
  }

  buttons.forEach((button, token) => {
    button.addEventListener("click", () => {
      stop();
      selected = token;
      render();
      persist();
    });
    button.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
      const direction = getComputedStyle(button.closest("[role=group]") ?? board).direction;
      const offset = ["ArrowDown", direction === "rtl" ? "ArrowLeft" : "ArrowRight"].includes(event.key) ? 1 : -1;
      const index = event.key === "Home" ? 0 : event.key === "End" ? choices.length - 1
        : (choices.indexOf(token) + offset + choices.length) % choices.length;
      const target = buttons.get(choices[index]);
      if (target?.getClientRects().length) {
        event.preventDefault();
        target.focus();
      }
    });
  });
  hintButton?.addEventListener("click", () => {
    hintShown = !hintShown;
    if (hintShown && help === "none") help = "hint";
    render();
    persist();
  });
  checkButton.addEventListener("click", () => {
    if (!selected || selected === submitted) return;
    stop();
    submitted = selected;
    if (help !== "none") window.any?.markHelp(help);
    window.any?.check({ question, answer: selected, expected, hint });
    render();
    persist();
  });
  const nudge = change => {
    stop();
    if (!move(change)) render();
    persist();
  };
  prev.addEventListener("click", () => nudge(-1));
  next.addEventListener("click", () => nudge(1));
  play.addEventListener("click", () => {
    if (noMotion() || (!guided && !submitted)) return;
    if (timer !== null) stop();
    else {
      if (position === frames.length - 1) position = 0;
      timer = setInterval(() => {
        if (document.hidden || !visible || position >= frames.length - 1) {
          stop();
          render();
          return;
        }
        move(1);
      }, 560);
      move(1);
    }
    render();
    persist();
  });
  reset.addEventListener("click", () => {
    stop();
    motion?.cancel();
    motion = null;
    selected = "";
    if (submitted === expected) help = "solution";
    submitted = "";
    hintShown = false;
    position = 0;
    render();
    persist();
  });
  reduced.addEventListener("change", () => {
    if (noMotion()) {
      stop();
      motion?.cancel();
    }
    render();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return;
    stop();
    render();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible && timer !== null) {
      stop();
      render();
    }
  }).observe(board.parentElement);
  render();
}

export function arrayLab(recipe) {
  const model = deriveArrayLab(recipe);
  // A distinct value has exactly one physical cell. Preserve value-based answers
  // and saved selections, and keep the separate picker for duplicate values.
  const directRead = recipe.topic === "read" && recipe.values.length > 1 &&
    new Set(recipe.values).size === recipe.values.length;
  if (directRead) model.choices = recipe.values.map(String);
  const { labels, question, hint, notes } = arrayLabCopy(recipe, model.frames);
  const guide = recipe.mode === "guided";
  const maxCapacity = Math.max(...model.frames.map(({ cells }) => cells.length));
  const oldCapacity = Math.max(...model.frames.map(({ old }) => old?.length ?? 0));
  const choiceName = token => token === "none" ? recipe.topic === "empty" ? labels.noIndex : labels.absent : token;
  const selectable = model.answerKind === "cell";
  const button = (id, content, attributes = "") =>
    '<button type="button" class="scene-action" id="' + id + '" ' + attributes + '>' + content + '</button>';
  const cells = Array.from({ length: maxCapacity }, (_, index) => {
    const body = '<b class="array-value"></b><span aria-hidden="true" class="array-index">' + index + '</span>';
    if (directRead && index < recipe.values.length) {
      return '<li><button type="button" class="array-cell-body" id="array-choice-' +
        recipe.values[index] + '" aria-pressed="false">' + body + '</button></li>';
    }
    return '<li>' + (selectable && model.choices.includes(String(index))
      ? '<button type="button" class="array-cell-body" id="array-cell-' + index + '" aria-pressed="false">' + body + '</button>'
      : '<span class="array-cell-body">' + body + '</span>') + '</li>';
  }).join("");
  const choiceButtons = selectable || directRead ? "" : '<div class="scene-actions array-choices" role="group" aria-label="' + html(labels.choices) + '">' +
    model.choices.map(token => button(choiceId(model.answerKind, token),
      token === "none" ? html(choiceName(token)) : '<bdi dir="ltr">' + html(token) + '</bdi>', 'aria-pressed="false"')).join("") + '</div>';
  const costChart = recipe.topic === "cost"
    ? '<div id="array-cost" class="array-cost" role="group" aria-label="' + html(labels.cost) + '" hidden>' +
      [labels.earlierShifts, labels.laterShifts].map(label => '<div class="array-cost-row"><span>' + html(label) +
        '</span><svg aria-hidden="true" viewBox="0 0 8 1" dir="ltr" preserveAspectRatio="none"><rect width="0" height="1" rx=".15"/></svg><b dir="ltr"></b></div>').join("") + '</div>'
    : "";
  const figure = '<figcaption class="array-prompt">' + arrayQuestionMarkup(question) + '</figcaption>' +
    '<div class="array-bench" data-any-object><div class="array-reads"' + (directRead ? " hidden" : "") + '><span>' + html(labels.length) +
    ' <b id="array-length" dir="ltr"></b></span><span>' + html(labels.capacity) + ' <b id="array-capacity" dir="ltr"></b></span>' +
    '<span id="array-count" hidden><span id="array-count-label"></span> <b dir="ltr"></b></span>' +
    '</div>' +
    '<div id="array-old" class="array-old" data-practice-disclosure inert><div><span>' + html(labels.earlier) + '</span>' +
    '<ol id="array-old-board" class="array-old-board" dir="ltr">' + "<li></li>".repeat(oldCapacity) + '</ol></div></div>' +
    '<ol id="array-board" class="array-board" dir="ltr" aria-label="' + html(labels.array) + '">' + cells +
    '</ol><div id="array-empty" class="array-empty" hidden>' + html(labels.empty) + '</div>' + costChart + choiceButtons + '</div>';
  const controls = '<div class="scene-actions array-actions" data-any-action-row>' +
    button("array-check", actionIcon("check") + '<span>' + html(labels.check) + '</span>',
      "data-any-primary data-practice-check data-scene-local-check") +
    (guide ? actionButton("array-hint", labels.hint, "info", { iconOnly: true }) : "") +
    '<div id="array-transport" class="scene-actions" role="group" aria-label="' + html(labels.trace) + '"' +
    ' aria-describedby="array-step-text" hidden>' + playbackButton("array-play", labels.play) +
    actionButton("array-back", labels.previous, "previous", { iconOnly: true }) +
    actionButton("array-next", labels.next, "next", { iconOnly: true }) +
    '<span id="array-step-text" class="array-step">' + html(labels.step) + ' <bdi dir="ltr"></bdi> ' + html(labels.outOf) +
    ' <bdi dir="ltr"></bdi></span></div>' + actionButton("array-reset", labels.reset, "reset", { iconOnly: true }) + '</div>';
  const output = '<span id="array-feedback" data-practice-disclosure inert><span><strong class="array-feedback-copy"></strong></span></span>' +
    '<span id="array-hint-text" data-practice-disclosure inert><span><span class="array-feedback-copy">' + html(hint) + '</span></span></span>' +
    '<span id="array-trace" data-practice-disclosure inert><span><span class="array-feedback-copy" id="array-trace-text"></span></span></span>';
  const control = choiceId(model.answerKind, model.expected);
  const wrong = model.choices.find(token => token !== model.expected);
  const stageStep = number => {
    const frame = model.frames[number];
    return [attribute("array-board", "data-array-step", String(number)),
      attribute("array-board", "data-array-values", frame.cells.map(value => value ?? "_").join(","))];
  };
  const steps = [
    ...(wrong === undefined ? [] : [
      click(choiceId(model.answerKind, wrong), attribute(choiceId(model.answerKind, wrong), "aria-pressed", "true")),
      click("array-check", attribute("scene-result", "data-array-verdict", "incorrect")),
    ]),
    click(control, attribute(control, "aria-pressed", "true")),
    click("array-check", attribute("scene-result", "data-array-verdict", "correct")),
    click("array-next", ...(model.frames[1].cells.length ? stageStep(1) : [
      { target: "array-trace-text", expected: notes[1] },
    ])),
    click("array-back", ...(model.frames[0].cells.length ? stageStep(0) : [
      { target: "array-step-text", expected: labels.step + " 0 " + labels.outOf + " " + (model.frames.length - 1) },
    ])),
    click("array-reset", attribute("array-check", "aria-disabled", "true")),
  ];
  return {
    figure, controls, result: output, steps, mount: mountArrayLab,
    data: { model, labels, question, hint, notes, topic: recipe.topic, guided: guide }, style: arrayLabStyle,
  };
}
