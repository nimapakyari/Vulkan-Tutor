import { Blocks, ChartNoAxesCombined, CircuitBoard, Code2, GitBranch, ListTree, Workflow, type LucideIcon } from "lucide-react";
import type { Activity } from "../../types";

const activityIcons: Record<string, LucideIcon> = {
  "cohort-lab": ChartNoAxesCombined,
  "pipeline-lab": Workflow,
  "stack-lab": ListTree,
  "schedule-lab": Workflow,
  "compare-lab": ChartNoAxesCombined,
  "coverage-lab": GitBranch,
  "window-lab": Blocks,
  "grid-lab": Blocks,
  "array-lab": Blocks,
  "algorithm-sort": ListTree,
  "binary-search": GitBranch,
  "buffer-trace": ListTree,
  canvas: Workflow,
  chart: ChartNoAxesCombined,
  classifier: ChartNoAxesCombined,
  code: Code2,
  "code-trace": GitBranch,
  "event-lab": Workflow,
  "programming-lab": CircuitBoard,
  "computing-workbench": Blocks,
};

export function programmingActivityIcon(kind: NonNullable<Activity["recipe"]>["kind"] | undefined) {
  const Icon = kind ? activityIcons[kind] : undefined;
  return Icon ? <Icon size={18} aria-hidden="true" /> : null;
}
