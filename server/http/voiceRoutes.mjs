import { randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  defaultVoiceSettings, isLoopbackVoiceHost, isSupertonic, selectedVoice, speechSegmentsSchema,
  supertonicEnglishRate, supertonicVoices, voiceLanguageSchema, voiceSettingsSchema,
} from "../../shared/contracts/voice.ts";
import { hasLocalVoice, speech } from "../voice.mjs";
import { InputError, readBody, responseSignal, sendJson } from "./transport.mjs";

const kokoro = { endpoint: "http://127.0.0.1:4436/speech", format: "json", voice: "heart-bella" };
async function kokoroReady() {
  try {
    const result = await fetch(new URL("/health", kokoro.endpoint), { redirect: "error", signal: AbortSignal.timeout(1200) });
    const info = result.ok && await result.json();
    return Boolean(info && /^Kokoro-82M/i.test(info.model) && info.voice === kokoro.voice);
  } catch { return false; }
}

const recordingLimit = 12 * 1024 * 1024;
const audioTypes = new Map([
  ["audio/webm", "webm"], ["audio/ogg", "ogg"], ["audio/mp4", "m4a"],
  ["audio/wav", "wav"], ["audio/x-wav", "wav"], ["audio/mpeg", "mp3"],
  ["audio/aac", "aac"], ["audio/flac", "flac"],
]);
const mediaType = (value) => String(value ?? "").split(";")[0].trim().toLowerCase();
const languageBase = (language) => language.split("-")[0];

// Never pass a live recording to a non-local service, even if Settings changed
// in another window after the learner turned on the microphone.
function liveServices(config) {
  const { playback, transcription } = config;
  const local = service => service.provider === "http" && isLoopbackVoiceHost(new URL(service.endpoint).hostname)
    && (!service.tokenVariable || Boolean(process.env[service.tokenVariable]));
  return {
    canListen: local(transcription),
    canSpeak: playback.provider === "automatic" ? hasLocalVoice :
      local(playback) && (!playback.languages || playback.languages.includes("en")),
    ...(isSupertonic(playback) && config.englishModel ? { englishModel: config.englishModel } : {}),
    playbackVoice: selectedVoice(config), playbackSpeed: isSupertonic(playback) ? supertonicEnglishRate : 1,
    playbackTone: "soft",
  };
}

// Keep provider-specific IDs intact. Legacy Supertonic installs can include
// a female-only UI list even when the engine ships with all ten voices.
function speakerFor(config) {
  const { playback, playbackVoice } = config;
  if (isSupertonic(playback)) return supertonicVoices[selectedVoice(config)];
  if (!playbackVoice) return playback.voice;
  return playback.voices?.find(name => name.toLowerCase() === playbackVoice) ?? playback.voice;
}

async function readBytes(stream, limit) {
  const chunks = [];
  let length = 0;
  for await (const chunk of stream) {
    length += chunk.byteLength;
    if (length > limit) throw new InputError("The audio or response is too large.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, length);
}

function providerRequest(config, signal, body, accept, headers = {}) {
  const token = config.tokenVariable && process.env[config.tokenVariable];
  if (config.tokenVariable && !token) throw new InputError("The configured voice token is missing from the Vulkan server environment.");
  return fetch(config.endpoint, {
    method: "POST", redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]), body,
    headers: { Accept: accept, ...headers, ...(token && { Authorization: "Bearer " + token }) },
  });
}

async function remoteAudio(config, text, language, signal, segments) {
  const plain = config.format === "text";
  const request = plain ? text : JSON.stringify({ input: text, model: config.model, voice: config.voice, segments });
  const result = await providerRequest(config, signal, request, "audio/*", {
    "Content-Type": plain ? "text/plain; charset=utf-8" : "application/json",
    "Accept-Language": language,
  });
  const type = mediaType(result.headers.get("content-type"));
  if (!result.ok || !audioTypes.has(type) || !result.body) {
    await result.body?.cancel();
    throw new Error("Invalid speech response");
  }
  return { type, bytes: await readBytes(result.body, recordingLimit) };
}

async function remoteTranscript(config, audio, type, language, signal) {
  let payload = audio;
  const headers = { "Accept-Language": language };
  if (config.format === "multipart") {
    payload = new FormData();
    payload.append("file", new Blob([audio], { type }), "recording." + audioTypes.get(type));
    payload.append("language", languageBase(language));
    if (config.model) payload.append("model", config.model);
  } else {
    headers["Content-Type"] = type;
    if (config.model) headers["X-Voice-Model"] = config.model;
  }
  const result = await providerRequest(config, signal, payload, "application/json, text/plain", headers);
  const format = mediaType(result.headers.get("content-type"));
  if (!result.ok || !result.body || !["application/json", "text/plain"].includes(format)) {
    await result.body?.cancel();
    throw new Error("Invalid transcription response");
  }
  const body = (await readBytes(result.body, 64_000)).toString("utf8");
  const text = format === "application/json" ? JSON.parse(body)?.text : body;
  if (typeof text !== "string") throw new Error("Invalid transcript");
  return text.trim().slice(0, 20_000);
}

export async function readVoiceSettings(directory) {
  try { return voiceSettingsSchema.parse(JSON.parse(await readFile(join(directory, "voice-settings.json"), "utf8"))); }
  catch (error) {
    if (error.code === "ENOENT") return defaultVoiceSettings;
    throw new InputError("Voice settings could not be read. Save the settings again to recover.");
  }
}

export function createVoiceRoutes(directory) {
  const path = join(directory, "voice-settings.json");
  const settings = () => readVoiceSettings(directory);
  let saving = Promise.resolve();

  async function save(data) {
    const preferenceOnly = Object.keys(data).length === 1 && (Object.hasOwn(data, "playbackVoice") || Object.hasOwn(data, "englishModel"));
    const parsed = voiceSettingsSchema.safeParse(preferenceOnly ? { ...await settings(), ...data } : data);
    if (!parsed.success) throw new InputError(parsed.error.issues[0]?.message);
    const temporary = path + "." + randomUUID();
    try {
      await writeFile(temporary, JSON.stringify(parsed.data, null, 2) + "\n", { mode: 0o600, flag: "wx" });
      await rename(temporary, path);
    } finally { await rm(temporary, { force: true }); }
    return parsed.data;
  }

  return async ({ request, response, url, shutdownSignal }) => {
    const { method } = request;
    if (method === "GET" && url.pathname === "/api/voice/kokoro") return sendJson(response, 200, { available: await kokoroReady() });
    if (url.pathname === "/api/voice/settings") {
      if (method === "GET") return sendJson(response, 200, await settings());
      if (method !== "POST") return false;
      const data = await readBody(request);
      const saved = saving.then(() => save(data));
      saving = saved.then(() => {}, () => {});
      return sendJson(response, 200, await saved);
    }
    const live = url.pathname.startsWith("/api/voice/live/");
    if (method === "GET" && url.pathname === "/api/voice/live") return sendJson(response, 200, liveServices(await settings()));
    const speaking = url.pathname === (live ? "/api/voice/live/speak" : "/api/speak");
    if (method !== "POST" || (!speaking && url.pathname !== (live ? "/api/voice/live/transcribe" : "/api/voice/transcribe"))) return false;
    const signal = responseSignal(response, shutdownSignal);
    const config = await settings();
    const { playback, transcription } = config;
    if (live) {
      const { canListen, canSpeak } = liveServices(config);
      if (!(speaking ? canSpeak : canListen)) throw new InputError("Choose a local English voice service in Settings.");
    }

    try {
      if (speaking) {
        const { text, language, segments } = await readBody(request);
        const locale = voiceLanguageSchema.parse(language);
        if (live && (languageBase(locale) !== "en" || segments !== undefined)) throw new InputError("Live speech requires English.");
        if (typeof text !== "string" || !text.trim() || text.length > 1800) throw new InputError("Enter text up to 1,800 characters.");
        if (playback.provider === "http" && playback.englishOnly && languageBase(locale) !== "en") {
          throw new InputError("The configured voice service is used for English only.");
        }
        const parts = segments === undefined ? undefined : speechSegmentsSchema.parse(segments);
        if (parts && (playback.provider !== "http" || playback.format !== "segments" ||
          parts.map(part => part.text).join(" ") !== text || parts[0].language !== locale ||
          parts.some(part => (playback.englishOnly && languageBase(part.language) !== "en") ||
            (playback.languages && !playback.languages.includes(languageBase(part.language)))))) {
          throw new InputError("The voice service cannot read these segments.");
        }
        const english = config.englishModel === "kokoro" && isSupertonic(playback) &&
          languageBase(locale) === "en" && !parts;
        const audio = english ? await remoteAudio(kokoro, text, locale, signal) :
          playback.provider === "http" ? await remoteAudio({ ...playback, voice: speakerFor(config) }, text, locale, signal, parts) :
          playback.provider === "automatic" && hasLocalVoice && languageBase(locale) === "en" ?
            { type: "audio/mp4", bytes: await speech(text, locale, signal, selectedVoice(config)) } : null;
        if (!audio?.bytes.length) throw new InputError("The selected voice could not play on the server.");
        response.writeHead(200, { "Content-Type": audio.type, "Content-Length": audio.bytes.length, "Cache-Control": "no-store" });
        response.end(audio.bytes);
        return true;
      }

      if (transcription.provider !== "http") throw new InputError("Choose a transcription service in Settings.");
      const type = mediaType(request.headers["content-type"]);
      if (!audioTypes.has(type)) throw new InputError("This recording format is unsupported.");
      const language = voiceLanguageSchema.parse(url.searchParams.get("language") ?? undefined);
      if (live && languageBase(language) !== "en") throw new InputError("Live dictation requires English.");
      const audio = await readBytes(request.iterator({ destroyOnReturn: false }), recordingLimit);
      if (!audio.length) throw new InputError("Record an answer first.");
      const text = await remoteTranscript(transcription, audio, type, language, signal);
      return sendJson(response, 200, { text });
    } catch (error) {
      if (response.destroyed) return true;
      if (error instanceof InputError || error.name === "ZodError") throw error;
      return sendJson(response, 502, { error: "The voice service could not respond. Check its settings and try again." });
    }
  };
}
