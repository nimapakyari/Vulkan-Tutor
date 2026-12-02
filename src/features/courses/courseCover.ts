import type { CourseSubject } from "../../../shared/contracts/course";
import { inferCourseSubject } from "../../../shared/practice/courseSubject";

export const subjectLabels: Record<CourseSubject, string> = {
  computing: "Programming & computer science",
  ai: "Artificial intelligence",
  language: "Language learning",
  mathematics: "Mathematics",
  physics: "Physics",
  engineering: "Engineering & electronics",
  astronomy: "Astronomy",
  music: "Music",
  arts: "Art & design",
  humanities: "Humanities & general topics",
};

export const courseSubject = (...args: Parameters<typeof inferCourseSubject>): CourseSubject => inferCourseSubject(...args) ?? "humanities";

export const courseCover = (subject: CourseSubject) => `/course-covers/${subject}.webp`;
