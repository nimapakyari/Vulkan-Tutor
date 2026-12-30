import { useId, useLayoutEffect, useRef, useState } from "react";
import { Check, PencilLine, Undo2, X } from "lucide-react";
import type { BoardProps } from "./LiveBoard";

export function DataBoard({ board, onChange, focus }: BoardProps<"data">) {
  const values = board.rows.map(([, value]) => value ?? 0);
  const min = Math.min(0,...values), max = Math.max(0,...values);
  const scale = 100 / (max-min || 1);
  const zero = -min * scale;
  return <div className="lb-stack">
    <table className="lb-data">
      <thead><tr><th scope="col">Item</th><th scope="col">
        {board.editable !== false && <PencilLine aria-hidden size={13} />} {board.unit || "Value"}
      </th><th scope="col"><span className="lb-hidden">Relative size</span></th></tr></thead>
      <tbody>{board.rows.map(([label, value], i) => <tr key={i}>
        <th scope="row"><span className={focus === label || focus === String(value) ? "lb-focus" : ""}>{label}</span></th>
        <td>{board.editable === false ? value ?? "Missing" : <input type="number" step="any" min={-1e9} max={1e9} value={value ?? ""}
          aria-label={label + (board.unit ? " (" + board.unit + ")" : "")} placeholder="Missing"
          onChange={event => {
            const field = event.currentTarget;
            const next = field.value === "" ? null : field.valueAsNumber;
            if (next !== null && (!Number.isFinite(next) || Math.abs(next) > 1e9)) return;
            onChange({ ...board, original: board.original ?? board.rows.map(row=>row[1]), rows: board.rows.with(i, [label, next]) });
          }} />}</td>
        <td>{value === null ? "—" : <div className="lb-plot" aria-hidden>
          <i className="lb-baseline" style={{ left: zero + "%" }} />
          <i className="lb-bar" data-negative={value < 0} style={{
            left: (zero + Math.min(0,value)*scale) + "%", width: Math.abs(value)*scale + "%",
          }} />
        </div>}</td>
      </tr>)}</tbody>
    </table>
    {board.language && <details className="lb-caption">
      <summary>{board.language === "python" ? "Python" : "JavaScript"} values</summary>
      <pre>{board.language === "javascript" ? "const " : ""}values = [{board.rows.map(([, value]) =>
        value ?? (board.language === "python" ? "None" : "null")).join(", ")}]</pre>
    </details>}
  </div>;
}

export function SequenceBoard({ board, onChange, focus }: BoardProps<"sequence">) {
  const selected = board.selected ?? [];
  const order = board.mode === "order";
  const tray = useRef<HTMLParagraphElement>(null);
  const picked = useRef<{index:number;box:DOMRect} | null>(null);
  useLayoutEffect(()=>{
    const from = picked.current;
    picked.current = null;
    const destination = tray.current?.lastElementChild;
    if (!from || !destination || selected.at(-1)!==from.index || !destination.animate ||
        document.documentElement.dataset.workspaceMotion==="reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const to = destination.getBoundingClientRect();
    const dx = from.box.left + from.box.width/2 - to.left - to.width/2;
    const dy = from.box.top + from.box.height/2 - to.top - to.height/2;
    destination.animate([{transform:"translate("+dx+"px,"+dy+"px)",opacity:.75},
      {transform:"translate("+(dx*.3)+"px,"+(dy*.25-10)+"px)",offset:.55},
      {transform:"translate(0,0)",opacity:1}], {duration:255,easing:"cubic-bezier(.2,.7,.25,1)"});
  },[board.selected]);
  function pick(index: number) {
    const next = selected.includes(index) ? selected.filter(i => i !== index) : board.single && !order ? [index] : [...selected,index];
    onChange({ ...board, selected: next.length ? next : undefined });
  }
  return <div className="lb-stack">
    {order && <div className="lb-row lb-tray">
      <p ref={tray} className="lb-order" role="status">{selected.length
        ? selected.map(index => <span key={index}>{board.items[index]}</span>)
        : "Choose what comes first"}</p>
      {selected.length > 0 && <button type="button" className="lb-control" aria-label="Undo last choice" title="Undo last choice"
        onClick={() => pick(selected[selected.length-1])}><Undo2 size={16} aria-hidden /></button>}
    </div>}
    <div className="lb-row" role="group" aria-label={order ? "Choose items in order" : "Choose items"}>
      {board.items.map((item, index) => {
        const pos = selected.indexOf(index);
        return <button type="button" className="lb-piece lb-token" key={index} aria-pressed={pos !== -1} onClick={e=>{
          if (order && pos===-1) picked.current={index,box:e.currentTarget.getBoundingClientRect()};
          pick(index);
        }}>
          <span className="lb-slot" data-order={order} data-single={board.single && !order}>{pos !== -1 && (order ? <small>{pos+1}</small> : <Check size={15} aria-hidden />)}</span>
          <span className={focus === String(item) ? "lb-focus" : ""}>{item}</span>
        </button>;
      })}
      {board.allowNone && !order && <button type="button" className="lb-control"
        aria-pressed={board.selected?.length === 0} onClick={() => onChange({ ...board, selected: [] })}>None</button>}
    </div>
  </div>;
}

type Anchor = { x:number; y:number; side:number };
function edgePath(a: Anchor, b: Anchor) {
  const bend = a.side === b.side ? 44 : Math.abs(a.x - b.x) * .46;
  const offset = a.y === b.y ? -6 * a.side : 0;
  return "M" + a.x + "," + (a.y + offset) +
    " C" + (a.x + a.side*bend) + "," + (a.y + offset) +
    " " + (b.x + b.side*bend) + "," + (b.y + offset) +
    " " + (b.x + b.side*5) + "," + (b.y + offset);
}

export function DiagramBoard({ board, onChange, focus }: BoardProps<"diagram">) {
  const [from, setFrom] = useState<number>();
  const [over,setOver] = useState<number>();
  const network = useRef<HTMLDivElement>(null);
  const marker = useId();
  const [anchors, setAnchors] = useState<Anchor[]>([]);
  useLayoutEffect(() => {
    const element = network.current!;
    const nodes = [...element.querySelectorAll("button")];
    const measure = () => setAnchors(nodes.map((node, index) => ({
      x: node.offsetLeft + (index % 2 ? 0 : node.offsetWidth),
      y: node.offsetTop + node.offsetHeight / 2,
      side: index % 2 === 0 ? 1 : -1,
    })));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    nodes.forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, [board.nodes.length]);
  function connect(a: number, b: number) {
    const exists = board.edges.some(([start,end]) => start === a && end === b);
    const edges = exists ? board.edges.filter(([start,end]) => start !== a || end !== b) : [...board.edges, [a,b] as [number,number]];
    if (edges.length <= 30) onChange({ ...board, edges });
    setFrom(undefined);
  }
  const candidate = from !== undefined && over !== undefined && from !== over && anchors[from] && anchors[over];
  const removing = candidate && board.edges.some(([a,b]) => a === from && b === over);
  return <div className="lb-stack">
    <div ref={network} className="lb-network" onKeyDown={event => {
      if (event.key === "Escape" && from !== undefined) { event.stopPropagation(); setFrom(undefined); }
    }}>
      <svg aria-hidden>
        <defs><marker id={marker} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10Z" fill="currentColor" />
        </marker></defs>
        {candidate && from !== undefined && over !== undefined && !removing &&
          <path d={edgePath(anchors[from],anchors[over])} stroke="currentColor" strokeDasharray="4 5"
            fill="none" strokeWidth="2" markerEnd={"url(#"+marker+")"} />}
        {board.edges.map(([a,b]) => {
          if (!anchors[a] || !anchors[b]) return null;
          const d = edgePath(anchors[a], anchors[b]);
          return <g key={a+"-"+b} fill="none" onClick={() => connect(a,b)}>
            <title>{"Remove link " + board.nodes[a] + " → " + board.nodes[b]}</title>
            <path d={d} stroke="transparent" strokeWidth="12" pointerEvents="stroke" />
            <path className="lb-edge" d={d} stroke="currentColor" strokeWidth="2"
              markerEnd={"url(#"+marker+")"} pathLength="1" />
          </g>;
        })}
      </svg>
      {board.nodes.map((label, index) => <button key={index} className="lb-piece" type="button"
        onPointerEnter={() => setOver(index)} onPointerLeave={() => setOver(undefined)}
        onFocus={() => setOver(index)} onBlur={() => setOver(undefined)}
        aria-pressed={index === from} onClick={() => {
          if (from === undefined) setFrom(index);
          else if (index === from) setFrom(undefined);
          else connect(from,index);
        }}><span className={focus === label ? "lb-focus" : ""}>{label}</span></button>)}
    </div>
    <div className="lb-row lb-connections">
      <p className="lb-caption" role="status">{removing ? "Select again to remove this link." :
        board.edges.length === 30 ? "Remove a link first." :
        from === undefined ? "Pick a start, then a destination." : board.nodes[from] + " → Choose a destination"}</p>
      {board.edges.length > 0 && <details className="lb-caption">
        <summary>{board.edges.length} {board.edges.length === 1 ? "link" : "links"}</summary>
        <div className="lb-row">{board.edges.map(([a,b]) => <button type="button" className="lb-control" key={a+"-"+b} onClick={() => connect(a,b)}
          aria-label={"Remove link " + board.nodes[a] + " → " + board.nodes[b]}>
          {board.nodes[a]} → {board.nodes[b]} <X size={14} aria-hidden />
        </button>)}</div>
      </details>}
    </div>
  </div>;
}
