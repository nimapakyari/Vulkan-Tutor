declare module "virtual:vulkan-offline-courses" {
  export const offlineCourses: { course: import("../types").Course; lessons: import("../types").Lesson[] }[];
}
