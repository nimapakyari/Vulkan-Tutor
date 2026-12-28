import { useState } from "react";
import { NarrationParagraph } from "./Narration";
import { StudyExampleView } from "./StudyExampleView";
import { Bookmark, Check } from "lucide-react";
import type { EnglishLessonBlock as Block } from "../../../shared/practice/englishLessonBlocks";

export function EnglishLessonBlock({ block, onSave, studyLanguage = "en" }: {
  block: Block;
  studyLanguage?: string;
  onSave?: (pattern: string, note?: string) => Promise<boolean>;
}) {
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  if (block.kind === "reading") return <section className="english-lesson-block english-lesson-reading" aria-label="Reading passage">
    {block.focus && <p className="english-reading-focus" dir="auto">{block.focus}</p>}
    <div lang={studyLanguage} dir="auto">{block.passages.map((passage, index) => <NarrationParagraph key={index} text={passage} language={studyLanguage} />)}</div>
  </section>;

  const note = block.kind === "study" ? undefined : block.note;
  const savable = Boolean(onSave && /\p{L}/u.test(block.pattern));
  const label = state === "saved" ? "Pattern saved" : state === "saving" ? "Saving pattern…" : "Save pattern to notebook";
  async function save(pattern: string, note?: string) {
    if (!onSave || state === "saving" || state === "saved") return;
    setState("saving");
    try { setState(await onSave(pattern, note) ? "saved" : "error"); }
    catch { setState("error"); }
  }
  return <section className="english-lesson-block english-lesson-pattern" aria-label="Sentence pattern">
    <div className="english-pattern-header">
      <p className="english-pattern-form" lang={studyLanguage} dir="auto"
        data-english-target={savable ? block.pattern : undefined} data-english-kind={savable ? "pattern" : undefined}>{block.pattern}</p>
      {savable && <button className="icon-button" type="button" title={label} aria-label={`${label}: ${block.pattern}`}
        aria-disabled={state === "saved" || state === "saving"} onClick={() => void save(block.pattern, note)}>
        {state === "saved" ? <Check size={17} aria-hidden="true" /> : <Bookmark size={17} aria-hidden="true" />}
      </button>}
    </div>
    {note && <p className="english-pattern-note" dir="auto">{note}</p>}
    {block.kind === "study" ? <StudyExampleView key={block.pattern} example={block} language={studyLanguage} /> :
    <ul className="english-pattern-examples">{block.examples.map(({ sentence, why }) => <li key={sentence}>
      <NarrationParagraph text={sentence} language={studyLanguage} />{why && <small dir="auto">{why}</small>}
    </li>)}</ul>}
    {state === "error" && <p className="english-pattern-error" role="status">Couldn’t save this pattern. Try again.</p>}
  </section>;
}
