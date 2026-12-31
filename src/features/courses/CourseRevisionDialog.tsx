import { DictatedField } from "../study/DictatedField";
import { revisionDraftKey as draftKey } from "./useCoursePlans";
import { workspaceStorage } from "../../app/workspaceStorage";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { courseRevisionApplySchema, maxRevisionLessons, type CourseRevisionProposal } from "../../../shared/contracts/course";
import { json, post } from "../../app/apiClient";
import type { Course, CourseView } from "../../types";
import { Dialog } from "../../ui/Dialog";
import { LoaderGrid } from "../../ui/LoaderGrid";
import { BidiText } from "../study/BidiText";

function readDraft(id: string) {
  try {
    const saved = JSON.parse(workspaceStorage.getItem(draftKey(id)) ?? "null");
    const parsed = courseRevisionApplySchema.safeParse({ ...saved?.proposal, instruction: saved?.instruction, requestId: saved?.requestId });
    return {
      instruction: typeof saved?.instruction === "string" ? saved.instruction.slice(0, 1800) : "",
      excluded: Array.isArray(saved?.excluded) ? saved.excluded.filter((key: unknown) => typeof key === "string") : [],
      proposal: parsed.success ? { plan: parsed.data.plan, targets: parsed.data.targets } : null,
      requestId: parsed.success ? parsed.data.requestId : "",
    };
  } catch { return { instruction: "", excluded: [], proposal: null, requestId: "" }; }
}

export function CourseRevisionDialog({ course, onlyLesson, open, onClose, onQueued }: {
  onlyLesson?: string; course: Course; open: boolean; onClose: () => void; onQueued: (course: Course) => void;
}) {
  const formId = useId();
  const [saved] = useState(() => readDraft(onlyLesson ? course.id + "/" + onlyLesson : course.id));
  const request = useRef<AbortController>(null);
  const applyId = useRef(saved.requestId);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const prompt = useRef<HTMLTextAreaElement>(null);
  const [instruction, setInstruction] = useState<string>(saved.instruction);
  const [excluded, setExcluded] = useState<string[]>(saved.excluded);
  const [proposal, setProposal] = useState<CourseRevisionProposal | null>(saved.proposal);
  const [pending, setPending] = useState<"preview" | "apply" | null>(null);
  const [error, setError] = useState("");
  const path = "/api/course/" + encodeURIComponent(course.id);
  const query = useQuery({
    queryKey: ["course-revision-source", course.id],
    enabled: open,
    queryFn: ({ signal }) => json<CourseView>(path, { signal }),
  });
  const lessons = query.data?.lessons.filter(lesson => !onlyLesson || lesson.id === onlyLesson).reverse() ?? [];
  const selected = lessons.filter(({ id }) => !excluded.includes(id));

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    try {
      if (instruction.trim()) workspaceStorage.setItem(draftKey(onlyLesson ? course.id + "/" + onlyLesson : course.id), JSON.stringify({ instruction, excluded, proposal, requestId: applyId.current }));
      else workspaceStorage.removeItem(draftKey(onlyLesson ? course.id + "/" + onlyLesson : course.id));
    } catch { /* The revision stays available in this tab. */ }
  }, [course.id, instruction, excluded, proposal]);
  useLayoutEffect(() => {
    if (!open || !proposal || !previewHeading.current) return;
    const body = previewHeading.current.closest(".dialog-body");
    if (body) body.scrollTop = 0;
    previewHeading.current.focus({ preventScroll: true });
  }, [open, proposal]);

  async function preview() {
    if (pending || !instruction.trim() || !selected.length || selected.length > maxRevisionLessons) return;
    const abort = new AbortController();
    request.current = abort;
    setPending("preview");
    setError("");
    try {
      const value = await json<CourseRevisionProposal>(path + "/revisions/preview",
        post({ instruction, lessonIds: selected.map(({ id }) => id) }, abort.signal));
      applyId.current = crypto.randomUUID();
      setProposal(value);
    } catch (failure) {
      if (!abort.signal.aborted) setError((failure as Error).message);
    } finally {
      setPending(null);
      if (request.current === abort) request.current = null;
    }
  }

  async function approve() {
    if (!proposal || pending) return;
    setPending("apply");
    setError("");
    try {
      const { course: queued } = await json<{ course: Course }>(path + "/revisions/apply",
        post({ ...proposal, instruction, requestId: applyId.current }));
      onQueued(queued);
      onClose();
      setProposal(null);
      setInstruction("");
      setExcluded([]);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setPending(null);
    }
  }

  const footer = <div className="dialog-actions">
    <button type="button" className="secondary-button" disabled={pending === "apply"} onClick={() => {
      if (proposal) {
        setProposal(null);
        setError("");
        requestAnimationFrame(() => prompt.current?.focus());
      }
      else onClose();
    }}>{proposal ? <><ArrowLeft size={15} /> Edit request</> : pending === "preview" ? "Continue in background" : "Cancel"}</button>
    {proposal ? <button type="button" className="primary-button" disabled={Boolean(pending)} onClick={() => void approve()}>
      {pending === "apply" ? <><LoaderGrid /> Queuing…</> : <><Check size={16} /> Apply changes</>}
    </button> : <button type="submit" form={formId} className="primary-button" disabled={Boolean(pending) || !instruction.trim() || !selected.length ||
      selected.length > maxRevisionLessons}>
      {pending === "preview" ? <><LoaderGrid /> Reviewing…</> : <>Preview changes <ArrowRight size={16} /></>}
    </button>}
  </div>;

  function close() { if (pending !== "apply") onClose(); }

  return <Dialog title={onlyLesson ? "Edit lesson" : "Revise course"} className="course-revision-dialog" open={open} onClose={close} busy={pending === "apply"} footer={footer}>
    <p className="revision-subject" dir="auto"><BidiText text={course.title} /></p>
    {proposal ? <div className="revision-proposal ui-panel-arrive">
      <h3 tabIndex={-1} ref={previewHeading}>Proposed changes</h3>
      {proposal.plan.title !== course.title && <p className="revision-title-change">New course title <bdi>{proposal.plan.title}</bdi></p>}
      {proposal.plan.goal !== (course.goal || course.title) && <p className="revision-title-change">Course goal <bdi>{proposal.plan.goal}</bdi></p>}
      <ol className="revision-results">
        {proposal.targets.map(({ id }, index) => {
          const original = lessons.find((lesson) => lesson.id === id);
          const revised = proposal.plan.lessons[index];
          return <li key={id}>
            <strong dir="auto"><BidiText text={revised.title} /></strong>
            {original && original.title !== revised.title && <small className="revision-previous" dir="auto">Previously <bdi>{original.title}</bdi></small>}
            <p dir="auto"><BidiText text={revised.objective} /></p>
            {revised.topics?.length ? <ul className="revision-topics">{revised.topics.map((topic, order) => <li key={order} dir="auto">{topic}</li>)}</ul> : null}
            {revised.scenePlan && <p className="revision-scene" dir="auto"><BidiText text={revised.scenePlan.action} /></p>}
          </li>;
        })}
      </ol>
      <p className="revision-note">You can keep studying while the changes are prepared. Your progress and saved notes stay in place.</p>
    </div> : <form id={formId} className="revision-form ui-panel-arrive" onSubmit={(event) => { event.preventDefault(); void preview(); }}>
      <DictatedField label="Dictate course changes" disabled={Boolean(pending)}>
        <label className="prompt-field"><span>What would you like to change?</span>
          <textarea ref={prompt} dir="auto" rows={3} value={instruction} onChange={(event) => setInstruction(event.target.value)}
            disabled={Boolean(pending)} data-initial-focus maxLength={1800} placeholder="Add a worked example, then give me a harder case to try." />
        </label>
      </DictatedField>
      {!query.data && query.isPending ? <p className="inline-status" role="status"><LoaderGrid /> Loading lessons</p> :
        !query.data && query.isError ? <div className="dialog-recovery">
          <p className="error-text" role="alert">Couldn’t load the lessons to revise.</p>
          <button type="button" className="secondary-button" aria-disabled={query.isFetching || undefined}
            onClick={() => { if (!query.isFetching) void query.refetch(); }}>
            {query.isFetching ? "Trying again…" : "Try again"}
          </button>
        </div> : lessons.length === 0 ? <p className="dialog-empty">There are no ready lessons to revise.</p> :
        <fieldset className="revision-lesson-picker" disabled={Boolean(pending)}>
          <legend>Lessons to revise</legend>
          <div className="revision-selection-summary">
            <label><input type="checkbox" checked={selected.length === lessons.length}
              ref={(input) => { if (input) input.indeterminate = selected.length > 0 && selected.length !== lessons.length; }}
              onChange={(event) => setExcluded(event.target.checked ? [] : lessons.map(({ id }) => id))} /> Select all</label>
            <span aria-live="polite">{selected.length > maxRevisionLessons ? `Choose up to ${maxRevisionLessons}` : `${selected.length} of ${lessons.length} selected`}</span>
          </div>
          <ol>
            {lessons.map(({ id, title }, index) => <li key={id}><label>
              <input type="checkbox" checked={!excluded.includes(id)} onChange={(event) => {
                const checked = event.target.checked;
                setExcluded((previous) => checked ? previous.filter((item) => item !== id) : [...previous, id]);
              }} aria-label={`Select lesson ${index + 1}: ${title}`} />
              <span><bdi>{title}</bdi></span>
            </label></li>)}
          </ol>
        </fieldset>}
    </form>}
    {error && <p className="error-text" role="alert">{error}</p>}
  </Dialog>;
}
