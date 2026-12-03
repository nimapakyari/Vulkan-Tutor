import { workspaceStorage } from "../app/workspaceStorage";
import { useEffect, useState } from "react";
import type { CourseOptions } from "../../shared/contracts/course";
import { courseOptionsSchema } from "../../shared/contracts/course";
import { isSoundscapeChoice, type SoundscapeChoice } from "./ambientScore";

const storageKey = "vulkan/preferences/v1";
type Preferences = { motion: boolean; transparency: boolean; largeType: boolean; soundscape: SoundscapeChoice; course: CourseOptions };

const defaults: Preferences = { motion: true, transparency: true, largeType: false, soundscape: "auto", course: {} };

function readPreferences(): Preferences {
  try {
    const stored = JSON.parse(workspaceStorage.getItem(storageKey) ?? "null");
    if (!stored) return defaults;
    const parsed = courseOptionsSchema.safeParse(stored.course);
    return { motion: stored.motion !== false, transparency: stored.transparency !== false, largeType: stored.largeType === true,
      soundscape: isSoundscapeChoice(stored.soundscape) ? stored.soundscape : defaults.soundscape,
      course: parsed.success ? parsed.data : {} };
  } catch { return defaults; }
}

export function useWorkspacePreferences() {
  const [preferences, setPreferences] = useState(readPreferences);
  useEffect(() => {
    document.documentElement.dataset.workspaceMotion = preferences.motion ? "auto" : "reduced";
    document.documentElement.dataset.workspaceTransparency = preferences.transparency ? "auto" : "reduced";
    document.documentElement.dataset.workspaceType = preferences.largeType ? "large" : "normal";
    try { workspaceStorage.setItem(storageKey, JSON.stringify(preferences)); } catch { /* Settings still apply for this visit. */ }
  }, [preferences]);
  return [preferences, setPreferences] as const;
}
