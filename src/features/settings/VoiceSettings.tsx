import { useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { defaultVoiceSettings, playbackSpeedRange, voiceSettingsSchema, type VoiceSettings } from "../../../shared/contracts/voice";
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
  if (!voice.data && voice.isPending) return <section className="settings-group" aria-labelledby="voice-heading">
    <h3 id="voice-heading">Voice services</h3>
    <p className="settings-status" role="status"><LoaderGrid />Loading voice settings…</p>
  </section>;
  return <VoiceForm saved={voice.data ?? defaultVoiceSettings}
    loadError={!voice.data ? voice.error?.message ?? "Voice settings couldn’t load." : undefined}
    retry={() => void voice.refetch()} retrying={voice.isFetching} />;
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

function VoiceForm({ saved, loadError, retry, retrying }: {
  saved: VoiceSettings; loadError?: string; retry: () => void; retrying: boolean;
}) {
  const client = useQueryClient();
  const [edited, setDraft] = useState<VoiceSettings>();
  const draft = edited ?? saved;
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const advanced = useRef<HTMLDetailsElement>(null);
  const changed = Boolean(loadError) || JSON.stringify(draft) !== JSON.stringify(saved);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || retrying || !changed) return;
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
      client.setQueryData(voiceSettingsKey, updated);
      setDraft(undefined);
      setConfirmed(true);
    } catch (reason) { setError((reason as Error).message); }
    finally { setSubmitting(false); }
  }
  const { playback, playbackSpeed, playbackTone = "natural", transcription } = draft;
  const speedLabel = (playbackSpeed ?? playbackSpeedRange.default).toFixed(2);
  return <section className="settings-group" aria-labelledby="voice-heading">
    <h3 id="voice-heading">Voice services</h3>
    {loadError && <p className="settings-status" role="alert">{loadError}
      <button type="button" className="text-button" disabled={retrying || submitting} onClick={retry}>
        {retrying ? "Trying again…" : "Try again"}
      </button>
    </p>}
    <form className="voice-settings" onSubmit={save} aria-busy={submitting || undefined} onInvalid={event => {
      if (advanced.current?.contains(event.target as HTMLElement)) advanced.current.open = true;
    }}>
      <label className="voice-speed">
        <span>Playback speed</span><span className="voice-speed-value" aria-hidden="true">{speedLabel}×</span>
        <input type="range" min={playbackSpeedRange.min} max={playbackSpeedRange.max} step={0.01} disabled={submitting}
          value={playbackSpeed ?? playbackSpeedRange.default} aria-valuetext={`${speedLabel} times normal`}
          onChange={event => setDraft({ ...draft, playbackSpeed: event.target.valueAsNumber })} />
      </label>
      <fieldset className="voice-tone" disabled={submitting}>
        <legend>Voice tone</legend>
        <div>
          <label><input type="radio" name="voice-tone" value="natural" checked={playbackTone === "natural"}
            onChange={() => setDraft({ ...draft, playbackTone: "natural" })} />Natural</label>
          <label><input type="radio" name="voice-tone" value="soft" checked={playbackTone === "soft"}
            onChange={() => setDraft({ ...draft, playbackTone: "soft" })} />Soft</label>
        </div>
      </fieldset>
      <details className="voice-advanced" ref={advanced}>
        <summary>Advanced voice services</summary>
        <div className="voice-advanced-fields">
          <fieldset disabled={submitting}>
            <label className="voice-provider">Read text aloud (TTS)
              <select value={playback.provider} onChange={event => setDraft({ ...draft, playback:
                event.target.value === "http" ? { provider: "http", ...empty, format: "json" } :
                  { provider: event.target.value === "browser" ? "browser" : event.target.value === "automatic" ? "automatic" : "off" } })}>
                <option value="off">Off</option><option value="automatic">Automatic</option><option value="browser">Browser voices</option><option value="http">Custom HTTP service</option>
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
              <label className="voice-language-limit">
                <input type="checkbox" checked={playback.englishOnly ?? false}
                  onChange={event => setDraft({ ...draft, playback: { ...playback, englishOnly: event.target.checked || undefined } })} />
                <span>Use this service for English only</span>
              </label>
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
        </div>
      </details>
      {error && <p className="settings-status" role="alert">{error}</p>}
      {(changed || confirmed) && <div className="voice-save-actions">
        <button className="primary-button" type="submit" aria-disabled={submitting || retrying || !changed || undefined}>
          {submitting && <LoaderGrid />}{submitting ? "Saving…" : "Save voice settings"}
        </button>
        <span className="settings-save-status" role="status">{confirmed && !changed ? "Saved" : ""}</span>
      </div>}
    </form>
  </section>;
}
