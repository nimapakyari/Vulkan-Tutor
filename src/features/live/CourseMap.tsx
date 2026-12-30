import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ChartNoAxesColumn, Check, ChevronDown, ChevronRight, ExternalLink, Flag, GitBranch, LockKeyhole } from "lucide-react";
import { Dialog } from "../../ui/Dialog";
import { courseChapters } from "../../../shared/practice/courseChapters";
import type { CourseOutline } from "../../../shared/contracts/course";
import type { LessonSummary } from "../../types";
import "./courseMap.css";

type Branch = { lessonId: string; title: string; id: string };
type Props = {
  outline: CourseOutline;
  lessons: LessonSummary[];
  /** Indexed by plan position. A chapter extension can leave holes in the middle. */
  alignedLessons?: readonly (LessonSummary | undefined | null)[];
  lessonId?: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  branches?: Branch[];
  onBranch?: (id: string, lessonId: string) => void;
  onProgress?: () => void;
};

// Project a gently winding path onto the map. The same depth sets the height
// of the route and the apparent size of each planet, including its satellites.
function project(index: number, count: number) {
  const phase = index * 1.65 + .5;
  const scale = 4 / (4 + Math.sin(phase));
  return { x: (index + .5) * 144, y: count === 1 ? 93 : 95 + 22 * Math.cos(phase) * scale, scale };
}

function route({ outline, lessons, alignedLessons, branches, lessonId }: Omit<Props, "onClose" | "onSelect">) {
  const ready = alignedLessons ?? lessons.toReversed();
  const chapters = courseChapters(outline);
  const single = chapters.length === 1;
  const byLesson = new Map<string, Branch[]>();
  for (const branch of branches ?? []) {
    const bucket = byLesson.get(branch.lessonId);
    if (bucket) bucket.push(branch);
    else byLesson.set(branch.lessonId, [branch]);
  }
  const steps = outline.lessons.map((plan, index) => {
    const lesson = ready[index];
    return { plan, lesson, index, title: lesson?.title || plan.title, branches: lesson && byLesson.get(lesson.id) || [] };
  });
  const done = steps.filter(s => s.lesson?.completed).length;
  const percent = Math.floor(done / steps.length * 100);
  const current = steps.find(s => s.lesson && s.lesson.id === lessonId) ??
    steps.find(s => s.lesson && !s.lesson.completed) ?? steps.findLast(s => s.lesson) ?? steps[0];
  const ranges = single ? steps.map(({ title, index, lesson, plan }) => ({ title, start: index, end: index + 1,
    objective: lesson?.objective || plan.objective || plan.learning?.skill })) : chapters;
  const active = ranges.findIndex(s => s.start <= current.index && s.end > current.index);
  const stops = ranges.map(({ start, end, title, objective }, index) => {
    const subset = steps.slice(start, end);
    const count = subset.filter(s => s.lesson?.completed).length;
    const side = subset.flatMap(s => s.branches);
    const complete = count === subset.length;
    const state = complete ? "done" : !subset.some(s => s.lesson) ? "planned" : index === active ? "current" : "available";
    const status = single ? {done:"Completed",current:"Current lesson",available:"Available",planned:"Planned"}[state] :
      count + " of " + subset.length + " completed";
    return { start, title, objective, index, subset, side, complete, state, status };
  });
  return { steps, chapters, stops, single, active, current, done, percent };
}

// Keep even a flat, legacy plan with hundreds of lessons cheap to render.
const pageSize = 25;

export function CourseMap({ outline, lessons, alignedLessons, lessonId, onSelect, onClose, branches, onBranch, onProgress }: Props) {
  const { steps, chapters, stops, single, active, current, done, percent } = useMemo(
    () => route({ outline, lessons, alignedLessons, branches, lessonId }), [outline, lessons, alignedLessons, branches, lessonId]);
  const [picked, pick] = useState(active);
  const selected = Math.min(picked, stops.length - 1);
  const first = Math.floor(selected / pageSize) * pageSize;
  const shown = stops.slice(first, first + pageSize);
  const chapter = chapters[single ? 0 : selected];
  const info = outline.chapters?.[chapter.number - 1];
  const group = single ? steps.slice(first, first + pageSize) : stops[selected].subset;
  const minutes = group.reduce((sum, s) => sum + (s.plan.minutes || 5), 0);
  const [preview, show] = useState<{ index: number; branch?: boolean }>();
  const focus = preview && stops[preview.index];
  const noun = single ? "Lesson" : "Chapter";
  const id = useId();
  const track = useRef<HTMLDivElement>(null);
  const marker = (index: number) => track.current?.querySelector<HTMLButtonElement>('[data-stop="' + index + '"]');
  const sources = info?.sources ?? (!outline.chapters?.some(c => c.sources?.length) ?
    outline.references?.map((_, index) => ({ index, reason: "" })) : undefined);
  const width = shown.length * 144;

  function choose(i: number) {
    pick(i);
    show(undefined);
  }
  function navigate(i: number) {
    const next = Math.min(Math.max(0, i), stops.length - 1);
    if (marker(next)) marker(next)?.focus();
    else {
      choose(next);
      requestAnimationFrame(() => marker(next)?.focus());
    }
  }

  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => marker(selected)?.scrollIntoView({ block: "nearest", inline: "center" }));
    return () => cancelAnimationFrame(frame);
  }, [selected]);

  return <Dialog open title={outline.title} className="lv-roadmap lv-orbit" onClose={onClose}
    headerActions={onProgress && <button className="lv-orbit-progress" type="button" onClick={onProgress}
      aria-label="Detailed progress" title="Detailed progress"><ChartNoAxesColumn size={18}/><span>Progress</span></button>}>
    <div className="lv-orbit-status" data-initial-focus tabIndex={-1}>
      <strong>{percent}%</strong>
      <progress value={done} max={steps.length} aria-label="Course completion"/>
      <span>{done} done · {steps.length - done} left</span>
    </div>
    <div className="lv-space-map" role="group" aria-label={noun + " milestones"}
      onPointerLeave={() => show(undefined)} onKeyDown={e => {
        if (e.key === "Escape" && preview) { e.preventDefault(); show(undefined); }
      }}>
          <svg className="lv-space-sky" width="100%" height="100%" aria-hidden="true">
            <defs>
              <pattern id={id} width="190" height="118" patternUnits="userSpaceOnUse">
                {Array.from({ length: 28 }, (_, i) =>
                  <circle key={i} cx={(i * 43 + 11) % 190} cy={(i * i * 19 + 21) % 118} r={i % 7 ? .67 : 1}
                    fill="#d2e7ff" opacity={.13 + i % 6 * .1}/>)}
                <path d="M25 42l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z" fill="#badfff" opacity=".53"/>
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={"url(#" + id + ")"}/>
          </svg>
      <div className="lv-space-scroll" ref={track} onScroll={() => {
        if (!track.current?.contains(document.activeElement)) show(undefined);
      }}>
        <div className="lv-space-route" style={{ minWidth: shown.length * 120, maxWidth: shown.length * 245,
          "--count": shown.length } as CSSProperties}>
          <svg className="lv-space-sky" viewBox={"0 0 " + width + " 200"} preserveAspectRatio="none" aria-hidden="true">
            {shown.map((stop, i) => {
              const { x, y } = project(i, shown.length);
              const next = project(i + 1, shown.length);
              return i === shown.length - 1 ? null :
                <path key={i} d={`M${x},${y} C${x + 58},${y} ${next.x - 58},${next.y} ${next.x},${next.y}`}
                  fill="none" vectorEffect="non-scaling-stroke" strokeWidth="1.5" stroke={stop.complete ? "#78d8c2" : "#82869e"}
                  strokeDasharray={stop.complete ? undefined : "3 5"} opacity=".82"/>;
            })}
          </svg>
          {shown.map(({ start, index: i, title, side, complete, state, status }, local) => {
            const { x, y, scale } = project(local, shown.length);
            return <div key={start} className="lv-space-stop" data-state={state}
              style={{ left: 100 * x / width + "%", top: y, "--planet": Math.round(44 * scale) + "px" } as CSSProperties}>
              <button type="button" className="lv-space-planet" data-stop={i}
                aria-describedby={preview?.index === i && !preview.branch ? id + "-preview" : undefined}
                aria-current={active === i ? "step" : undefined} aria-pressed={i === selected}
                onFocus={() => show({ index: i })} onBlur={() => show(undefined)}
                onPointerEnter={e => { if (e.pointerType === "mouse") show({ index: i }); }}
                onKeyDown={event => {
                  const next = ({ArrowLeft:i - 1, ArrowRight:i + 1, Home:0, End:stops.length - 1, PageUp:i - 5, PageDown:i + 5} as Record<string,number>)[event.key];
                  if (next != null) { event.preventDefault(); navigate(next); }
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    choose(i);
                    requestAnimationFrame(() => document.getElementById(id + "-step-" + start)?.focus());
                  }
                }} onClick={() => {
                  choose(i);
                  const lesson = steps[start]?.lesson;
                  if (single && lesson) onSelect(lesson.id);
                }}>
                <span className="screen-reader-only">{single ? "Lesson" : "Chapter"} {complete && i + 1}</span>
                <span className="lv-space-globe">{complete ? <Check size={18} strokeWidth={3}/> : i + 1}</span>
                <span className="lv-space-label" dir="auto">{title}</span>
                <span className="screen-reader-only">{status}</span>
              </button>
              {!!side.length && <button className="lv-space-moon" type="button" aria-label={"Branches from " + title + " · " + side.length}
                aria-describedby={preview?.index === i && preview.branch ? id + "-preview" : undefined}
                onPointerEnter={e => { if (e.pointerType === "mouse") show({ index: i, branch: true }); }}
                onFocus={() => show({ index: i, branch: true })} onBlur={() => show(undefined)}
                onClick={() => {
                  choose(i);
                  if (side.length === 1 && onBranch) onBranch(side[0].id, side[0].lessonId);
                  else requestAnimationFrame(() => document.getElementById(id + side[0].id)?.focus());
                }}><GitBranch size={13}/>{side.length}</button>}
            </div>;
          })}
        </div>
      </div>
      {stops.length > 5 ? <label className="lv-space-jump">{noun} {selected + 1} / {stops.length} <ChevronDown size={14}/>
        <select aria-label={"Jump to " + noun.toLowerCase()} value={selected} onChange={event => choose(Number(event.target.value))}>
          {stops.map(({ title, index }) => <option value={index} key={index}>{index + 1}. {title}</option>)}
        </select>
      </label> : <div className="lv-space-preview" aria-hidden="true">{noun}s</div>}
      {focus && <div role="tooltip" className="lv-space-tooltip" id={id + "-preview"}>
        <small>{noun} {focus.index + 1} · {focus.status}</small>
        <strong dir="auto">{focus.title}</strong>
        {preview.branch ? <span>{focus.side.slice(0, 3).map(b => b.title).join(" · ")}</span> : <>
          {focus.objective && focus.objective !== focus.title && <span dir="auto">{focus.objective}</span>}
          {!single && <span className="lv-space-skills">{focus.subset.slice(0, 3).map(s => s.title).join(" · ")}
            {focus.subset.length > 3 && " · +" + (focus.subset.length - 3) + " more"}</span>}
        </>}
      </div>}
    </div>
    <div className="lv-orbit-content">
      <p className="lv-orbit-goal"><strong>Goal</strong> · {outline.goal}</p>
      <div key={chapter.start} className="lv-orbit-chapter">
        <small>{single && steps.length > pageSize ? "Lessons " + (first + 1) + "–" + (first + group.length) + " of " + steps.length :
          "Chapter " + chapter.number + " of " + chapters.length + " · " + group.length + (group.length === 1 ? " lesson" : " lessons")}
          {" · "}{group.some(s => !s.plan.minutes) ? "Estimate" : "About"} {minutes} min</small>
        {chapter.title !== outline.title && <h3>{chapter.title}</h3>}
        {chapter.objective !== outline.goal && <p>{chapter.objective}</p>}
        {info?.project && <p><strong>Project</strong> · {info.project}</p>}
        {info?.checkpoint && info.checkpoint !== chapter.objective && <p className="lv-orbit-check"><Flag size={16} aria-hidden="true"/><span><strong>Ready when</strong> · {info.checkpoint}</span></p>}
        <ol className="lv-orbit-steps">
          {group.map(({ lesson, index, plan, title, branches: side }) => {
            const skill = plan.learning?.skill || lesson?.objective || plan.objective;
            return <li key={index} id={id + "-step-" + index} tabIndex={-1}>
              <button type="button" disabled={!lesson} aria-current={index === current.index ? "step" : undefined}
                data-preview={single && selected === index || undefined} onClick={() => { if (lesson) onSelect(lesson.id); }}>
                <span className="lv-orbit-dot">{lesson?.completed ? <Check size={15} aria-label="Completed"/> : index + 1}</span>
                <span dir="auto">{title}{skill && skill !== title && <small>{skill}</small>}</span>
                {lesson ? <ChevronRight size={17} aria-label="Open lesson"/> : <LockKeyhole size={15} aria-label="Planned"/>}
              </button>
              {side.map(b => <button key={b.id} id={id + b.id} className="lv-orbit-branch" type="button" disabled={!onBranch}
                onClick={() => onBranch?.(b.id, b.lessonId)}><GitBranch size={15}/><span>{b.title}</span><ChevronRight size={15}/></button>)}
            </li>;
          })}
        </ol>
        {!!sources?.length && <details><summary>Sources · {sources.length}</summary><ul>
          {sources.map(({ index, reason }) => {
            const ref = outline.references?.[index];
            const date = ref?.discovery?.updated || ref?.discovery?.published || ref?.discovery?.pushed;
            return ref && <li key={index}><a href={ref.url} target="_blank" rel="noreferrer">{ref.title} <ExternalLink size={14}/></a>
              <small>{reason}{date && " · " + date}</small></li>;
          })}
        </ul></details>}
        {!!outline.research?.unavailable?.length && <p>Couldn’t verify {outline.research.unavailable.join(", ")}.</p>}
      </div>
    </div>
  </Dialog>;
}
