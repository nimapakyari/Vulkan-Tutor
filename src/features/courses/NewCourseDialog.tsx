import { DictatedField } from "../study/DictatedField";
import { ArrowLeft, ArrowRight, Clock3, Code2, GitBranch, Languages, ListTree, SlidersHorizontal, Sparkles, Square, Undo2 } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import TextareaAutosize from "react-textarea-autosize";
import type { IntakeQuestion } from "../../../shared/course/learningPreferences";
import type { CourseOptions, CourseOutline } from "../../../shared/contracts/course";
import { resolveTeachingLanguage } from "../../../shared/course/teachingLanguage";
import { courseChapters } from "../../../shared/practice/courseChapters";
import { detectSubjectModule } from "../../../shared/subjectModules/registry";
import { json, post } from "../../app/apiClient";
import "./coursePrompt.css";
import { CourseIntake } from "./CourseIntake";
import { Dialog } from "../../ui/Dialog";
import { CourseOption, CourseOptionsPanel } from "../settings/CourseOptionsPanel";
import { BidiText } from "../study/BidiText";
import { LoaderGrid } from "../../ui/LoaderGrid";
import type { Course } from "../../types";
import type { CoursePlanDraft, PlanRefinement } from "./useCoursePlans";

function referenceDetails(info: NonNullable<CourseOutline["references"]>[number]["discovery"]) {
  if (!info) return null;
  const details = [
    info.updated ? `Updated ${info.updated}` : info.published && `Published ${info.published}`,
    info.pushed && `Last push ${info.pushed}`,
    info.stars && `${info.stars.toLocaleString("en")} GitHub stars`,
    info.points && `${info.points.toLocaleString("en")} Hacker News points`,
  ].filter(Boolean);
  return details.length ? <small>{details.join(" · ")}</small> : null;
}

export function NewCourseDialog({ open, draft, defaults, parents, parentCourseId, initialGoal, onParentChange, onClose, onPreview, onDirect, onApprove, onAfterClose }: {
  open: boolean; draft?: CoursePlanDraft; defaults?: CourseOptions; onClose: () => void; onAfterClose: () => void;
  parents: Course[]; parentCourseId?: string; onParentChange: (id?: string) => void;
  initialGoal?: string;
  onDirect: (goal: string, options: CourseOptions) => Promise<boolean>;
  onPreview: (goal: string, options: CourseOptions, refinement?: PlanRefinement) => Promise<boolean>;
  onApprove: () => Promise<boolean>;
}) {
  const goalId = useId();
  const enhancementStatus = useId();
  const setupFormId = useId();
  const planTip = useId();
  const buildTip = useId();
  const lessonAccordion = useId();
  const [goal, setGoal] = useState(draft?.question ?? initialGoal ?? "");
  const [dictating, setDictating] = useState(false);
  const hasGoal = Boolean(goal.trim());
  const [options, setOptions] = useState<CourseOptions>(draft?.options ?? { ...defaults, live: !defaults?.buildAll && defaults?.live !== false });
  const [promptAction, setPromptAction] = useState<"enhance" | "intake">();
  const [intake, setIntake] = useState<IntakeQuestion[]>();
  const enhancing = promptAction !== undefined;
  const tailoring = promptAction === "intake";
  const [original, setOriginal] = useState<string>();
  const hideTools = !hasGoal && original === undefined;
  const [rewriteError, setRewriteError] = useState("");
  const rewrite = useRef<AbortController | null>(null);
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
  }, [open, showPlan, intake]);

  useLayoutEffect(() => {
    if (!open) setPromptAction(undefined);
    return () => {
      rewrite.current?.abort();
      rewrite.current = null;
    };
  }, [open]);

  function cancelRewrite() {
    rewrite.current?.abort();
    rewrite.current = null;
    setPromptAction(undefined);
  }

  function finishIntake(revised?: string) {
    if (revised && revised !== goal) {
      setOriginal(goal);
      setGoal(revised);
    }
    returnToGoal.current = true;
    setIntake(undefined);
  }

  async function assist(action: "enhance" | "intake") {
    if (rewrite.current || dictating || pending || !hasGoal) return;
    const field = goalField.current;
    const body = field?.closest(".dialog-body");
    if (field && body && field.clientHeight <= body.clientHeight) field.scrollIntoView({ block: "nearest" });
    const controller = new AbortController();
    rewrite.current = controller;
    setPromptAction(action);
    setRewriteError("");
    try {
      const result = await json<{ question: string } | { questions: IntakeQuestion[] }>(`/api/course-prompts/${action}`,
        post({ question: goal, parentCourseId, options }, controller.signal));
      if (controller.signal.aborted) return;
      if ("questions" in result) return setIntake(result.questions);
      setOriginal(goal);
      setGoal(result.question);
      if (goalField.current) goalField.current.scrollTop = 0;
    } catch (reason) {
      if (!controller.signal.aborted) setRewriteError((reason as Error).message);
    } finally {
      if (controller === rewrite.current) {
        rewrite.current = null;
        setPromptAction(undefined);
      }
    }
  }

  function undoEnhancement() {
    if (original === undefined) return;
    setGoal(original);
    setOriginal(undefined);
    setRewriteError("");
    goalField.current?.focus({ preventScroll: true });
  }

  function close() {
    if (pending === "build") return;
    if (intake) return finishIntake();
    onClose();
  }

  async function draftPlan(refinement?: PlanRefinement) {
    if (!hasGoal || dictating || pending || enhancing) return;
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
        <button type="button" className="secondary-button" aria-describedby={planTip} disabled={Boolean(pending) || dictating || enhancing || !hasGoal}
          onClick={() => void draftPlan()}><ListTree size={16} /> Preview plan</button>
        <span role="tooltip" id={planTip}>Review and edit the lesson outline before building.</span>
      </span>}
    <span className="course-action">
      <button type="submit" form={setupFormId} className="primary-button" aria-describedby={buildTip} disabled={Boolean(pending) || dictating || enhancing || !hasGoal}>
        {pending ? <><LoaderGrid />{pending === "build" ? "Queuing…" : "Planning…"}</> : <>Build course <ArrowRight size={16} /></>}
      </button>
      <span role="tooltip" id={buildTip}>{options.buildAll ? "Start writing all lessons in the background." :
        options.live ? "Plan the path and prepare one step at a time." : "Start each chapter when you’re ready."}</span>
    </span>
  </div>;

  return <Dialog title={intake ? "Tailor my course" : showPlan ? "Course plan" : "What would you like to learn?"}
    className={"new-course-dialog" + (showPlan ? " course-plan-dialog" : "")}
    open={open} onClose={close} onAfterClose={onAfterClose} busy={pending === "build"} footer={intake ? undefined : footer} closeLabel={intake ? "Discard answers" : undefined}>
    {open && (intake ? <CourseIntake questions={intake} goal={goal} onReturn={finishIntake} /> : showPlan && outline ? <div className="course-plan ui-panel-arrive">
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
          {!!outline.references?.length && <ul>{outline.references.map(({ title, url, discovery }) =>
            <li key={url}><a href={url} target="_blank" rel="noreferrer">{title}</a>{referenceDetails(discovery)}</li>)}</ul>}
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
        const planned = steps.some(step => !step.deferredTitle) && <ol key={number} className="course-plan-steps" aria-label="Planned lessons">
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
        if (dictating || !instruction.trim() || !canRefine) return;
        void draftPlan({ instruction: instruction.trim(), lessonIndices: wholePlanSelected ? undefined : selected });
      }}>
        <DictatedField label="Dictate plan changes" disabled={Boolean(pending)} onBusyChange={setDictating}>
          <label>What would you like to change?
            <textarea dir="auto" rows={2} maxLength={1800} disabled={Boolean(pending)}
              placeholder="Include a lesson on common mistakes" value={instruction} onChange={(event) => setInstruction(event.target.value)} />
          </label>
        </DictatedField>
        <button type="submit" className="secondary-button" disabled={dictating || !instruction.trim() || !canRefine || Boolean(pending)}>
          {pending === "revision" ? "Revising…" : wholePlanSelected ? "Revise plan" : "Revise selected lessons"}
        </button>
      </form>
      {pending === "revision" && <p className="screen-reader-only" role="status">Revising your learning path</p>}
      {error && <p className="error-text" role="alert">{error}</p>}
    </div> : <form id={setupFormId} className="study-form new-course-form ui-panel-arrive"
      onSubmit={(event) => { event.preventDefault(); if (hasGoal && !dictating && !pending && !enhancing) void onDirect(goal, options).then((ok) => { if (ok) onClose(); }); }}>
      <div className="course-builder-input">
        <div className="course-prompt-editor" data-revised={Boolean(original && !enhancing && !rewriteError) || undefined}>
          <DictatedField label="Dictate course prompt" disabled={Boolean(pending) || enhancing} onBusyChange={setDictating}>
            <label className="prompt-field" htmlFor={goalId}><span className="screen-reader-only">What would you like to learn?</span>
              <TextareaAutosize id={goalId} name="goal" ref={goalField} dir="auto" minRows={2} maxRows={6} maxLength={3500}
                aria-describedby={rewriteError ? enhancementStatus : undefined} data-initial-focus disabled={Boolean(pending)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }}
                placeholder={options.live ? "What should you be able to do by the end?" : "A topic or skill you want to explore"} value={goal} onChange={(event) => {
                  if (rewrite.current) cancelRewrite();
                  setRewriteError("");
                  setGoal(event.target.value);
                }} />
            </label>
          </DictatedField>
        </div>
        <div className="course-prompt-tools" inert={hideTools} aria-hidden={hideTools}>
          <div className="course-prompt-actions" role="group" aria-label="Refine your prompt">
            {(hasGoal || hideTools) && <>
              <button type="button" disabled={dictating || Boolean(pending) || tailoring}
                onClick={enhancing ? cancelRewrite : () => assist("enhance")}>
                {promptAction === "enhance" ? <><Square size={13} fill="currentColor" aria-hidden="true" /> Cancel enhancement</>
                  : <><Sparkles size={16} aria-hidden="true" /> Enhance prompt</>}
              </button>
              <button type="button" disabled={dictating || Boolean(pending) || promptAction === "enhance"}
                onClick={tailoring ? cancelRewrite : () => assist("intake")}>
                {tailoring ? <><Square size={13} fill="currentColor" aria-hidden="true" /> Cancel questions</>
                  : <><SlidersHorizontal size={16} aria-hidden="true" /> Tailor my course <small>5 questions</small></>}
              </button>
            </>}
            {original !== undefined && !enhancing && <button type="button" disabled={dictating || Boolean(pending)}
              className="restore-prompt" onClick={undoEnhancement} aria-label="Restore previous prompt" title="Restore previous prompt">
              <Undo2 size={16} aria-hidden="true" />
            </button>}
          </div>
        </div>
        <span role="status" className="screen-reader-only">{tailoring ? "Preparing questions…" : enhancing ? "Enhancing prompt…" :
          !rewriteError && original !== undefined ? "Prompt updated. Edit it or restore the previous prompt." : ""}</span>
        {rewriteError && <p id={enhancementStatus} className="error-text" role="alert">{rewriteError}</p>}
      </div>
      {options.live && <p className="course-launch-note">Vulkan plans the full course and opens your first live lesson. Continue when you’re ready for the next one.</p>}
      <CourseOptionsPanel detectedMode={detectedMode} options={options} onChange={setOptions}
        linked={Boolean(parentCourseId)} disabled={Boolean(pending) || enhancing}>
        {parents.length > 0 && <CourseOption label="Continue from" icon={GitBranch} className="course-branch-picker"
          value={parentCourseId ?? ""} disabled={Boolean(pending) || enhancing} onChange={(event) => onParentChange(event.currentTarget.value || undefined)}>
          <option value="">Start a separate course</option>
          {parents.map((parent) => <option key={parent.id} value={parent.id} dir="auto">{parent.title}</option>)}
        </CourseOption>}
      </CourseOptionsPanel>
      {pending === "plan" && <p className="screen-reader-only" role="status">Planning your course…</p>}
      {error && <p className="error-text" role="alert">{error}</p>}
    </form>)}
  </Dialog>;
}
