import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ChartNoAxesColumn, Check, ChevronDown, ChevronRight, ExternalLink, Flag, GitBranch, LockKeyhole, ClipboardList, Plus, RefreshCw, LocateFixed } from "lucide-react";
import { Dialog } from "../../ui/Dialog";
import { courseChapters, type LessonChapter } from "../../../shared/practice/courseChapters";
import type { CourseOutline } from "../../../shared/contracts/course";
import type { LessonSummary } from "../../types";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";
import { nextStep, practiceToRevisit, type LessonRow, type PathEvidence } from "../study/coursePath";
import { LoaderGrid } from "../../ui/LoaderGrid";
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
  rows?: LessonRow[];
  chapterId?: string;
  evidence?: PathEvidence;
  teachingLanguage?: TeachingLanguage;
  nextBuildStatus?: string;
  buildActions?: { label: string; run: () => Promise<string | undefined> }[];
  notice?: string;
  onQuiz?: () => void;
  onAdd?: (chapter?: LessonChapter) => void;
  chapterPractice?: Record<string, { practiceQuestions: number; quizAttempts: number }>;
  activityRevisions?: { title: string; run: () => void }[];
  revisionBusy?: boolean;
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

export function CourseMap({ outline, lessons, alignedLessons, lessonId, onSelect, onClose, branches, onBranch, onProgress,
  rows = [], chapterId, evidence, teachingLanguage = "en", nextBuildStatus, buildActions = [], notice,
  onQuiz, onAdd, chapterPractice, activityRevisions = [], revisionBusy }: Props) {
  const fa = teachingLanguage === "fa";
  const label = (english: string, farsi: string) => fa ? farsi : english;
  const [closing, close] = useState(false);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const running = useRef(false);
  async function build(action: NonNullable<Props["buildActions"]>[number]) {
    if (running.current) return;
    running.current = true;
    setPending(action.label);
    setError("");
    try {
      const message = await action.run();
      if (message) setError(message);
      else close(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : label("The build action failed.", "عملیات ساخت انجام نشد."));
    } finally {
      running.current = false;
      setPending("");
    }
  }
  // Let the modal return focus to the map icon before opening another dialog.
  const afterClose = useRef<() => void>(null);
  function launch(action: () => void) {
    afterClose.current = action;
    close(true);
  }
  function finish() {
    onClose();
    afterClose.current?.();
  }
  const { steps, chapters, stops, single, active, current, done, percent } = useMemo(
    () => route({ outline, lessons, alignedLessons, branches, lessonId }), [outline, lessons, alignedLessons, branches, lessonId]);
  const planned = steps.find(step => !step.lesson);
  const [picked, pick] = useState(() => {
    const target = chapterId && rows.find(row => row.chapter?.id === chapterId);
    if (!target) return active;
    const index = stops.findIndex(stop => stop.subset.some(step => step.index === target.number - 1));
    return index < 0 ? active : index;
  });
  const selected = Math.min(picked, stops.length - 1);
  const first = Math.floor(selected / pageSize) * pageSize;
  const shown = stops.slice(first, first + pageSize);
  const chapter = chapters[single ? 0 : selected];
  const info = outline.chapters?.[chapter.number - 1];
  const group = single ? steps.slice(first, first + pageSize) : stops[selected].subset;
  const minutes = group.reduce((sum, s) => sum + (s.plan.minutes || 5), 0);
  const [preview, show] = useState<{ index: number; branch?: boolean }>();
  const focus = preview && stops[preview.index];
  const noun = single ? label("Lesson", "درس") : label("Chapter", "فصل");
  const selectedChapter = rows[chapter.start]?.chapter;
  const practice = selectedChapter && chapterPractice?.[selectedChapter.id];
  const review = practiceToRevisit(rows, evidence);
  const next = nextStep(rows, rows[current.index], chapterId);
  const revise = label("Revise interactive", "بازبینی تعامل");
  const add = selectedChapter ? label("Add lesson to " + selectedChapter.title, "افزودن درس به " + selectedChapter.title) :
    label("Add lesson", "افزودن درس");
  const id = useId();
  const track = useRef<HTMLDivElement>(null);
  const marker = (index: number) => track.current?.querySelector<HTMLButtonElement>('[data-stop="' + index + '"]');
  const sources = outline.references?.flatMap((ref, index) => {
    if (!/^https:\/\//i.test(ref.url) || !URL.canParse(ref.url)) return [];
    return [{ ref, host: new URL(ref.url).hostname, reason: info?.sources?.find(source => source.index === index)?.reason }];
  });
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
    const scroller = track.current;
    if (!scroller) return;
    const observer = new ResizeObserver(() => {
      const stop = marker(selected)?.parentElement;
      if (stop && scroller.scrollWidth > scroller.clientWidth) {
        scroller.scrollLeft = stop.offsetLeft - scroller.clientWidth / 2;
      }
    });
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [selected]);

  return <Dialog open={!closing} title={outline.title} lang={teachingLanguage}
    className="lv-roadmap lv-orbit" onClose={() => close(true)} onAfterClose={finish}
    headerActions={<>
      {onQuiz && <button className="lv-orbit-progress" type="button" onClick={() => launch(onQuiz)}
        aria-label={label("Create quiz", "ساخت آزمون")} title={label("Create quiz", "ساخت آزمون")}>
        <ClipboardList size={18}/><span>{label("Create quiz", "ساخت آزمون")}</span></button>}
      {onProgress && <button className="lv-orbit-progress" type="button" onClick={() => launch(onProgress)}
        aria-label={label("Detailed progress", "آمار پیشرفت")} title={label("Detailed progress", "آمار پیشرفت")}>
        <ChartNoAxesColumn size={18}/><span>{label("Progress", "پیشرفت")}</span></button>}
    </>}>
    <div className="lv-orbit-status" data-initial-focus tabIndex={-1}>
      <strong>{percent}%</strong>
      <progress value={done} max={steps.length} aria-label={label("Course completion", "پیشرفت دوره")}/>
      <span>{fa ? done + " از " + steps.length + " تکمیل شد" : done + " done · " + (steps.length - done) + " left"}</span>
    </div>
    <div className="lv-space-map" dir="ltr" role="group" aria-label={label(noun + " milestones", "مسیر " + noun + "‌ها")}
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
        <div className="lv-space-route" style={{ minWidth: shown.length * 120, maxWidth: shown.length * 285,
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
              style={{ left: 100 * x / width + "%", top: y / 2 + "%", "--planet": Math.round(54 * scale) + "px" } as CSSProperties}>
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
                <span className="screen-reader-only">{noun} {complete && i + 1}</span>
                <span className="lv-space-globe">{complete ? <Check size={18} strokeWidth={3}/> : i + 1}</span>
                <span className="lv-space-label" dir="auto">{title}</span>
                <span className="screen-reader-only">{status}</span>
              </button>
              {!!side.length && <button className="lv-space-moon" type="button" aria-label={label("Branches from ", "شاخه‌های ") + title + " · " + side.length}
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
        <select aria-label={label("Jump to " + noun.toLowerCase(), "رفتن به " + noun)} value={selected} onChange={event => choose(Number(event.target.value))}>
          {stops.map(({ title, index }) => <option value={index} key={index}>{index + 1}. {title}</option>)}
        </select>
      </label> : <div className="lv-space-preview" aria-hidden="true">{noun}{fa ? "‌ها" : "s"}</div>}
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
      <div className="lv-orbit-guide">
        {current.lesson && <button className="lv-orbit-locate" type="button" onClick={() => {
          choose(active);
          requestAnimationFrame(() => document.getElementById(id + "-step-" + current.index)?.focus());
        }}>
          <LocateFixed size={18}/><span>{label("You are here", "درس فعلی")} · {current.index + 1}<strong dir="auto">{current.title}</strong></span>
        </button>}
        {outline.goal && outline.goal !== outline.title && <p className="lv-orbit-goal"><strong>{label("Goal", "هدف")}</strong> · {outline.goal}</p>}
        {review && <button type="button" className="lv-orbit-action" onClick={() => onSelect(review.id)}>
          {label("Review lesson", "مرور درس")} {review.number} · <bdi>{review.skill}</bdi>
        </button>}
        {notice && <p role="status">{notice}</p>}
        {error && <p className="error-text" role="alert">{error}</p>}
        {buildActions.map(action => <button key={action.label} type="button" className="lv-orbit-action"
          disabled={!!pending} aria-busy={pending === action.label} onClick={() => void build(action)}>
          {action.label}{pending === action.label && <LoaderGrid />}</button>)}
        {!!sources?.length && <details><summary>{label("Sources", "منابع")} · {sources.length}</summary><ul>
          {sources.map(({ ref, reason, host }) => {
            const date = ref.discovery?.updated || ref.discovery?.published || ref.discovery?.pushed;
            return <li key={ref.url}>
              <a href={ref.url} target="_blank" rel="noopener noreferrer">{ref.title} <ExternalLink size={14}/></a>
              <small>{[host, ref.supplied ? "Provided by you" : ref.discovery?.via, date].filter(Boolean).join(" · ")}</small>
              {reason && <p>{label("This chapter", "این فصل")} · {reason}</p>}
              {ref.excerpt && <details><summary>{label("Source excerpt", "گزیدهٔ منبع")}</summary><p dir="auto">{ref.excerpt}</p></details>}
            </li>;
          })}
        </ul></details>}
        {!!outline.research?.unavailable?.length && <p>Couldn’t verify {outline.research.unavailable.join(", ")}.</p>}
      </div>
      <div key={chapter.start} className="lv-orbit-chapter">
        <div className="lv-orbit-chapter-heading">
          <small>{single && steps.length > pageSize ? "Lessons " + (first + 1) + "–" + (first + group.length) + " of " + steps.length :
          "Chapter " + chapter.number + " of " + chapters.length + " · " + group.length + (group.length === 1 ? " lesson" : " lessons")}
          {" · "}{group.some(s => !s.plan.minutes) ? "Estimate" : "About"} {minutes} min</small>
          {onAdd && <button type="button" className="lv-orbit-action" aria-label={add} title={add}
            disabled={!group.some(s => s.lesson)} onClick={() => launch(() => onAdd(selectedChapter))}>
            <Plus size={16}/>{label("Add lesson", "افزودن درس")}</button>}
        </div>
        {practice && !!(practice.practiceQuestions || practice.quizAttempts) &&
          <small>{practice.practiceQuestions} practiced · {practice.quizAttempts} quizzes</small>}
        {chapter.title !== outline.title && <h3>{chapter.title}</h3>}
        {chapter.objective !== chapter.title && chapter.objective !== outline.goal && <p>{chapter.objective}</p>}
        {info?.project && <p><strong>Project</strong> · {info.project}</p>}
        {info?.checkpoint && info.checkpoint !== chapter.objective && <p className="lv-orbit-check"><Flag size={16} aria-hidden="true"/><span><strong>Ready when</strong> · {info.checkpoint}</span></p>}
        <ol className="lv-orbit-steps">
          {group.map(({ lesson, index, plan, title, branches: side }) => {
            const skill = plan.learning?.skill || lesson?.objective || plan.objective;
            return <li key={index} id={id + "-step-" + index} tabIndex={-1}>
              <button type="button" disabled={!lesson} aria-current={index === current.index ? "step" : undefined}
                data-preview={single && selected === index || undefined} onClick={() => { if (lesson) onSelect(lesson.id); }}>
                <span className="lv-orbit-dot">{lesson?.completed ? <Check size={15} aria-label={label("Completed", "تکمیل شد")}/> : index + 1}</span>
                <span dir="auto"><span>{title}</span>
                  {skill && skill !== title && <small>{skill}</small>}
                  {!lesson && <small>{index === planned?.index && nextBuildStatus || label("Not built yet", "هنوز آماده نشده")}</small>}
                  {lesson && next?.number === index + 1 && current.index !== index && <small>{label("Up next", "درس بعدی")}</small>}
                </span>
                {lesson ? <ChevronRight size={17} aria-label={label("Open lesson", "باز کردن درس")}/> : <LockKeyhole size={15} aria-label={label("Planned", "در برنامه")}/>}
              </button>
              {lesson && lesson.id === lessonId && activityRevisions.length === 1 &&
                <button className="lv-orbit-secondary" type="button" disabled={revisionBusy} onClick={() => launch(activityRevisions[0].run)}>
                  <RefreshCw size={15}/><span>{revise}</span></button>}
              {lesson && lesson.id === lessonId && activityRevisions.length > 1 &&
                <details className="lv-orbit-revise"><summary>{revise}</summary>
                  {activityRevisions.map(({ title, run }, i) => <button key={i} type="button" disabled={revisionBusy}
                    onClick={() => launch(run)}>{i + 1}. <bdi>{title}</bdi></button>)}</details>}
              {side.map(b => <button key={b.id} id={id + b.id} className="lv-orbit-secondary lv-orbit-branch" type="button" disabled={!onBranch}
                onClick={() => onBranch?.(b.id, b.lessonId)}><GitBranch size={15}/><span>{b.title}</span><ChevronRight size={15}/></button>)}
            </li>;
          })}
        </ol>
      </div>
    </div>
  </Dialog>;
}
