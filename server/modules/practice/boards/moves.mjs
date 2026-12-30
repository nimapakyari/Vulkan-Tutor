import { cell, range, requireBoard } from "./platform.mjs";

function exchanges(pieces, target, adjacent) {
  const values = [...pieces], moves = [];
  target.forEach((value,i) => {
    let j = values.indexOf(value,i);
    requireBoard(j >= i, "Use a permutation of the original pieces.");
    while (j > i) {
      const k = adjacent ? j-1 : i;
      moves.push(j,k);
      [values[j],values[k]] = [values[k],values[j]];
      j = k;
    }
  });
  return moves;
}

function solve(pieces, goal) {
  const ids = range(pieces.length);
  const { type, target, order, pivot, split } = goal;
  if (type === "swap") {
    requireBoard(pieces.length === target.length, "Give the target the same number of pieces.");
    return exchanges(pieces,target,goal.adjacent);
  }
  requireBoard(pieces.every(Number.isInteger), "Only swap accepts text pieces. Use numbers here.");
  if (type === "pair") {
    for (const i of ids) for (const j of ids) if (j>i && pieces[i]+pieces[j] === target) return [i,j];
    throw new Error("Provide two different indices whose values add up to the target.");
  }
  if (type === "partition") {
    const low = ids.filter(i=>pieces[i]<pivot);
    requireBoard(low.length && low.length < ids.length, "Include values on both sides of the boundary.");
    return low;
  }
  if (type === "merge") {
    requireBoard(split >= 2 && split <= pieces.length-2 && pieces.every((n,i)=>!i || i === split || pieces[i-1]<=n),
      "Give two ascending runs with at least two elements each.");
    return ids.sort((a,b)=>pieces[a]-pieces[b]);
  }
  if (type === "subsequence") {
    const best = [];
    for (const i of ids) {
      const prior = best.filter(path => pieces[path.at(-1)] < pieces[i]).sort((a,b)=>b.length-a.length)[0] ?? [];
      best.push([...prior,i]);
    }
    const longest = best.sort((a,b)=>b.length-a.length)[0];
    requireBoard(longest.length >= 2 && longest.length < pieces.length, "Use a mixed sequence with a non-trivial rising run.");
    return longest;
  }
  const sorted = pieces.toSorted((a,b)=> order === "min" ? a-b : b-a);
  requireBoard(pieces.some((v,i)=>i && (order === "min" ? v < pieces[(i-1)>>1] : v > pieces[(i-1)>>1])), "Start with a violated parent rule.");
  return exchanges(pieces,sorted,false);
}

function evaluate({ pieces, goal:g, optimum, fa }, moves) {
  const t = (en, persian) => fa ? persian : en;
  const ids = pieces.map((_,i)=>i);
  const chosen = moves.map(i=>pieces[i]);
  if (g.type === "heap" || g.type === "swap") {
    const text = [...pieces];
    for (let i=1;i<moves.length;i+=2) {
      const a=moves[i-1], b=moves[i];
      [text[a],text[b]] = [text[b],text[a]];
    }
    const pending = moves.length%2;
    const at = moves.at(-1);
    const heap = g.type === "heap";
    const wrong = heap ? text.findIndex((v,i)=>i && (g.order === "min" ? v < text[(i-1)>>1] : v > text[(i-1)>>1])) :
      text.findIndex((v,i)=>v !== g.target[i]);
    return { hot:pending ? [at] : [], text, names:text.map((v,i)=>(i+1)+" · "+v),
      locked:pending ? ids.filter(i=>i===at || g.adjacent && Math.abs(i-at)!==1) : [],
      readout:pending ? t("Swap with…","جابه‌جایی با…") : t("Swaps ","جابه‌جایی ") + moves.length/2,
      good:!pending && wrong === -1, issue:pending ? t("Choose a second tile to complete the swap.","قطعهٔ دوم را انتخاب کن.") :
        heap ? t("Compare this parent and child ","والد و فرزند را مقایسه کن ") + text[(wrong-1)>>1] + " → " + text[wrong] :
          t("The first difference is at position ","اولین تفاوت در جایگاه ") + (wrong+1) };
  }
  if (g.type === "merge") {
    const left = moves.filter(i=>i<g.split).length;
    const right = g.split + moves.length-left;
    const wrong = chosen.findIndex((v,i)=>i && (v<chosen[i-1] || v===chosen[i-1] && moves[i]<moves[i-1]));
    return { display:chosen, text:pieces.map((v,i)=>moves.includes(i) ? "·" : v),
      locked:ids.filter(i=>i!==right && (i!==left || left===g.split)), hot:[],
      good:moves.length===ids.length && wrong===-1,
      readout:moves.length+" / "+ids.length, issue:wrong===-1 ? t("Drain both rows.","هر دو ردیف را خالی کن.") :
        t("Revisit the order at output ","ترتیب خروجی را بررسی کن ") + (wrong+1) };
  }
  if (g.type === "pair") {
    const sum = chosen.reduce((a,b)=>a+b,0);
    return { good:moves.length===2 && sum===g.target, readout:chosen.length ? chosen.join(" + ")+" = "+sum : "… + … = "+g.target,
      issue:moves.length!==2 ? t("Pick a second value.","یک مقدار دیگر انتخاب کن.") :
        t("Keep one value. Find its complement ","یک مقدار را نگه دار. مکمل آن ") + (g.target-chosen[0]) };
  }
  const selected = ids.filter(i=>moves.includes(i));
  if (g.type === "partition") {
    const other = ids.filter(i=>!moves.includes(i));
    const extra = selected.find(i=>pieces[i]>=g.pivot);
    return { display:[...selected,...other].map(i=>pieces[i]), good:extra==null && selected.length===optimum,
      readout:"< "+g.pivot+"  ·  "+selected.length+"   |   ≥ "+g.pivot+"  ·  "+other.length,
      issue:extra!=null ? pieces[extra] + t(" belongs on the right."," متعلق به سمت راست است.") : t("Look for another smaller value.","عدد کوچک‌تر دیگری باقی مانده.") };
  }
  const broken = selected.findIndex((id,j)=>j && pieces[id]<=pieces[selected[j-1]]);
  return { good:broken===-1 && moves.length===optimum, display:selected.map(i=>pieces[i]), readout:t("Length ","طول ") + selected.length,
    issue:broken===-1 ? t("A longer sequence exists. Try a smaller early value.","یک مقدار کوچک‌تر در ابتدا امتحان کن.") :
      t("The sequence stops rising at ","دنباله اینجا صعودی نیست ") + pieces[selected[broken]] };
}

export function moves({ pieces, goal:g }, fa) {
  const solution = solve(pieces,g);
  const type = g.type;
  const t = (en,persian) => fa ? persian : en;
  const labels = pieces.map((v,i)=>(i+1)+" · "+v);
  const ids = range(pieces.length);
  const row = group => `<div class="move-row" data-cols="${group.length}">${group.map(i=>cell(i,pieces[i],labels[i])).join("")}</div>`;
  const notes = {
    swap:g.adjacent ? t("Neighbors only","فقط قطعات کنار هم") : "",
    merge:t("Choose a head · take ties from the top row","ابتدای ردیف · تساوی از ردیف اول"),
    partition:t("Select values below ","کمتر از ") + g.pivot,
    heap:g.order==="min" ? t("Parent ≤ child · swap pairs","والد ≤ فرزند") : t("Parent ≥ child · swap pairs","والد ≥ فرزند"),
    subsequence:t("Longest rising selection · keep the order","طولانی‌ترین انتخاب صعودی با حفظ ترتیب"),
    pair:t("Two values · target ","دو مقدار · هدف ") + g.target,
  };
  let art = row(ids);
  if (type === "merge") art = row(ids.slice(0,g.split)) + row(ids.slice(g.split));
  if (type === "heap") {
    const levels = Math.floor(Math.log2(ids.length))+1;
    const at = ids.map(i=>{
      const level = Math.floor(Math.log2(i+1));
      const size = 2**level;
      const used = Math.min(size,ids.length-size+1);
      const x = (i-size+1.5)*100/size;
      return [used < size ? Math.max(x, 12+(i-size+1)*25) : x,(level+.5)*100/levels];
    });
    const lines = ids.slice(1).map(i=>{
      const [x,y] = at[(i-1)>>1];
      return `<line x1="${x}%" y1="${y}%" x2="${at[i][0]}%" y2="${at[i][1]}%"/>`;
    });
    art = `<div class="move-tree" style="height:${levels*3.9}rem"><svg aria-hidden="true">${lines.join("")}</svg>${ids.map(i=>
      cell(i,pieces[i],labels[i],` style="left:${at[i][0]}%;top:${at[i][1]}%"`)).join("")}</div>`;
  }
  if (["merge","partition","subsequence"].includes(type)) {
    art += `<div class="move-row" role="group" aria-label="${t("Result","نتیجه")}">${ids.map(i=>`<bdi data-display="${i}"></bdi>`).join("")}</div>`;
  }
  return { art, note:notes[type], evaluate, solution, exchange:type === "heap" || type === "swap",
    toggle:["partition","pair","subsequence"].includes(type), limit:type==="pair" ? 2 : 120,
    model:{pieces,goal:g,labels,optimum:solution.length,fa},
    css:`.move-row { display:flex; flex-wrap:wrap; justify-content:center; gap:.3rem; }
      .move-row .piece,.move-row bdi[data-display] { min-width:2.1rem; min-height:2.5rem; padding:.25rem .4rem; }
      .move-row bdi[data-display] { display:grid; place-items:center; border-radius:.6rem; border-bottom:2px solid var(--lab-grid); }
      .move-row .piece[aria-disabled=true][aria-pressed=false] { color:var(--lab-muted); border-color:transparent; }
      .move-tree { position:relative; margin:auto; width:min(100%,26rem); }
      .move-tree svg { height:100%; }
      .move-tree .piece { position:absolute; translate:-50% -50%; border-radius:50%; min-width:2.35rem; }` };
}
