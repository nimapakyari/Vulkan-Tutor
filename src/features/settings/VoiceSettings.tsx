import { useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isSupertonic, playbackVoices, selectedVoice, voiceSettingsSchema, type VoiceSettings, type PlaybackVoice } from "../../../shared/contracts/voice";
import { json, post } from "../../app/apiClient";
import { offlinePreview } from "../../app/offlinePreview";
import { LoaderGrid } from "../../ui/LoaderGrid";
import { saveDemoNarration, useVoiceSettings, voiceSettingsKey } from "../study/voiceSettings";

type HttpConnection = { endpoint: string; tokenVariable?: string; model?: string; voice?: string };
const empty = { endpoint: "" };
const clearEmpty = (value: string) => value.trim() || undefined;

export function VoiceSettingsPanel() {
  const voice = useVoiceSettings();
  const client = useQueryClient();
  if (offlinePreview) return <section className="settings-group" aria-labelledby="voice-heading">
    <h3 id="voice-heading">Voice services</h3>
    <label className="settings-row">
      <span className="settings-copy"><strong>Browser narration</strong><small>Read lesson text with an installed voice for this visit.</small></span>
      <input className="settings-switch" type="checkbox" role="switch" checked={voice.data?.playback.provider === "browser"}
        onChange={event => client.setQueryData(voiceSettingsKey, saveDemoNarration(event.target.checked))} />
    </label>
  </section>;
  if (!voice.data) return <section className="settings-group" aria-labelledby="voice-heading">
    <h3 id="voice-heading">Voice services</h3>
    {voice.isError ? <div className="settings-recovery">
      <p className="settings-status" role="alert">{voice.error.message}</p>
      <button type="button" className="secondary-button" aria-disabled={voice.isFetching || undefined}
        onClick={() => { if (!voice.isFetching) void voice.refetch(); }}>
        {voice.isFetching ? "Trying again…" : "Try again"}
      </button>
    </div> : <p className="settings-status" role="status"><LoaderGrid />Loading voice settings…</p>}
  </section>;
  return <VoiceForm saved={voice.data} />;
}

function ServiceFields({ value, onChange, model = true, voice = false }: {
  value: HttpConnection; onChange: (value: HttpConnection) => void; model?: boolean; voice?: boolean;
}) {
  return <div className="voice-fields">
    <label className="voice-endpoint">Endpoint URL
      <input type="url" required maxLength={512} value={value.endpoint} placeholder="http://127.0.0.1:8000/…"
        onChange={event => onChange({ ...value, endpoint: event.target.value })} />
    </label>
    {model && <label>Model <span>optional for compatible services</span>
      <input maxLength={100} value={value.model ?? ""} onChange={event => onChange({ ...value, model: clearEmpty(event.target.value) })} />
    </label>}
    {voice && <label>Voice <span>optional</span>
      <input maxLength={100} value={value.voice ?? ""} onChange={event => onChange({ ...value, voice: clearEmpty(event.target.value) })} />
    </label>}
    <label className="voice-token">Server token variable <span>optional</span>
      <input placeholder="ANY_VOICE_TOKEN_MY_SERVICE" maxLength={64} value={value.tokenVariable ?? ""}
        pattern="ANY_VOICE_TOKEN_[A-Z0-9_]+" onChange={event => onChange({ ...value, tokenVariable: clearEmpty(event.target.value) })} />
    </label>
  </div>;
}

function VoiceForm({ saved }: { saved: VoiceSettings }) {
  const client = useQueryClient();
  const [edited, setDraft] = useState<VoiceSettings>();
  const draft = edited ?? saved;
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const advanced = useRef<HTMLDetailsElement>(null);
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  function edit(next: VoiceSettings) {
    setDraft(next);
    setError("");
    setConfirmed(false);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !changed) return;
    const parsed = voiceSettingsSchema.safeParse(draft);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      if (advanced.current && (issue?.path[0] === "playback" || issue?.path[0] === "transcription")) advanced.current.open = true;
      setError(issue?.message ?? "Check the voice settings.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const updated = await json<VoiceSettings>("/api/voice/settings", post(parsed.data));
      await client.cancelQueries({ queryKey: voiceSettingsKey });
      client.setQueryData(voiceSettingsKey, updated);
      void client.invalidateQueries({queryKey:["voice-settings","live"]});
      setDraft(undefined);
      setConfirmed(true);
    } catch (reason) { setError((reason as Error).message); }
    finally { setSubmitting(false); }
  }
  const { playback, transcription } = draft;
  const speaker = selectedVoice(draft);
  const presetVoices = isSupertonic(playback) || (playback.provider === "http" && playback.format !== "text" &&
    playbackVoices.every(name => playback.voices?.some(value => value.toLowerCase() === name)));
  const kokoro = useQuery({
    queryKey: ["voice-settings", "kokoro"], enabled: isSupertonic(saved.playback),
    queryFn: () => json<{available:boolean}>("/api/voice/kokoro"), retry: false,
  });
  const useKokoro = isSupertonic(playback) && draft.englishModel === "kokoro";
  async function switchPreference(change: Pick<VoiceSettings, "englishModel" | "playbackVoice">) {
    if (submitting) return;
    setSubmitting(true);
    setError("");
    setConfirmed(false);
    try {
      await client.cancelQueries({queryKey:voiceSettingsKey});
      const updated=await json<VoiceSettings>("/api/voice/settings",post(change));
      client.setQueryData(voiceSettingsKey,updated);
      setDraft(previous=>previous ? {...previous,...change} : undefined);
      await client.invalidateQueries({queryKey:["voice-settings","live"]});
    } catch (reason) { setError((reason as Error).message); }
    finally { setSubmitting(false); }
  }
  return <section className="settings-group" aria-labelledby="voice-heading">
    <h3 id="voice-heading">Voice services</h3>
    <form className="voice-settings" onSubmit={save} aria-busy={submitting || undefined} onInvalid={event => {
      if (advanced.current?.contains(event.target as HTMLElement)) advanced.current.open = true;
    }}>
      {isSupertonic(playback) && (kokoro.data?.available || useKokoro) && <>
        <div className="teacher-voice" role="group" aria-label="English narration">
          <span>English narration</span>
          <div>{(["supertonic","kokoro"] as const).map(model =>
            <button key={model} type="button" disabled={submitting} aria-pressed={(draft.englishModel ?? "supertonic") === model}
              onClick={() => { if ((draft.englishModel ?? "supertonic") !== model) void switchPreference({englishModel:model}); }}>
              {model === "kokoro" ? "Kokoro" : "Supertonic"}
            </button>)}</div>
        </div>
        {useKokoro && <small role="status">{kokoro.data?.available === false ? "Kokoro is offline. Select Supertonic to keep listening." :
          "Heart/Bella for English. Supertonic for other languages."}</small>}
      </>}
      {(presetVoices || playback.provider === "browser" || playback.provider === "automatic") && <div className="teacher-voice" role="group" aria-labelledby="teacher-voice">
        <span id="teacher-voice">{useKokoro ? "Other languages" : "Teacher voice"}</span>
        <div>{playbackVoices.map(value=>
          <button key={value} type="button" aria-pressed={speaker===value} disabled={submitting}
            onClick={()=>{ if (value !== speaker) void switchPreference({playbackVoice:value}); }}>{value==="female" ? "Female" : "Male"}</button>)}</div>
      </div>}
      <details className="voice-advanced" ref={advanced}>
        <summary>Advanced voice services</summary>
        <div className="voice-advanced-fields">
          <fieldset disabled={submitting}>
            <label className="voice-provider">Read text aloud (TTS)
              <select value={playback.provider} onChange={event => edit({ ...draft, playback:
                event.target.value === "http" ? { provider: "http", ...empty, format: "json" } :
                  { provider: event.target.value === "browser" ? "browser" : event.target.value === "automatic" ? "automatic" : "off" } })}>
                <option value="off">Off</option><option value="automatic">Automatic</option><option value="browser">Browser voices</option><option value="http">Custom HTTP service</option>
              </select>
            </label>
            {playback.provider === "http" && <>
              <label className="voice-provider">Speech request format
                <select value={playback.format} onChange={event => edit({ ...draft, playback: { ...playback, format: event.target.value as typeof playback.format } })}>
                  <option value="json">Speech JSON</option><option value="segments">Multilingual JSON</option><option value="text">Plain text</option>
                </select>
              </label>
              {!presetVoices && playback.voices && playback.format !== "text" && <label className="voice-provider">Service voice
                <select value={playback.voice ?? ""} onChange={event=>edit({...draft,playbackVoice:undefined,playback:{...playback,voice:event.target.value}})}>
                  {playback.voices.map(name=><option key={name} value={name}>{name}</option>)}
                </select>
              </label>}
              <ServiceFields value={playback} model={playback.format !== "text"} voice={!presetVoices && playback.format !== "text" && !playback.voices}
                onChange={value => {
                  const changedService = value.endpoint !== playback.endpoint || value.model !== playback.model;
                  edit({ ...draft, playback: { ...playback, ...value,
                    ...(changedService && { languages: undefined, voices: undefined }) } });
                }} />
              <label className="voice-language-limit">
                <input type="checkbox" checked={playback.englishOnly ?? false}
                  onChange={event => edit({ ...draft, playback: { ...playback, englishOnly: event.target.checked || undefined } })} />
                <span>Use this service for English only</span>
              </label>
            </>}
          </fieldset>
          <fieldset disabled={submitting}>
            <label className="voice-provider">Transcribe recordings (ASR)
              <select value={transcription.provider} onChange={event => edit({ ...draft, transcription:
                event.target.value === "http" ? { provider: "http", ...empty, format: "multipart" } : { provider: "off" } })}>
                <option value="off">Off</option><option value="http">Custom HTTP service</option>
              </select>
            </label>
            {transcription.provider === "http" && <>
              <label className="voice-provider">Recording request format
                <select value={transcription.format} onChange={event => edit({ ...draft, transcription: { ...transcription, format: event.target.value === "binary" ? "binary" : "multipart" } })}>
                  <option value="multipart">Multipart upload</option><option value="binary">Raw audio</option>
                </select>
              </label>
              <ServiceFields value={transcription} onChange={value => edit({ ...draft, transcription: { ...transcription, ...value } })} />
            </>}
          </fieldset>
          {(playback.provider === "http" || transcription.provider === "http") && <p className="settings-status">
            Use a local HTTP or remote HTTPS endpoint. Requested audio or text goes to the service you configure.
          </p>}
        </div>
      </details>
      {error && <p className="settings-status" role="alert">{error}</p>}
      {(changed || confirmed) && <div className="voice-save-actions ui-panel-arrive">
        <button className="primary-button" type="submit" aria-disabled={submitting || !changed || undefined}>
          {submitting && <LoaderGrid />}{submitting ? "Saving…" : "Save voice settings"}
        </button>
        <span className="settings-save-status" role="status">{confirmed && !changed ? "Saved" : ""}</span>
      </div>}
    </form>
  </section>;
}
