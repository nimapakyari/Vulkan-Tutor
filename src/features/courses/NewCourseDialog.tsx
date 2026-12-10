import { ArrowLeft, ArrowRight, Clock3, Code2, GitBranch, Languages, ListTree } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import TextareaAutosize from "react-textarea-autosize";
import type { CourseOptions } from "../../../shared/contracts/course";
import { resolveTeachingLanguage } from "../../../shared/course/teachingLanguage";
import { courseChapters } from "../../../shared/practice/courseChapters";
import { detectSubjectModule } from "../../../shared/subjectModules/registry";
import { Dialog } from "../../ui/Dialog";
import { CourseOption, CourseOptionsPanel } from "../settings/CourseOptionsPanel";
import { BidiText } from "../study/BidiText";
import { LoaderGrid } from "../../ui/LoaderGrid";
import type { Course } from "../../types";
import type { CoursePlanDraft, PlanRefinement } from "./useCoursePlans";

export function NewCourseDialog({ open, draft, defaults, parents, parentCourseId, initialGoal, onParentChange, onClose, onPreview, onDirect, onApprove, onAfterClose }: {
  open: boolean; draft?: CoursePlanDraft; defaults?: CourseOptions; onClose: () => void; onAfterClose: () => void;
  parents: Course[]; parentCourseId?: string; onParentChange: (id?: string) => void;
  initialGoal?: string;
  onDirect: (goal: string, options: CourseOptions) => Promise<boolean>;
  onPreview: (goal: string, options: CourseOptions, refinement?: PlanRefinement) => Promise<boolean>;
  onApprove: () => Promise<boolean>;
}) {
  const goalId = useId();
  const setupFormId = useId();
  const planTip = useId();
  const buildTip = useId();
  const lessonAccordion = useId();
  const [goal, setGoal] = useState(draft?.question ?? initialGoal ?? "");
  const [options, setOptions] = useState<CourseOptions>(draft?.options ?? defaults ?? {});
  const [editingSetup, setEditingSetup] = useState(false);
  const [excluded, setExcluded] = useState<number[]>([]);
  const [instruction, setInstruction] = useState("");
  const { outline, pending, error } = draft ?? {};
  const showPlan = Boolean(outline && !editingSetup);
  const planHeading = useRef<HTMLHeadingElement>(null);
  const goalField = useRef<HTMLTextAreaElement>(null);
  const returnToGoal = useRef(false);
  const suggestedProfile = detectSubjectModule(goal);
  const detectedMode = suggestedProfile?.id === "programming" ? "Programming" : suggestedProfile?.id === "english"
    ? suggestedProfile.targetLanguage && suggestedProfile.targetLanguage !== "en" ? "Language learning" : "English learning" : undefined;
  const englishPlan = outline?.subjectModule?.id === "english" ? outline.subjectModule : undefined;
  const count = outline?.lessons.length ?? 0;
  const chapters = outline ? courseChapters(outline) : [];
  const selectable = outline?.lessons.flatMap((lesson, index) => lesson.deferredTitle ? [] : [index]) ?? [];
  const selected = selectable.filter(index => !excluded.includes(index));
  const wholePlanSelected = selected.length === selectable.length;
  const canRefine = wholePlanSelected || selected.length > 0;
  const parentTitle = parents.find((parent) => parent.id === parentCourseId)?.title;
  const minutes = outline?.lessons.every((lesson) => lesson.minutes) ?
    outline.lessons.reduce((total, lesson) => total + (lesson.minutes ?? 0), 0) : 0;

  useLayoutEffect(() => {
    if (!open) return;
    const target = showPlan ? planHeading.current : returnToGoal.current ? goalField.current : null;
    returnToGoal.current = false;
    if (!target) return;
    const body = target.closest(".dialog-body");
    if (body) body.scrollTop = 0;
    target.focus({ preventScroll: true });
  }, [open, showPlan]);

  function close() {
    if (pending === "build") return;
    onClose();
  }

  async function draftPlan(refinement?: PlanRefinement) {
    if (!goal.trim() || pending) return;
    if (!refinement) setEditingSetup(false);
    if (!await onPreview(goal, options, refinement)) return;
    if (!refinement?.lessonIndices) setExcluded([]);
    setInstruction("");
  }

  async function build() {
    if (!outline || pending) return;
    if (await onApprove()) onClose();
  }

  function changeSetup() {
    returnToGoal.current = true;
    setEditingSetup(true);
  }

  const footer = showPlan && outline ? <div className="dialog-actions course-plan-actions">
    {pending === "revision" ? <button type="button" className="secondary-button" onClick={close}>Continue in background</button> :
      <button type="button" className="secondary-button" disabled={Boolean(pending)} onClick={changeSetup}><ArrowLeft size={16} /> Course setup</button>}
    <button type="button" className="primary-button" disabled={Boolean(pending)} onClick={() => void build()}>
      {pending === "build" ? "Queuing course…" : "Build course"}
    </button>
  </div> : <div className="dialog-actions course-start-actions">
    {pending === "plan" ? <button type="button" className="secondary-button" onClick={close}>Continue in background</button> :
      <span className="course-action">
        <button type="button" className="secondary-button" aria-describedby={planTip} disabled={Boolean(pending) || !goal.trim()}
          onClick={() => void draftPlan()}><ListTree size={16} /> Preview plan</button>
        <span role="tooltip" id={planTip}>Review and edit the lesson outline before building.</span>
      </span>}
    <span className="course-action">
      <button type="submit" form={setupFormId} className="primary-button" aria-describedby={buildTip} disabled={Boolean(pending) || !goal.trim()}>
        {pending ? <><LoaderGrid />{pending === "build" ? "Queuing…" : "Planning…"}</> : <>Build course <ArrowRight size={16} /></>}
      </button>
      <span role="tooltip" id={buildTip}>{options.buildAll ? "Start writing all lessons in the background." :
        "Plan the course so you can start each chapter when you’re ready."}</span>
    </span>
  </div>;

  return <Dialog title={showPlan ? "Course plan" : "What would you like to learn?"}
    className={"new-course-dialog" + (showPlan ? " course-plan-dialog" : "")}
    open={open} onClose={close} onAfterClose={onAfterClose} busy={pending === "build"} footer={footer}>
    {open && (showPlan && outline ? <div className="course-plan ui-panel-arrive">
      <div className="course-plan-heading">
        {parentTitle && <p className="course-builder-lineage"><GitBranch size={16} />Continues <bdi>{parentTitle}</bdi></p>}
        <h3 dir="auto" tabIndex={-1} ref={planHeading}><BidiText text={outline.title} /></h3>
        <p dir="auto"><BidiText text={outline.goal} /></p>
        <div className="course-plan-meta">
          {outline.subjectModule?.id === "programming" && <span><Code2 size={15} aria-hidden="true" /> Programming</span>}
          {englishPlan && <span><Languages size={15} aria-hidden="true" />
            {englishPlan.targetLanguage && englishPlan.targetLanguage !== "en" ? "Language learning" :
              englishPlan.track === "ielts-academic" ? "IELTS Academic" : englishPlan.examVariant ? "IELTS General Training" : "English learning"}
          </span>}
          {!outline.subjectModule && options.subjectMode === "general" && <span>General course</span>}
          <span><Languages size={15} aria-hidden="true" />
            {(outline.language ?? resolveTeachingLanguage(goal, options.language)) === "fa" ? "Taught in Persian" : "Taught in English"}
          </span>
          <span>{outline.lessons.length} {outline.lessons.length === 1 ? "lesson" : "lessons"}</span>
          {chapters.length > 1 && <span>{chapters.length} chapters</span>}
          {minutes > 0 && <span><Clock3 size={15} aria-hidden="true" /> About {minutes} min</span>}
        </div>
        {(Boolean(outline.references?.length) || Boolean(outline.research?.unavailable?.length)) &&
          <details className="plan-references"><summary>Course references</summary>
          {!!outline.references?.length && <ul>{outline.references.map(({ title, url }) =>
            <li key={url}><a href={url} target="_blank" rel="noreferrer">{title}</a></li>)}</ul>}
          {!!outline.research?.unavailable?.length && <p>Couldn’t read {outline.research.unavailable.join(", ")}.</p>}
        </details>}
      </div>
      {selectable.length > 0 && <div className="plan-selection-bar">
        <label className="plan-choice"><input type="checkbox" checked={wholePlanSelected}
          ref={(node) => { if (node) node.indeterminate = selected.length > 0 && !wholePlanSelected; }}
          disabled={Boolean(pending)} onChange={() => setExcluded(wholePlanSelected ? selectable : [])} />
          Select all
        </label>
        <span aria-live="polite">{wholePlanSelected ? "All listed lessons selected" : `${selected.length} of ${selectable.length} selected`}</span>
      </div>}
      <div className="course-plan-lessons">
      {chapters.map(({ number, title, objective, start, end, lessonCount }) => {
        const steps = outline.lessons.slice(start, end);
        const planned = steps.some(step => !step.deferredTitle) && <ol className="course-plan-steps" aria-label="Planned lessons">
        {steps.map((step, position) => {
          const index = start + position;
          if (step.deferredTitle) return null;
          const activities = step.scenePlan?.count ?? 1;
          return <li key={index}>
          <label className="plan-lesson-pick">
            <input className="plan-lesson-check" type="checkbox" aria-label={`Select lesson ${index + 1}: ${step.title}`}
              checked={!excluded.includes(index)} disabled={Boolean(pending)} onChange={(event) => {
                const checked = event.currentTarget.checked;
                setExcluded((previous) => checked ? previous.filter((item) => item !== index) : [...previous, index]);
              }} />
          </label>
          {step.deferred ? <div className="plan-deferred-lesson">
            <span className="plan-lesson-number" aria-hidden="true">{index + 1}</span>
            <bdi><BidiText text={step.title} /></bdi>
          </div> : <details name={lessonAccordion}>
            <summary><span className="plan-lesson-number" aria-hidden="true">{index + 1}</span><span dir="auto"><BidiText text={step.title} /></span>{step.minutes && <small>{step.minutes} min</small>}</summary>
            <div className="course-plan-detail">
              <p dir="auto"><BidiText text={step.objective} /></p>
              {step.topics?.length ? <ul>{step.topics.map((topic, topicIndex) => <li key={topicIndex} dir="auto"><BidiText text={topic} /></li>)}</ul> : null}
              {step.learning?.languageTargets && <ul className="plan-scene-items" aria-label="Vocabulary and structures">
                {step.learning.languageTargets.map((target) => <li key={target} dir="auto"><BidiText text={target} /></li>)}
              </ul>}
              {step.scenePlan ? <>
                {activities > 1 && <p className="plan-activity-count" dir="ltr" lang="en">
                  {`${activities} activities in this lesson`}</p>}
                {(step.scenePlan.sceneSlots ?? [step.scenePlan]).map(({ action, observation }) => <dl key={action} className="plan-scene" dir="ltr">
                  <div><dt>Try</dt><dd dir="auto"><BidiText text={action} /></dd></div>
                  <div><dt>Notice</dt><dd dir="auto"><BidiText text={observation} /></dd></div>
                </dl>)}
                {step.scenePlan.items && <ul className="plan-scene-items" aria-label="Activity topics">
                  {step.scenePlan.items.map((item, itemIndex) => <li key={itemIndex} dir="auto"><BidiText text={item} /></li>)}
                </ul>}
                {step.scenePlan.groups && <ul className="plan-scene-items" aria-label="Language practice groups">
                  {step.scenePlan.groups.map((group, groupIndex) => <li key={groupIndex} dir="auto"><BidiText text={group.join(" · ")} /></li>)}
                </ul>}
              </> : step.practiceBrief && <p><strong>Try it</strong> <bdi>{step.practiceBrief}</bdi></p>}
            </div>
          </details>}
        </li>;
        })}
      </ol>;
      return chapters.length === 1 ? planned : <details key={number} className="course-plan-chapter" open={number === 1}>
        <summary><bdi><BidiText text={title} /></bdi><small>{lessonCount} {lessonCount === 1 ? "lesson" : "lessons"}</small></summary>
        <p dir="auto"><BidiText text={objective} /></p>
        {planned}
      </details>;
      })}
      </div>
      <form className="study-form course-plan-revision" onSubmit={(event) => {
        event.preventDefault();
        if (!instruction.trim() || !canRefine) return;
        void draftPlan({ instruction: instruction.trim(), lessonIndices: wholePlanSelected ? undefined : selected });
      }}>
        <label>What would you like to change?
          <textarea dir="auto" rows={2} maxLength={1800} disabled={Boolean(pending)}
            placeholder="Include a lesson on common mistakes" value={instruction} onChange={(event) => setInstruction(event.target.value)} />
        </label>
        <button type="submit" className="secondary-button" disabled={!instruction.trim() || !canRefine || Boolean(pending)}>
          {pending === "revision" ? "Revising…" : wholePlanSelected ? "Revise plan" : "Revise selected lessons"}
        </button>
      </form>
      {pending === "revision" && <p className="screen-reader-only" role="status">Revising your learning path</p>}
      {error && <p className="error-text" role="alert">{error}</p>}
    </div> : <form id={setupFormId} className="study-form new-course-form ui-panel-arrive"
      onSubmit={(event) => { event.preventDefault(); if (goal.trim() && !pending) void onDirect(goal, options).then((ok) => { if (ok) onClose(); }); }}>
      <div className="course-builder-input">
        <label className="prompt-field" htmlFor={goalId}><span className="screen-reader-only">What would you like to learn?</span>
          <TextareaAutosize id={goalId} name="goal" ref={goalField} dir="auto" minRows={2} maxRows={4} maxLength={3500} data-initial-focus disabled={Boolean(pending)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }}
            placeholder="A topic or skill you want to explore" value={goal} onChange={(event) => setGoal(event.target.value)} />
        </label>
      </div>
      {parents.length > 0 && <CourseOption label="Continue from" icon={GitBranch} className="course-branch-picker"
        value={parentCourseId ?? ""} disabled={Boolean(pending)} onChange={(event) => onParentChange(event.currentTarget.value || undefined)}>
        <option value="">Start a separate course</option>
        {parents.map((parent) => <option key={parent.id} value={parent.id} dir="auto">{parent.title}</option>)}
      </CourseOption>}
      <CourseOptionsPanel showTeachingLanguage detectedMode={detectedMode} options={options} onChange={setOptions} disabled={Boolean(pending)} />
      {pending === "plan" && <p className="screen-reader-only" role="status">Planning your course…</p>}
      {error && <p className="error-text" role="alert">{error}</p>}
    </form>)}
  </Dialog>;
}
