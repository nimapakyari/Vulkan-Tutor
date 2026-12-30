import { AudioLines, ChevronDown, Gauge, Headphones, Layers3, Monitor, Sparkles, Type, Zap, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { json } from "../../app/apiClient";
import type { useWorkspacePreferences } from "../../ui/useWorkspacePreferences";
import type { CourseOptions, ProviderConnection } from "../../../shared/contracts/course";
import { isSoundscapeChoice, soundscapeChoices } from "../../ui/ambientScore";
import { LoaderGrid } from "../../ui/LoaderGrid";

import { VoiceSettingsPanel } from "./VoiceSettings";

type Settings = ReturnType<typeof useWorkspacePreferences>[0];

function SettingsRow({ icon: Icon, label, detail, children }: { icon: LucideIcon; label: string; detail?: string; children: ReactNode }) {
  return <label className="settings-row">
    <span className="settings-icon"><Icon size={18} aria-hidden="true" /></span>
    <span className="settings-copy"><strong>{label}</strong>{detail && <small>{detail}</small>}</span>
    {children}
  </label>;
}

function SettingsSelect({ value, onChange, children, disabled }: {
  value: string; onChange: (value: string) => void; children: ReactNode; disabled?: boolean;
}) {
  return <span className="settings-select">
    <select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>{children}</select>
    <ChevronDown size={15} aria-hidden="true" />
  </span>;
}

const displayOptions = [
  { key: "motion", label: "Motion", detail: "Animate the interface and dashboard.", icon: AudioLines },
  { key: "transparency", label: "Translucent surfaces", detail: "Glass controls and panels.", icon: Monitor },
  { key: "largeType", label: "Larger lesson text", detail: "Increase the reading size in lessons.", icon: Type },
] as const;

export function WorkspaceSettings({ settings, onChange }: { settings: Settings; onChange: (next: Settings) => void }) {
  const catalog = useQuery({ queryKey: ["provider-catalog"], queryFn: ({ signal }) =>
    json<{ defaultProvider: string; connections: ProviderConnection[] }>("/api/providers", { signal }), staleTime: 120_000 });
  const { course } = settings;
  const provider = catalog.data?.connections.find(({ id }) => id === (course.provider ?? catalog.data?.defaultProvider));
  const model = provider?.models.find(({ id }) => id === (course.model ?? provider.defaultModel));
  const missingProvider = catalog.data && course.provider && !provider;
  const missingModel = provider?.available && course.model && !model;
  const updateEngine = (patch: Partial<CourseOptions>) => onChange({ ...settings, course: { ...course, ...patch } });

  return <div className="workspace-settings">
    <section className="settings-group" aria-labelledby="engine-heading">
      <h3 id="engine-heading">AI engine</h3>
      <SettingsRow icon={Sparkles} label="Default provider">
        <SettingsSelect value={course.provider ?? ""} disabled={!catalog.data} onChange={(value) => updateEngine({
          provider: value || undefined, model: undefined, effort: undefined, speed: undefined,
        })}>
          <option value="">Automatic</option>
          {missingProvider && <option value={course.provider} disabled>Saved provider unavailable</option>}
          {catalog.data?.connections.map((item) => <option key={item.id} value={item.id} disabled={!item.available}>{item.name}</option>)}
        </SettingsSelect>
      </SettingsRow>
      {!catalog.data && catalog.isPending && <p className="settings-status" role="status"><LoaderGrid />Loading providers…</p>}
      {!catalog.data && catalog.isError && <div className="settings-recovery">
        <p className="settings-status" role="alert">Providers couldn’t load.</p>
        <button type="button" className="secondary-button" aria-disabled={catalog.isFetching || undefined}
          onClick={() => { if (!catalog.isFetching) void catalog.refetch(); }}>
          {catalog.isFetching ? "Trying again…" : "Try again"}
        </button>
      </div>}
      {provider && !provider.available && <p className="settings-status" role="status">{provider.setup}</p>}
      {provider?.available && <SettingsRow icon={Layers3} label="Default model">
        <SettingsSelect value={course.model ?? ""} onChange={(value) => updateEngine({
          provider: value ? provider.id : course.provider, model: value || undefined, effort: undefined, speed: undefined,
        })}>
          <option value="">Default</option>
          {missingModel && <option value={course.model} disabled>Saved model unavailable</option>}
          {provider.models.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </SettingsSelect>
      </SettingsRow>}
      {model?.efforts.length ? <SettingsRow icon={Gauge} label="Reasoning effort">
        <SettingsSelect value={course.effort ?? ""} onChange={(value) => updateEngine({ effort: (value || undefined) as CourseOptions["effort"] })}>
          <option value="">Default</option>
          {model.efforts.map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
        </SettingsSelect>
      </SettingsRow> : null}
      {model && model.speeds.length > 1 && <SettingsRow icon={Zap} label="Generation speed">
        <SettingsSelect value={course.speed ?? ""} onChange={(value) => updateEngine({ speed: (value || undefined) as CourseOptions["speed"] })}>
          <option value="">Default</option>
          {model.speeds.map((value) => <option key={value} value={value}>{value === "fast" ? "Fast" : "Standard"}</option>)}
        </SettingsSelect>
      </SettingsRow>}
    </section>
    <section className="settings-group" aria-labelledby="generation-heading">
      <h3 id="generation-heading">New courses</h3>
      <SettingsRow icon={Layers3} label="Build all lessons" detail="Finish new courses in the background. Turn off to prepare one step at a time.">
        <input className="settings-switch" type="checkbox" role="switch" aria-label="Build all lessons" checked={course.buildAll === true}
          onChange={(event) => updateEngine({ buildAll: event.target.checked, live: !event.target.checked })} />
      </SettingsRow>
    </section>
    <section className="settings-group" aria-labelledby="appearance-heading">
      <h3 id="appearance-heading">Appearance</h3>
      {displayOptions.map(({ key, label, detail, icon }) => <SettingsRow key={key} icon={icon} label={label} detail={detail}>
        <input className="settings-switch" type="checkbox" role="switch" aria-label={label} checked={settings[key]}
          onChange={(event) => onChange({ ...settings, [key]: event.target.checked })} />
      </SettingsRow>)}
    </section>
    <VoiceSettingsPanel />
    <section className="settings-group" aria-labelledby="sound-heading">
      <h3 id="sound-heading">Sound</h3>
      <SettingsRow icon={Headphones} label="Soundscape">
        <SettingsSelect value={settings.soundscape} onChange={(value) => {
          if (isSoundscapeChoice(value)) onChange({ ...settings, soundscape: value });
        }}>
          {soundscapeChoices.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </SettingsSelect>
      </SettingsRow>
    </section>
  </div>;
}
