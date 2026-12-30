import { cell, range, requireBoard } from "./platform.mjs";

function solve(grid, g) {
  const width = grid[0].length, height = grid.length;
  const cells = range(width*height);
  const values = [...grid.join("")].map(Number);
  const row = i => Math.floor(i/width), col = i => i%width;
  function index([r,c]) {
    requireBoard(r < height && c < width, "Use a zero-based position inside the field.");
    return r*width+c;
  }
  const adjacent = cells.map(i => cells.filter(j => {
    const dr = Math.abs(row(i)-row(j)), dc = Math.abs(col(i)-col(j));
    return i !== j && (g.type === "neighbors" || g.neighbors === 8 ? Math.max(dr,dc) === 1 : dr+dc === 1);
  }));
  const common = { width, height, values };
  if (g.type === "transform") {
    const sideways = ["turnRight","turnLeft","transpose"].includes(g.operation);
    const solution = cells.filter(i=>values[i]).map(i => {
      const r = row(i), c = col(i);
      return { turnRight:c*height+height-1-r, turnLeft:(width-1-c)*height+r, halfTurn:cells.length-1-i,
        flipRows:(height-1-r)*width+c, flipColumns:r*width+width-1-c, transpose:c*height+r }[g.operation];
    });
    requireBoard(width !== height && sideways || !solution.every(i=>values[i]), "Choose an asymmetric pattern the transform changes.");
    return { ...common, width:sideways ? height : width, height:sideways ? width : height, solution };
  }
  if (g.type === "mask") {
    requireBoard(g.other.length === height && g.other[0].length === width, "Both masks must have the same dimensions.");
    const other = [...g.other.join("")].map(Number);
    return { ...common, solution:cells.filter(i => {
      const a = values[i], b = other[i];
      return { union:a || b, intersection:a && b, difference:a && !b, xor:a !== b }[g.operation];
    }) };
  }
  if (g.type === "neighbors") {
    const counts = adjacent.map(near => near.filter(i=>values[i]).length);
    return { ...common, counts, solution:cells.filter(i=>(values[i] ? g.survive : g.born).includes(counts[i])) };
  }
  if (g.type === "stencil") {
    const scores = cells.map(i => col(i)+1 === width || row(i)+1 === height ? null :
      [0,1,width,width+1].reduce((sum,delta,j)=>sum+values[i+delta]*g.weights.flat()[j],0));
    const valid = scores.filter(n=>n != null);
    requireBoard(new Set(valid).size > 1, "The stencil must distinguish at least two positions.");
    return { ...common, scores, solution:[scores.indexOf(Math.max(...valid))] };
  }
  const first = index(g.start);
  const end = g.end && index(g.end);
  const paths = [];
  paths[first] = [first];
  const queue = [first];
  for (const i of queue) for (const j of adjacent[i]) {
    if (paths[j] || values[first] !== values[j]) continue;
    paths[j] = [...paths[i],j];
    queue.push(j);
  }
  if (g.type === "region") {
    requireBoard(queue.length >= 2 && queue.length < cells.length, "Give the region a boundary and a connected neighbor.");
    return { ...common, first, solution:queue };
  }
  requireBoard(!values[first] && paths[end]?.length > 2, "Use a reachable route through zeros with at least two steps.");
  return { ...common, first, end, adjacent, solution:paths[end].slice(1) };
}

function evaluate({ type, solution, width:w, height:h, first, end, adjacent, values, scores, counts, fa }, moves) {
  const t = (en, persian) => fa ? persian : en;
  const cells = values.map((_,i)=>i);
  const last = moves.at(-1);
  if (type === "route") {
    const path = [first,...moves];
    const here = path.at(-1);
    const trace = path.map((i,n) => (n ? "L" : "M") + (i%w+.5)*100 + " " + (Math.floor(i/w)+.5)*100).join(" ");
    return { good:here === end && moves.length === solution.length, trace,
      locked:cells.filter(i => values[i] || path.includes(i) || here === end || !adjacent[here].includes(i)),
      readout:t("Steps ","تعداد گام ") + moves.length, hot:path,
      issue:here !== end ? t("Reach the flag. Undo to leave a dead end.","به پرچم برس. برای خروج از بن‌بست برگرد.") :
        t("You arrived. Look for a shorter route.","رسیدی. مسیر کوتاه‌تری هم هست.") };
  }
  if (type === "stencil") {
    const hot = last == null ? [] : [last,last+1,last+w,last+w+1];
    return { hot, locked:cells.filter(i => scores[i] == null),
      good:last != null && scores[last] === scores[solution[0]], readout:last == null ?
        t("Select the top left of a patch","گوشهٔ بالا سمت چپ را انتخاب کن") : t("Weighted sum ","مجموع وزنی ") + scores[last],
      issue:t("A higher score is possible. Move the frame so more filled squares meet positive weights.","قاب را طوری ببر که خانه‌های بیشتری روی وزن‌های مثبت قرار بگیرند.") };
  }
  const extra = moves.find(i=>!solution.includes(i));
  const missing = solution.find(i=>!moves.includes(i));
  const off = extra ?? missing;
  const row = Math.floor(off/w)+1;
  const reason = extra !== undefined ? t("Check a marked square in row ","یک خانهٔ رنگی در ردیف ") : t("Check for a missing square in row ","یک خانه جا افتاده در ردیف ");
  const readout = counts && last != null ? t("Live neighbors ","همسایه‌های فعال ") + counts[last] :
    t("Marked ","انتخاب شده ") + moves.length;
  return { good:off == null, readout, issue:reason + row + (counts && off != null ? t(". Neighbors ", " · همسایه‌ها ") + counts[off] : "") };
}

function reference(grid, weights = false) {
  return `<div class="field-sample" style="--width:${grid[0].length}">${[...grid].flatMap(row => [...row].map(v =>
    `<span class="${!weights && Number(v) ? 'ink' : ''}">${weights ? v : Number(v) ? "●" : "·"}</span>`)).join("")}</div>`;
}

export function field({ grid, goal:g }, fa) {
  const model = solve(grid,g);
  const { width:w, height:h, values, solution, first, end } = model;
  const t = (en,persian) => fa ? persian : en;
  const type = g.type;
  const route = type === "route", stencil = type === "stencil";
  const direct = stencil || route || type === "region";
  const op = { turnRight:"↻ 90°", turnLeft:"↺ 90°", halfTurn:"↻ 180°", flipRows:"↕", flipColumns:"↔", transpose:"↘",
    union:"A ∪ B", intersection:"A ∩ B", difference:"A − B", xor:"A ⊕ B" }[g.operation];
  const note = {
    mask:op, transform:op, stencil:t("Weights × filled squares","وزن × خانهٔ پر"),
    route:t("Start → ⚑ · no diagonals","شروع تا پرچم · مستقیم"),
    region:(g.neighbors === 4 ? t("Sides only","فقط ضلع") : t("Sides and corners","ضلع و گوشه")) + " · " + t("include ◎","شروع از ◎"),
    neighbors:t("Born ","تولد ") + g.born?.join(", ") + t(" · survive "," · بقا ") + g.survive?.join(", ") + t(" · outside = 0"," · بیرون = ۰"),
  }[type];
  const labels = values.map((_,i) => "(" + (Math.floor(i/w)+1) + "," + (i%w+1) + ")");
  const samples = direct && !stencil ? "" : `<div class="field-guides">${stencil ? reference(g.weights,true) :
    reference(grid) + (g.other ? reference(g.other) : "")}</div>`;
  const tiles = values.map((v,i) => {
    const symbol = i === first ? "◎" : i === end ? "⚑" : direct ? v ? "●" : "·" : "";
    const alt = labels[i] + (i === first ? t(" start"," شروع") : i === end ? t(" end"," پایان") : direct ? " · " + v : "");
    return cell(i,symbol,alt,` data-value="${direct ? v : 0}"`);
  }).join("");
  const path = route ? `<svg aria-hidden="true" viewBox="0 0 ${100*w} ${100*h}" preserveAspectRatio="none"><path id="board-trace" vector-effect="non-scaling-stroke"/></svg>` : "";
  return { art:`${samples}<div class="field-grid" data-cols="${w}" style="--width:${w}">${tiles}${path}</div>`, note, evaluate, solution,
    model:{...model,labels,type,fa}, limit:stencil ? 50 : labels.length, toggle:!stencil && !route, paint:!stencil && !route,
    css:`.field-guides { display:flex; align-items:center; justify-content:center; gap:1.2rem; }
      .field-sample,.field-grid { display:grid; grid-template-columns:repeat(var(--width),minmax(0,1fr)); gap:3px; }
      .field-grid { width:min(100%,calc(var(--width)*3.2rem)); margin:auto; position:relative; }
      .field-grid svg { position:absolute; inset:0; height:100%; pointer-events:none; opacity:.72; }
      .field-sample { width:min(42%,calc(var(--width)*1.45rem)); }
      .field-sample span,.field-grid .piece { display:grid; place-items:center; aspect-ratio:1; border-radius:.4rem; }
      .field-sample span { font-size:.78rem; background:var(--lab-paper); }
      .field-sample .ink,.field-grid .piece[data-value="1"]:not([aria-pressed=true]) { background:var(--other); }
      .field-grid .piece[aria-pressed=true] { box-shadow:inset 0 0 0 1px var(--lab-active); }
      .field-grid .piece { touch-action:none; user-select:none; }
      .field-grid .piece[aria-pressed=true] bdi:empty::after { content:"●"; }
      .field-grid .piece[aria-pressed=true] { background:color-mix(in srgb,var(--lab-active) 35%,var(--lab-paper)); }` };
}
