import { network } from "./network.mjs";

// Only flag explicit, complete answers. Shared vocabulary, a first step and
// a comparison against a more expensive route are useful scaffolds.
export function boardSolutionIssue(recipe, text) {
  const normalize = value => String(value).normalize("NFKC").replace(/[`*$\s]/gu,"").replaceAll("->","→").toLowerCase();
  const prose = normalize(text);
  const contains = answer => prose.includes(normalize(answer));
  const route = values => values.length > 1 && contains(values.join("→"));
  const message = "The worked example gives the board's complete answer. Keep the exercise, use different labels and numbers in the demonstration, and leave the final step to the learner.";
  if (recipe.kind === "rule-lab") {
    const steps = recipe.solution.map(i=>recipe.actions[i]?.label);
    if (steps.every(Boolean) && route(steps)) return message;
    return;
  }
  if (recipe.kind !== "network-lab" || !["visit","path"].includes(recipe.goal.type)) return;
  let board;
  try { board = network(recipe, false); }
  catch { return; } // The compiler provides a precise repair for invalid graphs.
  const { model, solution, evaluate } = board;
  if (recipe.goal.type === "visit") {
    if (route(solution.map(i=>recipe.nodes[i]))) return message;
    return;
  }
  if (solution.length < 2) return;
  const path = [recipe.goal.from, ...solution];
  if (route(path.map(i=>recipe.nodes[i]))) return message;
  const terms = evaluate(model,solution).lines.map(i=>model.edges[i][2]);
  if (contains(terms.join("+")+"="+model.optimum)) return message;
}
