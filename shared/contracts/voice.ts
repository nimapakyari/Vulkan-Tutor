import { z } from "zod";

export const voiceLanguageSchema = z.string().regex(/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8}){0,3}$/).default("en-US");
export const playbackSpeedRange = { min: 0.65, default: 1, max: 1.5 } as const;
export const voiceTones = ["natural", "soft"] as const;
export type VoiceTone = typeof voiceTones[number];
export const playbackVoices = ["female", "male"] as const;
export type PlaybackVoice = typeof playbackVoices[number];
export const supertonicVoices = { female: "F5", male: "M5" } as const;
// Applied with native pitch preservation. Other providers control their own tempo.
export const supertonicEnglishRate = 1;
export const isLoopbackVoiceHost = (hostname: string) => ["localhost", "127.0.0.1", "[::1]"].includes(hostname);

const endpoint = z.string().trim().max(512).refine((value) => {
  try {
    const url = new URL(value);
    const loopback = isLoopbackVoiceHost(url.hostname);
    return !url.username && !url.password && !url.hash &&
      (url.protocol === "https:" || url.protocol === "http:" && loopback);
  } catch { return false; }
}, "Enter an HTTPS endpoint or a local HTTP endpoint on localhost.");

const connection = {
  endpoint,
  tokenVariable: z.string().trim().regex(/^ANY_VOICE_TOKEN_[A-Z0-9_]{1,48}$/).optional(),
  model: z.string().trim().max(100).optional(),
};

export const speechSegmentsSchema = z.array(z.object({
  text: z.string().trim().min(1).max(240),
  language: voiceLanguageSchema,
})).min(2).max(12);

const speechConnection = {
  ...connection,
  format: z.enum(["json", "text", "segments"]),
  voice: z.string().trim().max(100).optional(),
};

export const voiceSettingsSchema = z.object({
  englishModel: z.enum(["supertonic", "kokoro"]).optional(),
  playbackVoice: z.enum(playbackVoices).optional(),
  playbackSpeed: z.number().min(playbackSpeedRange.min).max(playbackSpeedRange.max).default(playbackSpeedRange.default),
  playbackTone: z.enum(voiceTones).default("natural"),
  transcription: z.discriminatedUnion("provider", [
    z.object({ provider: z.literal("off") }),
    z.object({ provider: z.literal("http"), ...connection, format: z.enum(["multipart", "binary"]) }),
  ]),
  playback: z.discriminatedUnion("provider", [
    z.object({ provider: z.enum(["off", "automatic", "browser"]) }),
    z.object({ provider: z.literal("http"), ...speechConnection, englishOnly: z.boolean().optional(),
      languages: z.array(z.string().regex(/^[a-z]{2,3}$/)).min(1).max(200).optional(),
      voices: z.array(z.string().trim().min(1).max(100)).min(1).max(64).optional() }),
  ]),
});

export type VoiceSettings = z.infer<typeof voiceSettingsSchema>;
export const isSupertonic = (playback: VoiceSettings["playback"]) => playback.provider === "http"
  && playback.format !== "text" && /^(?:supertone\/)?supertonic[- _]?3$/i.test(playback.model ?? "");

export function selectedVoice({ playbackVoice }: VoiceSettings): PlaybackVoice {
  // Old installations stored the service's default F5 ID even when no
  // teacher was chosen. Only a deliberate voice preference overrides this.
  return playbackVoice ?? "male";
}

export const defaultVoiceSettings: VoiceSettings = {
  playbackSpeed: playbackSpeedRange.default, playbackTone: "natural", transcription: { provider: "off" }, playback: { provider: "off" },
};
