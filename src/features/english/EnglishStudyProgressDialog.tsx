import { DictatedField } from "../study/DictatedField";
import { ArrowUpRight, Pencil, Trash2 } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";
import type { EnglishMemoryEntry, EnglishStudy } from "../../../shared/subjectModules/english/study";
import { Dialog } from "../../ui/Dialog";
import { BidiText } from "../study/BidiText";
import "./englishFocus.css";
import "./languageProgress.css";

const outcomes = { correct: "Correct", incorrect: "Needs practice", reviewed: "Reviewed" } as const;
const support = { none: "Independent", hint: "With a hint", solution: "With the solution", unknown: "" } as const;
const tabs = ["Overview", "Memory"] as const;

export function EnglishStudyProgressDialog({ open, onClose, languageName, study, loading, error, onRetry,
  onForget, onEdit, onOpenSource, autoAdvance, onAutoAdvanceChange }: {
  open: boolean;
  onClose: () => void;
  languageName: string;
  study?: EnglishStudy;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  onForget: (id: string) => Promise<void>;
  onEdit: (id: string, note: string) => Promise<void>;
  onOpenSource: (entry: EnglishMemoryEntry) => void;
  autoAdvance: boolean;
  onAutoAdvanceChange: (enabled: boolean) => void;
}) {
  const id = useId();
  const [tab, setTab] = useState<typeof tabs[number]>("Overview");
  const [editing, setEditing] = useState<string>();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<{ entry: string; message: string }>();
  const failedRow = useRef<HTMLParagraphElement>(null);
  const totals = study?.totals;
  const returnFocus = useRef<string>(null);
  const saving = useRef(false);

  useLayoutEffect(() => {
    if (pending || editing || !returnFocus.current) return;
    const target = document.getElementById(returnFocus.current) ?? document.getElementById(id + "Memory");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest" });
    returnFocus.current = null;
  }, [editing, id, pending]);

  useLayoutEffect(() => {
    if (failure) failedRow.current?.closest("li")?.scrollIntoView({ block: "nearest" });
  }, [failure, tab]);

  async function changeMemory(entry: string, action: () => Promise<void>, failureMessage: string, focusId: string) {
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    setFailure(undefined);
    try {
      await action();
      returnFocus.current = focusId;
      setEditing(undefined);
    } catch { setFailure({ entry, message: failureMessage }); }
    finally {
      saving.current = false;
      setPending(false);
    }
  }

  function cancelNote(entry: string) {
    if (saving.current) return;
    returnFocus.current = id + entry;
    setFailure(undefined);
    setEditing(undefined);
  }

  return <Dialog title={languageName + " progress"} open={open} onClose={onClose} className="english-progress-dialog" busy={pending}
    onAfterClose={() => { setTab("Overview"); setEditing(undefined); setFailure(undefined); }}>
    <div className="english-progress-body">
      <div className="language-progress-tabs" role="tablist" aria-label="Learning progress" onKeyDown={event => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs[1] : tab === tabs[0] ? tabs[1] : tabs[0];
        setTab(next);
        document.getElementById(id + next)?.focus();
      }}>
        {tabs.map(name => <button key={name} type="button" id={id + name} role="tab" aria-selected={tab === name}
          aria-controls={id + name + "-panel"} tabIndex={tab === name ? 0 : -1} onClick={() => setTab(name)}>{name}</button>)}
      </div>
      {loading && !study && <p role="status">Loading progress…</p>}
      {error && !study && <div className="english-progress-error">
        <p role="alert">Couldn’t open your language progress.</p>
        {onRetry && <button className="subtle-button" type="button" onClick={onRetry}>Try again</button>}
      </div>}
      <div className="language-progress-content ui-panel-arrive" role="tabpanel" id={id + "Overview-panel"} aria-labelledby={id + "Overview"}
        hidden={tab !== "Overview"} tabIndex={0}>
        {totals && <section className="english-chapter-totals" aria-label={languageName + " course totals"}>
          <dl>
            <div><dt>Courses</dt><dd>{totals.courses}</dd></div>
            <div><dt>Lessons complete</dt><dd>{totals.lessonsComplete}<span> / {totals.lessonsTotal}</span></dd></div>
            <div><dt>Practice questions</dt><dd>{totals.practiceQuestions}</dd></div>
            <div><dt>Quizzes submitted</dt><dd>{totals.quizAttempts}</dd></div>
          </dl>
          {totals.lessonsTotal > 0 && <progress className="resume-steps" aria-label="Lessons complete"
            value={totals.lessonsComplete} max={totals.lessonsTotal} />}
        </section>}
        {Boolean(study?.review?.due.length) && <section className="english-evidence" aria-label="Ready to review">
          <h3>Ready to review</h3>
          <ul className="english-evidence-list">
            {study?.review.due.slice(0, 3).map(entry => <li key={entry.id}>
              <div className="english-evidence-copy"><p dir="auto"><BidiText text={entry.skill} /></p>
                <span>{entry.reason === "retry" ? "Try a fresh example" : entry.reason === "coached" ? "Try it without help" : "Recall it again"}</span>
              </div>
              <button className="icon-button" type="button" title="Open lesson" aria-label={`Open lesson for ${entry.skill}`}
                onClick={() => onOpenSource(entry)}><ArrowUpRight size={17} aria-hidden="true" /></button>
            </li>)}
          </ul>
        </section>}
        <label className="english-auto-advance"><input className="settings-switch" type="checkbox" checked={autoAdvance}
          onChange={event => onAutoAdvanceChange(event.target.checked)} />Advance automatically after short activities</label>
      </div>
      <div className="language-progress-content ui-panel-arrive" role="tabpanel" id={id + "Memory-panel"} aria-labelledby={id + "Memory"}
        hidden={tab !== "Memory"} tabIndex={0}>
        {study && <section className="english-evidence" aria-label="Learning memory">
          <p className="english-progress-note">{study.memory.length > 0
            ? "Vulkan uses this practice history and your notes to adapt future lessons."
            : "Your practice results and writing feedback will appear here as you study."}</p>
          <ul className="english-evidence-list">
            {study.memory.map(entry => <li key={entry.id}>
              <div className="english-evidence-copy">
                <p dir="auto"><BidiText text={entry.question || entry.skill} /></p>
                <span className="english-evidence-result" data-outcome={entry.outcome}>{outcomes[entry.outcome]}</span>
                {support[entry.help] && <span>{support[entry.help]}</span>}
                {editing === entry.id ? <form className="language-memory-editor ui-panel-arrive" onKeyDown={event => {
                  if (event.key === "Escape" && !event.nativeEvent.isComposing && !pending) {
                    event.preventDefault();
                    event.stopPropagation();
                    cancelNote(entry.id);
                  }
                }} onSubmit={event => {
                  event.preventDefault();
                  const fields = new FormData(event.currentTarget);
                  void changeMemory(entry.id, () => onEdit(entry.id, String(fields.get("note") ?? "").trim()),
                    "Couldn’t save your note. Try again.", id + entry.id);
                }}>
                  <DictatedField label="Dictate your note" disabled={pending}>
                    <label>Your note<textarea name="note" dir="auto" rows={2} maxLength={500} defaultValue={entry.note} autoFocus /></label>
                  </DictatedField>
                  <div className="dialog-actions">
                    <button className="subtle-button" type="button" disabled={pending} onClick={() => cancelNote(entry.id)}>Cancel</button>
                    <button className="primary-button" type="submit" disabled={pending}>Save note</button>
                  </div>
                </form> : entry.note && <p className="english-evidence-note" dir="auto"><BidiText text={entry.note} /></p>}
              </div>
              {editing !== entry.id && <div className="english-evidence-actions">
                <button className="icon-button" type="button" title="Open lesson" aria-label={`Open lesson for ${entry.skill}`}
                  onClick={() => onOpenSource(entry)}><ArrowUpRight size={17} aria-hidden="true" /></button>
                <button className="icon-button" id={id + entry.id} type="button" title="Edit learning note" aria-label={`Edit learning note for ${entry.skill}`}
                  disabled={pending || Boolean(editing)} onClick={() => { setFailure(undefined); setEditing(entry.id); }}><Pencil size={16} aria-hidden="true" /></button>
                <button className="icon-button" type="button" title="Remove from learning memory"
                  aria-label={`Remove ${entry.skill} from learning memory`} disabled={pending || Boolean(editing)}
                  onClick={() => { void changeMemory(entry.id, () => onForget(entry.id), "Couldn’t remove that item. Try again.", id + "Memory"); }}><Trash2 size={16} aria-hidden="true" /></button>
              </div>}
              {failure?.entry === entry.id && <p ref={failedRow} className="english-progress-error" role="alert">{failure.message}</p>}
            </li>)}
          </ul>
        </section>}
      </div>
    </div>
  </Dialog>;
}
