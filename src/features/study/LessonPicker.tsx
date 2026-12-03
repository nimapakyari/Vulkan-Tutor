import { useId, useRef, useState } from "react";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { ChevronRight, Check, ChevronDown, Library } from "lucide-react";
import { BidiText } from "./BidiText";
import type { LessonSummary } from "../../types";
import type { LessonChapter } from "../../../shared/practice/courseChapters";

export function LessonPicker({ lessons, upcoming, lessonId, building, courseTitle, buildActions, notice, onNext, nextLabel = "Next lesson", onOpen, onCourses }: {
  lessons: LessonSummary[]; upcoming: { title: string; chapter?: LessonChapter }[]; lessonId?: string;
  building?: { title: string; label: string }; courseTitle: string;
  buildActions: { label: string; run: () => Promise<string | undefined> }[];
  notice?: string; onNext?: () => void; nextLabel?: string;
  onOpen: (id: string) => void; onCourses: () => void;
}) {
  const current = lessons.find(({ id }) => id === lessonId);
  const currentIndex = current ? lessons.length - lessons.indexOf(current) : 0;
  const descriptionId = useId();
  const navigating = useRef(false);
  const [open, setOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState(false);
  const total = lessons.length + upcoming.length;
  const rows = [...lessons.toReversed().map(({ id, title, chapter, completed }) => ({ id, title, chapter, completed })),
    ...(!building ? upcoming.map(({ title, chapter }) => ({ id: undefined, title, chapter, completed: false })) : [])];
  const groups: { chapter?: LessonChapter; rows: ((typeof rows)[number] & { number: number })[] }[] = [];
  rows.forEach((row, index) => {
    const prior = groups.at(-1);
    if (!prior || prior.chapter?.id !== row.chapter?.id) groups.push({ chapter: row.chapter, rows: [] });
    groups.at(-1)!.rows.push({ ...row, number: index + 1 });
  });

  return <div className="lesson-navigation" data-expanded={open || undefined}><Dropdown.Root open={open} onOpenChange={setOpen}>
    <Dropdown.Trigger className="lesson-picker-trigger glass-surface" data-glass aria-label="Choose lesson"
      aria-describedby={current ? descriptionId : undefined} disabled={!total && !building && !buildActions.length && !notice}>
      {currentIndex > 0 && <span className="lesson-picker-number" aria-hidden="true">{String(currentIndex).padStart(2, "0")}</span>}
      <span className="lesson-picker-caption" dir="auto"><BidiText text={current?.title ?? "Lessons"} /></span>
      <span className="lesson-picker-course" dir="auto"><BidiText text={courseTitle} /></span>
      <ChevronDown className="lesson-picker-chevron" size={17} aria-hidden="true" />
      {current && <span className="screen-reader-only" id={descriptionId}>Lesson {currentIndex}: {current.title}</span>}
    </Dropdown.Trigger>
    <Dropdown.Portal>
      <Dropdown.Content asChild align="start" sideOffset={9} collisionPadding={12} loop onCloseAutoFocus={(event) => {
        if (navigating.current) event.preventDefault();
        navigating.current = false;
      }}>
        <div className="lesson-picker-menu glass-surface" aria-label="Course lessons">
          {total > 0 && <Dropdown.Label className="lesson-picker-progress">{lessons.filter(({ completed }) => completed).length} of {total} completed</Dropdown.Label>}
          <Dropdown.Item className="lesson-build-action lesson-picker-courses" onSelect={() => {
            navigating.current = true;
            onCourses();
          }}><Library size={17} aria-hidden="true" />Browse courses</Dropdown.Item>
          {notice && <Dropdown.Label className="lesson-picker-notice">{notice}</Dropdown.Label>}
          {buildActions.map(({ label, run }) => <Dropdown.Item key={label} className="lesson-build-action" disabled={pendingAction}
            onSelect={() => {
              setPendingAction(true);
              void run().finally(() => setPendingAction(false));
            }}>{label}</Dropdown.Item>)}
          {groups.map(({ chapter, rows: steps }) => {
            const completed = steps.filter(step => step.completed).length;
            const labelId = `${descriptionId}-chapter-${steps[0].number}`;
            return <Dropdown.Group key={chapter?.id ?? steps[0].number} aria-labelledby={groups.length > 1 ? labelId : undefined}
              className={groups.length > 1 ? "lesson-picker-chapter" : undefined}>
              {groups.length > 1 && <Dropdown.Label id={labelId} className="lesson-picker-chapter-label" dir="auto">
                <BidiText text={chapter?.title ?? "Other lessons"} />
                {chapter && <span className="lesson-chapter-progress" aria-label={`${completed} of ${chapter.count} completed`}>
                  {completed}/{chapter.count}
                </span>}
              </Dropdown.Label>}
              {steps.map(({ id, title, completed, number }) => <Dropdown.Item key={id ?? number}
                disabled={!id} aria-current={id && id === lessonId ? "step" : undefined} className="lesson-picker-row" onSelect={() => {
                  if (id && id !== lessonId) { navigating.current = true; onOpen(id); }
                }}>
                <span className="lesson-step-dot" data-complete={completed || undefined} aria-hidden="true">{completed && <Check size={11} strokeWidth={2.7} />}</span>
                <span className="lesson-step-number">{String(number).padStart(2, "0")}</span>
                <span dir="auto"><BidiText text={title} /></span>
                {(!id || completed) && <span className="screen-reader-only">{id ? "Completed" : "Not built yet"}</span>}
              </Dropdown.Item>)}
            </Dropdown.Group>;
          })}
          {building && <Dropdown.Item disabled className="lesson-picker-row lesson-building-row">
            <span className="lesson-step-dot" aria-hidden="true" />
            <span className="lesson-building-copy"><span dir="auto"><BidiText text={building.title} /></span>
              <small dir="auto">{building.label}</small></span>
          </Dropdown.Item>}
        </div>
      </Dropdown.Content>
    </Dropdown.Portal>
  </Dropdown.Root>{onNext && <div className="picker-next-slot" inert={open}><button type="button" className="picker-next" aria-label={nextLabel}
    title={nextLabel} onClick={onNext}><span>Next</span><ChevronRight aria-hidden="true" /></button></div>}</div>;
}
