import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { defaultVoiceSettings, voiceSettingsSchema, type VoiceSettings } from "../../../shared/contracts/voice";
import { json, post } from "../../app/apiClient";
import { offlinePreview } from "../../app/offlinePreview";
import { useVoiceSettings, voiceSettingsKey } from "../study/voiceSettings";

type HttpConnection = { endpoint: string; tokenVariable?: string; model?: string; voice?: string };
const empty = { endpoint: "" };
const clearEmpty = (value: string) => value.trim() || undefined;

export function VoiceSettingsPanel() {
  const voice = useVoiceSettings();
  if (offlinePreview) return null;
  if (voice.isPending) return <section className="settings-group"><h3>Voice services</h3><p role="status">Loading voice settings…</p></section>;
  return <VoiceForm key={JSON.stringify(voice.data)} saved={voice.data ?? defaultVoiceSettings} loadError={voice.error?.message} />;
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
    <label>Server token variable <span>optional</span>
      <input placeholder="ANY_VOICE_TOKEN_MY_SERVICE" maxLength={64} value={value.tokenVariable ?? ""}
        pattern="ANY_VOICE_TOKEN_[A-Z0-9_]+" onChange={event => onChange({ ...value, tokenVariable: clearEmpty(event.target.value) })} />
    </label>
  </div>;
}

function VoiceForm({ saved, loadError }: { saved: VoiceSettings; loadError?: string }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState(saved);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(loadError ?? "");
  const changed = Boolean(loadError) || JSON.stringify(draft) !== JSON.stringify(saved);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const parsed = voiceSettingsSchema.safeParse(draft);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Check the voice settings."); return; }
    setSubmitting(true);
    setError("");
    try {
      const updated = await json<VoiceSettings>("/api/voice/settings", post(parsed.data));
      client.setQueryData(voiceSettingsKey, updated);
      setDraft(updated);
    } catch (reason) { setError((reason as Error).message); }
    finally { setSubmitting(false); }
  }
  const { playback, transcription } = draft;
  return <section className="settings-group" aria-labelledby="voice-heading">
    <h3 id="voice-heading">Voice services</h3>
    <form className="voice-settings" onSubmit={save}>
      <fieldset disabled={submitting}>
        <label className="voice-provider">Read text aloud (TTS)
          <select value={playback.provider} onChange={event => setDraft({ ...draft, playback:
            event.target.value === "http" ? { provider: "http", ...empty, format: "json" } :
              { provider: event.target.value === "browser" ? "browser" : "automatic" } })}>
            <option value="automatic">Automatic</option><option value="browser">Browser voices</option><option value="http">Custom HTTP service</option>
          </select>
        </label>
        {playback.provider === "http" && <>
          <label className="voice-provider">Speech request format
            <select value={playback.format} onChange={event => setDraft({ ...draft, playback: { ...playback, format: event.target.value === "text" ? "text" : "json" } })}>
              <option value="json">Speech JSON</option><option value="text">Plain text</option>
            </select>
          </label>
          <ServiceFields value={playback} model={playback.format === "json"} voice={playback.format === "json"}
            onChange={value => setDraft({ ...draft, playback: { ...playback, ...value } })} />
        </>}
      </fieldset>
      <fieldset disabled={submitting}>
        <label className="voice-provider">Transcribe recordings (ASR)
          <select value={transcription.provider} onChange={event => setDraft({ ...draft, transcription:
            event.target.value === "http" ? { provider: "http", ...empty, format: "multipart" } : { provider: "off" } })}>
            <option value="off">Off</option><option value="http">Custom HTTP service</option>
          </select>
        </label>
        {transcription.provider === "http" && <>
          <label className="voice-provider">Recording request format
            <select value={transcription.format} onChange={event => setDraft({ ...draft, transcription: { ...transcription, format: event.target.value === "binary" ? "binary" : "multipart" } })}>
              <option value="multipart">Multipart upload</option><option value="binary">Raw audio</option>
            </select>
          </label>
          <ServiceFields value={transcription} onChange={value => setDraft({ ...draft, transcription: { ...transcription, ...value } })} />
        </>}
      </fieldset>
      {(playback.provider === "http" || transcription.provider === "http") && <p className="settings-status">
        Use a local HTTP or remote HTTPS endpoint. Requested audio or text goes to the service you configure.
      </p>}
      {error && <p className="settings-status" role="alert">{error}</p>}
      {changed && <button className="primary-button" type="submit" disabled={submitting}>{submitting ? "Saving…" : "Save voice settings"}</button>}
    </form>
  </section>;
}
