import { cell, range, requireBoard } from "./platform.mjs";
import { html } from "../recipeVisuals.mjs";

// Also used to derive targets at compile time. No formula strings, generated
// scripts or text evaluation. Test the behavior on both cases, not the clicks.
function evaluate({ actions, examples, goals, fa }, moves) {
  function run(example) {
    return moves.reduce((row,index)=>{
      const action = actions[index];
      if (action.order) return action.order.map(i=>row[i]);
      if (action.replace) return row.map(value=>action.replace.find(pair=>pair[0]===value)?.[1] ?? value);
      return row.map(value=>action.add != null ? value+action.add : value*action.multiply);
    }, example);
  }
  const output = examples.map(run);
  if (!goals) return output;
  const t = (en,persian) => fa ? persian : en;
  const wrong = output.map((row,r)=>row.findIndex((value,i)=>value!==goals[r][i]));
  const good = wrong.every(i=>i<0);
  const links = [...moves.map(i=>actions[i].label)];
  return { good, hot:[], display:output.flat(), readout:links.join(" → ") || t("Choose a first step","گام اول را انتخاب کن"),
    issue:wrong[0]===-1 ? t("Your rule works for the first input only. Which value changed in the second?","قاعده فقط برای ردیف اول کار می‌کند. در دومی چه چیزی عوض شد؟") :
      t("Compare the first row at position ","در ردیف اول این جایگاه را مقایسه کن ") + (wrong[0]+1) };
}

export function rules({actions, examples, solution}, fa) {
  const size = examples[0].length;
  const labels = actions.map(a=>a.label);
  const limit = solution.length;
  const model = { examples,actions,labels,fa };
  requireBoard(size===examples[1].length && examples[0].some((v,i)=>v!==examples[1][i]),
    "Use two different inputs of equal length.");
  requireBoard(new Set(labels).size===actions.length && solution.every(i=>actions[i]), "Use distinct labels and valid zero-based action indices.");
  for (const action of actions) {
    if (action.order) requireBoard(action.order.length===size && new Set(action.order).size===size &&
      action.order.every(i=>i<size) && action.order.some((v,i)=>v!==i),"Each order must permute all positions.");
    else if (action.replace) requireBoard(action.replace.every(([a,b])=>a!==b) &&
      new Set(action.replace.map(pair=>pair[0])).size===action.replace.length,"Each source needs one distinct replacement.");
    else requireBoard(examples.flat().every(Number.isInteger) && !actions.some(a=>a.replace),
      "Use numeric inputs and omit text mappings when applying arithmetic.");
  }
  model.goals = evaluate(model,solution);
  requireBoard(model.goals.every((row,r)=>row.some((v,i)=>v!==examples[r][i])), "The rule must change both examples.");
  // Find accidental shortcuts and reject tasks solvable by a single unrelated action.
  requireBoard(!range(actions.length).some(i=>evaluate(model,[i]).good),"Make this a genuine combination of steps.");
  const tiles = row => row.map(v=>`<bdi>${html(v)}</bdi>`).join("");
  const heading = fa ? ["ورودی","کار شما","هدف"] : ["Input","Your result","Target"];
  const rows = examples.map((row,r)=>`<div>${tiles(row)}</div><div>${row.map((_,i)=>`<bdi data-display="${r*size+i}"></bdi>`).join("")}</div><div>${tiles(model.goals[r])}</div>`);
  return { model, evaluate, solution, limit,
    art:`<div class="rule-grid">${heading.map(h=>`<span>${h}</span>`).join("")}${rows.join("")}</div>
      <div class="rule-palette">${labels.map((v,i)=>cell(i,v)).join("")}</div>`,
    note:(fa ? "حداکثر " : "Up to ") + limit + (fa ? " گام برای هر دو ردیف" : " steps for both rows"),
    css:`.rule-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.55rem .4rem; text-align:center; }
      .rule-grid > span { font-size:.8rem; color:var(--lab-muted); }
      .rule-grid > div,.rule-palette { display:flex; flex-wrap:wrap; justify-content:center; align-items:center; gap:.3rem; }
      .rule-grid bdi { padding:.22rem .32rem; border-radius:.4rem; font-size:.9rem; overflow-wrap:anywhere; }
      .rule-grid > div:nth-child(3n) { background:var(--other); border-radius:.48rem; }
      .rule-palette .piece { padding:.4rem .65rem; }
      .rule-palette .piece[aria-disabled=true] { color:var(--lab-muted); }` };
}
