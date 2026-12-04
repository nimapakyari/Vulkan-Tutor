declare module "virtual:vulkan-offline-courses" {
  export const offlineCourses: { course: import("../../src/types").Course; lessons: import("../../src/types").Lesson[] }[];
}
