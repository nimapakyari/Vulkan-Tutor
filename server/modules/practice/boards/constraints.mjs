import { html } from "../recipeVisuals.mjs";
import { cell, range, requireBoard, subgroups } from "./platform.mjs";

function solve(g, ids) {
  if (g.type === "budget") {
    const subsets = subgroups(ids).map(set=>({ set,
      cost:set.reduce((sum,i)=>sum+g.items[i][1],0), gain:set.reduce((sum,i)=>sum+g.items[i][2],0) }));
    const best = subsets.filter(plan=>plan.cost<=g.limit).sort((a,b)=>b.gain-a.gain)[0];
    requireBoard(best.set.length && best.set.length < ids.length && g.items.every(item=>item[1]<=g.limit),
      "Choose a meaningful budget where individual items fit but the full set does not.");
    return { solution:best.set, optimum:best.gain };
  }
  if (g.type === "frontier") {
    // Minimize the first coordinate and maximize the second. Equal points tie.
    const dominated = g.items.map(([,x,y])=>g.items.findIndex(([,a,b])=>a<=x && b>=y && (a<x || b>y)));
    requireBoard(dominated.some(i=>i>=0), "Include one option that loses on the comparison.");
    return { solution:ids.filter(i=>dominated[i]===-1), dominated };
  }
  if (g.type === "isolate") {
    requireBoard(g.vary < g.factors.length && g.rows.every(r=>r.length===g.factors.length+1), "Each row needs one entry per factor then the result.");
    const pairs = [];
    for (const i of ids) for (const j of ids) {
      if (j>i && g.factors.every((_,k)=>(g.rows[i][k] !== g.rows[j][k]) === (k===g.vary))) pairs.push([i,j]);
    }
    requireBoard(pairs.length && pairs.length<ids.length*(ids.length-1)/2, "Include a controlled pair and a confounded or identical alternative.");
    return { solution:pairs[0], pairs };
  }
  const solution = ids.filter(i=>g.excerpts[i][1]);
  requireBoard(solution.length && solution.length < ids.length, "Use both supporting evidence and at least one plausible distractor.");
  return { solution };
}

function evaluate({ g, labels, solution, optimum, dominated, pairs, fa }, moves) {
  const t = (en,persian) => fa ? persian : en;
  if (g.type === "budget") {
    const cost = moves.reduce((total,i)=>total+g.items[i][1],0);
    const gain = moves.reduce((total,i)=>total+g.items[i][2],0);
    return { good:cost<=g.limit && gain===optimum,
      readout:g.axes[0]+" "+cost+" / "+g.limit+" · "+g.axes[1]+" "+gain,
      issue:cost>g.limit ? t("Over budget by ","بیش از حد مجاز ") + (cost-g.limit) :
        t("Another combination gains more. Try exchanging an expensive item.","یک گزینهٔ گران را با گزینه‌های دیگر عوض کن.") };
  }
  if (g.type === "isolate") {
    const good = pairs.some(pair=>pair.every(i=>moves.includes(i)));
    const [a,b] = moves.map(i=>g.rows[i]);
    const changes = b ? g.factors.filter((_,k)=>a[k]!==b[k]) : [];
    return { good, readout:b ? g.outcome + " · " + a.at(-1) + " → " + b.at(-1) : moves.length+" / 2",
      issue:!b ? t("Pick another observation.","یک ردیف دیگر انتخاب کن.") :
        changes.length>1 ? t("Several factors changed. Keep fixed ","چند عامل تغییر کرده. ثابت نگه دار ") +
          changes.filter(label=>label!==g.factors[g.vary]).join(", ") :
          t("The only factor that should change is ","تنها عامل متغیر ") + g.factors[g.vary] };
  }
  const extra = moves.find(i=>!solution.includes(i));
  const readout = t("Selected ","انتخاب شده ") + moves.length;
  const good = extra==null && moves.length===solution.length;
  if (g.type === "frontier") {
    return { good, readout, issue:extra==null ? t("Another option also earns its cost.","گزینهٔ دیگری هم ارزش انتخاب دارد.") :
      t("Compare ","مقایسه کن ") + labels[extra] + " ↔ " + labels[dominated[extra]] };
  }
  return { good, readout, issue:extra == null ? t("One more detail supports the claim.","شاهد دیگری هم وجود دارد.") :
    t("Which part of the claim does this prove? ","این مورد کدام بخش ادعا را ثابت می‌کند؟ ") + labels[extra] };
}

export function constraints({goal:g},fa) {
  const t = (en,persian) => fa ? persian : en;
  const isolate = g.type==="isolate", support = g.type==="support";
  const rows = g.rows ?? g.excerpts ?? g.items;
  const ids = range(rows.length);
  const labels = rows.map(r=>isolate ? r.join(" · ") : r[0]);
  requireBoard(new Set(labels).size === rows.length,"Use distinct item names, observations or excerpts.");
  const solved = solve(g,ids);
  const note = isolate ? t("Change only ","تغییر بده فقط ") + g.factors[g.vary] : support ? g.claim :
    g.type==="budget" ? g.axes[0] + " ≤ " + g.limit + " · ↑ " + g.axes[1] : "↓ " + g.axes[0] + " · ↑ " + g.axes[1];
  const headings = isolate ? [...g.factors,g.outcome] : support ? [] : ["",...g.axes];
  const maxima = g.items ? [0,...[1,2].map(j=>Math.max(...g.items.map(r=>r[j])))] : [];
  const columns = isolate ? g.factors.length + 1 : support ? 1 : 3;
  const header = support ? "" : `<div class="factor-head">${headings.map(h=>`<bdi>${html(h)}</bdi>`).join("")}</div>`;
  const table = rows.map((r,i)=>{
    const entries = support ? [r[0]] : r;
    const spans = entries.map((item,k)=>`<span${maxima[k] ? ` style="--amt:${100*item/maxima[k]}%"` : ""}><bdi>${html(item)}</bdi></span>`).join("");
    return `<button type="button" class="piece" id="move-${i}" data-move="${i}">${spans}<small hidden></small></button>`;
  });
  return { art:`<div class="factor-list" style="--cols:${columns}">${header}${table.join("")}</div>`, note, evaluate, toggle:true,
    solution:solved.solution, limit:isolate ? 2 : ids.length, model:{g,labels,...solved,fa},
    css:`.factor-list { display:grid; gap:.34rem; min-width:0; }
      .factor-list .piece,.factor-list .factor-head { width:100%; display:grid; grid-template-columns:repeat(var(--cols),minmax(0,1fr));
        padding:.5rem .6rem; align-items:center; justify-items:stretch; gap:.5rem; font-size:.94rem; text-align:start; line-height:1.4; }
      .factor-list .factor-head { font-size:.8rem; color:var(--lab-muted); padding-block:0; overflow-wrap:anywhere; }
      .factor-list .piece span { position:relative; }
      .factor-list .piece span[style]::after { content:""; position:absolute; bottom:-.16rem; left:0; height:3px; width:var(--amt);
        border-radius:1rem; background:var(--lab-active); }
      .factor-list .piece span:nth-child(2)::after { background:var(--lab-compare); }` };
}
