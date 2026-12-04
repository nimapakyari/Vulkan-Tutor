import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
export const hasLocalVoice = process.platform === "darwin";
const englishVoices = new Map([["gb", "Daniel"], ["au", "Karen"], ["ie", "Moira"]]);

export async function speech(text, language) {
  const folder = await mkdtemp(join(tmpdir(), "any-voice-"));
  try {
    const region = language.toLowerCase().split("-").find(part => englishVoices.has(part));
    const voice = process.env.ANY_TTS_VOICE || englishVoices.get(region) || "Samantha";
    const aiff = join(folder, "speech.aiff");
    const output = join(folder, "speech.m4a");
    await run("/usr/bin/say", ["-v", voice, "-r", "166", "-o", aiff, "--", text], { timeout: 20_000 });
    await run("/usr/bin/afconvert", ["-f", "m4af", "-d", "aac", aiff, output], { timeout: 15_000 });
    return await readFile(output);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
