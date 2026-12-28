import type { ComponentPropsWithRef, ReactNode } from "react";
import { activityIconPaths, filledActivityIcon, type ActivityIconName } from "../../../shared/practice/activityIcons";
import { BidiText } from "../study/BidiText";
import "./interactionCard.css";

type Props = ComponentPropsWithRef<"section"> & {
  as?: "aside" | "section";
  variant?: "general" | "language";
  label?: string;
};

export function InteractionCard({ as: Element = "section", variant = "general", label, className = "", ...props }: Props) {
  return <Element aria-label={label} {...props}
    className={`interaction-card ${className}`} data-interaction-variant={variant} />;
}

export function InteractionHeader({ title, titleId, progress, status, action, icon, heading: Heading = "h2" }: {
  title: string;
  titleId?: string;
  progress?: { current: number; total: number };
  status?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  heading?: "h2" | "h3" | "h4";
}) {
  const showCount = progress && progress.total > 1;
  return <header className="interaction-header" data-activity-region="header">
    <Heading className="interaction-title" id={titleId} dir="auto">
      {icon && <span className="interaction-title-icon" aria-hidden="true">{icon}</span>}
      <span className="interaction-title-text"><BidiText text={title} /></span>
    </Heading>
    {(showCount || status || action) && <div className="interaction-header-meta">
      {showCount && <span className="interaction-count" dir="ltr" role="status"
        aria-label={`Example ${progress.current} of ${progress.total}`}>{progress.current} / {progress.total}</span>}
      {status}
      {action}
    </div>}
  </header>;
}

export function InteractionActions({ children, className }: { children: ReactNode; className?: string }) {
  return <footer className={className ? `interaction-actions ${className}` : "interaction-actions"} data-activity-region="actions">{children}</footer>;
}

export function InteractionActionIcon({ name }: { name: ActivityIconName }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill={filledActivityIcon(name) ? "currentColor" : "none"}
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={activityIconPaths[name]} /></svg>;
}

// Keep the restart control independent of the answer stage, which becomes inert on success.
export function ActivityReset({ onReset, persian = false, disabled, label }: {
  onReset: () => void; persian?: boolean; disabled?: boolean; label?: string;
}) {
  const name = label ?? (persian ? "شروع دوباره" : "Start over");
  return <button className="activity-reset" type="button" data-activity-action="reset"
    aria-label={name} title={name} disabled={disabled} onClick={onReset}>
    <InteractionActionIcon name="reset" />
  </button>;
}
