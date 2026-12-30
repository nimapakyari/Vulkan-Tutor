import { Pause, Play, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { BoardProps } from "./LiveBoard";

function Slider({ label, unit = "", value, min, max, step = 1, set, focus }: {
  label: string; value: number; unit?: string; min: number; max: number; step?: number; set: (value: number) => void; focus?: string;
}) {
  return <label className="lb-slider">
    <span className={focus?.toLowerCase() === label.toLowerCase() ? "lb-focus" : ""}>{label}</span>
    <input type="range" min={min} max={max} step={step} value={value}
      aria-label={label} aria-valuetext={value + unit} onChange={event => set(event.currentTarget.valueAsNumber)} />
    <span>{value}{unit}</span>
  </label>;
}

const gravity = 9.81;
type Physics = BoardProps<"physics">["board"];
type Measurement = NonNullable<Physics["measurements"]>[number];

export function motionFor(board: Physics) {
  const { length = 1, angle = 45, speed = 15 } = board;
  const radians = angle * Math.PI / 180;
  const vx = speed * Math.cos(radians), vy = speed * Math.sin(radians);
  const duration = board.model === "pendulum" ? 2 * Math.PI * Math.sqrt(length / gravity) : 2 * vy / gravity;
  const distance = vx * duration;
  const height = vy ** 2 / (2 * gravity);
  // One scale for both axes so the direction of launch stays true to the selected angle.
  const scale = Math.min(442 / distance, 164 / height);
  function point(progress: number) {
    if (board.model === "pendulum") {
      const phase = progress * Math.PI * 2;
      return [169 + 287 * progress, 104 - 68 * Math.cos(phase)];
    }
    const t = progress * duration;
    return [19 + vx*t*scale, 187 - (vy*t - gravity*t*t / 2)*scale];
  }
  return { point, duration, distance };
}

function inputFor({ model, length = 1, angle = 45, speed = 15 }: Physics): Measurement {
  return model === "pendulum" ? [length] : [angle, speed];
}

function measured(board: Physics): Physics {
  const input = inputFor(board);
  const rows = board.measurements ?? [];
  if (rows.length >= 8 || rows.some(row => String(row) === String(input))) return board;
  return { ...board, measurements: [...rows,input] };
}

function Measurements({board, onChange, restore}: BoardProps<"physics"> & {restore: (input: Measurement) => void}) {
  const rows = board.measurements ?? [];
  if (!rows.length) return null;
  const pendulum = board.model === "pendulum";
  return <div className="lb-results" role="region" aria-label="Recorded runs" tabIndex={rows.length > 2 ? 0 : undefined}>
  <table className="lb-records">
    <caption className="lb-hidden">Recorded runs · choose a setting to revisit it</caption>
    <thead><tr><th scope="col">{pendulum ? "Length" : "Launch"}</th>
      <th scope="col">{pendulum ? "Period" : "Range"}</th><th scope="col"><span className="lb-hidden">Remove</span></th></tr></thead>
    <tbody>{rows.map((row,i) => {
      const { duration, distance } = motionFor({ ...board, ...(row.length === 1 ? { length: row[0] } : { angle:row[0], speed:row[1] }) });
      const setting = row.length === 1 ? row[0] + " m" : row[0] + "° · " + row[1] + " m/s";
      return <tr key={String(row)}>
        <th scope="row"><button type="button" className="lb-control" title="Restore this run" onClick={() => restore(row)}
          aria-pressed={String(inputFor(board)) === String(row)}>{setting}</button></th>
        <td>{pendulum ? duration.toFixed(2) + " s" : distance.toFixed(2) + " m"}</td>
        <td><button type="button" className="lb-control" title="Remove run" aria-label={"Remove run " + setting}
          onClick={() => onChange({ ...board, measurements: rows.filter((_, n) => n !== i) })}><X size={15} aria-hidden /></button></td>
      </tr>;
    })}</tbody>
  </table></div>;
}

export function PhysicsBoard({ board, onChange, paused, focus }: BoardProps<"physics"> & {paused?: boolean}) {
  const { length = 1, angle = 45, speed = 15, model } = board;
  const pendulum = model === "pendulum";
  const { duration, distance, point } = motionFor(board);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(board.progress ?? 0);
  const last = useRef(progress);
  const latest = useRef({ board, onChange });
  useEffect(() => { latest.current = { board, onChange }; });
  useEffect(() => {
    if (!playing || paused) return;
    let frame = 0;
    let previous = performance.now();
    function draw(now: number) {
      // Ignore time spent in a background tab.
      const dt = Math.min(50, Math.max(0, now - previous));
      previous = now;
      last.current = Math.min(1, last.current + dt / (duration * 1000));
      setProgress(last.current);
      if (last.current < 1) frame = requestAnimationFrame(draw);
      else {
        setPlaying(false);
        latest.current.onChange({ ...measured(latest.current.board), progress: 1 });
      }
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration, paused]);
  function seek(value: number) {
    setPlaying(false);
    last.current = value;
    setProgress(value);
    onChange({ ...board, progress: value });
  }
  function reset(next: Physics) {
    setPlaying(false);
    last.current = 0;
    setProgress(0);
    onChange({ ...next, progress: 0 });
  }
  const [x,y] = point(progress);
  const arc = Math.cos(progress * Math.PI * 2) * Math.PI / 18;
  const bobX = 77 + length * 51 * Math.sin(arc), bobY = 19 + length * 51 * Math.cos(arc);
  const path = Array.from({length:101}, (_, i) => point(i / 100).join(",")).join(" ");
  const reading = pendulum ? "Period " + duration.toFixed(2) + " s" : "Range " + distance.toFixed(2) + " m";
  const full = board.measurements?.length === 8;
  const recorded = board.measurements?.some(row => String(row) === String(inputFor(board)));
  return <div className="lb-stack">
    <svg className="lb-stage" viewBox="0 0 480 210" role="img"
      aria-label={pendulum ? "Pendulum and horizontal displacement over one cycle" : "Projectile trajectory from launch to landing"}>
      <g fill="var(--muted)" fontSize={13}>
        <text x={pendulum ? 169 : 19} y="14">{pendulum ? "Sideways movement" : "Height"}</text>
        <text x="458" y="205" textAnchor="end">{pendulum ? "Time" : "Distance"}</text>
      </g>
      <path d={pendulum ? "M169 24V182H456 M169 104H456" : "M19 14V187H463"} stroke="var(--line)" fill="none" />
      {pendulum && <>
        <path d="M56 19H98 M77 19V185" stroke="var(--line)" strokeDasharray="3 4" />
        <line x1="77" y1="19" x2={bobX} y2={bobY} stroke="var(--ink)" strokeWidth="2" />
        <circle cx="77" cy="19" r="4" fill="var(--ink)" />
        <circle cx={bobX} cy={bobY} r={Math.min(11, length*20)} fill="var(--canvas-teal)" />
      </>}
      <polyline points={path} fill="none" stroke="var(--line)" strokeDasharray="3 4"/>
      <polyline points={path} fill="none" stroke="var(--canvas-teal)" strokeWidth="3" pathLength="1" strokeDasharray={progress + " 1"}/>
      <circle cx={x} cy={y} r={pendulum ? 6 : 8} fill="var(--canvas-copper)" />
    </svg>
    <div className="lb-row">
      <button type="button" className="lb-control lb-play" title={paused ? "Resume the session to play" : playing ? "Pause" : "Play"}
        aria-label={playing ? "Pause" : "Play"} disabled={paused}
        onClick={() => {
          if (playing) seek(progress);
          else {
            if (progress === 1) { last.current = 0; setProgress(0); }
            setPlaying(true);
          }
        }}>{playing ? <><Pause size={15} aria-hidden />Pause</> : <><Play size={15} aria-hidden />Play</>}</button>
      <input type="range" className="lb-time" aria-label="Simulation time" min="0" max="1" step=".001" value={progress}
        aria-valuetext={(duration*progress).toFixed(2) + " seconds"} onChange={event => seek(event.currentTarget.valueAsNumber)} />
      <span className="lb-caption">{(duration * progress).toFixed(2)} s</span>
    </div>
    <div className="lb-sliders">{pendulum
      ? <Slider label="Length" focus={focus} min={.2} max={3} step={.025} value={length} unit=" m" set={v => reset({ ...board, length:v })} />
      : <>
        <Slider label="Angle" focus={focus} min={5} max={85} value={angle} unit="°" set={v => reset({ ...board, angle:v })} />
        <Slider label="Speed" focus={focus} min={1} max={40} value={speed} unit=" m/s" set={v => reset({ ...board, speed:v })} />
      </>}</div>
    <div className="lb-row lb-result">
      <strong>{reading}</strong>
      <span className="lb-caption">{pendulum ? "Small angles" : "Level ground · no drag · auto scale"}</span>
      <button type="button" className="lb-control" disabled={playing || recorded || full}
        onClick={() => onChange(measured(board))}>{recorded ? "Saved" : full ? "Table full" : "Save run"}</button>
    </div>
    <Measurements board={board} onChange={onChange} restore={row => reset({ ...board, ...(row.length === 1
      ? { length:row[0] } : { angle:row[0], speed:row[1] }) })} />
  </div>;
}

type Point = [number, number, number];
function project([x,y,z]: Point, radians: number, scale: number) {
  const u = x*Math.cos(radians) - z*Math.sin(radians);
  const v = z*Math.cos(radians) + x*Math.sin(radians);
  return [240 + scale*u, 138 + scale*(v*.5 - y*.866), v*.866 + y*.5] as Point;
}

function Cube({ at, size, radians, scale }: {at: Point; size: number; radians: number; scale: number}) {
  const corners = Array.from({length:8}, (_, i) => project([
    at[0] + (i & 1 ? .5 : -.5)*size,
    at[1] + (i & 2 ? .5 : -.5)*size,
    at[2] + (i & 4 ? .5 : -.5)*size,
  ], radians, scale));
  const faces = [[2,3,7,6], Math.sin(radians) < 0 ? [0,2,6,4] : [1,3,7,5], Math.cos(radians) < 0 ? [0,1,3,2] : [4,5,7,6]];
  return faces.map((face, i) => <polygon key={i} points={face.map(k => corners[k].slice(0,2).join(",")).join(" ")}
    fillOpacity={[.62,.8,1][i]} stroke="var(--paper)" strokeWidth={.85}/>);
}

export function SceneBoard({board, focus, onChange}: BoardProps<"scene">) {
  const gradient = useId();
  const { parts, spread = 0, part } = board;
  const [preview, setPreview] = useState<number>();
  const rotation = preview ?? board.rotation ?? -30;
  const drag = useRef<{ id:number; x:number; initial:number; value?:number } | undefined>(undefined);
  const radians = rotation * Math.PI / 180;
  const extent = Math.max(1,...parts.map(({at,size=1}) => Math.hypot(...at)*1.45 + size*.9));
  // Preserve the camera while separating parts. Depth sorting is enough for disconnected primitives.
  const scale = 128 / extent;
  const objects = parts.map(({ label, shape, at, size = 1 }, index) => {
    const center = at.map(v => v * (1 + spread*.45)) as Point;
    const [x,y,z] = project(center, radians, scale);
    return { label, index, shape, center, size, x, y, z };
  }).sort((a,b) => a.z-b.z);
  function select(index: number) { onChange({ ...board, part: part === index ? undefined : index }); }
  return <div className="lb-stack">
    <svg className="lb-stage lb-spatial" viewBox="0 0 480 276" role="img" aria-label={"Spatial model of " + parts.map(p => p.label).join(", ")}
      onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary) return;
        drag.current = { id:event.pointerId, x:event.clientX, initial:rotation };
      }}
      onPointerMove={event => {
        const start = drag.current;
        if (!start || start.id !== event.pointerId || !event.buttons) return;
        const dx = event.clientX - start.x;
        if (Math.abs(dx) < 4 && start.value === undefined) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const angle = start.initial + Math.round(360*dx / event.currentTarget.clientWidth);
        start.value = ((angle % 360 + 540) % 360) - 180;
        setPreview(start.value);
      }}
      onPointerUp={event => {
        if (drag.current?.id !== event.pointerId) return;
        const value = drag.current.value;
        drag.current = undefined;
        setPreview(undefined);
        if (value !== undefined) onChange({ ...board, rotation:value });
      }}
      onPointerCancel={() => { drag.current = undefined; setPreview(undefined); }}>
      {board.rotation === undefined && preview === undefined && part === undefined &&
        <text x="14" y="23" fontSize="14" fill="var(--muted)">Drag to rotate</text>}
      <defs><radialGradient id={gradient} cx=".28" cy=".2" r=".8">
        <stop stopColor="white" stopOpacity=".6" /><stop offset=".5" stopColor="white" stopOpacity=".04" />
        <stop offset="1" stopColor="black" stopOpacity=".25" />
      </radialGradient></defs>
      {objects.map(({x,y,shape,size,center,label,index}) => {
        const color = ["teal", "violet", "copper", "blue"][index%4];
        const radius = scale*size / 2;
        return <g key={index} fill={"var(--canvas-"+color+")"} className="lb-part"
          opacity={part === undefined || part === index ? 1 : .27} onClick={() => select(index)}>
          <title>{label}</title>
          {shape === "box" ? <Cube at={center} size={size} radians={radians} scale={scale} />
            : shape === "sphere" ? <>
              <circle cx={x} cy={y} r={radius} />
              <circle cx={x} cy={y} r={radius} fill={"url(#"+gradient+")"}/>
            </> : <g transform={"translate("+x+" "+y+") scale("+radius+")"}>
              <path d="M-1 -0.86V0.86A1 .5 0 0 0 1 .86V-.86Z" />
              <ellipse cy={-.86} rx="1" ry=".5" />
              <ellipse cy={-.86} rx="1" ry=".5" fill="white" fillOpacity=".35" />
            </g>}
          {(focus === label || part === index) && <circle cx={x} cy={y} r={Math.max(radius*1.65,14)}
            fill="none" stroke="var(--focus)" strokeWidth="2" strokeDasharray="4 3" />}
        </g>;
      })}
    </svg>
    <div className="lb-sliders">
      <Slider label="Rotate" min={-180} max={180} unit="°" value={rotation} set={v => onChange({ ...board, rotation:v })} />
      {parts.length > 1 && <Slider label="Separate" min={0} max={100} unit="%" value={Math.round(spread*100)}
        set={v => onChange({ ...board, spread:v/100 })} />}
    </div>
    <div className="lb-row lb-legend">{parts.map(({label},i) => <button key={i} type="button" className="lb-control" aria-pressed={i === part}
      onClick={() => select(i)}><i className="lb-swatch" style={{ background:"var(--canvas-"+["teal","violet","copper","blue"][i%4]+")" }} />
      <span className={focus === label ? "lb-focus" : ""}>{label}</span></button>)}</div>
  </div>;
}
