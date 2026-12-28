import { useState } from "react";
import { ChevronDown, RotateCcw } from "lucide-react";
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

// Compare the learner's answer with a model without grading alternative phrasings.
function RecallCue({ item, language, pair }: { item: Item; language: string; pair: boolean }) {
  const [stage, setStage] = useState(0);
  const [draft, setDraft] = useState("");
  const { label, focus = "", sentence } = item;
  const at = focus ? sentence.indexOf(focus) : -1;
  const reveal = stage === 2;
  const hint = stage === 1;
  return <div className="study-cue">
    <div className="study-cue-line">
      <span dir="auto">{label}</span>
      {!pair && <input type="text" lang={language} dir="auto" aria-label={label}
        autoComplete="off" maxLength={240} value={draft} placeholder="Try from memory"
        onChange={event => { setDraft(event.target.value); if (reveal) setStage(0); }} />}
      {!pair && stage === 0 && <button type="button" onClick={() => setStage(1)}>Clue</button>}
      <button type="button" aria-expanded={reveal} onClick={() => setStage(reveal ? 0 : 2)}>
        {pair ? <>{reveal ? "Hide" : "Show partner"} <ChevronDown size={15} aria-hidden="true" /></> :
          reveal ? "Hide" : draft.trim() ? "Compare" : "Reveal"}
      </button>
      {!pair && reveal && draft && <button type="button" title="Try again" aria-label="Try again"
        onClick={() => { setDraft(""); setStage(0); }}><RotateCcw size={16} aria-hidden="true" /></button>}
    </div>
    <div className="study-unfold" inert={stage === 0} aria-live="polite">
      <div><div className="study-detail">
        {hint ? <span lang={language} dir="auto">{at >= 0 && focus !== sentence
          ? sentence.slice(0, at) + " ___ " + sentence.slice(at + focus.length)
          : sentence.split(/\s+/u).map(word => Array.from(word)[0] + "…").join(" ")}</span> :
          <><ExampleLine item={item} language={language} /><p dir="auto">{item.why}</p></>}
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
  if (view === "recall" || view === "collocation") {
    return <div className="study-recall" data-view={view}>
      {items.map(entry => <RecallCue key={entry.label} item={entry} language={language} pair={view === "collocation"} />)}
    </div>;
  }
  const whole = anatomy ? items.map(({ sentence }) => sentence).join(" ").replace(/\s+([.,!?،؟])/gu, "$1") : "";
  return <div className="study-example" data-view={view}>
    <div className="study-choices" role="group" aria-label={example.pattern} dir="auto">
      {items.map((entry, i) =>
        <button key={entry.label} type="button" aria-pressed={index === i} onClick={() => { select(i); compare(false); }}>
          {evolution && <span aria-hidden="true">{i + 1}</span>}
          {anatomy ? <bdi lang={language}>{entry.sentence}</bdi> : entry.label}
        </button>)}
      {anatomy && <NarrationButton label="Read the sentence" content={() => [{ text: whole, language }]} />}
    </div>
    <div aria-live="polite" aria-atomic="true">
      <div className="study-detail" key={item.label}>
        {anatomy ? <strong dir="auto">{item.label}</strong> : <ExampleLine item={item} language={language} />}
        <p dir="auto">{item.why}</p>
      </div>
    </div>
    {(view === "contrast" || evolution) && items.length > 1 && <>
      <button type="button" className="study-compare" aria-expanded={together}
        onClick={() => compare(!together)}>{together ? "Hide comparison" : "Compare versions"} <ChevronDown size={15} aria-hidden="true" /></button>
      <div className="study-unfold" inert={!together}>
        <div>{items.filter(entry => entry !== item).map(entry => <div className="study-pair" key={entry.label}>
          <strong dir="auto">{entry.label}</strong>
          <ExampleLine item={entry} language={language} />
        </div>)}</div>
      </div>
    </>}
  </div>;
}
