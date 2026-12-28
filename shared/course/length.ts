import type { programmingScope } from "../subjectModules/programming.ts";
import { subjectDefinition } from "../subjectModules/registry.ts";

export const maxCourseChapters = 25;
export const maxChapterLessons = 20;
export const maxCourseLessons = maxCourseChapters * maxChapterLessons;

export const courseSizes = {
  auto: { label: "Let Vulkan choose", min: 1, max: maxCourseLessons },
  short: { label: "Overview", min: 1, max: 5 },
  standard: { label: "Foundations to intermediate", min: 5, max: 15 },
  deep: { label: "Complete", min: 1, max: maxCourseLessons },
} as const;

export const courseSizeIds = ["auto", "short", "standard", "deep"] as const;
export const lessonCountModes = ["approximate", "exact"] as const;
export type CourseSize = keyof typeof courseSizes;
type CourseLengthOptions = {
  size?: CourseSize;
  lessonCount?: number;
  lessonCountMode?: typeof lessonCountModes[number];
  subjectModule?: { id: string };
  programmingScope?: ReturnType<typeof programmingScope>;
};

export function courseSizeFor(count: number): Exclude<CourseSize, "auto"> {
  if (count <= courseSizes.short.max) return "short";
  return count <= 20 ? "standard" : "deep";
}

export function courseLength(options?: CourseLengthOptions) {
  const { size = "auto", lessonCount: target, lessonCountMode = "exact" } = options ?? {};
  if (target === undefined) {
    if (size === "auto" && options?.subjectModule?.id === "programming" && options.programmingScope) {
      return options.programmingScope === "focused"
        ? { size, min: 1, max: 8, target }
        : { size, min: maxChapterLessons + 1, max: maxCourseLessons, target };
    }
    const bounds = (size === "auto" && subjectDefinition(options?.subjectModule?.id)?.defaultLength) || courseSizes[size];
    return { size, min: bounds.min, max: bounds.max, target };
  }
  const band = courseSizeFor(target);
  if (lessonCountMode === "exact") return { size: band, min: target, max: target, target };
  const tolerance = Math.max(1, Math.round(target / 5));
  const { min, max } = band === "standard" ? { min: 6, max: 20 } :
    band === "deep" ? { min: 21, max: maxCourseLessons } : courseSizes.short;
  return { size: band, min: Math.max(min, target - tolerance), max: Math.min(max, target + tolerance), target };
}

export function courseLengthIssue(count: number, options?: CourseLengthOptions) {
  const { min, max } = courseLength(options);
  if (count >= min && count <= max) return undefined;
  if (min === max) return `Return exactly ${min} ${min === 1 ? "lesson" : "lessons"}.`;
  return `Return between ${min} and ${max} lessons for this request.`;
}
