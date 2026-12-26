import { ThemeButton } from "../../ui/WorkspaceTheme";
import { offlinePreview, releaseDownloads } from "../../app/offlinePreview";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { ArrowDownRight, ArrowRight, Check, Ellipsis, GitBranch, Pause, PencilLine, Play, Plus, RotateCcw, Search, Settings2, Trash2, X } from "lucide-react";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { AnimatePresence, LazyMotion, MotionConfig, useIsPresent, useReducedMotion } from "motion/react";
import * as Motion from "motion/react-m";
import type { CourseSubject } from "../../../shared/contracts/course";
import { openFromButton } from "../../ui/Dialog";
import { LoaderGrid } from "../../ui/LoaderGrid";
import type { Course } from "../../types";
import { BidiText } from "../study/BidiText";
import { activeBuild, courseLocked, courseReadyToFinish, pausedBuild, waitingForOpeningChapter } from "./buildRequests";
import { version } from "../../../package.json";
import { DashboardField } from "./DashboardField";
import { courseCover, courseSubject, subjectLabels } from "./courseCover";
import { coursePlanTitle, type CoursePlanDraft } from "./useCoursePlans";
import { SoundButton } from "../../ui/WorkspaceSound";

type LibraryNode = { id: string; title: string; subject: CourseSubject; parent?: string | null } &
  ({ kind: "plan"; draft: CoursePlanDraft } | { kind: "course"; course: Course });

const previewSubjects: Partial<Record<CourseSubject, string>> = {
  engineering: "Software engineering",
  computing: "Programming",
  language: "English",
};

type Actions = {
  onOpen: (id: string) => void;
  onNew: (parent?: string) => void;
  onRevise: (course: Course) => void;
  onOpenPlan: (id: string) => void;
  onDeletePlan: (draft: CoursePlanDraft) => void;
  onDelete: (course: Course) => void;
  onRetry: (id: string) => Promise<string | undefined>;
  onStop: (id: string) => Promise<string | undefined>;
};

function cardId(id: string) { return "library-node-" + id; }

const loadDashboardMotion = () => import("./dashboardMotion").then(({ default: features }) => features);

function CourseCollection({ children, animate, ref }: {
  children: ReactNode; animate: boolean; ref?: Ref<HTMLElement>;
}) {
  const present = useIsPresent();
  return <Motion.section ref={ref} className="library-collection" aria-labelledby="library-collection-title" inert={!present}
    initial={animate ? { opacity: 0 } : false} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    transition={animate ? { duration: .18, delay: present ? .08 : 0, ease: [0.23, 1, 0.32, 1] } : { duration: 0 }}>
    {children}
  </Motion.section>;
}

export function CourseLibrary({ courses, drafts, loading, error, motion, holdEmpty, onSettings, onRetryLibrary, soundEnabled, onToggleSound, ...actions }: Actions & {
  courses: Course[]; drafts: CoursePlanDraft[]; loading: boolean; error: string; motion: boolean; onSettings: () => void;
  holdEmpty: boolean; soundEnabled: boolean; onToggleSound: () => void; onRetryLibrary: () => void;
}) {
  const [search, setSearch] = useState("");
  const searchField = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const recovering = useRef(false);
  const jumpFrame = useRef(0);
  const reduce = useReducedMotion() || !motion;
  const plans = drafts.filter(({ id }) => !courses.some((course) => course.id === id));
  const nodes: LibraryNode[] = [
    ...plans.map((draft): LibraryNode => {
      const title = coursePlanTitle(draft);
      return { kind: "plan", draft, id: draft.id, title, parent: draft.parentCourseId, subject: courseSubject(title, draft.question, draft.outline?.subject) };
    }),
    ...courses.map((course): LibraryNode => ({
      kind: "course", course, id: course.id, title: course.title, parent: course.parentCourseId, subject: courseSubject(course.title, course.goal, course.subject),
    })),
  ];
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const normalise = (value: string) => value.normalize("NFKC").toLocaleLowerCase();
  const term = normalise(search.trim());
  const visible = nodes.filter(({ title, subject, parent }) => [title, subjectLabels[subject], parent && byId.get(parent)?.title]
    .some((value) => value && normalise(value).includes(term)));
  const visibleIds = new Set(visible.map(({ id }) => id));
  const empty = !loading && !error && (holdEmpty || !nodes.length);
  const layout = reduce || loading || error ? undefined : empty ? "empty" : "library";
  const position = layout ? "position" : false;

  useEffect(() => {
    if (empty) setSearch("");
  }, [empty]);
  useEffect(() => {
    if (error || loading || !recovering.current) return;
    recovering.current = false;
    if (document.activeElement === document.body) title.current?.focus({ preventScroll: true });
  }, [error, loading]);
  useEffect(() => () => cancelAnimationFrame(jumpFrame.current), []);

  function jump(id: string) {
    if (!visibleIds.has(id)) setSearch("");
    cancelAnimationFrame(jumpFrame.current);
    jumpFrame.current = requestAnimationFrame(() => {
      const card = document.getElementById(cardId(id));
      card?.scrollIntoView({ block: "center", behavior: reduce ? "instant" : "smooth" });
      card?.querySelector<HTMLElement>(".library-course:not(:disabled), .course-retry, .course-card-more")?.focus({ preventScroll: true });
    });
  }

  return <MotionConfig reducedMotion={reduce ? "always" : "never"} transition={{ layout: { type: "spring", duration: .36, bounce: 0 } }}>
    <LazyMotion features={loadDashboardMotion}>
    <main className="course-library" data-empty={empty || undefined} aria-labelledby="library-title" aria-busy={loading}>
      <ThemeButton />
      <div className="library-hero">
        <DashboardField motion={motion} layout={layout} engaged={Boolean(term)}
          working={plans.some(({ pending }) => Boolean(pending)) || courses.some(({ buildState }) => activeBuild(buildState))} />
        <div className="library-hero-content">
          <div className="library-hero-title">
            <Motion.div className="library-brand" layout={position} layoutDependency={layout}>
              <span className="library-wordmark"><img src="/vulkan-mark.png" width="32" height="32" alt="" />Vulkan</span>
              <small className="workspace-version" aria-label={`Version ${version}`}>{version}</small>
            </Motion.div>
            <Motion.h1 ref={title} id="library-title" tabIndex={-1} layout={position} layoutDependency={layout}>What are you curious about?</Motion.h1>
          </div>
          {offlinePreview && <div className="offline-preview-notice" id="offline-preview-notice">
            <p><strong>Offline demo</strong><span> · Built by <a href="https://github.com/nimapakyari">Nima</a></span></p>
            <p>Explore courses in English, guitar, programming, astronomy, and interactive 3D.</p>
            <p className="offline-preview-source">
              <img src="/github-mark.svg" width="16" height="16" alt="" />
              <span><a href={releaseDownloads}>Download Vulkan on GitHub</a> to create courses with your own AI provider.</span>
            </p>
          </div>}
          <Motion.div className="dashboard-launch" layout={position} layoutDependency={layout}>
            {!offlinePreview && <button className="primary-button new-course dashboard-create" data-control="primary" type="button"
              disabled={loading || Boolean(error)} aria-haspopup="dialog"
              onClick={(event) => openFromButton(event, () => actions.onNew())}><Plus aria-hidden="true" />New course</button>}
            <button className="icon-button dashboard-settings glass-surface" data-control="glass" data-glass type="button"
              aria-label="Settings" title="Settings" aria-haspopup="dialog"
              onClick={(event) => openFromButton(event, onSettings)}><Settings2 aria-hidden="true" /></button>
            <SoundButton enabled={soundEnabled} onClick={onToggleSound} />
          </Motion.div>
        </div>
      </div>
      {error && <div className="library-empty library-recovery">
        <h2>Couldn’t load courses</h2>
        <p role="status">{loading ? "Trying again…" : error}</p>
        <button className="secondary-button" type="button" aria-disabled={loading || undefined} onClick={() => {
          if (loading) return;
          recovering.current = true;
          onRetryLibrary();
        }}>Try again</button>
      </div>}
      {loading && !error ? <div className="library-collection" role="status" aria-label="Loading courses">
        <div className="library-list library-shelf library-loading" aria-hidden="true">
          {[1, 2].map((row) => <div key={row} className="library-placeholder">
            <span className="placeholder-icon" /><span className="placeholder-copy"><i /><i /></span>
          </div>)}
        </div>
      </div> : <AnimatePresence initial={false} mode="popLayout">
        {!empty && (!error || nodes.length > 0) && <CourseCollection key="courses" animate={!reduce}>
        <div className="course-library-toolbar">
          <h2 id="library-collection-title" className="library-shelf-title">{offlinePreview ? "Sample courses" : "Your courses"}</h2>
          <div className="course-search" role="search"><Search size={17} aria-hidden="true" />
            <input type="search" aria-label="Search courses" ref={searchField} dir="auto" placeholder={offlinePreview ? "Search sample courses" : "Search your courses"}
              value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={event => {
                if (event.key === "Escape" && search && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  setSearch("");
                }
              }} />
            {search && <button type="button" className="icon-button" aria-label="Clear search" onClick={() => {
              setSearch("");
              searchField.current?.focus();
            }}><X size={15} /></button>}
          </div>
        </div>
        <ul className="library-shelf">
          {visible.map((node) => <li key={node.id}>
            <LibraryCard node={node} parent={node.parent ? byId.get(node.parent) : undefined} onJump={jump} {...actions} />
          </li>)}
        </ul>
        {!visible.length && <p className="library-search-empty" role="status">No courses match <bdi>{search.trim()}</bdi>.</p>}
        </CourseCollection>}
      </AnimatePresence>}
    </main>
    </LazyMotion>
  </MotionConfig>;
}

function LibraryCard({ node, parent, onJump, onOpen, onNew, onRevise, onOpenPlan, onDeletePlan, onDelete, onRetry, onStop }:
  Actions & { node: LibraryNode; parent?: LibraryNode; onJump: (id: string) => void }) {
  const [pending, setPending] = useState(false);
  const entry = useRef<HTMLButtonElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const menuAction = useRef<(() => void) | null>(null);
  const [error, setError] = useState("");
  const course = node.kind === "course" ? node.course : null;
  const plan = node.kind === "plan" ? node.draft : null;
  const building = activeBuild(course?.buildState);
  const paused = pausedBuild(course?.buildState);
  const waiting = course?.buildState === "waiting";
  const locked = Boolean(course && courseLocked(course));
  const revising = course?.buildKind === "revision";
  const unfinished = Boolean(course?.buildTotal && course.buildState !== "complete" && (course.buildReady ?? 0) < course.buildTotal);
  const phase = plan ? plan.pending === "plan" ? "Planning course" : plan.pending === "revision" ? "Revising plan" :
    plan.pending === "build" ? "Queuing course" : plan.outline ? "Awaiting approval" : "Plan needs attention"
    : building ? revising ? "Revising course" : course?.buildMessage === "Saving your request" ? "Saving your plan"
      : waitingForOpeningChapter(course) ? "Preparing the first chapter" : /practice|interaction/i.test(course?.buildMessage ?? "") ? "Setting up the activity" : locked ? "Writing your first lesson" : "Preparing your next lesson"
      : paused || waiting ? course?.buildMessage || "Build paused" : "";
  const completed = course?.completedLessonCount ?? 0;
  const total = revising ? course?.lessonCount ?? 0 : Math.max(course?.lessonCount ?? 0, course?.buildTotal ?? 0);
  const complete = courseReadyToFinish(course) && completed === course?.lessonCount;
  const emptyAfterLeaving = waiting && !course?.buildChapterMode && (!course?.lessonCount || course.buildSettled === 0);
  const resumeAction = course?.buildState === "failed" ? "Retry build" : "Resume build";

  async function apply(action: typeof onRetry) {
    setPending(true);
    setError("");
    try { setError(await action(node.id) ?? ""); }
    finally { setPending(false); }
  }

  return <article className="library-row" id={cardId(node.id)} data-subject={node.subject} data-course-id={node.id}
    data-language-course={course?.subjectModule?.id === "english" || undefined}
    data-building={building || undefined} data-completed={complete || undefined} data-enterable={!locked || undefined}
    data-plan-phase={plan && (plan.pending ?? (plan.outline ? "approval" : "retry")) || undefined}
    onClick={(event) => {
      if (!locked && !event.defaultPrevented && event.target instanceof Element &&
          event.currentTarget.contains(event.target) && !event.target.closest("a,button,input,select,textarea,[role=menuitem]") &&
          document.getSelection()?.isCollapsed !== false) entry.current?.click();
    }}>
    <div className="course-card-art" aria-hidden="true">
      <img src={courseCover(node.subject)} width="480" height="480" alt="" loading="lazy" decoding="async" />
    </div>
    <div className="course-card-content">
      <div className="course-lineage-slot">{!parent || offlinePreview
        ? <p className="course-preview-subject">{offlinePreview ? previewSubjects[node.subject] ?? subjectLabels[node.subject] : subjectLabels[node.subject]}</p>
        : <button className="course-lineage" type="button" onClick={() => onJump(parent.id)} title={`Continues ${parent.title}`}>
        <ArrowDownRight size={14} aria-hidden="true" /><span>From <bdi>{parent.title}</bdi></span>
      </button>}</div>
      <button ref={entry} type="button" className="library-course" disabled={locked} aria-haspopup={plan ? "dialog" : undefined}
        onClick={(event) => plan ? openFromButton(event, () => onOpenPlan(node.id)) : onOpen(node.id)}>
        <strong dir="auto"><BidiText text={node.title} /></strong>
        <small className={"course-row-status" + (plan ? " plan-row-status" : "")} data-state={course?.buildState ?? undefined}>
          {!error && (building || plan?.pending) && <LoaderGrid />}
          {complete && <Check size={14} aria-hidden="true" />}
          <span className="course-status-copy" role={error ? "alert" : undefined}>
            {error || phase || (complete ? "Completed" : course?.resumeTitle ? <BidiText text={course.resumeTitle} /> : total ? completed ? "Resume course" : "Start course" : "")}
          </span>
        </small>
        <ArrowRight size={17} className="library-chevron" aria-hidden="true" />
      </button>
      <div className="course-card-footer">
        {total > 0 && <div className="course-card-progress">
          <progress className="resume-steps course-row-meter" aria-label="Lessons completed" max={total} value={completed} />
          <span aria-hidden="true">{completed}/{total}</span>
        </div>}
        {!offlinePreview && <div className="course-row-actions">
          {course && (paused || emptyAfterLeaving) && <button type="button" className="icon-button course-retry" title={resumeAction} disabled={pending}
            aria-label={`${resumeAction} for ${node.title}`} onClick={() => void apply(onRetry)}>
            {course.buildState === "failed" ? <RotateCcw size={16} /> : <Play size={16} />}
          </button>}
          {course && (building || (waiting && !emptyAfterLeaving && !course.buildChapterMode)) && <button type="button" className="icon-button" title="Stop build"
            aria-label={`Stop build for ${node.title}`} disabled={pending || !course.buildId || course.buildMessage === "Saving your request"}
            onClick={() => void apply(onStop)}><Pause size={16} /></button>}
          <Dropdown.Root>
            <Dropdown.Trigger ref={menuTrigger} className="icon-button course-card-more"
              data-tooltip="Course actions" aria-label={`Actions for ${node.title}`}><Ellipsis size={18} aria-hidden="true" /></Dropdown.Trigger>
            <Dropdown.Portal>
              <Dropdown.Content className="library-card-menu lesson-create-menu glass-surface" aria-label="Course actions" data-glass
                sideOffset={5} align="end" collisionPadding={12} onCloseAutoFocus={event => {
                  const action = menuAction.current;
                  menuAction.current = null;
                  if (action) {
                    event.preventDefault();
                    menuTrigger.current?.focus({ preventScroll: true });
                    action();
                  }
                }}>
                {course && !locked && course.lessonCount > 0 && <>
                  <Dropdown.Item onSelect={() => { menuAction.current = () => onNew(node.id); }}>
                    <GitBranch size={16} aria-hidden="true" />Create a follow-up course
                  </Dropdown.Item>
                  <Dropdown.Item disabled={building || waiting || (!revising && unfinished)} onSelect={() => {
                    menuAction.current = () => onRevise(course);
                  }}>
                    <PencilLine size={16} aria-hidden="true" />Revise course
                  </Dropdown.Item>
                  <Dropdown.Separator className="library-card-menu-divider" />
                </>}
                <Dropdown.Item data-destructive="" disabled={plan?.pending === "build" || course?.buildMessage === "Saving your request"}
                  onSelect={() => { menuAction.current = () => plan ? onDeletePlan(plan) : course && onDelete(course); }}>
                  <Trash2 size={16} aria-hidden="true" />{plan ? "Discard plan" : "Delete course"}
                </Dropdown.Item>
              </Dropdown.Content>
            </Dropdown.Portal>
          </Dropdown.Root>
        </div>}
      </div>
      {(plan || building) && <span className="screen-reader-only" role="status">{phase}</span>}
    </div>
  </article>;
}
