import { Bookmark, Ellipsis } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useEffectEvent, useState, type RefObject } from "react";
import type { SaveItemInput, SavedCategory } from "../../../shared/contracts/study";

type BookmarkPosition = { blockId: string; text: string; left: number; top: number; category: SavedCategory };

function readSelection(article: HTMLElement): BookmarkPosition | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!article.contains(range.startContainer) || !article.contains(range.endContainer)) return null;
  const origin = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
  const section = origin?.closest<HTMLElement>("[data-lesson-section]");
  const text = selection.toString().trim().slice(0, 8000);
  const bounds = range.getBoundingClientRect();
  if (!section?.dataset.lessonSection || !text || !bounds.width || !bounds.height) return null;

  const pane = article.closest(".lesson-pane")?.getBoundingClientRect();
  const headerBottom = document.querySelector(".top-bar")?.getBoundingClientRect().bottom ?? 0;
  const topLimit = Math.max(pane?.top ?? 0, headerBottom, window.visualViewport?.offsetTop ?? 0);
  const bottomLimit = Math.min(pane?.bottom ?? innerHeight, (window.visualViewport?.offsetTop ?? 0) + (window.visualViewport?.height ?? innerHeight));
  if (bounds.bottom <= topLimit || bounds.top >= bottomLimit) return null;
  const left = Math.min(innerWidth - 76, Math.max(76, bounds.left + bounds.width / 2));
  const above = bounds.top - 58;
  const top = above >= topLimit ? above : Math.min(bottomLimit - 50, bounds.bottom + 8);
  const example = origin?.closest("mark,code");
  const category = example && text.length < 110 && /\p{L}{2}/u.test(text)
    ? /^\p{L}+(?:['’\-]\p{L}+)*$/u.test(text) ? "vocabulary" : "structure" : "note";
  return { blockId: section.dataset.lessonSection, text, left, top, category };
}

export function SelectionBookmark({ article, lessonId, onSave, onQuickSave }: {
  article: RefObject<HTMLElement | null>; lessonId: string; onSave: (input: SaveItemInput) => void;
  onQuickSave?: (input: SaveItemInput) => void;
}) {
  const [position, setPosition] = useState<BookmarkPosition | null>(null);
  function saveSelection(selected: BookmarkPosition, quickly = false) {
    const block = document.getElementById(lessonId + "-" + selected.blockId);
    block?.focus({ preventScroll: true });
    window.getSelection()?.removeAllRanges();
    setPosition(null);
    const input: SaveItemInput = { lessonId, kind: "quote", category: selected.category, blockId: selected.blockId,
      heading: block?.querySelector("h2,h3")?.textContent ?? "", excerpt: selected.text };
    if (quickly && onQuickSave) onQuickSave(input);
    else onSave(input);
  }
  const save = useEffectEvent(saveSelection);

  useEffect(() => {
    let frame = 0;
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setPosition(article.current ? readSelection(article.current) : null));
    };
    function shortcut(event: KeyboardEvent) {
      if (event.code !== "KeyS" || !event.altKey || !event.shiftKey || !article.current) return;
      const selected = readSelection(article.current);
      if (!selected) return;
      event.preventDefault();
      save(selected);
    }
    document.addEventListener("selectionchange", sync);
    document.addEventListener("scroll", sync, true);
    window.addEventListener("resize", sync);
    window.visualViewport?.addEventListener("resize", sync);
    document.addEventListener("keydown", shortcut);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("selectionchange", sync);
      document.removeEventListener("scroll", sync, true);
      window.removeEventListener("resize", sync);
      window.visualViewport?.removeEventListener("resize", sync);
      document.removeEventListener("keydown", shortcut);
    };
  }, [article, lessonId]);

  if (!position) return null;

  return createPortal(<div className="selection-bookmark glass-surface" role="group" aria-label="Save selected text"
    lang="en" dir="ltr" style={{ left: position.left, top: position.top }}
    onPointerDown={(event) => event.preventDefault()}>
    {onQuickSave && <button type="button" className="subtle-button" aria-label="Quick save selection"
      onClick={() => saveSelection(position, true)}><Bookmark size={16} />Save</button>}
    <button className="icon-button" type="button" aria-label="Save selection"
      aria-haspopup="dialog" aria-keyshortcuts="Alt+Shift+S" title="Save with options"
      onClick={() => saveSelection(position)}><Ellipsis size={19} /></button>
  </div>, document.body);
}
