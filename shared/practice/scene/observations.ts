import { defaultSceneStepMs, type SceneAction, type SceneSpec } from "../../contracts/sceneSpec.ts";
import type { createSceneState, SceneSnapshot } from "./state.ts";

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });

function control(id: string, label: string, action: () => void, signal: AbortSignal) {
  const button = document.createElement("button");
  button.type = "button";
  button.id = id;
  button.textContent = label;
  button.addEventListener("click", action, { signal });
  return button;
}

function panel(parent: HTMLElement, label: string) {
  const section = document.createElement("section");
  section.className = "vk-scene-observation";
  section.setAttribute("aria-label", label);
  parent.append(section);
  return section;
}

export function mountObservations(footer: HTMLElement, spec: SceneSpec,
  perform: (action: SceneAction) => boolean, elapsed: () => number, seekMoment: (step: number, offset: number) => void, signal: AbortSignal,
  branchReadings: ReturnType<typeof createSceneState>["branchReadings"]) {
  const { trials, moments, allocation, branches } = spec.interactions ?? {};
  const sync: ((snapshot: SceneSnapshot) => void)[] = [];

  if (trials) {
    const section = panel(footer, trials.label);
    const start = control("scene-run-trial", "Run trial", () => perform({ type: "run-trial" }), signal);
    const history = document.createElement("ol");
    history.setAttribute("data-scene-trials", "");
    history.setAttribute("aria-label", "Trial readings");
    const summary = document.createElement("output");
    summary.setAttribute("aria-live", "polite");
    const format = (value: number) => `${number.format(value)}${trials.unit ? ` ${trials.unit}` : ""}`;
    let rendered: readonly number[] | undefined;
    section.append(start, summary, history);
    sync.push(({ trials: values = [] }) => {
      if (rendered === values) return;
      rendered = values;
      start.disabled = values.length >= (trials.limit ?? 8);
      history.hidden = values.length === 0;
      history.replaceChildren(...values.map((value, index) => {
        const item = document.createElement("li");
        item.dataset.sceneTrialValue = String(value);
        item.textContent = `Trial ${index + 1} · ${format(value)}`;
        return item;
      }));
      summary.textContent = values.length ? `${trials.label}: ${format(values.at(-1)!)}. Range ${format(Math.min(...values))}–${format(Math.max(...values))}.` : "Run a trial to collect the first result.";
    });
  }

  if (moments) {
    const section = panel(footer, moments.label ?? "Marked moments");
    const mark = control("scene-mark-moment", "Mark moment", () => perform({ type: "mark-moment", offset: elapsed() }), signal);
    const list = document.createElement("ol");
    list.setAttribute("data-scene-moments", "");
    list.setAttribute("aria-label", "Marked moments");
    const starts: number[] = [];
    spec.timeline.reduce((total, { durationMs }) => { starts.push(total); return total + (durationMs ?? defaultSceneStepMs); }, 0);
    let rendered: SceneSnapshot["moments"];
    section.append(mark, list);
    sync.push(({ step, moments: markers }) => {
      mark.disabled = step < 0 || markers?.length === 12;
      if (rendered === markers) return;
      rendered = markers;
      list.replaceChildren(...(markers ?? []).map(({ step, offset }, index) => {
        const item = document.createElement("li");
        const timestamp = `${number.format((starts[step] + offset) / 1000)} s`;
        item.append(control(`scene-moment-${index + 1}`, `${timestamp} · ${spec.timeline[step].title}`, () => seekMoment(step, offset), signal));
        return item;
      }));
    });
  }

  if (allocation) {
    const { parameter, labels, total, unit } = allocation;
    const section = panel(footer, "Allocation");
    const values = labels.map(label => {
      const readout = document.createElement("output");
      readout.setAttribute("aria-label", label);
      return readout;
    });
    values.forEach(readout => section.append(readout));
    sync.push(snapshot => {
      const first = snapshot.values[parameter];
      [first, total - first].forEach((value, index) => {
        values[index].dataset.sceneAllocationValue = String(value);
        values[index].textContent = `${labels[index]}: ${number.format(value)}${unit ? ` ${unit}` : ""}`;
      });
    });
  }

  if (branches) {
    const section = panel(footer, "Compare paths");
    const pin = control("scene-pin-branch", "Set as reference", () => perform({ type: "pin-branch" }), signal);
    const comparison = document.createElement("table");
    comparison.className = "vk-scene-branches";
    comparison.setAttribute("aria-label", "Effects of the reference and the current decision");
    const heading = comparison.createTHead().insertRow();
    const headers = [document.createElement("th"), ...branches.labels.map(label => {
      const cell = document.createElement("th");
      cell.scope = "col";
      cell.textContent = label;
      return cell;
    })];
    heading.append(...headers);
    const body = comparison.createTBody();
    const input = spec.parameters.find(({ id }) => id === branches.parameter)!;
    const rows = [{ label: input.label, unit: input.unit }, ...branches.outcomes].map(({ label, unit }) => {
      const row = body.insertRow();
      const title = document.createElement("th");
      title.scope = "row";
      title.textContent = label;
      row.append(title);
      return { unit, cells: [row.insertCell(), row.insertCell()] };
    });
    section.append(comparison, pin);
    let rendered: SceneSnapshot | undefined;
    sync.push(snapshot => {
      if (rendered?.values === snapshot.values && rendered?.branchReference === snapshot.branchReference) return;
      rendered = snapshot;
      const current = snapshot.values[branches.parameter];
      pin.setAttribute("aria-disabled", String(snapshot.branchReference === current));
      const results = [[snapshot.branchReference ?? null, current], ...branchReadings()];
      rows.forEach(({ cells, unit }, index) => results[index].forEach((value, side) => {
        const cell = cells[side];
        cell.dataset.sceneBranchValue = value === null ? "" : String(value);
        cell.textContent = value === null ? "Unavailable" : `${number.format(value)}${unit ? ` ${unit}` : ""}`;
      }));
    });
  }

  return (snapshot: SceneSnapshot) => { for (const refresh of sync) refresh(snapshot); };
}
