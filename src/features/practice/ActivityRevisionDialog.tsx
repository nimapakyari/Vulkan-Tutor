import { useState } from "react";
import { Dialog } from "../../ui/Dialog";
import { BidiText } from "../study/BidiText";

export function ActivityRevisionDialog({ title, open, onClose, onSubmit }: {
  title?: string; open: boolean; onClose: () => void; onSubmit: (draft: string) => void;
}) {
  const [draft, setDraft] = useState("");
  return <Dialog title="Revise interactive" open={open} onClose={onClose} onAfterClose={() => setDraft("")} footer={
    <div className="dialog-actions">
      <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
      <button type="submit" form="activity-revision-form" className="primary-button" disabled={!draft.trim()}>Rebuild interactive</button>
    </div>
  }>
    <form id="activity-revision-form" className="add-lessons-form" onSubmit={event => {
      event.preventDefault();
      if (draft.trim()) onSubmit(draft.trim());
    }}>
      {title && <strong dir="auto"><BidiText text={title} /></strong>}
      <label htmlFor="activity-revision-prompt">What should change?</label>
      <textarea id="activity-revision-prompt" data-initial-focus rows={4} dir="auto" maxLength={1200}
        value={draft} onChange={event => setDraft(event.target.value)} placeholder="Describe what felt unclear or how you’d like it to work." />
    </form>
  </Dialog>;
}
