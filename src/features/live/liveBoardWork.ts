import type { LiveBoardData } from "../../../shared/contracts/liveBoard";

// Keep names, operators and case intact. Only trim prose spacing and trailing punctuation.
function comparable(copy: string) {
  return copy.trim().replace(/\s+/gu," ").replace(/[.!?]$/u, "");
}

export function boardCopy(board: LiveBoardData) {
  const prompt = board.prompt;
  const title = comparable(prompt) === comparable(board.title) ? undefined : board.title;
  const reference = board.kind === "writing" && board.text?.trim() ? board.text : undefined;
  const repeats = (copy: string, previous: (string | undefined)[]) =>
    previous.some(line => line && comparable(line) === comparable(copy));
  const steps = board.steps?.map(step => repeats(step.note, [title, prompt, reference]) ? "" : step.note);
  return { title, prompt, reference: reference && !repeats(reference, [title, prompt]) ? reference : undefined, steps };
}

// Only collapse the writing field when the instruction clearly asks for an
// action on the object. Leave open questions and explanation prompts writable.
export function directAction(board: LiveBoardData) {
  const prompt = board.prompt.replace(/^please\s+/i, "");
  if (/\b(explain|describe|justify|write|summari[sz]e|paraphrase|tell me|why)\b/i.test(prompt)) return;
  if (board.kind === "reading" &&
    (/^(select|choose|highlight|pick|mark|underline|quote|point to|find)\b/i.test(prompt)
      || /^which (sentence|phrase|word|line|passage)\b/i.test(prompt))) return "Check selection";
  if (board.kind === "scene" && /^(select|choose|click|tap|pick|find|point to|identify)\b/i.test(prompt)) return "Check selection";
  if (/\b(what|how|which|when)\b/i.test(prompt)) return;
  if (board.kind === "data" && board.editable !== false &&
    /^(set|correct|edit|enter|fill|add|update|change|replace|adjust|complete)\b/i.test(prompt)) return "Check table";
  if (board.kind === "physics" && /^(record|measure|save|collect|test|run|try)\b/i.test(prompt)) return "Check runs";
}

// The tutor sees the saved board; send only the learner's submission.
export function boardAttempt(board: LiveBoardData, editedTable = false) {
  const draft = board.draft?.trim() ?? "";
  const action = directAction(board);
  if (board.kind === "reading" && board.evidence) {
    if (!draft && !action) return {label:"Check answer", message:""};
    const quote = board.text.slice(...board.evidence);
    const evidence = quote.length > 900 ? quote.slice(0,899) + "…" : quote;
    return { label: action ?? "Check answer",
      message: [draft, "My evidence: “" + evidence + "”"].filter(Boolean).join("\n").slice(0,12000) };
  }
  if (board.kind === "sequence") {
    const empty = board.allowNone && board.mode !== "order" && board.selected?.length === 0;
    return { label: board.mode === "order" ? "Check order" : "Check answer",
      message: empty ? "No items." : board.selected?.map(i => String(board.items[i])).join(" → ") || "" };
  }
  if (board.kind === "diagram") {
    return { label:"Check links", message:board.edges.map(([a,b]) => board.nodes[a] + " → " + board.nodes[b]).join(", ") };
  }
  if (action) {
    const submission = board.kind === "data" && editedTable ? "Check the values I entered in the table." :
      board.kind === "physics" && board.measurements?.length ? "Check the runs I recorded." :
      board.kind === "scene" && board.part !== undefined ? "I chose “" + board.parts[board.part].label + "”." : "";
    if (!submission && draft) return { label:"Check answer", message:draft.slice(0,12000) };
    return { label:action, message:submission && [submission,draft].filter(Boolean).join("\n").slice(0,12000) };
  }
  return { label:"Check answer", message:draft.slice(0,12000) };
}
