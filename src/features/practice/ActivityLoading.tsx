import { createContext, useContext } from "react";
import { LoaderGrid } from "../../ui/LoaderGrid";

export const GuidedLoadingLabel = createContext<string | null>(null);

export function ActivityLoading({ label, compact = false }: { label: string; compact?: boolean }) {
  const guided = useContext(GuidedLoadingLabel);
  if (guided && !compact) return <div role="status" className="guided-practice-pending"><span className="practice-progress" aria-hidden="true"/>{guided}</div>;
  return <div className="activity-loading" data-compact={compact || undefined} role="status" aria-atomic="true">
    <LoaderGrid />
    <span>{label}</span>
  </div>;
}
