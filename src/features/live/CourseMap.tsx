import { OrbitalScene } from "./OrbitalScene";
import { useId, useMemo, useRef, useState } from "react";
import { Pencil, Play, Check, ChevronRight, ExternalLink, Flag, GitBranch, LockKeyhole, ClipboardList, Plus, RefreshCw, LocateFixed } from "lucide-react";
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
  rows?: LessonRow[];
  chapterId?: string;
  evidence?: PathEvidence;
  teachingLanguage?: TeachingLanguage;
  nextBuildStatus?: string;
  buildActions?: { label: string; run: () => Promise<string | undefined> }[];
  notice?: string;
  onPrepareNext?: () => void;
  onEdit?: (lessonId: string) => void;
  onPractice?: (lessonId: string) => void;
  onAddChapter?: () => void;
  onQuiz?: () => void;
  onAdd?: (chapter?: LessonChapter) => void;
  activityRevisions?: { title: string; run: () => void }[];
  revisionBusy?: boolean;
};

function route({ outline, lessons, alignedLessons, branches, lessonId }: Omit<Props, "onClose" | "onSelect">) {
  const ready = alignedLessons ?? lessons.toReversed();
  const chapters = courseChapters(outline);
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
  const active = Math.max(0,chapters.findIndex(ch => ch.start <= current.index && current.index < ch.end));
  return { steps, chapters, active, current, done, percent };
}


export function CourseMap({ outline, lessons, alignedLessons, lessonId, onSelect, onClose, branches, onBranch,
  rows = [], chapterId, evidence, teachingLanguage = "en", nextBuildStatus, buildActions = [], notice,
  onQuiz, onAdd, onAddChapter, onPrepareNext, onEdit, onPractice, activityRevisions = [], revisionBusy }: Props) {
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
  const { steps, chapters, active, current, done, percent } = useMemo(
    () => route({ outline, lessons, alignedLessons, branches, lessonId }), [outline, lessons, alignedLessons, branches, lessonId]);
  const planned = steps.find(step => !step.lesson);
  const [picked, pick] = useState(() => {
    const target = chapterId && rows.find(row => row.chapter?.id === chapterId);
    if (!target) return active;
    const index = chapters.findIndex(ch => ch.start <= target.number - 1 && target.number - 1 < ch.end);
    return index < 0 ? active : index;
  });
  const selected = Math.min(picked, chapters.length - 1);
  const chapter = chapters[selected];
  const info = outline.chapters?.[chapter.number - 1];
  const group = steps.slice(chapter.start, chapter.end);
  const selectedChapter = rows[chapter.start]?.chapter;
  const review = practiceToRevisit(rows, evidence);
  const next = nextStep(rows, rows[current.index], chapterId);
  const revise = label("Revise interactive", "بازبینی تعامل");
  const add = selectedChapter ? label("Add lesson to " + selectedChapter.title, "افزودن درس به " + selectedChapter.title) :
    label("Add lesson", "افزودن درس");
  const id = useId();
  const sources = outline.references?.flatMap((ref, index) => {
    if (!/^https:\/\//i.test(ref.url) || !URL.canParse(ref.url)) return [];
    return [{ ref, host: new URL(ref.url).hostname, reason: info?.sources?.find(source => source.index === index)?.reason }];
  });
  return <Dialog open={!closing} title={label("Course map","نقشهٔ دوره")} lang={teachingLanguage}
    className="lv-roadmap lv-orbit" onClose={() => close(true)} onAfterClose={finish}
    headerActions={<>
      {onQuiz && <button className="lv-orbit-quiz" type="button" onClick={() => launch(onQuiz)}
        aria-label={label("Create quiz", "ساخت آزمون")} title={label("Create quiz", "ساخت آزمون")}>
        <ClipboardList size={18}/><span>{label("Create quiz", "ساخت آزمون")}</span></button>}
    </>}>
    <div className="lv-orbit-status" data-initial-focus tabIndex={-1}>
      <strong>{percent}%</strong>
      <progress value={done} max={steps.length} aria-label={label("Course completion", "پیشرفت دوره")}/>
      <span>{fa ? done + " از " + steps.length + " تکمیل شد" : done + " done · " + (steps.length - done) + " left"}</span>
    </div>
    <div className="course-atlas">
      <div className="atlas-window">
        <OrbitalScene chapter={chapter.number - 1} />
        <div className="atlas-caption"><small>{chapters.length} {label(chapters.length===1 ? "chapter" : "chapters","فصل")} · {steps.length} {label("lessons","درس")}</small><strong dir="auto">{outline.title}</strong></div>
      </div>
      <div className="atlas-layout">
        <nav aria-label={label("Chapters","فصل‌ها")} className="atlas-chapters">
          <h3>{label("Chapters", "فصل‌ها")}</h3>
          {chapters.map((entry, index) => <button type="button" key={entry.start} aria-current={entry.start===chapter.start ? "true":undefined}
            onClick={() => pick(index)}><span>{String(index+1).padStart(2,"0")}</span><bdi>{entry.title}</bdi></button>)}
          {onAddChapter && <button className="atlas-add" type="button" onClick={() => launch(onAddChapter)}><Plus size={16}/>{label("Add chapter","افزودن فصل")}</button>}
        </nav>
        <div className="lv-orbit-content">
          <div key={chapter.start} className="lv-orbit-chapter">
          <div className="atlas-chapter-title"><div><small>{label("Chapter", "فصل")} {chapter.number} · {group.length} {label("lessons","درس")}</small>
          <h3 dir="auto">{chapter.title}</h3></div>
          {onAdd && <button className="lv-orbit-action" type="button" aria-label={add} title={add}
            disabled={!group.some(s => s.lesson)} onClick={() => launch(() => onAdd(selectedChapter))}><Plus size={16}/>{label("Add lesson","افزودن درس")}</button>}</div>
        {(info?.project || info?.checkpoint || chapter.objective && chapter.objective !== chapter.title && chapter.objective !== outline.goal) && <details className="lv-plan"><summary>{label("Chapter plan","برنامهٔ فصل")}</summary>
        {chapter.objective !== chapter.title && chapter.objective !== outline.goal && <p>{chapter.objective}</p>}
        {info?.project && <p><strong>Project</strong> · {info.project}</p>}
        {info?.checkpoint && info.checkpoint !== chapter.objective && <p className="lv-orbit-check"><Flag size={16} aria-hidden="true"/><span><strong>Ready when</strong> · {info.checkpoint}</span></p>}
        </details>}
        <ol className="lv-orbit-steps">
          {group.map(({ lesson, index, plan, title, branches: side }) => {
            const skill = plan.learning?.skill || lesson?.objective || plan.objective;
            return <li key={index} id={id + "-step-" + index} tabIndex={-1}>
              <button type="button" disabled={!lesson && !(onPrepareNext && planned?.index===index)} aria-current={index === current.index ? "step" : undefined}
                className="atlas-open-lesson" onClick={() => { if (lesson) onSelect(lesson.id); else if (onPrepareNext) launch(onPrepareNext); }}>
                <span className="lv-orbit-dot">{lesson?.completed ? <Check size={15} aria-label={label("Completed", "تکمیل شد")}/> : index + 1}</span>
                <span dir="auto"><span>{title}</span>
                  {skill && skill !== title && index===current.index && <small>{skill}</small>}
                  {!lesson && <small>{index === planned?.index && (nextBuildStatus || (onPrepareNext ? label("Prepare lesson","آماده‌کردن درس") : "")) || label("Not built yet", "هنوز آماده نشده")}</small>}
                  {lesson && next?.number === index + 1 && current.index !== index && <small>{label("Up next", "درس بعدی")}</small>}
                </span>
                {lesson ? <ChevronRight size={17} aria-label={label("Open lesson", "باز کردن درس")}/> : <LockKeyhole size={15} aria-label={label("Planned", "در برنامه")}/>}
              </button>
              {lesson && <div className="atlas-lesson-tools">
                {onPractice && <button type="button" title={label("Open practice","ورود به تمرین")} aria-label={label("Practice · ","تمرین · ")+title} onClick={() => onPractice(lesson.id)}><Play size={15}/></button>}
                {onEdit && <button type="button" title={label("Edit lesson","ویرایش درس")} aria-label={label("Edit · ","ویرایش · ")+title} onClick={() => launch(()=>onEdit(lesson.id))}><Pencil size={15}/></button>}
              </div>}
              {side.map(b => <button key={b.id} id={id + b.id} className="lv-orbit-secondary lv-orbit-branch" type="button" disabled={!onBranch}
                onClick={() => onBranch?.(b.id, b.lessonId)}><GitBranch size={15}/><span>{b.title}</span><ChevronRight size={15}/></button>)}
            </li>;
          })}
        </ol>
      </div>
        {notice && <p role="status">{notice}</p>}
        {error && <p className="error-text" role="alert">{error}</p>}
        {buildActions.map(action => <button key={action.label} type="button" className="lv-orbit-action"
          disabled={!!pending} aria-busy={pending === action.label} onClick={() => void build(action)}>
          {action.label}{pending === action.label && <LoaderGrid />}</button>)}
              {group.some(s => s.lesson?.id === lessonId) && activityRevisions.length === 1 &&
                <button className="lv-orbit-action" type="button" disabled={revisionBusy} onClick={() => launch(activityRevisions[0].run)}>
                  <RefreshCw size={15}/><span>{revise}</span></button>}
              {group.some(s => s.lesson?.id === lessonId) && activityRevisions.length > 1 &&
                <details className="lv-orbit-revise"><summary>{revise}</summary>
                  {activityRevisions.map(({ title, run }, i) => <button key={i} type="button" disabled={revisionBusy}
                    onClick={() => launch(run)}>{i + 1}. <bdi>{title}</bdi></button>)}</details>}
      <details className="lv-orbit-guide"><summary>{label("Course details", "جزئیات دوره")}</summary>
        {!!sources?.length && <details className="lv-orbit-sources"><summary>{label("Sources", "منابع")} · {sources.length}</summary><ul>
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

        {current.lesson && <button className="lv-orbit-locate" type="button" onClick={() => {
          pick(active);
          requestAnimationFrame(() => document.getElementById(id + "-step-" + current.index)?.focus());
        }}>
          <LocateFixed size={16}/>{label("Current lesson", "درس فعلی")} · {current.index + 1}
        </button>}
        {outline.goal && outline.goal !== outline.title && <details><summary>{label("Course goal", "هدف دوره")}</summary><p dir="auto">{outline.goal}</p></details>}
        {review && <button type="button" className="lv-orbit-action" onClick={() => onSelect(review.id)}>
          {label("Review lesson", "مرور درس")} {review.number} · <bdi>{review.skill}</bdi>
        </button>}
      </details>
    </div></div></div>
  </Dialog>;
}
