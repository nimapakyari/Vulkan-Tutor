import { EventEmitter } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createVoiceRoutes } from "../server/http/voiceRoutes.mjs";
import { speech } from "../server/voice.mjs";

vi.mock("../server/voice.mjs", () => ({ hasLocalVoice: true, speech: vi.fn(async () => Buffer.from("audio")) }));

const settings = {
  playback: { provider: "http", format: "segments", endpoint: "http://127.0.0.1:5001/speak", languages: ["en","de"] },
  transcription: { provider: "http", format: "multipart", endpoint: "http://localhost:5002/listen" },
};

let dir, routes;
beforeEach(async () => {
  const root = ".demo-state/live-voice";
  await mkdir(root, {recursive: true});
  dir = await mkdtemp(join(root, "services-"));
  routes = createVoiceRoutes(dir);
  await save(settings);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(dir, {recursive: true, force: true});
});

const save = data => writeFile(join(dir, "voice-settings.json"), JSON.stringify(data));
async function call(path, body) {
  const request = Readable.from(body ? [body] : []);
  request.headers = {"content-type": "audio/wav"};
  request.method = body ? "POST" : "GET";
  const response = Object.assign(new EventEmitter(), {
    writeHead(status) { this.status = status; },
    end(data) { this.data = data; },
  });
  const url = new URL(path, "http://localhost");
  await routes({request, response, url, shutdownSignal: new AbortController().signal});
  return response;
}

test("a settings change cannot redirect a live turn to a remote service", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  const capabilities = JSON.parse((await call("/api/voice/live")).data);
  expect(capabilities).toEqual({canListen: true, canSpeak: true, playbackSpeed: 1, playbackTone: "soft", playbackVoice: "male"});
  await save({
    playback: { ...settings.playback, endpoint: "https://voice.example.org/speak" },
    transcription: { ...settings.transcription, endpoint: "https://localhost.example.org/listen" },
  });
  await expect(call("/api/voice/live/transcribe", Buffer.from("sample"))).rejects.toThrow("local");
  await expect(call("/api/voice/live/speak", '{"text":"Hello."}')).rejects.toThrow("local");
  expect(fetcher).not.toHaveBeenCalled();
});

test("live requests stay in English and the original course endpoints still support other languages", async () => {
  const fetcher = vi.fn(async () => Response.json({text:"  Good morning.  "}));
  vi.stubGlobal("fetch", fetcher);
  const audio = Buffer.from("sample");
  await expect(call("/api/voice/live/transcribe?language=de", audio)).rejects.toThrow("English");
  await expect(call("/api/voice/live/speak", '{"text":"Hallo.","language":"de"}')).rejects.toThrow("English");
  expect(fetcher).not.toHaveBeenCalled();
  const result = await call("/api/voice/live/transcribe", audio);
  expect(JSON.parse(result.data)).toEqual({ text: "Good morning." });
  const [url, options] = fetcher.mock.calls[0];
  expect(url).toBe(settings.transcription.endpoint);
  expect(options.redirect).toBe("error");
  expect(options.body.get("language")).toBe("en");
  await call("/api/voice/transcribe?language=de", audio);
  expect(fetcher.mock.calls[1][1].body.get("language")).toBe("de");
});

test("a one-click voice change applies to the next live and course requests without rewriting provider choices", async () => {
  const legacy = { ...settings, playbackSpeed: 1.12, playbackTone: "natural", playback: {
    ...settings.playback, model: "Supertonic 3", voice: "F5", voices: ["F1", "F2", "F3", "F4", "F5"],
    tokenVariable: "ANY_VOICE_TOKEN_TEST",
  } };
  await save(legacy);
  const voices = [];
  vi.stubGlobal("fetch", async (_url, { body }) => {
    voices.push(JSON.parse(body).voice);
    return new Response("abc", { headers: { "Content-Type": "audio/wav" } });
  });
  vi.stubEnv("ANY_VOICE_TOKEN_TEST", "synthetic");
  try {
    await call("/api/speak", '{"text":"First."}');
    for (const playbackVoice of ["male", "female"]) {
      const saved = await call("/api/voice/settings", JSON.stringify({ playbackVoice }));
      expect(JSON.parse(saved.data)).toEqual({ ...legacy, playbackVoice });
      expect(JSON.parse((await call("/api/voice/live")).data)).toEqual({
        canListen: true, canSpeak: true, playbackSpeed: 0.9, playbackTone: "soft", playbackVoice,
      });
      for (const path of ["/api/voice/live/speak", "/api/speak"]) {
        expect((await call(path, '{"text":"Good morning."}')).status).toBe(200);
      }
    }
    expect(voices).toEqual(["M5", "M5", "M5", "F3", "F3"]);
    await expect(call("/api/voice/settings", '{"playbackVoice":"unknown"}')).rejects.toThrow();
    expect(JSON.parse((await call("/api/voice/settings")).data)).toEqual({ ...legacy, playbackVoice: "female" });
  } finally { vi.unstubAllEnvs(); }
});

test("legacy male Supertonic profiles resolve to the warm voice without rewriting the profile", async () => {
  await save({ ...settings, playback: { ...settings.playback, model: "supertonic-3", voice: "M1" } });
  const fetcher = vi.fn(async () => new Response("audio", { headers: { "Content-Type": "audio/wav" } }));
  vi.stubGlobal("fetch", fetcher);
  await call("/api/voice/live/speak", '{"text":"Try it."}');
  expect(JSON.parse(fetcher.mock.calls[0][1].body).voice).toBe("M5");
  expect(JSON.parse((await call("/api/voice/settings")).data).playback.voice).toBe("M1");
});

test("automatic macOS speech receives the same default and explicit speakers as Live", async () => {
  await save({ ...settings, playback: { provider: "automatic" } });
  await call("/api/speak", '{"text":"First."}');
  expect(speech).toHaveBeenLastCalledWith("First.", "en-US", expect.anything(), "male");
  await call("/api/voice/settings", '{"playbackVoice":"female"}');
  await call("/api/voice/live/speak", '{"text":"Next."}');
  expect(speech).toHaveBeenLastCalledWith("Next.", "en-US", expect.anything(), "female");
});

test("a speaker choice cannot replace a custom service's own voice ID", async () => {
  await save({ ...settings, playbackVoice: "male", playback: { ...settings.playback, voice: "reader-12" } });
  const fetcher = vi.fn(async () => new Response("audio", { headers: { "Content-Type": "audio/wav" } }));
  vi.stubGlobal("fetch", fetcher);
  await call("/api/speak", '{"text":"Try it."}');
  expect(JSON.parse(fetcher.mock.calls[0][1].body).voice).toBe("reader-12");
});
