export type LessonMedia = {
  file: string;
  kind: "audio" | "video";
  mime: "audio/mpeg" | "video/mp4";
  label: string;
  description: string;
  duration: number;
  credit: string;
  transcript: string;
  captions?: string;
  width?: number;
  height?: number;
};

export const lessonMediaCatalog = {
  "echo-intervals": {
    file: "echo-intervals.mp3",
    kind: "audio",
    mime: "audio/mpeg",
    label: "Two echo intervals",
    description: "Two synthetic pulses, each followed by a quieter echo. Compare the time gaps.",
    duration: 10,
    credit: "Original Vulkan sound demonstration.",
    transcript: "At 1.00 s a pulse sounds. Its quieter echo follows at 1.32 s. A second pulse sounds at 5.00 s. Its quieter echo follows at 5.82 s. The gaps are 0.32 s and 0.82 s.",
  },
  "pendulum-motion": {
    file: "pendulum-motion.mp4",
    kind: "video",
    mime: "video/mp4",
    label: "A pendulum in motion",
    description: "A side-view illustration of a pendulum crossing its lowest point and reversing at each end.",
    duration: 10,
    credit: "Original Vulkan motion demonstration.",
    transcript: "The pendulum begins held to the left. It is released at 1 s, crosses the bottom at 2 s and turns on the right at 3 s. It repeats the same motion in reverse, crossing the bottom at 4 s and turning on the left at 5 s. The bar is fullest at the bottom and empty at each turn. The clip ends with the pendulum held to the left at 9 s.",
    captions: "WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nHeld at the left endpoint\n\n00:00:01.000 --> 00:00:01.700\nReleased\n\n00:00:01.700 --> 00:00:02.350\nCrosses the lowest point\n\n00:00:02.620 --> 00:00:03.350\nTurns at the right endpoint\n\n00:00:03.650 --> 00:00:04.350\nCrosses the lowest point\n\n00:00:04.650 --> 00:00:05.350\nTurns at the left endpoint\n\n00:00:05.650 --> 00:00:06.350\nCrosses the lowest point\n\n00:00:06.650 --> 00:00:07.350\nTurns at the right endpoint\n\n00:00:07.650 --> 00:00:08.350\nCrosses the lowest point\n\n00:00:08.650 --> 00:00:09.350\nReturns to the left endpoint\n",
    width: 800,
    height: 450,
  },
} as const satisfies Record<string, LessonMedia>;

export type LessonMediaId = keyof typeof lessonMediaCatalog;
export const lessonMediaIds = Object.keys(lessonMediaCatalog) as LessonMediaId[];
export const lessonMediaByteLimit = 2 * 1024 * 1024;

export function getLessonMedia(id: unknown): LessonMedia | undefined {
  return typeof id === "string" && Object.hasOwn(lessonMediaCatalog, id) ? lessonMediaCatalog[id as LessonMediaId] : undefined;
}
