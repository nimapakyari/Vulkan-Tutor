import { check, lastStep, play, stage, stepControl } from "../../recipeLab.mjs";
import { sortFrames } from "./sortFrames.mjs";

export function algorithmSort({ lang, algorithm, values }) {

  const events = ["Start", "Compare", "Swap", "Sorted prefix", "Finished"];
  const eventNames = Object.fromEntries(["start", "compare", "swap", "prefix", "done"].map((name, index) => [name, events[index]]));
  const rows = sortFrames(algorithm, values).map(({ values, active, fixed, comparisons, moves, event }) => ({
    label: eventNames[event],
    cells: values.map((value, index) => ({ value, active: active.includes(index), fixed: index < fixed })),
    note: ("Sorted prefix " + fixed + " · Comparisons " + comparisons + " · Swaps " + moves),
  }));
  const cells = '<div class="applied-cells" dir="ltr" role="list">' + values.map((value, index) =>
    '<span data-cell role="listitem" id="lab-cell-' + index + '">' + value + "</span>").join("") + "</div>";
  const steps = [check("lab-next", "lab-heading", events[1]),
    lastStep(rows, "lab-meter", rows.at(-1).note)];
  return play(stage(rows[0].label, cells), stepControl(rows), rows, steps);
}

export function bufferTrace({ lang, mode, operations }) {

  const values = [];
  const rows = [{ label: "Start", cells: [], note: "The buffer is empty" }];
  for (const operation of operations) {
    const adding = operation.op === "add";
    const moved = adding ? operation.value : mode === "stack" ? values.pop() : values.shift();
    if (adding) values.push(moved);
    const label = adding ? ("Add") : ("Remove");
    rows.push({ label, cells: values.map((value, position) => ({ value, active: position === (mode === "stack" ? values.length - 1 : 0) })),
      note: moved === undefined ? ("Nothing to remove") : label + " " + moved });
  }
  const capacity = Math.max(...rows.map(({ cells }) => cells.length));
  for (const row of rows) while (row.cells.length < capacity) row.cells.push({ value: "–" });
  const cells = '<div class="applied-cells" dir="ltr" role="list">' + rows[0].cells.map(() =>
    '<span data-cell role="listitem">–</span>').join("") + "</div>";
  return play(stage(rows[0].label, cells), stepControl(rows), rows, [
    check("lab-next", "lab-meter", rows[1].note),
    lastStep(rows, "lab-stage", String(rows.length), "data-step"),
  ]);
}
