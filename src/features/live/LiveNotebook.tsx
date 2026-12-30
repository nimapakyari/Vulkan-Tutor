import { useState, type ReactNode } from "react";
import { ArrowRight, BookOpen, Bookmark, BookmarkMinus, Check, ChevronRight, History, ListChecks, RotateCcw, SlidersHorizontal } from "lucide-react";
import TextareaAutosize from "react-textarea-autosize";
import type { LiveNote, LiveSession, LiveTurn } from "../../../shared/contracts/live";
import { DictatedField } from "../study/DictatedField";
import type { useLiveSession } from "./useLiveSession";
import "./liveNotebook.css";

export const stages = { retry: "Try again", assisted: "With help", independent: "Independent", reviewed: "Reviewed later" };
type Studio = Pick<ReturnType<typeof useLiveSession>, "status" | "edit" | "send" | "askNote">;
type Props = { studio: Studio; session: LiveSession; history?:ReactNode; onClose: () => void; problem: ReactNode };

// Closed rows keep no textarea, microphone or conversation renderer mounted.
// Drafts belong to the session, so closing a row never discards an edit.
function Fold({ title, children, expanded = false }: { title: ReactNode; children: ReactNode; expanded?: boolean }) {
  const [open, setOpen] = useState(expanded);
  return <details className="ln-fold" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{title}<ChevronRight aria-hidden="true" className="ln-chevron" /></summary>
    {open && <div className="ln-content">{children}</div>}
  </details>;
}

function Selection({ note, first, change, studio, unavailable }: {
  note: LiveNote; first: boolean; change: (next?: LiveNote) => void; studio: Studio; unavailable: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [pending, setPending] = useState<"meaning" | "fix">();
  async function ask(mode: "meaning" | "fix") {
    setPending(mode);
    try { await studio.askNote(note.id, mode); }
    finally { setPending(undefined); }
  }
  return <Fold expanded={first} title={<span className="ln-quote" dir="auto">{note.quote}</span>}>
    {note.source !== note.quote && <small className="ln-source" title={note.source} dir="auto">{note.source}</small>}
    {note.meaning ? <p dir="auto">{note.meaning}</p> :
      <button className="ln-action" type="button" disabled={unavailable || dictating} onClick={() => void ask("meaning")}>
        <BookOpen aria-hidden="true" />{pending === "meaning" ? "Explaining…" : "Meaning in context"}
      </button>}
    <DictatedField label="Dictate your sentence" disabled={!!pending} onBusyChange={setDictating}>
      <TextareaAutosize aria-label="Your sentence" dir="auto" placeholder="Use it in a sentence" maxRows={8}
        maxLength={1200} value={note.sentence} disabled={!!pending}
        onChange={event => change({ ...note, sentence: event.target.value, correction: undefined })} />
    </DictatedField>
    {note.correction && <p className="ln-feedback" role="status" dir="auto">{note.correction}</p>}
    <div className="ln-actions">
      {confirm ? <>
        <span>Remove this note?</span>
        <button type="button" className="ln-action" onClick={() => setConfirm(false)}>Keep</button>
        <button type="button" className="ln-action ln-danger" onClick={() => change()}>Remove</button>
      </> : <>
        {!note.correction && note.sentence.trim() && <button className="ln-action" type="button" disabled={unavailable || dictating}
          onClick={() => void ask("fix")}>{pending === "fix" ? "Checking…" : "Check sentence"}<ArrowRight aria-hidden="true" /></button>}
        <button className="ln-action ln-remove" type="button" aria-label="Remove selection" title="Remove selection"
          disabled={!!pending || dictating} onClick={() => note.sentence || note.meaning ? setConfirm(true) : change()}>
          <BookmarkMinus aria-hidden="true" />
        </button>
      </>}
    </div>
  </Fold>;
}

function Evidence({ turn, review, disabled }: { turn: LiveTurn; review: () => void; disabled: boolean }) {
  if (!turn.stage) return null;
  const feedback = turn.mistake || turn.finding || turn.answer;
  return <Fold title={<>
    <span className="ln-skill">{turn.skill?.replace(/[-_]/g, " ") || "Practice"}</span>
    <span className="ln-stage" data-stage={turn.stage}>
      {turn.stage === "retry" ? <RotateCcw aria-hidden="true" /> : <Check aria-hidden="true" />}{stages[turn.stage]}
    </span>
  </>}>
    {turn.sample && <blockquote dir="auto">{turn.sample}</blockquote>}
    {feedback && feedback !== turn.sample && <p dir="auto">{feedback}</p>}
    <button className="ln-action" type="button" disabled={disabled} onClick={review}>Practise again <ArrowRight aria-hidden="true" /></button>
  </Fold>;
}

export function LiveNotebook({ studio, session, history, onClose, problem }: Props) {
  const { notes, turns, skills, points, next, mistake } = session;
  const topic = session.board?.title || session.title || session.goal;
  const unavailable = ["thinking", "offline", "conflict"].includes(studio.status);
  return <article className="live-notebook" aria-label="Session notebook">
    {problem}
    <section className="ln-selections" aria-label="Saved selections">
      <h3><Bookmark aria-hidden="true" />Saved selections{notes.length > 0 && <span className="ln-count">{notes.length}</span>}</h3>
      {!notes.length && <p className="ln-empty">Select text on the board or in a reply, then choose <strong>Save selection</strong>.</p>}
      {notes.map((note, index) => <Selection key={note.id} note={note} first={!index} studio={studio} unavailable={unavailable}
        change={next => studio.edit({ notes: next ? notes.map(item => item.id === note.id ? next : item) :
          notes.filter(item => item.id !== note.id) })} />)}
    </section>
    <div className="ln-session">
      <section className="ln-recap" aria-label="Session recap">
        <h3 dir="auto" title={topic}>{topic}</h3>
        {session.goal !== topic && <p className="ln-goal" dir="auto" title={session.goal}>{session.goal}</p>}
        {points.length > 0 && <ul>{points.map(point => <li key={point} dir="auto">{point}</li>)}</ul>}
        {mistake && <p className="ln-watch"><strong>Watch for</strong> {mistake}</p>}
        {next && <p><strong>Next</strong> {next}</p>}
      </section>
      <Fold expanded={skills.length > 0} title={<><ListChecks aria-hidden="true" />Practice evidence
        {skills.length > 0 && <span className="ln-count">{skills.length}</span>}</>}>
        {!skills.length && <p>Submit a task to see feedback on your work.</p>}
        {skills.map(turn => <Evidence key={turn.id} turn={turn} disabled={unavailable} review={() => {
          onClose();
          void studio.send("Test this on a new example: " + (turn.skill || topic), "review");
        }} />)}
      </Fold>
      <Fold title={<><History aria-hidden="true" />Recent conversation</>}>
        {!turns.length && <p>Your questions and replies will appear here.</p>}
        {turns.map(turn => <div key={turn.id} className="ln-turn">
          <small>You</small><p dir="auto">{turn.message}</p>
          <small>Vulkan</small><p dir="auto">{turn.answer}</p>
        </div>)}
      </Fold>
      {history && <Fold title={<><History aria-hidden="true" />Earlier questions</>}>{history}</Fold>}
      <Fold title={<><SlidersHorizontal aria-hidden="true" />Teaching preference</>}>
        <DictatedField label="Dictate teaching preference">
          <label>How should Vulkan teach you across sessions?
            <TextareaAutosize maxLength={400} maxRows={6} value={session.preference}
              onChange={e => studio.edit({ preference: e.target.value })} placeholder="Show me one small example first." />
          </label>
        </DictatedField>
      </Fold>
    </div>
  </article>;
}
