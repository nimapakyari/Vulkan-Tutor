import { courseLength } from "../../../shared/course/length.ts";

export function coursePlanTimeout(options) {
  const { max, target } = courseLength(options);
  return 100_000 + Math.max(0, Math.min(25, target ?? max) - 5) * 4_000;
}
