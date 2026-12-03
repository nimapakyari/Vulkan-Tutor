import { LoaderGrid } from "../../ui/LoaderGrid";

export function ActivityLoading({ label, compact = false }: { label: string; compact?: boolean }) {
  return <div className="activity-loading" data-compact={compact || undefined} role="status" aria-atomic="true">
    <LoaderGrid />
    <span>{label}</span>
  </div>;
}
