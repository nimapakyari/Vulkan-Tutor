import { useQuery } from "@tanstack/react-query";
import { defaultVoiceSettings, type VoiceSettings } from "../../../shared/contracts/voice";
import { json } from "../../app/apiClient";
import { offlinePreview } from "../../app/offlinePreview";
import { workspaceStorage } from "../../app/workspaceStorage";

export const voiceSettingsKey = ["voice-settings"] as const;
const demoVoiceKey = "vulkan.preview-narration";

export function saveDemoNarration(enabled: boolean) {
  workspaceStorage.setItem(demoVoiceKey, enabled ? "browser" : "off");
  return demoVoiceSettings();
}

function demoVoiceSettings(): VoiceSettings {
  return { ...defaultVoiceSettings, playback: { provider: workspaceStorage.getItem(demoVoiceKey) === "browser" ? "browser" : "off" } };
}

export function useVoiceSettings() {
  return useQuery({
    queryKey: voiceSettingsKey,
    queryFn: ({ signal }) => offlinePreview ? Promise.resolve(demoVoiceSettings()) : json<VoiceSettings>("/api/voice/settings", { signal }),
    staleTime: 60_000,
  });
}
