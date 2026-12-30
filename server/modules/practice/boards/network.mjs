import { html } from "../recipeVisuals.mjs";
import { cell, range, requireBoard, subgroups } from "./platform.mjs";

// A small network admits exhaustive checking. Count equal-cost solutions
// as equivalent, regardless of which one the compiler finds first.
function solve(nodes, edges, goal) {
  const count = nodes.length;
  const ids = range(edges.length);
  const links = node => edges.flatMap(([a,b]) => a === node ? [b] : b === node ? [a] : []).sort((a,b) => a-b);
  const traverse = (start, use, depth = false) => {
    const seen = [];
    let pending = [start];
    while (pending.length) {
      const current = pending.shift();
      if (seen.includes(current)) continue;
      seen.push(current);
      const next = use.flatMap(i => {
        const [a,b] = edges[i];
        return a === current ? [b] : b === current ? [a] : [];
      }).sort((a,b) => a-b);
      pending = depth ? [...next,...pending] : [...pending,...next];
    }
    return seen;
  };
  requireBoard(traverse(0,ids).length === count, "Connect the entire network first.");
  if (goal.type === "visit") return traverse(goal.start, ids, goal.order === "depth");
  if (goal.type === "bridges") return ids.filter(id => traverse(0,ids.filter(i => i !== id)).length < count);
  if (goal.type === "separate") {
    const colors = [];
    function assign(i) {
      if (i === count) return colors.flatMap((c,j) => Array(c).fill(j));
      for (let c=0; c<goal.groups; c++) {
        if (links(i).some(n => n < i && colors[n] === c)) continue;
        colors[i] = c;
        const valid = assign(i+1);
        if (valid) return valid;
      }
    }
    return assign(0);
  }
  const subsets = subgroups(ids);
  if (goal.type === "match") {
    return subsets.filter(set => new Set(set.flatMap(i => edges[i].slice(0,2))).size === set.length*2)
      .sort((a,b) => b.length-a.length)[0];
  }
  const cost = set => set.reduce((sum,i) => sum + edges[i][2],0);
  const selected = subsets.filter(set => {
    if (goal.type === "span") return set.length === count-1 && traverse(0,set).length === count;
    if (goal.type === "cut") return !traverse(goal.from,ids.filter(i => !set.includes(i))).includes(goal.to);
    return traverse(goal.from,set).includes(goal.to);
  }).sort((a,b) => cost(a)-cost(b) || a.length-b.length)[0];
  if (goal.type !== "path") return selected;
  const path = [goal.from];
  while (path.at(-1) !== goal.to) {
    const next = links(path.at(-1)).find(n => !path.includes(n) && selected.some(i =>
      edges[i].slice(0,2).includes(n) && edges[i].slice(0,2).includes(path.at(-1))));
    requireBoard(next !== undefined, "Check route endpoints.");
    path.push(next);
  }
  return path.slice(1);
}

function evaluate({ nodes, edges, goal:g, solution, optimum, fa }, moves) {
  const t = (en, persian) => fa ? persian : en;
  const ids = nodes.map((_,i) => i);
  const weight = use => use.reduce((sum,i) => sum + edges[i][2], 0);
  const cost = use => t("Cost ","هزینه ") + weight(use);
  if (g.type === "visit" || g.type === "path") {
    const path = g.type === "path";
    const seen = path ? [g.from,...moves] : moves;
    const here = seen.at(-1);
    const edge = (a,b) => edges.findIndex(([x,y]) => a === x && b === y || a === y && b === x);
    // Consecutive visits are often not neighbors. Draw discovery links,
    // rather than inventing a walk along the traversal order.
    const lines = path ? seen.slice(1).map((n,i) => edge(seen[i],n)) : [];
    let display;
    if (!path) {
      const depth = g.order === "depth";
      const pending = [{node:g.start}];
      const visited = new Set();
      for (const n of moves) {
        if (pending[0]?.node !== n) break;
        const { parent } = pending.shift();
        if (parent!=null) lines.push(edge(parent,n));
        visited.add(n);
        const fresh = ids.filter(k=>edge(n,k)!==-1 && !visited.has(k));
        if (depth) {
          // A deeper branch can reach a pending sibling first.
          for (const k of fresh) {
            const i = pending.findIndex(entry=>entry.node===k);
            if (i!==-1) pending.splice(i,1);
          }
          pending.unshift(...fresh.map(node=>({node,parent:n})));
        } else for (const node of fresh) {
          if (!pending.some(entry=>entry.node===node)) pending.push({node,parent:n});
        }
      }
      display = pending.map(entry=>nodes[entry.node]);
    }
    const locked = path ? ids.filter(n => here === g.to || seen.includes(n) || edge(here,n) === -1) : seen;
    const distance = lines.length + t(lines.length === 1 ? " hop" : " hops"," گام");
    const readout = seen.map(n => nodes[n]).join(path ? " → " : " · ") + (path ? " · " + distance + " · " + cost(lines) : "");
    const mismatch = moves.findIndex((v,i) => v !== solution[i]);
    const calculation = lines.map(i=>edges[i][2]).join(" + ") + " = " + weight(lines);
    return { hot:seen, lines, locked, readout, display, tags:ids.map(i => seen.includes(i) ? seen.indexOf(i)+1 : ""),
      explanation:path ? (lines.length > 1 ? calculation + ". " : "") + t("No route costs less.","مسیری با هزینهٔ کمتر وجود ندارد.") : undefined,
      good:path ? here === g.to && weight(lines) === optimum : mismatch < 0 && moves.length === solution.length,
      issue:path ? here !== g.to ? t("Reach ","به مقصد برس ") + nodes[g.to] + t(". Undo a turn if blocked.",". اگر راه بسته است برگرد.") :
        t("Another route costs less. Compare the first turn.","مسیر ارزان‌تری هست. گام اول را مقایسه کن.") :
        mismatch === -1 ? t("Visit every point once.","از همهٔ نقاط بگذر.") :
        t("Revisit step ","برگرد به گام ") + (mismatch+1) + (g.order === "depth" ?
          t(". Finish a branch before returning.",". پیش از برگشت شاخه را تمام کن.") :
          t(". Finish the nearer layer first.",". اول لایهٔ نزدیک را تمام کن.")) };
  }
  if (g.type === "separate") {
    const groups = ids.map(i => moves.filter(n => n === i).length % g.groups);
    const conflicts = edges.flatMap(([a,b],i) => groups[a] === groups[b] ? [i] : []);
    return { good:!conflicts.length, lines:conflicts, hot:ids.filter(i => groups[i] > 0),
      tags:groups.map(n => n+1), tones:groups.map(i => ["","b","c"][i]),
      readout: t("Conflicts ","تداخل‌ها ") + conflicts.length, issue: t("Move one end of a highlighted link into another group.","گروه یک سر پیوند پررنگ را تغییر بده.") };
  }
  const links = moves.map(i => edges[i]);
  if (g.type === "match") {
    const endpoints = links.flatMap(([a,b]) => [a,b]);
    const repeated = endpoints.find(n => endpoints.indexOf(n) !== endpoints.lastIndexOf(n));
    return { lines:moves, good:repeated == null && moves.length === solution.length, readout:t("Pairs ","جفت‌ها ") + moves.length,
      issue:repeated != null ? nodes[repeated] + t(" is used twice."," دو بار انتخاب شده.") :
        t("Can you free a point and make another pair?","می‌توانی با آزاد کردن یک نقطه جفت دیگری بسازی؟") };
  }
  if (g.type === "bridges") {
    const extra = moves.find(i => !solution.includes(i));
    return { lines:moves, good:extra == null && moves.length === solution.length,
      readout:t("Critical links ","پیوندهای مهم ") + moves.length,
      issue:extra != null ? edges[extra].slice(0,2).map(i => nodes[i]).join("–") + t(" has a detour."," مسیر جایگزین دارد.") :
        t("There is another link with no detour.","پیوند دیگری هم بدون مسیر جایگزین است.") };
  }
  const cut = g.type === "cut";
  const reached = new Set([cut ? g.from : 0]);
  for (let j=0; j<nodes.length; j++) edges.forEach(([a,b],i) => {
    if (moves.includes(i) === cut) return;
    if (reached.has(a)) reached.add(b);
    if (reached.has(b)) reached.add(a);
  });
  const ready = cut ? !reached.has(g.to) : reached.size === nodes.length;
  return { lines:moves, good:ready && weight(moves) === optimum, readout:cost(moves) + " · " + reached.size + "/" + nodes.length +
    t(" reachable from "," قابل دسترس از ") + nodes[cut ? g.from : 0],
    issue:!ready ? cut ? t("The endpoints still connect.","دو سر هنوز وصل هستند.") : t("A point is still isolated.","همهٔ نقطه‌ها به هم وصل نیستند.") :
      t("The network works. Can you lower the cost?","شبکه درست است. می‌توانی هزینه را کمتر کنی؟") };
}

// Up to six vertices. Fix one vertex and try at most 5! cyclic arrangements.
// Never change the logical indices used to break traversal ties.
function layout(nodes, edges) {
  let best, minimum = Infinity;
  function search(order) {
    if (order.length < nodes.length) {
      for (let i=1;i<nodes.length;i++) if (!order.includes(i)) search([...order,i]);
      return;
    }
    const spans = edges.map(([a,b])=>[order.indexOf(a),order.indexOf(b)].sort((x,y)=>x-y));
    let score = 0;
    for (const [a,b] of spans) {
      score += Math.min(b-a,nodes.length-(b-a));
      for (const [c,d] of spans) if (a<c && c<b && b<d) score += 100;
    }
    if (score < minimum) { minimum = score; best = order; }
  }
  search([0]);
  return best;
}

// Place link badges away from intersections, preserving a separate hit target.
function plot(nodes, edges, pickEdges, weighted, cut) {
  const order = layout(nodes,edges);
  const positions = nodes.map((_,i) => {
    const a = order.indexOf(i) * 2 * Math.PI / nodes.length - Math.PI / 2;
    return [160 + 126*Math.cos(a),127 + 100*Math.sin(a)];
  });
  const used = [...positions];
  const at = ([x,y]) => ` style="left:${x/3.2}%;top:${y/2.54}%"`;
  const lines = [];
  const badges = edges.map(([a,b,w],i) => {
    const [x,y] = positions[a];
    const [r,s] = positions[b];
    lines.push(`<line data-segment="${i}" x1="${x}" y1="${y}" x2="${r}" y2="${s}"/>`);
    if (!pickEdges && !weighted) return "";
    const candidates = [.5,.31,.69,.22,.78].map(t => [x+t*(r-x),y+t*(s-y)]);
    const distance = ([u,v]) => Math.min(...used.map(([p,q]) => Math.hypot(u-p,v-q)));
    const spot = candidates.find(point => distance(point) > 48) ?? candidates.sort((p,q)=>distance(q)-distance(p))[0];
    used.push(spot);
    const label = nodes[a] + " – " + nodes[b] + (weighted ? " · " + w : "");
    return pickEdges ? cell(i,weighted ? w : "＋",label,at(spot)) : `<span${at(spot)}>${w}</span>`;
  });
  const vertices = nodes.map((name,i) => pickEdges ? `<bdi${at(positions[i])}>${html(name)}</bdi>` : cell(i,name,name,at(positions[i])));
  return `<div class="net-board" data-cut="${cut}"><svg aria-hidden="true" viewBox="0 0 320 254">${lines.join("")}</svg>${badges.join("")}${vertices.join("")}</div>`;
}

export function network({ nodes, edges:source, goal }, fa) {
  const { type, from, to, start } = goal;
  const weighted = ["span","cut","path"].includes(type);
  const pickEdges = ["span","cut","bridges","match"].includes(type);
  const edges = source.map(([a,b,cost=1]) => [a,b,cost]);
  const keys = new Set(edges.map(([a,b]) => [a,b].sort().join("/")));
  requireBoard(keys.size === edges.length && edges.every(([a,b]) => nodes[a] && nodes[b] && a !== b),
    "Use each pair once with two different existing node indices.");
  requireBoard(from == null || nodes[from] && nodes[to] && from !== to, "Give distinct, existing endpoints.");
  requireBoard(start == null || nodes[start], "Use an existing start node.");
  const solution = solve(nodes,edges,goal);
  requireBoard(solution?.length, "This network has no valid answer. Check groups or bridges.");
  if (type === "path" && goal.contrast) {
    const fewest = solve(nodes,edges.map(([a,b])=>[a,b,1]),goal);
    requireBoard(solution.length > fewest.length,
      "Keep contrast:true. The cheapest route must cost strictly less than every fewest-hop route. " +
      "Check all edge weights against the worked example. Preserve the costs stated in the lesson.");
  }
  const labels = pickEdges ? edges.map(([a,b]) => nodes[a]+"–"+nodes[b]) : nodes;
  const optimum = !weighted ? 0 : type === "path" ? solution.reduce((sum,n,i) => {
    const p = i ? solution[i-1] : from;
    return sum + edges.find(([a,b]) => a === n && b === p || a === p && b === n)[2];
  },0) : solution.reduce((sum,i) => sum + edges[i][2],0);
  const alphabetical = nodes.every((name,i)=>!i || name.localeCompare(nodes[i-1],"en",{numeric:true})>0);
  const ties = alphabetical ? (fa ? "اولویت با برچسب کوچک‌تر" : "lower label first") :
    (fa ? "اولویت " : "ties ") + nodes.join(" › ");
  const notes = {
    visit:(goal.order === "breadth" ? (fa ? "سطحی" : "Breadth first") : (fa ? "عمقی" : "Depth first")) +
      " · " + nodes[start] + " · " + ties,
    path:nodes[from]+" → "+nodes[to],
    span:"",
    separate:goal.groups + (fa ? " گروه · برای تغییر ضربه بزن" : " groups · tap a point to move it"),
    cut:nodes[from]+" ↛ "+nodes[to]+(fa ? " · کمترین هزینهٔ قطع" : " · lowest removal cost"),
    bridges:fa ? "هر پیوند را جداگانه بررسی کن" : "Test each link on its own",
    match:"",
  };
  const queueLabel = goal.order === "depth" ? (fa ? "پشته" : "Stack") : (fa ? "صف" : "Queue");
  const frontier = type === "visit" ? '<div class="net-pending"><span>' + queueLabel + '</span>' +
    nodes.map((_,i)=>'<bdi data-display="' + i + '"></bdi>').join("") +
    '<button type="button" id="board-peek" aria-pressed="false">' + (fa ? "نمایش" : "Peek") + '</button></div>' : "";
  // Re-run the same deterministic traversal for a different starting condition
  // after success. This never changes the assigned problem or its saved answer.
  const traces = type === "visit" ? nodes.map((_,start) => solve(nodes,edges,{...goal,start})) : undefined;
  const notesByStart = traces && nodes.map(name => notes.visit.replace(" · " + nodes[start] + " · ", " · " + name + " · "));
  return { art:plot(nodes,edges,pickEdges,weighted,type === "cut") + frontier, note:notes[type], evaluate, solution,
    model:{goal,nodes,edges,solution,optimum,labels,fa,traces,notesByStart}, toggle:pickEdges, limit:type === "separate" ? 48 : labels.length,
    css:`.net-board { position:relative; width:min(100%,26rem); aspect-ratio:320/254; margin:auto; }
      .net-board > :not(svg) { position:absolute; translate:-50% -50%; border-radius:50%; font-variant-numeric:tabular-nums; }
      .net-board > bdi,.net-board > span { background:var(--lab-paper); padding:.22rem .32rem; font-size:.88rem; }
      .net-board > bdi { box-shadow:0 0 0 1px var(--lab-grid); padding:.46rem .55rem; }
      .net-board .piece { min-width:35px; min-height:35px; border-radius:2rem; }
      .net-pending { display:flex; flex-wrap:wrap; gap:.3rem; align-items:center; justify-content:center; font-size:.84rem; }
      .net-pending bdi { min-width:1.75rem; min-height:1.75rem; line-height:1.75rem; text-align:center;
        border-radius:.45rem; border:1px solid var(--lab-grid); }
      .net-pending #board-peek { min-height:32px; border:0; font-size:inherit; background:none; color:var(--lab-active); padding:0 .4rem; }
      .net-board .piece small { position:absolute; right:-6px; top:-6px; border-radius:50%; padding:2px 5px; background:var(--lab-ink); color:var(--lab-paper); }
      .net-board[data-cut=true] .used { stroke:var(--lab-compare); stroke-dasharray:3 7; }` };
}
