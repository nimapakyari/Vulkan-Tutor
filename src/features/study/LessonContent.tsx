import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ReadingDirection } from "./bidi";
import type { SaveItemInput } from "../../../shared/contracts/study";
import { englishNotebookKinds, type EnglishNotebookEncounter, type EnglishNotebookKind,
  type EnglishNotebookSave } from "../../../shared/contracts/englishNotebook";
import { SelectionBookmark } from "./SelectionBookmark";
import { lessonPracticeParts, type LessonPracticePart } from "../../../shared/practice/slots";
import { lessonLayout, lessonSections } from "../../../shared/practice/lessonSections";
import { NarrationButton, NarrationLanguage, readNarration } from "./Narration";
import { BidiText } from "./BidiText";
import { LessonGlossary, LessonMarkdown, LessonReferences } from "./Markdown";

import { lessonTaskParts, olderLessonTask } from "../../../shared/practice/lessonTasks";
import { englishLessonParts } from "../../../shared/practice/englishLessonBlocks";
import { EnglishLessonBlock } from "./EnglishLessonBlock";
import { LessonTaskPanel } from "./LessonTaskPanel";
import { courseReferenceSchema, type CourseOutline } from "../../../shared/contracts/course";
import bedroomImage from "../../../shared/practice/assets/the-bedroom.jpg";

type Reference = NonNullable<CourseOutline["references"]>[number];

function ReferenceImage({ reference }: { reference: Reference }) {
  const [unavailable, setUnavailable] = useState(false);
  const image = reference.image;
  if (!image || unavailable) return null;
  return <figure className="lesson-reference-image">
    <img alt={image.alt} src={image.source === "bedroom" ? bedroomImage : image.source} width={image.width} height={image.height}
      loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setUnavailable(true)} />
    <figcaption>{image.alt} <a href={reference.url} target="_blank" rel="noreferrer">{image.credit}</a></figcaption>
  </figure>;
}

function LessonTarget({ target }: { target?: string | null }) {
  useEffect(() => {
    if (!target) return;
    const element = document.getElementById(target);
    if (!element) return;
    const frame = requestAnimationFrame(() => {
      element.scrollIntoView({ block: "start" });
      element.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return null;
}

export function LessonContent({ lessonId, title, body, direction, target, onSave, onQuickSave, onEnglishSave, onEnglishEncounter,
  onReview, practice, visualPractice, openingPractice, references, renderFocusedLayout, teachingLanguage, studyLanguage, programming, completion, heading }: {
  lessonId: string; title: string; body: string; direction: ReadingDirection; heading?: ReactNode; target?: string | null; onSave?: (item: SaveItemInput) => void;
  onQuickSave?: (item: SaveItemInput) => Promise<boolean>; practice?: readonly ReactNode[];
  onEnglishSave?: (item: EnglishNotebookSave) => Promise<boolean>;
  onEnglishEncounter?: (event: EnglishNotebookEncounter) => void;
  onReview?: (prompt: string, draft: string, output: string) => Promise<string | void>;
  visualPractice?: readonly boolean[]; openingPractice?: number; references?: readonly Reference[];
  renderFocusedLayout?: (reading: ReactNode, exercises: ReactNode[]) => ReactNode;
  teachingLanguage?: "en" | "fa";
  studyLanguage?: string;
  programming?: boolean;
  completion?: ReactNode;
}) {

  const focusedIntro = Boolean(renderFocusedLayout);
  const locale = teachingLanguage === "fa" ? "fa-IR" : "en-US";

  const article = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = article.current;
    if (!root || !onEnglishEncounter) return;
    const observer = new IntersectionObserver(records => {
      const entries: EnglishNotebookEncounter["entries"] = [];
      for (const { target, isIntersecting, intersectionRatio } of records) {
        if (!isIntersecting || intersectionRatio < .6 || !(target instanceof HTMLElement)) continue;
        observer.unobserve(target);
        const { englishTarget: text, englishKind: kind } = target.dataset;
        if (text && /\p{L}/u.test(text) && englishNotebookKinds.includes(kind as EnglishNotebookKind)) {
          entries.push({ text, kind: kind as EnglishNotebookKind,
            blockId: target.closest<HTMLElement>("[data-lesson-section]")?.dataset.lessonSection });
        }
      }
      for (let offset = 0; offset < entries.length; offset += 20) {
        onEnglishEncounter({ lessonId, entries: entries.slice(offset, offset + 20) });
      }
    }, { root: root.closest(".lesson-pane"), threshold: .6 });
    root.querySelectorAll("[data-english-target]").forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, [body, lessonId, onEnglishEncounter]);
  const openingTitle = /^(?:[ \t]*\r?\n)* {0,3}#[ \t]+(.+?)[ \t]*#*[ \t]*(?:\r?\n|$)/.exec(body);
  const reading = openingTitle?.[1].trim().normalize("NFKC") === title.trim().normalize("NFKC")
    ? body.slice(openingTitle[0].length) : body;
  const sections = lessonSections(reading).map((section, index) => {
    const first = index === 0;
    const markdown = first && section.title.normalize("NFKC") === title.normalize("NFKC")
      ? section.body.replace(/^.*\r?\n+/, "") : section.body;
    const layout = lessonLayout(markdown).map((part) => "columns" in part
      ? { columns: part.columns.map(lessonPracticeParts) }
      : { flow: lessonPracticeParts(part.body) });
    const opening = layout[0]?.flow;
    const lead = opening?.[0];
    if (first && openingPractice !== undefined && opening && lead && "body" in lead &&
        !lessonTaskParts(lead.body).some(piece => "kind" in piece) && !englishLessonParts(lead.body).some(piece => "kind" in piece)) {
      const preamble = /^(?:\s*<!-- any:tts[^\r\n]*-->\s*)/u.exec(lead.body)?.[0].length ?? 0;
      const separator = /\r?\n[ \t]*\r?\n/.exec(lead.body.slice(preamble));
      const at = separator ? preamble + separator.index : lead.body.length;
      const remaining = lead.body.slice(at).trimStart();
      opening.splice(0, 1, { body: lead.body.slice(0, at) }, { practiceIndex: openingPractice },
        ...(remaining ? [{ body: remaining }] : []));
    }
    const parts = focusedIntro ? layout.flatMap(part => part.columns?.flat() ?? part.flow ?? []) : [];
    const usesActivityColumn = parts.some(part => "practiceIndex" in part);
    const activityOnly = usesActivityColumn && parts.every(part => !("body" in part) ||
      Boolean(section.title && /^#{2,3}[ \t]+[^\n]+$/.test(part.body.trim())));
    const legacy = usesActivityColumn ? undefined : olderLessonTask(markdown, section.title || title);
    return { ...section, layout, legacy, activityOnly };
  });
  const anchors = sections.flatMap(({ layout }) => layout.flatMap((part) =>
    part.columns?.flat() ?? part.flow ?? [])).filter((part) => "practiceIndex" in part);
  const numberedSlots = new Set(anchors.map(({ practiceIndex }) => practiceIndex));
  const practiceIndices = [...(practice?.keys() ?? [])];
  const unnumberedSlots = practiceIndices.filter(index => !numberedSlots.has(index));
  const anchoredOrder = anchors.flatMap(({ practiceIndex }) => practiceIndex === null ? unnumberedSlots : [practiceIndex]);
  const practiceOrder = new Set([...anchoredOrder, ...practiceIndices]);
  const primaryVisuals = new Set([...practiceOrder].filter(index => practice?.[index] && visualPractice?.[index]).slice(0, 2));
  const primaryVisualOrder = [...primaryVisuals].join(",");
  const isCode = (kind: string) => kind === "javascript" || kind === "python" || kind === "code";
  const codeColumn = programming && primaryVisuals.size === 0 && sections.some(({ layout }) => layout.some(part =>
    (part.columns?.flat() ?? part.flow ?? []).some(piece => "body" in piece &&
      lessonTaskParts(piece.body).some(task => "kind" in task && isCode(task.kind)))));
  const hasCompletion = Boolean(completion);
  useLayoutEffect(() => {
    const layout = article.current;
    if (!layout || (!primaryVisualOrder && !codeColumn)) return;
    const slots = [...layout.querySelectorAll<HTMLElement>("[data-primary-visual]")];
    const tail = layout.querySelector<HTMLElement>("[data-lesson-completion]");
    const stackVisuals = () => {
      const gap = Number.parseFloat(getComputedStyle(layout).getPropertyValue("--lesson-visual-gap")) || 0;
      const heights = slots.map(slot => slot.getBoundingClientRect().height);
      const tailHeight = tail?.getBoundingClientRect().height ?? 0;
      let offset = 0;
      for (const [index, slot] of slots.entries()) {
        if (index > 0) offset += gap;
        slot.style.setProperty("--lesson-visual-offset", `${offset}px`);
        offset += heights[index];
      }
      layout.style.setProperty("--lesson-visual-height", `${offset}px`);
      if (tail) layout.style.setProperty("--lesson-tail-height", `${gap + tailHeight}px`);
    };
    stackVisuals();
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(stackVisuals);
    });
    slots.forEach(slot => observer.observe(slot));
    if (tail) observer.observe(tail);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      layout.style.removeProperty("--lesson-visual-height");
      layout.style.removeProperty("--lesson-tail-height");
      slots.forEach(slot => slot.style.removeProperty("--lesson-visual-offset"));
    };
  }, [body, lessonId, primaryVisualOrder, codeColumn, hasCompletion]);
  const jumpSections = (practice?.length ?? 0) >= 8 ? sections.filter(({ title }) => title) : [];
  const shown = new Set<number>();
  const renderPractice = (requested: number | null, remaining = false, compact = false) => practice?.flatMap((activity, index) => {
    if (!activity || shown.has(index) || (requested === null ? (!remaining && numberedSlots.has(index)) : requested !== index)) return [];
    shown.add(index);
    return [<div key={index} className="lesson-inline-slot" data-compact={compact || undefined}
      data-primary-visual={primaryVisuals.has(index) || undefined}>{activity}</div>];
  }) ?? [];

  const seenPrompts = new Map<string, number>();
  const supplemental: ReactNode[] = [];
  const photo = references?.flatMap(reference => {
    const item = courseReferenceSchema.safeParse(reference);
    return item.success && item.data.image ? [item.data] : [];
  })[0];
  let photoShown = false;
  let codePlaced = false;
  function renderFlow(parts: LessonPracticePart[], scope: string, blockId: string) {
    const items: ReactNode[] = [];
    for (let index = 0; index < parts.length; index++) {
      const part = parts[index];
      if ("body" in part) {
        const fragments = lessonTaskParts(part.body);
        const hasSupplemental = focusedIntro && fragments.some(fragment => "kind" in fragment);
        fragments.forEach((piece, n) => {
          const slot = scope + "/" + index + "/" + n;
          if ("body" in piece) {
            if (hasSupplemental &&
                /^#{2,3}\s+(?:exercise|practice|your turn)\s*$/iu.test(piece.body.trim())) return;
            englishLessonParts(piece.body).forEach((part, blockIndex) => {
              const key = `${slot}/${blockIndex}`;
              if (!("body" in part)) {
                items.push(<EnglishLessonBlock key={key} block={part} studyLanguage={studyLanguage} onSave={onEnglishSave && ((text, note) =>
                  onEnglishSave({ lessonId, blockId, kind: "pattern", text, note }))} />);
                return;
              }
              const marker = /^\s*<!-- any:reference-image -->\s*$/m.exec(part.body);
              if (photo && marker && !photoShown) {
                photoShown = true;
                items.push(<Fragment key={key}>
                  <LessonMarkdown body={part.body.slice(0, marker.index)} direction={direction} />
                  <ReferenceImage key={photo.url} reference={photo} />
                  <LessonMarkdown body={part.body.slice(marker.index + marker[0].length)} direction={direction} />
                </Fragment>);
              } else if (part.body.trim()) items.push(<LessonMarkdown key={key} body={part.body} direction={direction} />);
            });
            return;
          }
          // Inserting an adjacent scene after generation must not move the learner's saved draft.
          let hash = 0;
          for (const char of piece.kind + piece.prompt) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
          const signature = hash.toString(36);
          const occurrence = seenPrompts.get(signature) ?? 0;
          seenPrompts.set(signature, occurrence + 1);
          const stable = signature + "/" + occurrence;
          const panel = <LessonTaskPanel onReview={onReview} key={lessonId + stable} lessonId={lessonId} slot={stable}
            previousSlot={slot} task={piece} inlineFeedback={focusedIntro} teachingLanguage={teachingLanguage} studyLanguage={studyLanguage} />;
          if (codeColumn && !codePlaced && isCode(piece.kind)) {
            codePlaced = true;
            items.push(<div key={stable} className="lesson-inline-slot" data-primary-visual>{panel}</div>);
          } else (focusedIntro ? supplemental : items).push(panel);
        });
        continue;
      }
      const start = index;
      const activity = renderPractice(part.practiceIndex, false, part.compact);
      while (index + 1 < parts.length) {
        const next = parts[index + 1];
        if ("body" in next) break;
        index++;
        activity.push(...renderPractice(next.practiceIndex, false, next.compact));
      }
      if (activity.length) items.push(<div key={start} className="lesson-exercise" data-multiple={activity.length > 1 || undefined}>
        {activity}
      </div>);
    }
    return items;
  }

  const content = sections.map((section, sectionIndex) => {
    if (section.activityOnly) return null;
    const legacy = section.legacy && <details className="section-practice" key={section.id + "/practice"}>
      <summary>Practise this section</summary>
      <LessonTaskPanel onReview={onReview} lessonId={lessonId} slot={section.id + "/practice"} task={section.legacy}
        inlineFeedback={focusedIntro} teachingLanguage={teachingLanguage} studyLanguage={studyLanguage} />
    </details>;
    if (focusedIntro && legacy) supplemental.push(legacy);
    return <section key={section.id} id={lessonId + "-" + section.id} data-lesson-section={section.id} tabIndex={-1}>
      <LessonGlossary value={onEnglishSave ? { englishNotebook: true,
        save: (text, _category, kind, note) => onEnglishSave({ lessonId, text, kind, note, blockId: section.id }) } :
        onQuickSave && { save: (excerpt, category, _kind, note) => onQuickSave({ lessonId, kind: "quote", excerpt, category, note,
          blockId: section.id, heading: section.title || title }) }}>
      {section.layout.map((part, partIndex) => part.columns ?
        <div key={partIndex} className="lesson-columns">
          {part.columns.map((column, index) => <div className="lesson-column" key={index}>{renderFlow(column, section.id + "/" + partIndex + "/" + index, section.id)}</div>)}
        </div> : <Fragment key={partIndex}>{renderFlow(part.flow, section.id + "/" + partIndex, section.id)}</Fragment>)}
      {!focusedIntro && legacy}
      </LessonGlossary>
      {!anchors.length && sectionIndex === 0 && renderPractice(null)}
    </section>;
  });
  const articleNode = <article className="lesson-copy lesson-layout"
    data-two-column={primaryVisuals.size > 0 || codeColumn || undefined} data-focused-intro={focusedIntro || undefined} dir={direction} ref={article}>
    {heading}
    <LessonTarget key={`target:${lessonId}`} target={target} />
    <div className="lesson-narration-header"><NarrationButton label={teachingLanguage === "fa" ? "خواندن کل درس" : "Read entire lesson"}
      content={() => {
        const parts = readNarration(article.current);
        return parts.length ? parts : [{ text: title, language: locale }];
      }} /></div>
    {jumpSections.length > 1 && <nav className="lesson-section-jumps" aria-label="Sections in this lesson">
      {jumpSections.map((section) => <a key={section.id} href={`#${lessonId}-${section.id}`} dir="auto">
        <BidiText text={section.title} />
      </a>)}
    </nav>}
    {content}
    {renderPractice(null, true)}
    {completion && <div data-lesson-completion>{completion}</div>}
    {onSave && <SelectionBookmark key={`bookmark:${lessonId}`} article={article} lessonId={lessonId} onSave={onSave}
      onQuickSave={onQuickSave} onEnglishSave={onEnglishSave} />}
  </article>;
  return <LessonReferences value={references?.map(({ url }) => url) ?? []}>
    <NarrationLanguage value={locale}>{renderFocusedLayout ? renderFocusedLayout(articleNode, supplemental) : articleNode}</NarrationLanguage>
  </LessonReferences>;
}
