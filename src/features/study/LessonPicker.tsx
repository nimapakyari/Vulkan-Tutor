import { useId, useRef, useState, type RefObject } from "react";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { ChartNoAxesColumn, ChevronRight, Check, ChevronDown, ClipboardList, Library, Plus, RefreshCw } from "lucide-react";
import { BidiText } from "./BidiText";
import { LoaderGrid } from "../../ui/LoaderGrid";
import type { LessonSummary } from "../../types";
import type { TeachingLanguage } from "../../../shared/course/teachingLanguage";
import type { LessonChapter } from "../../../shared/practice/courseChapters";
import { coursePath, type LessonRow, type PathEvidence, type PlannedStep } from "./coursePath";
import { CoursePathSummary } from "./CoursePathSummary";

export function LessonPicker({ lessons, upcoming, lessonId, chapterId, onMap, nextBuildStatus, courseTitle, goal, evidence, buildActions, notice, triggerRef,
  open, setOpen, onNext, nextLabel, onOpen, onCourses, onQuiz, onAdd, chapterPractice, onProgress, languageTheme, teachingLanguage = "en",
  activityRevisions = [], revisionBusy, atEnd }: {
  lessons: LessonSummary[]; upcoming: PlannedStep[]; lessonId?: string; chapterId?: string;
  onMap?: () => void;
  goal?: string; evidence?: PathEvidence; atEnd?: boolean;
  nextBuildStatus?: string; courseTitle: string;
  buildActions: { label: string; run: () => Promise<string | undefined> }[];
  notice?: string; onNext?: () => void; nextLabel?: string;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  open: boolean;
  setOpen: (value: boolean) => void;
  onOpen: (id: string) => void; onCourses: () => void;
  onQuiz?: () => void; onAdd?: (chapter?: LessonChapter) => void;
  chapterPractice?: Record<string, { practiceQuestions: number; quizAttempts: number }>;
  onProgress?: () => void;
  languageTheme?: boolean;
  teachingLanguage?: TeachingLanguage;
  activityRevisions?: { title: string; run: () => void }[];
  revisionBusy?: boolean;
}) {
  const persian = teachingLanguage === "fa";
  const label = (english: string, farsi: string) => persian ? farsi : english;
  const nextName = nextLabel ?? label("Next lesson", "درس بعد");
  const notBuilt = label("Not built yet", "هنوز آماده نشده");
  const revise = label("Revise interactive", "بازبینی تعامل");
  const format = new Intl.NumberFormat(teachingLanguage);
  const completedSummary = (done: number, total: number) => persian
    ? `${format.format(done)} از ${format.format(total)} تکمیل شد` : `${done} of ${total} completed`;
  const descriptionId = useId();
  const internalTrigger = useRef<HTMLButtonElement>(null);
  const trigger = triggerRef ?? internalTrigger;
  const navigating = useRef(false);
  const actionAfterClose = useRef<(() => void) | null>(null);
  const [disclosures, setDisclosures] = useState<Record<string, boolean>>({});
  const [pendingAction, setPendingAction] = useState<string>();
  const [actionError, setActionError] = useState("");
  const actionRunning = useRef(false);
  const { rows, chapters: groups, completed } = coursePath(lessons, upcoming, nextBuildStatus);
  const current = rows.find(row => row.id && row.id === lessonId);
  const chaptered = groups.some(group => group.chapter);
  const active = groups.find(group => group.chapter && group.chapter.id === chapterId) ??
    groups.find(group => current && group.rows.includes(current)) ??
    groups.find(group => group.rows.some(row => row.status && row.status !== notBuilt)) ?? groups[0];
  const direction = persian || typeof document !== "undefined" && document.documentElement.dir === "rtl" ? "rtl" : "ltr";

  function choose(id: string) {
    if (id !== lessonId || chapterId || atEnd) { navigating.current = true; onOpen(id); }
  }

  function lessonRow({ id, title, completed, status, number }: LessonRow) {
    return <Dropdown.Item key={number} disabled={!id} aria-current={id && id === lessonId ? "step" : undefined}
      className="lesson-picker-row" onSelect={() => { if (id) choose(id); }}>
      <span className="lesson-step-dot" data-complete={completed || undefined} aria-hidden="true">{completed && <Check size={11} strokeWidth={2.7} />}</span>
      <span className="lesson-step-number" data-wide={rows.length >= 100 || undefined}>{persian ? format.format(number) : String(number).padStart(2, "0")}</span>
      <span className="lesson-picker-row-copy">
        <span dir="auto"><BidiText text={title} /></span>
        {!id && <small className="lesson-picker-row-status">{status ?? notBuilt}</small>}
      </span>
      {completed && <span className="screen-reader-only">{label("Completed", "تکمیل شد")}</span>}
    </Dropdown.Item>;
  }

  async function runBuildAction(name: string, run: () => Promise<string | undefined>) {
    if (actionRunning.current) return;
    actionRunning.current = true;
    setPendingAction(name);
    setActionError("");
    try {
      const message = await run();
      if (message) setActionError(message);
      else setOpen(false);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : label("The build action failed.", "عملیات ساخت انجام نشد."));
    } finally {
      actionRunning.current = false;
      setPendingAction(undefined);
    }
  }

  return <div className="lesson-navigation" data-expanded={open || undefined}><Dropdown.Root dir={direction} open={open} onOpenChange={setOpen}>
    <Dropdown.Trigger ref={trigger} className="lesson-picker-trigger glass-surface" data-glass
      aria-label={label("Choose lesson", "انتخاب درس")}
      aria-describedby={current ? descriptionId : undefined} disabled={!rows.length && !buildActions.length && !notice}>
      {current && <span className="lesson-picker-number" aria-hidden="true" dir="ltr">{persian ? format.format(current.number) : String(current.number).padStart(2, "0")}
        {rows.length > 1 && <span className="lesson-path-total"> / {format.format(rows.length)}</span>}</span>}
      <span className="lesson-picker-titles">
      <span className="lesson-picker-caption" dir="auto"><BidiText text={current?.title ?? label("Lessons", "درس‌ها")} /></span>
      <span className="lesson-picker-course lesson-course-name" dir="auto" data-map={onMap ? "" : undefined}
        title={onMap ? "Full course map" : undefined}
        onPointerDown={onMap ? event=>{event.preventDefault();event.stopPropagation();} : undefined}
        onClick={onMap ? event=>{event.stopPropagation();onMap();} : undefined}><BidiText text={courseTitle} /></span>
      </span>
      <ChevronDown className="lesson-picker-chevron" size={17} aria-hidden="true" />
      {current && <span className="screen-reader-only" id={descriptionId}>{label("Lesson", "درس")} {format.format(current.number)} · {current.title} · {completedSummary(completed, rows.length)}</span>}
    </Dropdown.Trigger>
    <Dropdown.Portal>
      <Dropdown.Content asChild align="start" sideOffset={9} collisionPadding={12} loop onCloseAutoFocus={(event) => {
        if (navigating.current) event.preventDefault();
        navigating.current = false;
        const action = actionAfterClose.current;
        actionAfterClose.current = null;
        if (action) {
          event.preventDefault();
          trigger.current?.focus({ preventScroll: true });
          action();
        }
      }}>
        <div className="lesson-picker-menu glass-surface" aria-label={label("Course lessons", "درس‌های دوره")} lang={teachingLanguage} data-language-menu={languageTheme || undefined}>
          <div className="lesson-picker-scroll">
            <CoursePathSummary title={courseTitle} goal={goal} rows={rows} current={current} chapterId={chapterId}
              completed={completed} summary={completedSummary(completed, rows.length)} evidence={evidence}
              onChoose={choose} format={format} label={label} />
            {onMap && <Dropdown.Item className="lesson-build-action lesson-picker-add" onSelect={() => { actionAfterClose.current = onMap; }}>
              <Library size={17}/>Full course map<ChevronRight size={16}/></Dropdown.Item>}
            {onQuiz && <Dropdown.Item className="lesson-build-action lesson-picker-quiz" onSelect={() => { actionAfterClose.current = onQuiz; }}>
              <ClipboardList size={17} aria-hidden="true" /><span>{label("Create quiz", "ساخت آزمون")}</span><ChevronRight className="course-directional-icon" size={16} aria-hidden="true" />
            </Dropdown.Item>}
            {onProgress && <Dropdown.Item className="lesson-build-action lesson-picker-language-progress lesson-picker-add" onSelect={() => { actionAfterClose.current = onProgress; }}>
              <ChartNoAxesColumn size={17} aria-hidden="true" />{languageTheme ? label("Language progress", "پیشرفت زبان") : label("Programming progress", "پیشرفت برنامه‌نویسی")}
            </Dropdown.Item>}
            {activityRevisions.length === 1 && <Dropdown.Item className="lesson-build-action lesson-picker-add lesson-picker-revision"
              disabled={revisionBusy} onSelect={() => { actionAfterClose.current = activityRevisions[0].run; }}>
              <RefreshCw size={17} aria-hidden="true" />{revise}
            </Dropdown.Item>}
            {activityRevisions.length > 1 && <Dropdown.Sub>
              <Dropdown.SubTrigger className="lesson-build-action lesson-picker-add lesson-picker-revision" disabled={revisionBusy}>
                <RefreshCw size={17} aria-hidden="true" /><span>{revise}</span><ChevronRight className="course-directional-icon" size={16} aria-hidden="true" />
              </Dropdown.SubTrigger>
              <Dropdown.Portal>
                <Dropdown.SubContent className="lesson-create-menu lesson-example-menu glass-surface lesson-revision-menu" aria-label={revise} collisionPadding={12}>
                  {activityRevisions.map(({ title, run }, index) => <Dropdown.Item key={index} onSelect={() => { actionAfterClose.current = run; }}>
                    <span className="lesson-step-number" aria-hidden="true">{format.format(index + 1)}</span>
                    <bdi>{title}</bdi>
                  </Dropdown.Item>)}
                </Dropdown.SubContent>
              </Dropdown.Portal>
            </Dropdown.Sub>}
            <Dropdown.Item className="lesson-build-action lesson-picker-courses" onSelect={() => {
              navigating.current = true;
              onCourses();
            }}><Library size={17} aria-hidden="true" />{label("Browse courses", "مرور دوره‌ها")}</Dropdown.Item>
            {notice && <Dropdown.Label className="lesson-picker-notice" role="status">{notice}</Dropdown.Label>}
            {actionError && <p className="lesson-picker-notice" data-outcome="error" role="alert">{actionError}</p>}
            {buildActions.map(({ label, run }) => <Dropdown.Item key={label} className="lesson-build-action lesson-picker-add"
              aria-disabled={Boolean(pendingAction) || undefined} aria-busy={pendingAction === label || undefined}
              onSelect={event => {
                event.preventDefault();
                void runBuildAction(label, run);
              }}>{label}{pendingAction === label && <LoaderGrid />}</Dropdown.Item>)}
            {!chaptered && onAdd && <Dropdown.Item className="lesson-build-action lesson-picker-add" onSelect={() => { actionAfterClose.current = () => onAdd(); }}>
              <Plus size={17} aria-hidden="true" />{label("Add lesson", "افزودن درس")}
            </Dropdown.Item>}
            {chaptered ? groups.map(({ key, chapter, rows: steps, done }) => {
              const expanded = disclosures[key] ?? active?.key === key;
              const panelId = `${descriptionId}-chapter-${steps[0].number}`;
              const labelId = `${panelId}-label`;
              const planned = steps.filter(step => step.deferredTitle && !step.id && !step.status).length;
              const practice = chapter && chapterPractice?.[chapter.id];
              const addLabel = chapter ? label(`Add lesson to ${chapter.title}`, `افزودن درس به ${chapter.title}`) :
                label("Add lesson", "افزودن درس");
              return <div key={key} className="lesson-picker-chapter">
                <div className="lesson-picker-chapter-header"><Dropdown.Item className="lesson-picker-chapter-toggle" aria-expanded={expanded} aria-controls={panelId}
                  onKeyDown={event => {
                    const forward = direction === "rtl" ? "ArrowLeft" : "ArrowRight";
                    const backward = direction === "rtl" ? "ArrowRight" : "ArrowLeft";
                    if (event.key === forward || event.key === backward) {
                      event.preventDefault();
                      setDisclosures(values => ({ ...values, [key]: event.key === forward }));
                    }
                  }}
                  onSelect={event => {
                    event.preventDefault();
                    setDisclosures(values => ({ ...values, [key]: !expanded }));
                  }}>
                  <ChevronDown size={16} aria-hidden="true" />
                  <span className="lesson-chapter-title"><span id={labelId} dir="auto"><BidiText text={chapter?.title ?? label("Other lessons", "درس‌های دیگر")} /></span>
                    {practice && (practice.practiceQuestions > 0 || practice.quizAttempts > 0) && <small className="lesson-chapter-progress">
                      {[practice.practiceQuestions > 0 && `${practice.practiceQuestions} practiced`, practice.quizAttempts > 0 && `${practice.quizAttempts} ${practice.quizAttempts === 1 ? "quiz" : "quizzes"}`].filter(Boolean).join(" · ")}
                    </small>}
                  </span>
                  <span className="lesson-chapter-progress" dir="ltr" aria-label={completedSummary(done, steps.length)}>{format.format(done)}/{format.format(steps.length)}</span>
                </Dropdown.Item>
                {onAdd && <Dropdown.Item className="lesson-picker-chapter-add" aria-label={addLabel} title={addLabel}
                  disabled={!steps.some(step => step.id)} onSelect={() => { actionAfterClose.current = () => onAdd(chapter); }}>
                  <Plus size={17} aria-hidden="true" />
                </Dropdown.Item>}</div>
                <Dropdown.Group id={panelId} aria-labelledby={labelId} className="lesson-picker-chapter-rows" hidden={!expanded}>
                  {expanded && chapter?.objective && chapter.objective !== chapter.title && chapter.objective !== goal && chapter.objective !== current?.objective &&
                    <Dropdown.Label className="lesson-path-description" dir="auto"><BidiText text={chapter.objective} /></Dropdown.Label>}
                  {expanded && steps.map(step => !step.deferredTitle || step.id || step.status ? lessonRow(step) : null)}
                  {expanded && planned > 0 && <Dropdown.Label className="lesson-path-description">
                    {label(planned === 1 ? "1 lesson planned" : `${planned} lessons planned`, `${format.format(planned)} درس برنامه‌ریزی شده`)}
                  </Dropdown.Label>}
                </Dropdown.Group>
              </div>;
            }) : rows.map(lessonRow)}
          </div>
        </div>
      </Dropdown.Content>
    </Dropdown.Portal>
  </Dropdown.Root>{onNext && <div className="picker-next-slot" inert={open}><button type="button" className="picker-next" aria-label={nextName}
    title={nextName} onClick={onNext}><span>{label("Next", "بعدی")}</span><ChevronRight className="course-directional-icon" aria-hidden="true" /></button></div>}</div>;
}
