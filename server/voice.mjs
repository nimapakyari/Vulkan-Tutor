import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
export const hasLocalVoice = process.platform === "darwin";
const regionalVoices = new Map([["au", "Karen"], ["ie", "Moira"]]);

export async function speech(text, language, signal, playbackVoice = "male") {
  const folder = await mkdtemp(join(tmpdir(), "any-voice-"));
  try {
    const region = language.toLowerCase().split("-").find(part => regionalVoices.has(part));
    const preferred = playbackVoice === "male" ? "Daniel" : regionalVoices.get(region) || "Samantha";
    const voice = process.env.ANY_TTS_VOICE || preferred;
    const aiff = join(folder, "speech.aiff");
    const output = join(folder, "speech.m4a");
    await run("/usr/bin/say", ["-v", voice, "-r", "158", "-o", aiff, "--", text], { timeout: 20_000, signal });
    await run("/usr/bin/afconvert", ["-f", "m4af", "-d", "aac", aiff, output], { timeout: 15_000, signal });
    return await readFile(output);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
