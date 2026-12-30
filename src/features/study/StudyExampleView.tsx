import { DictationButton } from "./Dictation";
import { useRef, useState } from "react";
import { Check, ChevronDown, PencilLine, RotateCcw } from "lucide-react";
import type { StudyExample } from "../../../shared/practice/englishLessonBlocks";
import { NarrationButton, NarrationParagraph } from "./Narration";
import "./studyExample.css";

type Item = StudyExample["items"][number];

function Highlight({ sentence, focus }: Item) {
  if (!focus) return sentence;
  const at = sentence.indexOf(focus);
  return <>{sentence.slice(0, at)}<mark>{focus}</mark>{sentence.slice(at + focus.length)}</>;
}

function ExampleLine({ item, language }: { item: Item; language: string }) {
  return <NarrationParagraph text={item.sentence} language={language}><Highlight {...item} /></NarrationParagraph>;
}

// An exact match is useful evidence. A different phrase can also be valid,
// so show both in the same sentence without marking alternatives wrong.
function RecallCue({ item, language, pair, practice = false }: {
  item: Item; language: string; pair?: boolean; practice?: boolean;
}) {
  const [stage, setStage] = useState<"hidden" | "clue" | "model">("hidden");
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { label, focus, sentence } = item;
  const target = focus || sentence;
  const at = sentence.indexOf(target);
  const reveal = stage === "model";
  const context = target !== sentence && at >= 0;
  const response = draft.trim();
  const match = response.normalize("NFC") === target.normalize("NFC");
  const clue = context && !practice ? sentence.slice(0, at) + " ___ " + sentence.slice(at + target.length) :
    target.replace(/(\p{L}\p{M}*)[\p{L}\p{M}]+/gu, "$1…");
  const cue = practice && context ? sentence.slice(0, at) + " ___ " + sentence.slice(at + target.length) : label;
  function reset() {
    setDraft("");
    setStage("hidden");
    input.current?.focus();
  }
  return <div className="study-cue">
    <form className="study-cue-line" onSubmit={event => {
      event.preventDefault();
      if (!reveal) setStage("model");
      else if (!match) setStage("hidden");
      else {
        const row = input.current?.closest(".study-cue");
        row?.nextElementSibling?.querySelector("input")?.focus();
      }
    }}>
      <span dir="auto" lang={practice && context ? language : undefined}>{cue}</span>
      <input type="text" ref={input} lang={language} dir="auto" aria-label={cue} autoFocus={practice}
        autoComplete="off" spellCheck={false} maxLength={240} value={draft} placeholder={pair ? "Add a partner" : "Try from memory"}
        onChange={event => { setDraft(event.target.value); if (reveal) setStage("hidden"); }} />
      <DictationButton target={input} label="Dictate recall" language={language} />
      {!pair && stage === "hidden" && clue !== target && <button type="button" onClick={() => {
        setStage("clue"); input.current?.focus();
      }}>Clue</button>}
      <button type="button" aria-expanded={reveal} onClick={() => setStage(reveal ? "hidden" : "model")}>
        {reveal ? "Hide" : response ? "Compare" : pair ? "Show partner" : "Reveal"}
      </button>
      {reveal && draft && <button type="button" title="Try again" aria-label="Try again" onClick={reset}>
        <RotateCcw size={16} aria-hidden="true" /></button>}
    </form>
    <div className="study-unfold" inert={stage === "hidden"} aria-live="polite">
      <div><div className="study-detail">
        {stage === "clue" ? <span lang={language} dir="auto">{clue}</span> :
          <>{reveal && response && (match ? <span className="study-match"><Check size={16} aria-hidden="true" />Matches the model</span> :
            context && <div className="study-in-context" lang={language} dir="auto">{sentence.slice(0, at)}<ins>{response}</ins>{sentence.slice(at + target.length)}</div>)}
            <ExampleLine item={item} language={language} /><p dir="auto">{item.why}</p></>}
      </div></div>
    </div>
  </div>;
}

export function StudyExampleView({ example, language }: { example: StudyExample; language: string }) {
  const { items, view } = example;
  const [index, select] = useState(0);
  const item = items[index] ?? items[0];
  const anatomy = view === "anatomy";
  const evolution = view === "evolution";
  const [together, compare] = useState(false);
  const [practising, rehearse] = useState(false);
  if (view === "recall" || view === "collocation") {
    return <div className="study-recall" data-view={view}>
      {items.map(entry => <RecallCue key={entry.label} item={entry} language={language} pair={view === "collocation"} />)}
    </div>;
  }
  const practiceItem = anatomy ? { ...item, focus: undefined } : item;
  const whole = anatomy ? items.map(({ sentence }) => sentence).join(" ").replace(/\s+([.,!?،؟])/gu, "$1") : "";
  return <div className="study-example" data-view={view}>
    <div className="study-choices" role="group" aria-label={example.pattern} dir="auto">
      {items.map((entry, i) =>
        <button key={entry.label} type="button" aria-pressed={index === i} aria-label={anatomy && practising && i === index ? entry.label : undefined}
          onClick={() => { select(i); compare(false); rehearse(false); }}>
          {evolution && <span aria-hidden="true">{i + 1}</span>}
          {anatomy ? <bdi lang={language}>{practising && i === index ? "___" : entry.sentence}</bdi> : entry.label}
        </button>)}
      {anatomy && <NarrationButton label="Read the sentence" content={() => [{ text: whole, language }]} />}
    </div>
    {practising ? <RecallCue item={practiceItem} language={language} practice /> : <div aria-live="polite" aria-atomic="true">
      <div className="study-detail" key={item.label}>
        {anatomy ? <strong dir="auto">{item.label}</strong> : <ExampleLine item={item} language={language} />}
        <p dir="auto">{item.why}</p>
      </div>
    </div>}
    <div className="study-example-tools">
      <button type="button" className="study-compare" aria-pressed={practising} onClick={() => {
        rehearse(!practising); compare(false);
      }}><PencilLine size={15} aria-hidden="true" />{practising ? "Back to example" : "Write from memory"}</button>
      {!practising && (view === "contrast" || evolution) && items.length > 1 &&
      <button type="button" className="study-compare" aria-expanded={together}
        onClick={() => compare(!together)}>{together ? "Hide comparison" : "Compare versions"} <ChevronDown size={15} aria-hidden="true" /></button>}
    </div>
    {(view === "contrast" || evolution) && items.length > 1 && <div className="study-unfold" inert={!together}>
        <div>{items.filter(entry => entry !== item).map(entry => <div className="study-pair" key={entry.label}>
          <strong dir="auto">{entry.label}</strong>
          <ExampleLine item={entry} language={language} />
        </div>)}</div>
      </div>}
  </div>;
}
