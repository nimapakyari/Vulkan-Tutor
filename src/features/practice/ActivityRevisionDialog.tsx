import { DictatedField } from "../study/DictatedField";
import { useRef, useState } from "react";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { RefreshCw } from "lucide-react";
import { Dialog, openFromButton } from "../../ui/Dialog";
import { BidiText } from "../study/BidiText";

const revisionLabel = "Revise interactive";

export function ActivityRevisionButton({ activities, busy }: {
  activities: { title: string; run: () => void }[]; busy: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const actionAfterClose = useRef<(() => void) | null>(null);
  if (!activities.length) return null;

  const button = <button ref={trigger} type="button" className="icon-button glass-surface workspace-revision-trigger" data-control="glass" data-glass
    aria-label={revisionLabel} title={revisionLabel} disabled={busy}
    onClick={activities.length === 1 ? event => openFromButton(event, activities[0].run) : undefined}>
    <RefreshCw size={18} aria-hidden="true" />
  </button>;
  if (activities.length === 1) return button;

  return <Dropdown.Root>
    <Dropdown.Trigger asChild>{button}</Dropdown.Trigger>
    <Dropdown.Portal>
      <Dropdown.Content className="lesson-create-menu lesson-example-menu glass-surface" align="end" sideOffset={9} collisionPadding={12}
        onCloseAutoFocus={event => {
          const action = actionAfterClose.current;
          actionAfterClose.current = null;
          if (!action) return;
          event.preventDefault();
          trigger.current?.focus({ preventScroll: true });
          action();
        }}>
        {activities.map(({ title, run }, index) => <Dropdown.Item key={index} onSelect={() => { actionAfterClose.current = run; }}>
          <span className="lesson-step-number">{String(index + 1).padStart(2, "0")}</span><bdi>{title}</bdi>
        </Dropdown.Item>)}
      </Dropdown.Content>
    </Dropdown.Portal>
  </Dropdown.Root>;
}

export function ActivityRevisionDialog({ title, open, onClose, onSubmit }: {
  title?: string; open: boolean; onClose: () => void; onSubmit: (draft: string) => void;
}) {
  const [draft, setDraft] = useState("");
  return <Dialog title={revisionLabel} className="activity-revision-dialog" open={open} onClose={onClose} onAfterClose={() => setDraft("")} footer={
    <div className="dialog-actions">
      <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
      <button type="submit" form="activity-revision-form" className="primary-button" disabled={!draft.trim()}>Rebuild interactive</button>
    </div>
  }>
    <form id="activity-revision-form" className="add-lessons-form" onSubmit={event => {
      event.preventDefault();
      if (draft.trim()) onSubmit(draft.trim());
    }}>
      {title && <p className="revision-subject" dir="auto"><BidiText text={title} /></p>}
      <label htmlFor="activity-revision-prompt">What should change?</label>
      <DictatedField label="Dictate activity changes">
        <textarea id="activity-revision-prompt" data-initial-focus rows={4} dir="auto" maxLength={1200}
          value={draft} onChange={event => setDraft(event.target.value)} placeholder="Describe what felt unclear or how you’d like it to work." />
      </DictatedField>
    </form>
  </Dialog>;
}
