import { z } from "zod";

export const voiceLanguageSchema = z.string().regex(/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8}){0,3}$/).default("en-US");

const endpoint = z.string().trim().max(512).refine((value) => {
  try {
    const url = new URL(value);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return !url.username && !url.password && !url.hash &&
      (url.protocol === "https:" || url.protocol === "http:" && loopback);
  } catch { return false; }
}, "Enter an HTTPS endpoint or a local HTTP endpoint on localhost.");

const connection = {
  endpoint,
  tokenVariable: z.string().trim().regex(/^ANY_VOICE_TOKEN_[A-Z0-9_]{1,48}$/).optional(),
  model: z.string().trim().max(100).optional(),
};

export const voiceSettingsSchema = z.object({
  transcription: z.discriminatedUnion("provider", [
    z.object({ provider: z.literal("off") }),
    z.object({ provider: z.literal("http"), ...connection, format: z.enum(["multipart", "binary"]) }),
  ]),
  playback: z.discriminatedUnion("provider", [
    z.object({ provider: z.enum(["automatic", "browser"]) }),
    z.object({ provider: z.literal("http"), ...connection, format: z.enum(["json", "text"]), voice: z.string().trim().max(100).optional() }),
  ]),
});

export type VoiceSettings = z.infer<typeof voiceSettingsSchema>;
export const defaultVoiceSettings: VoiceSettings = { transcription: { provider: "off" }, playback: { provider: "automatic" } };
