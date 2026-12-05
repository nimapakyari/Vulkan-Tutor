export const activityIconPaths = {
  check: "m5 12 4 4L19 6",
  reset: "M4 11a8 8 0 1 1 2.4 6M4 5v6h6",
  retry: "M4 11a8 8 0 1 1 2.4 6M4 5v6h6",
  replay: "M4 11a8 8 0 1 1 2.4 6M4 5v6h6",
  undo: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-2",
  next: "m9 6 6 6-6 6",
  previous: "m15 6-6 6 6 6",
  step: "m8 6 6 6-6 6m8-12v12",
  play: "M8 5v14l11-7z",
  pause: "M8 5h3v14H8zm6 0h3v14h-3z",
  stop: "M6 6h12v12H6z",
  bookmark: "M6 4h12v17l-6-4-6 4z",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2",
  send: "m3 4 18 8-18 8 4-8-4-8Zm4 8h14",
  info: "M12 10.5v5m0-8v.1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  listen: "M3 9h4l5-4v14l-5-4H3zm13 0a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12",
  transcript: "M6 4h12v16H6zM9 8h6m-6 4h6m-6 4h4",
  adjust: "M4 7h8m4 0h4M4 17h4m4 0h8M12 5v4M8 15v4",
  ruler: "M3 16 16 3l5 5L8 21zM7 12l2 2m1-5 2 2m1-5 2 2",
} as const;

export type ActivityIconName = keyof typeof activityIconPaths;
export const filledActivityIcon = (name: ActivityIconName) => name === "play" || name === "pause" || name === "stop";
