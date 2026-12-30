import { useEffect, useState, type RefObject } from "react";
import { workspaceStorage } from "../../app/workspaceStorage";

export const markStyles = ["amber", "mint", "iris", "underline"] as const;
type Style = typeof markStyles[number];
type Mark = { section: string; start: number; end: number; style: Style; quote: string };

export function markOffsets(article: HTMLElement, range: Range) {
  const segments: Omit<Mark, "style">[] = [];
  for (const section of article.querySelectorAll<HTMLElement>("[data-lesson-section]")) {
    if (!range.intersectsNode(section) || !section.dataset.lessonSection) continue;
    const prefix = document.createRange();
    prefix.selectNodeContents(section);
    const text = section.textContent ?? "";
    let start = 0, end = text.length;
    if (section.contains(range.startContainer)) {
      prefix.setEnd(range.startContainer, range.startOffset);
      start = prefix.toString().length;
    }
    if (section.contains(range.endContainer)) {
      prefix.setEnd(range.endContainer, range.endOffset);
      end = prefix.toString().length;
    }
    if (text.slice(start, end).trim()) segments.push({ section: section.dataset.lessonSection, start, end, quote: text.slice(start, end) });
  }
  return segments;
}

export function readLessonMarks(lessonId: string): Mark[] {
  try {
    const saved: Mark[] = JSON.parse(workspaceStorage.getItem("reading-marks/" + lessonId) ?? "[]");
    return saved.filter(mark => markStyles.includes(mark.style) && typeof mark.quote === "string" &&
      typeof mark.section === "string" && Number.isInteger(mark.start) && mark.start >= 0 &&
      mark.end === mark.start + mark.quote.length && mark.end > mark.start);
  } catch { return []; }
}

// Restore only exact ranges. A rewritten lesson should never colour unrelated text.
function locate(section: HTMLElement, mark: Mark) {
  if (section.textContent?.slice(mark.start, mark.end) !== mark.quote) return;
  const nodes = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let offset = 0;
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    const end = offset + (node.nodeValue?.length ?? 0);
    if (offset <= mark.start && mark.start < end) range.setStart(node, mark.start - offset);
    if (mark.end <= end) {
      range.setEnd(node, mark.end - offset);
      return range;
    }
    offset = end;
  }
}

export function useReadingMarks(article: RefObject<HTMLElement | null>, lessonId: string) {
  const key = "reading-marks/" + lessonId;
  const [marks, setMarks] = useState(() => readLessonMarks(lessonId));
  const [failed, setFailed] = useState(false);
  const available = typeof Highlight !== "undefined" && Boolean(CSS.highlights);
  useEffect(() => {
    const root = article.current;
    if (!root || !available || !marks.length) return;
    function paint() {
      const blocks = new Map(Array.from(root!.querySelectorAll<HTMLElement>("[data-lesson-section]"), el => [el.dataset.lessonSection, el]));
      for (const style of markStyles) {
        const highlight = new Highlight();
        for (const mark of marks) {
          const block = blocks.get(mark.section);
          if (!block || mark.style !== style) continue;
          const range = locate(block, mark);
          if (range) highlight.add(range);
        }
        CSS.highlights.set("study-" + style, highlight);
      }
    }
    paint();
    const observer = new MutationObserver(paint);
    observer.observe(root, { subtree: true, childList: true, characterData: true });
    return () => {
      observer.disconnect();
      for (const style of markStyles) CSS.highlights.delete("study-" + style);
    };
  }, [article, available, marks]);

  function apply(segments: ReturnType<typeof markOffsets>, style?: Style) {
    let next = marks.slice();
    for (const segment of segments) {
      const { section, start, end } = segment;
      next = next.flatMap((mark): Mark[] => {
        if (mark.section !== section || mark.end <= start || mark.start >= end ||
            (style && (style === "underline") !== (mark.style === "underline"))) return [mark];
        const keep: Mark[] = [];
        if (mark.start < start) keep.push({ ...mark, end: start, quote: mark.quote.slice(0, start - mark.start) });
        if (mark.end > end) keep.push({ ...mark, start: end, quote: mark.quote.slice(end - mark.start) });
        return keep;
      });
      if (style) next.push({ ...segment, style });
    }
    try {
      if (next.length) workspaceStorage.setItem(key, JSON.stringify(next));
      else workspaceStorage.removeItem(key);
      setFailed(false);
    } catch { setFailed(true); }
    setMarks(next);
  }
  return { apply, available, failed };
}
