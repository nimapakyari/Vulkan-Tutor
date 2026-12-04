import { useQuery } from "@tanstack/react-query";
import { defaultVoiceSettings, type VoiceSettings } from "../../../shared/contracts/voice";
import { json } from "../../app/apiClient";
import { offlinePreview } from "../../app/offlinePreview";

export const voiceSettingsKey = ["voice-settings"] as const;

export function useVoiceSettings() {
  return useQuery({
    queryKey: voiceSettingsKey,
    queryFn: ({ signal }) => offlinePreview ? Promise.resolve(defaultVoiceSettings) : json<VoiceSettings>("/api/voice/settings", { signal }),
    staleTime: 60_000,
  });
}
